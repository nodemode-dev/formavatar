use serde::{Deserialize, Serialize};

use crate::actions::Sampled;
use crate::affine::Affine;
use crate::rig::{check_key, finite};
use crate::skeleton::MAX_SPAN;
use crate::{Doc, Refused};

pub const MAX_SHAPES: usize = 256;
pub const MAX_PRIMS: usize = 64;
pub const MAX_POLY: usize = 256;
const SNAP_STEPS: usize = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PrimKind {
    #[default]
    Ellipse,
    Rect,
    Polygon,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Op {
    #[default]
    Union,
    Subtract,
    Intersect,
    Blend,
}

fn zero(v: &f32) -> bool {
    *v == 0.0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Prim {
    pub id: String,
    #[serde(default)]
    pub kind: PrimKind,
    pub center: [f32; 2],
    #[serde(default)]
    pub size: [f32; 2],
    #[serde(default, skip_serializing_if = "zero")]
    pub angle: f32,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub points: Vec<[f32; 2]>,
    #[serde(default)]
    pub op: Op,
    #[serde(default, skip_serializing_if = "zero")]
    pub soft: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ShapeLayer {
    pub node: String,
    pub color: [f32; 4],
    pub prims: Vec<Prim>,
}

impl Prim {
    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.id)?;
        finite(
            &[
                self.center[0],
                self.center[1],
                self.size[0],
                self.size[1],
                self.angle,
                self.soft,
            ],
            "a shape",
        )?;
        match self.kind {
            PrimKind::Polygon => {
                if self.points.len() < 3 || self.points.len() > MAX_POLY {
                    return Err(Refused::new(
                        "bad_shape",
                        format!("a polygon has 3 to {MAX_POLY} points"),
                    ));
                }
                for p in &self.points {
                    finite(p, "a polygon point")?;
                }
            }
            _ => {
                if !(self.size[0] > 0.0 && self.size[1] > 0.0)
                    || self.size[0] > MAX_SPAN
                    || self.size[1] > MAX_SPAN
                {
                    return Err(Refused::new(
                        "bad_shape",
                        "an ellipse or rectangle has two sizes over 0 and under a million",
                    ));
                }
            }
        }
        if !(0.0..MAX_SPAN).contains(&self.soft) {
            return Err(Refused::new("bad_shape", "a blend's softness is 0 or more"));
        }
        Ok(())
    }

    fn rest_sdf(&self, p: [f32; 2]) -> f32 {
        let (s, c) = (-self.angle).sin_cos();
        let d = [p[0] - self.center[0], p[1] - self.center[1]];
        let q = [c * d[0] - s * d[1], s * d[0] + c * d[1]];
        match self.kind {
            PrimKind::Ellipse => {
                let k = (q[0] / self.size[0]).hypot(q[1] / self.size[1]);
                (k - 1.0) * self.size[0].min(self.size[1])
            }
            PrimKind::Rect => {
                let ex = q[0].abs() - self.size[0];
                let ey = q[1].abs() - self.size[1];
                ex.max(0.0).hypot(ey.max(0.0)) + ex.max(ey).min(0.0)
            }
            PrimKind::Polygon => polygon_sdf(&self.points, p),
        }
    }
}

fn polygon_sdf(v: &[[f32; 2]], p: [f32; 2]) -> f32 {
    let n = v.len();
    let mut d = f32::MAX;
    let mut inside = false;
    for i in 0..n {
        let a = v[i];
        let b = v[(i + n - 1) % n];
        let e = [b[0] - a[0], b[1] - a[1]];
        let w = [p[0] - a[0], p[1] - a[1]];
        let len2 = (e[0] * e[0] + e[1] * e[1]).max(1e-12);
        let t = ((w[0] * e[0] + w[1] * e[1]) / len2).clamp(0.0, 1.0);
        d = d.min((w[0] - e[0] * t).hypot(w[1] - e[1] * t));
        let c1 = p[1] >= a[1];
        let c2 = p[1] < b[1];
        let c3 = e[0] * w[1] > e[1] * w[0];
        if (c1 && c2 && c3) || (!c1 && !c2 && !c3) {
            inside = !inside;
        }
    }
    if inside { -d } else { d }
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
    if k <= 0.0 {
        return a.min(b);
    }
    let h = (0.5 + 0.5 * (b - a) / k).clamp(0.0, 1.0);
    b + (a - b) * h - k * h * (1.0 - h)
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Field {
    pub node: String,
    prims: Vec<(Prim, Affine, f32)>,
}

impl Field {
    #[must_use]
    pub fn sdf(&self, p: [f32; 2]) -> f32 {
        let mut d = f32::MAX;
        for (k, (prim, back, scale)) in self.prims.iter().enumerate() {
            let e = prim.rest_sdf(back.apply(p)) * scale;
            d = if k == 0 {
                e
            } else {
                match prim.op {
                    Op::Union => d.min(e),
                    Op::Subtract => d.max(-e),
                    Op::Intersect => d.max(e),
                    Op::Blend => smin(d, e, prim.soft),
                }
            };
        }
        d
    }

    #[must_use]
    pub fn snap(&self, mut p: [f32; 2]) -> [f32; 2] {
        for _ in 0..SNAP_STEPS {
            let d = self.sdf(p);
            if d <= 0.0 {
                break;
            }
            let h = 0.5;
            let g = [
                self.sdf([p[0] + h, p[1]]) - self.sdf([p[0] - h, p[1]]),
                self.sdf([p[0], p[1] + h]) - self.sdf([p[0], p[1] - h]),
            ];
            let len = g[0].hypot(g[1]);
            if len < 1e-9 {
                break;
            }
            p = [p[0] - g[0] / len * d, p[1] - g[1] / len * d];
        }
        p
    }
}

pub fn lane_id(node: &str, prim: &str) -> String {
    format!("{node}:{prim}")
}

#[must_use]
pub fn fields(doc: &Doc, sampled: &Sampled) -> Vec<Field> {
    doc.shapes
        .iter()
        .map(|layer| Field {
            node: layer.node.clone(),
            prims: layer
                .prims
                .iter()
                .filter_map(|p| {
                    let xf = sampled.xf(&lane_id(&layer.node, &p.id));
                    let m = Affine::translate(xf.x, xf.y).compose(
                        Affine::rotate(xf.angle)
                            .compose(Affine::scale(xf.sx, xf.sy))
                            .about(p.center),
                    );
                    let scale = xf.sx.abs().min(xf.sy.abs()).max(1e-3);
                    Some((p.clone(), m.inverse()?, scale))
                })
                .collect(),
        })
        .collect()
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.shapes.len() > MAX_SHAPES {
        return Err(Refused::new(
            "too_many_shapes",
            format!("a rig holds at most {MAX_SHAPES} shape layers"),
        ));
    }
    for (i, s) in doc.shapes.iter().enumerate() {
        check_key(&s.node)?;
        finite(&s.color, "a shape's colour")?;
        if s.prims.is_empty() || s.prims.len() > MAX_PRIMS {
            return Err(Refused::new(
                "bad_shape",
                format!("a shape layer has 1 to {MAX_PRIMS} shapes"),
            ));
        }
        for (k, p) in s.prims.iter().enumerate() {
            p.check()?;
            if s.prims[..k].iter().any(|q| q.id == p.id) {
                return Err(Refused::new(
                    "duplicate_shape",
                    format!("{} has two shapes named {}", s.node, p.id),
                ));
            }
        }
        if doc.shapes[..i].iter().any(|o| o.node == s.node) {
            return Err(Refused::new(
                "duplicate_shape",
                format!("{} is two shape layers", s.node),
            ));
        }
        if doc.rig.index(&s.node).is_none() {
            return Err(Refused::new(
                "no_node",
                format!("the shape layer {} is not in the puppet", s.node),
            ));
        }
    }
    Ok(())
}
