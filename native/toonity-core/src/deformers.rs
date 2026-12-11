use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::actions::Sampled;
use crate::doc::Doc;
use crate::rig::{check_key, finite};

pub const MAX_DEFORMERS: usize = 64;
pub const MAX_POINTS: usize = 16;
const STEPS: usize = 12;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Deformer {
    pub name: String,
    pub node: String,
    pub points: Vec<[f32; 2]>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Curve {
    pub node: String,
    rest: Vec<[f32; 2]>,
    posed: Vec<[f32; 2]>,
}

#[must_use]
pub fn lane_id(name: &str, point: usize) -> String {
    format!("def:{name}:{point}")
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.deformers.len() > MAX_DEFORMERS {
        return Err(Refused::new(
            "too_many_deformers",
            format!("a rig holds at most {MAX_DEFORMERS} deformers"),
        ));
    }
    for (i, d) in doc.deformers.iter().enumerate() {
        check_key(&d.name)?;
        if doc.deformers[..i]
            .iter()
            .any(|o| o.name == d.name || o.node == d.node)
        {
            return Err(Refused::new(
                "duplicate_deformer",
                format!("{} or its part already has a deformer", d.name),
            ));
        }
        if doc.rig.index(&d.node).is_none() {
            return Err(Refused::new(
                "no_node",
                format!("{} is not in the rig", d.node),
            ));
        }
        if d.points.len() < 2 || d.points.len() > MAX_POINTS {
            return Err(Refused::new(
                "bad_deformer",
                format!("a curve deformer has 2 to {MAX_POINTS} points"),
            ));
        }
        for p in &d.points {
            finite(p, "a curve point")?;
        }
        if d.points
            .windows(2)
            .any(|w| (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1]) < 1.0)
        {
            return Err(Refused::new(
                "bad_deformer",
                "a curve's points are at least 1 unit apart",
            ));
        }
    }
    Ok(())
}

fn spline(points: &[[f32; 2]]) -> Vec<[f32; 2]> {
    let n = points.len();
    if n < 3 {
        return points.to_vec();
    }
    let at = |i: isize| points[i.clamp(0, n as isize - 1) as usize];
    let mut out = Vec::with_capacity((n - 1) * STEPS + 1);
    for k in 0..n - 1 {
        let (p0, p1, p2, p3) = (
            at(k as isize - 1),
            at(k as isize),
            at(k as isize + 1),
            at(k as isize + 2),
        );
        for s in 0..STEPS {
            let t = s as f32 / STEPS as f32;
            let (t2, t3) = (t * t, t * t * t);
            let f = |a: f32, b: f32, c: f32, d: f32| {
                0.5 * (2.0 * b
                    + (c - a) * t
                    + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2
                    + (3.0 * b - a - 3.0 * c + d) * t3)
            };
            out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
        }
    }
    out.push(points[n - 1]);
    out
}

fn normal(a: [f32; 2], b: [f32; 2]) -> [f32; 2] {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let len = dx.hypot(dy).max(1e-6);
    [-dy / len, dx / len]
}

impl Curve {
    #[must_use]
    pub fn map(&self, p: [f32; 2]) -> [f32; 2] {
        let n = self.rest.len();
        if n < 2 || self.posed.len() != n {
            return p;
        }
        let mut best = (f32::MAX, 0usize, 0.0f32);
        for j in 0..n - 1 {
            let (a, b) = (self.rest[j], self.rest[j + 1]);
            let d = [b[0] - a[0], b[1] - a[1]];
            let len2 = (d[0] * d[0] + d[1] * d[1]).max(1e-9);
            let raw = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / len2;
            let lo = if j == 0 { f32::MIN } else { 0.0 };
            let hi = if j == n - 2 { f32::MAX } else { 1.0 };
            let t = raw.clamp(lo, hi);
            let q = [a[0] + d[0] * t, a[1] + d[1] * t];
            let dist = (p[0] - q[0]).hypot(p[1] - q[1]);
            if dist < best.0 {
                best = (dist, j, t);
            }
        }
        let (_, j, t) = best;
        let (a, b) = (self.rest[j], self.rest[j + 1]);
        let nr = normal(a, b);
        let q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        let off = (p[0] - q[0]) * nr[0] + (p[1] - q[1]) * nr[1];
        let along = {
            let d = [b[0] - a[0], b[1] - a[1]];
            let len = d[0].hypot(d[1]).max(1e-6);
            ((p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1]) / len
        };
        let (c, e) = (self.posed[j], self.posed[j + 1]);
        let np = normal(c, e);
        let tangent = [np[1], -np[0]];
        let qp = [c[0] + (e[0] - c[0]) * t, c[1] + (e[1] - c[1]) * t];
        [
            qp[0] + np[0] * off + tangent[0] * along,
            qp[1] + np[1] * off + tangent[1] * along,
        ]
    }
}

#[must_use]
pub fn curves(doc: &Doc, sampled: &Sampled) -> Vec<Curve> {
    doc.deformers
        .iter()
        .map(|d| {
            let moved: Vec<[f32; 2]> = d
                .points
                .iter()
                .enumerate()
                .map(|(i, p)| {
                    let xf = sampled.xf(&lane_id(&d.name, i));
                    [p[0] + xf.x, p[1] + xf.y]
                })
                .collect();
            Curve {
                node: d.node.clone(),
                rest: spline(&d.points),
                posed: spline(&moved),
            }
        })
        .collect()
}
