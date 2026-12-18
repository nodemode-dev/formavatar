use std::collections::BTreeSet;

use catchlight_core::Model;
use favatar_catchlight::toonity_core::actions::{Action, sample};
use favatar_catchlight::toonity_core::controllers::{
    Cell, ControlKind, Controller, cell_action, lane_id,
};
use favatar_catchlight::toonity_core::deformers::{Deformer, lane_id as point_lane};
use favatar_catchlight::toonity_core::{Channel, Doc, Interp, Timeline};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, interp, num, opt_text, point, rig_mode, said, text};

fn controller(doc: &Doc, name: &str) -> PyResult<usize> {
    doc.controllers
        .iter()
        .position(|c| c.name == name)
        .ok_or_else(|| refused("no_controller", format!("there is no controller {name}")))
}

fn deformer(doc: &Doc, name: &str) -> PyResult<usize> {
    doc.deformers
        .iter()
        .position(|d| d.name == name)
        .ok_or_else(|| refused("no_deformer", format!("there is no deformer {name}")))
}

fn points(args: &Value, key: &str) -> PyResult<Option<Vec<[f32; 2]>>> {
    let Some(v) = args.get(key) else {
        return Ok(None);
    };
    let Value::Array(items) = v else {
        return Err(refused("bad_points", format!("{key} is a list of [x, y]")));
    };
    items
        .iter()
        .map(|p| {
            let a = p.as_array().filter(|a| a.len() == 2);
            a.and_then(|a| Some([a[0].as_f64()? as f32, a[1].as_f64()? as f32]))
                .ok_or_else(|| refused("bad_points", format!("{key} is a list of [x, y]")))
        })
        .collect::<PyResult<Vec<_>>>()
        .map(Some)
}

fn layout(kind: ControlKind) -> Vec<[f32; 2]> {
    match kind {
        ControlKind::Slider => vec![[-1.0, 0.0], [0.0, 0.0], [1.0, 0.0]],
        ControlKind::Grid => {
            let mut out = Vec::new();
            for v in [-1.0, 0.0, 1.0] {
                for u in [-1.0, 0.0, 1.0] {
                    out.push([u, v]);
                }
            }
            out
        }
        ControlKind::Points => vec![
            [-1.0, -1.0],
            [1.0, -1.0],
            [0.0, 0.0],
            [-1.0, 1.0],
            [1.0, 1.0],
        ],
    }
}

pub fn edit(model: &Model, doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "controller_add" => {
            let name = text(args, "name")?.to_string();
            let kind = match opt_text(args, "kind").unwrap_or("grid") {
                "slider" => ControlKind::Slider,
                "grid" => ControlKind::Grid,
                "points" => ControlKind::Points,
                other => {
                    return Err(refused(
                        "bad_controller",
                        format!("{other} is not slider, grid or points"),
                    ));
                }
            };
            let at = points(args, "cells")?.unwrap_or_else(|| layout(kind));
            let mut cells = Vec::new();
            for p in at {
                let action = cell_action(&name, p);
                if doc.actions.iter().any(|a| a.name == action) {
                    return Err(refused(
                        "duplicate_action",
                        format!("there is already an action {action}"),
                    ));
                }
                doc.actions.push(Action {
                    name: action.clone(),
                    relative: true,
                    timeline: Timeline {
                        length: 1,
                        ..Timeline::default()
                    },
                    offsets: Vec::new(),
                });
                cells.push(Cell { at: p, action });
            }
            doc.controllers.push(Controller {
                name: name.clone(),
                kind,
                cells,
            });
            doc.check().map_err(said)?;
            let poses: Vec<Value> = doc
                .controllers
                .last()
                .map(|c| {
                    c.cells
                        .iter()
                        .map(|x| json!({"at": x.at, "action": x.action}))
                        .collect()
                })
                .unwrap_or_default();
            Ok(json!({"controller": name, "poses": poses}))
        }
        "controller_remove" => {
            let name = text(args, "name")?.to_string();
            let i = controller(doc, &name)?;
            let gone: BTreeSet<String> = doc.controllers[i]
                .cells
                .iter()
                .map(|c| c.action.clone())
                .collect();
            doc.controllers.remove(i);
            doc.actions.retain(|a| !gone.contains(&a.name));
            doc.timeline.forget(&lane_id(&name));
            Ok(json!({"removed": name}))
        }
        "controller_set" => {
            let name = text(args, "name")?.to_string();
            controller(doc, &name)?;
            let at = point(args, "at")?
                .ok_or_else(|| refused("missing", "give at: [u, v], each -1 to 1"))?;
            if at.iter().any(|v| !(-1.0..=1.0).contains(v)) {
                return Err(refused(
                    "bad_value",
                    "a controller's handle is -1 to 1 each way",
                ));
            }
            let f = frame(args)?;
            let how = interp(args)?;
            let lane = lane_id(&name);
            doc.timeline
                .set_key(&lane, Channel::MoveX, f, at[0], how)
                .map_err(said)?;
            doc.timeline
                .set_key(&lane, Channel::MoveY, f, at[1], how)
                .map_err(said)?;
            Ok(json!({"controller": name, "frame": f, "at": at}))
        }
        "controller_pose_save" => {
            let name = text(args, "name")?.to_string();
            let i = controller(doc, &name)?;
            let at = point(args, "at")?
                .ok_or_else(|| refused("missing", "give at: the pose's place"))?;
            let cell = doc.controllers[i]
                .cells
                .iter()
                .find(|c| c.at == at)
                .ok_or_else(|| refused("no_pose", format!("{name} has no pose at {at:?}")))?
                .action
                .clone();
            let Some(Value::Array(items)) = args.get("nodes") else {
                return Err(refused(
                    "missing",
                    "give nodes: the parts and bones the pose moves",
                ));
            };
            let nodes: Vec<String> = items
                .iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect();
            let f = num(args, "frame")?.unwrap_or(0.0);
            let mut saved = 0;
            let mut timeline = Timeline {
                length: 1,
                ..Timeline::default()
            };
            for node in &nodes {
                let xf = doc.timeline.xf(node, f);
                for c in Channel::ALL {
                    let v = c.get(&xf);
                    if (v - c.rest()).abs() > 1e-6 {
                        timeline
                            .set_key(node, c, 0, v, Interp::Linear)
                            .map_err(said)?;
                        saved += 1;
                    }
                }
                if let Some(x) = doc.timeline.exposures.iter().find(|x| x.node == *node)
                    && let Some(d) = x.at(f)
                {
                    timeline.set_exposure(node, 0, d).map_err(said)?;
                    saved += 1;
                }
            }
            if let Some(a) = doc.actions.iter_mut().find(|a| a.name == cell) {
                a.timeline = timeline;
            }
            Ok(json!({"controller": name, "pose": cell, "channels": saved}))
        }
        "controller_bake" => {
            let name = text(args, "name")?.to_string();
            let i = controller(doc, &name)?;
            let from = num(args, "from")?.unwrap_or(0.0).max(0.0) as u32;
            let to = num(args, "to")?
                .map_or(doc.timeline.length.saturating_sub(1), |v| v.max(0.0) as u32);
            let cells: BTreeSet<String> = doc.controllers[i]
                .cells
                .iter()
                .map(|c| c.action.clone())
                .collect();
            let mut touched: BTreeSet<(String, usize)> = BTreeSet::new();
            for a in doc.actions.iter().filter(|a| cells.contains(&a.name)) {
                for l in &a.timeline.lanes {
                    let k = Channel::ALL
                        .iter()
                        .position(|c| *c == l.channel)
                        .unwrap_or(0);
                    touched.insert((l.node.clone(), k));
                }
            }
            let mut keys = Vec::new();
            for f in from..=to {
                let s = sample(doc, f as f32);
                for (node, k) in &touched {
                    let c = Channel::ALL[*k];
                    keys.push((node.clone(), c, f, c.get(&s.xf(node))));
                }
            }
            for (node, c, f, v) in keys {
                doc.timeline
                    .set_key(&node, c, f, v, Interp::Linear)
                    .map_err(said)?;
            }
            doc.controllers.remove(i);
            doc.actions.retain(|a| !cells.contains(&a.name));
            doc.timeline.forget(&lane_id(&name));
            Ok(json!({"baked": name, "from": from, "to": to}))
        }
        "deformer_add" => {
            let name = text(args, "name")?.to_string();
            let node = text(args, "node")?.to_string();
            let pts = points(args, "points")?
                .ok_or_else(|| refused("missing", "give points: the curve, [[x, y], ...]"))?;
            doc.deformers.push(Deformer {
                name: name.clone(),
                node,
                points: pts,
            });
            doc.check().map_err(said)?;
            Ok(json!({"deformer": name}))
        }
        "deformer_remove" => {
            let name = text(args, "name")?.to_string();
            let i = deformer(doc, &name)?;
            let n = doc.deformers[i].points.len();
            doc.deformers.remove(i);
            for k in 0..n {
                doc.timeline.forget(&point_lane(&name, k));
            }
            Ok(json!({"removed": name}))
        }
        "deformer_point_set" => {
            let name = text(args, "name")?.to_string();
            let i = deformer(doc, &name)?;
            let k = num(args, "index")?
                .ok_or_else(|| refused("missing", "give index: the point's number"))?
                as usize;
            let count = doc.deformers[i].points.len();
            if k >= count {
                return Err(refused(
                    "bad_points",
                    format!("{name} has points 0 to {}", count - 1),
                ));
            }
            let at = point(args, "at")?.ok_or_else(|| refused("missing", "give at: [x, y]"))?;
            if rig_mode(args)? {
                doc.deformers[i].points[k] = at;
                doc.check().map_err(said)?;
                return Ok(json!({"deformer": name, "index": k, "rest": at}));
            }
            let rest = doc.deformers[i].points[k];
            let f = frame(args)?;
            let how = interp(args)?;
            let lane = point_lane(&name, k);
            doc.timeline
                .set_key(&lane, Channel::MoveX, f, at[0] - rest[0], how)
                .map_err(said)?;
            doc.timeline
                .set_key(&lane, Channel::MoveY, f, at[1] - rest[1], how)
                .map_err(said)?;
            Ok(json!({"deformer": name, "index": k, "frame": f, "at": at}))
        }
        other => crate::toonity_actions::edit(model, doc, other, args),
    }
}
