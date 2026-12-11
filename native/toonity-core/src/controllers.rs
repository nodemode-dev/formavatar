use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::actions::Sampled;
use crate::doc::Doc;
use crate::rig::{check_key, finite};

pub const MAX_CONTROLLERS: usize = 64;
pub const MAX_CELLS: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ControlKind {
    Slider,
    Grid,
    Points,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Cell {
    pub at: [f32; 2],
    pub action: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Controller {
    pub name: String,
    pub kind: ControlKind,
    pub cells: Vec<Cell>,
}

#[must_use]
pub fn lane_id(name: &str) -> String {
    format!("ctl:{name}")
}

#[must_use]
pub fn cell_action(name: &str, at: [f32; 2]) -> String {
    format!("{name}@{}_{}", fmt(at[0]), fmt(at[1]))
}

fn fmt(v: f32) -> String {
    let s = format!("{v:.2}");
    s.trim_end_matches('0')
        .trim_end_matches('.')
        .replace('-', "m")
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.controllers.len() > MAX_CONTROLLERS {
        return Err(Refused::new(
            "too_many_controllers",
            format!("a rig holds at most {MAX_CONTROLLERS} controllers"),
        ));
    }
    for (i, c) in doc.controllers.iter().enumerate() {
        check_key(&c.name)?;
        if doc.controllers[..i].iter().any(|o| o.name == c.name) {
            return Err(Refused::new(
                "duplicate_controller",
                format!("there are two controllers named {}", c.name),
            ));
        }
        if c.cells.is_empty() || c.cells.len() > MAX_CELLS {
            return Err(Refused::new(
                "bad_controller",
                format!("a controller holds 1 to {MAX_CELLS} poses"),
            ));
        }
        for (k, cell) in c.cells.iter().enumerate() {
            finite(&cell.at, "a controller pose's place")?;
            if cell.at.iter().any(|v| !(-1.0..=1.0).contains(v)) {
                return Err(Refused::new(
                    "bad_controller",
                    "a controller's poses sit between -1 and 1 each way",
                ));
            }
            if c.cells[..k].iter().any(|o| o.at == cell.at) {
                return Err(Refused::new(
                    "bad_controller",
                    format!("{} has two poses at the same place", c.name),
                ));
            }
            if !doc.actions.iter().any(|a| a.name == cell.action) {
                return Err(Refused::new(
                    "no_action",
                    format!("{}'s pose action {} is missing", c.name, cell.action),
                ));
            }
        }
    }
    Ok(())
}

fn axis(values: &mut Vec<f32>, x: f32) -> Option<(f32, f32, f32)> {
    values.sort_by(f32::total_cmp);
    values.dedup();
    let first = *values.first()?;
    let last = *values.last()?;
    let x = x.clamp(first, last);
    for w in values.windows(2) {
        if x >= w[0] && x <= w[1] {
            let t = if w[1] > w[0] {
                (x - w[0]) / (w[1] - w[0])
            } else {
                0.0
            };
            return Some((w[0], w[1], t));
        }
    }
    Some((first, first, 0.0))
}

#[must_use]
pub fn weights(c: &Controller, at: [f32; 2]) -> Vec<f32> {
    let n = c.cells.len();
    let mut w = vec![0.0; n];
    match c.kind {
        ControlKind::Slider => {
            let mut us: Vec<f32> = c.cells.iter().map(|x| x.at[0]).collect();
            if let Some((a, b, t)) = axis(&mut us, at[0]) {
                for (i, cell) in c.cells.iter().enumerate() {
                    if cell.at[0] == a {
                        w[i] += 1.0 - t;
                    }
                    if cell.at[0] == b {
                        w[i] += t;
                    }
                }
            }
        }
        ControlKind::Grid => {
            let mut us: Vec<f32> = c.cells.iter().map(|x| x.at[0]).collect();
            let mut vs: Vec<f32> = c.cells.iter().map(|x| x.at[1]).collect();
            if let (Some((u0, u1, tu)), Some((v0, v1, tv))) =
                (axis(&mut us, at[0]), axis(&mut vs, at[1]))
            {
                for (i, cell) in c.cells.iter().enumerate() {
                    let fu = if cell.at[0] == u0 && u0 == u1 {
                        1.0
                    } else if cell.at[0] == u0 {
                        1.0 - tu
                    } else if cell.at[0] == u1 {
                        tu
                    } else {
                        0.0
                    };
                    let fv = if cell.at[1] == v0 && v0 == v1 {
                        1.0
                    } else if cell.at[1] == v0 {
                        1.0 - tv
                    } else if cell.at[1] == v1 {
                        tv
                    } else {
                        0.0
                    };
                    w[i] = fu * fv;
                }
            }
        }
        ControlKind::Points => {
            for (i, cell) in c.cells.iter().enumerate() {
                let d2 = (cell.at[0] - at[0]).powi(2) + (cell.at[1] - at[1]).powi(2);
                if d2 < 1e-10 {
                    w.iter_mut().for_each(|v| *v = 0.0);
                    w[i] = 1.0;
                    return w;
                }
                w[i] = 1.0 / d2;
            }
        }
    }
    let total: f32 = w.iter().sum();
    if total > 1e-9 {
        w.iter_mut().for_each(|v| *v /= total);
    }
    w
}

pub fn apply(doc: &Doc, s: &mut Sampled) {
    for c in &doc.controllers {
        let xf = s.xf(&lane_id(&c.name));
        let w = weights(c, [xf.x.clamp(-1.0, 1.0), xf.y.clamp(-1.0, 1.0)]);
        let strongest = w
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.total_cmp(b.1))
            .map_or(0, |(i, _)| i);
        for (i, cell) in c.cells.iter().enumerate() {
            if let Some(a) = doc.actions.iter().find(|a| a.name == cell.action) {
                s.mix(a, w[i], i == strongest);
            }
        }
    }
}
