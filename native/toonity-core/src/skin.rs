use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::affine::Affine;
use crate::rig::{check_key, finite};
use crate::skeleton::{Region, Skeleton};

pub const MAX_BINDINGS: usize = 4096;
pub const MAX_BOUND_BONES: usize = 64;
pub const MAX_POINTS: usize = 100_000;
const JOINT_GAP: f32 = 0.5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Mode {
    Layer,
    Points,
    Flexible,
    Region,
    Follow,
    Patch,
    Painted,
}

impl Mode {
    #[must_use]
    pub const fn moves_mesh(self) -> bool {
        matches!(
            self,
            Self::Points | Self::Flexible | Self::Region | Self::Painted
        )
    }

    const fn bones(self) -> (usize, usize) {
        match self {
            Self::Layer | Self::Points | Self::Follow => (1, 1),
            Self::Patch => (2, 2),
            Self::Flexible | Self::Region | Self::Painted => (1, MAX_BOUND_BONES),
        }
    }
}

pub const FULL: u16 = u16::MAX;

const fn yes() -> bool {
    true
}

const fn is_true(b: &bool) -> bool {
    *b
}

fn is_zero(v: &f32) -> bool {
    *v == 0.0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Binding {
    pub node: String,
    pub mode: Mode,
    pub bones: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub points: Vec<u32>,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub at: f32,
    #[serde(default = "yes", skip_serializing_if = "is_true")]
    pub smooth: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vset: Option<crate::vitruvian::VRef>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub weights: Vec<u16>,
}

impl Binding {
    #[must_use]
    pub fn vertex_count(&self) -> usize {
        self.weights.len() / self.bones.len().max(1)
    }

    pub fn check(&self, skeleton: &Skeleton) -> Result<(), Refused> {
        check_key(&self.node)?;
        let (lo, hi) = self.mode.bones();
        if self.bones.len() < lo || self.bones.len() > hi {
            return Err(Refused::new(
                "bad_binding",
                if lo == hi {
                    format!(
                        "this binding takes {lo} bone{}",
                        if lo == 1 { "" } else { "s" }
                    )
                } else {
                    format!("this binding takes {lo} to {hi} bones")
                },
            ));
        }
        for (i, b) in self.bones.iter().enumerate() {
            if skeleton.index(b).is_none() {
                return Err(Refused::new("no_bone", format!("the skeleton has no {b}")));
            }
            if self.bones[..i].contains(b) {
                return Err(Refused::new("bad_binding", format!("{b} is named twice")));
            }
        }
        if self.points.len() > MAX_POINTS {
            return Err(Refused::new(
                "too_many_points",
                format!("a binding holds at most {MAX_POINTS} points"),
            ));
        }
        if self.mode == Mode::Points && self.points.is_empty() {
            return Err(Refused::new("bad_binding", "give the points to bind"));
        }
        if (self.mode == Mode::Painted) == self.weights.is_empty()
            || !self.weights.len().is_multiple_of(self.bones.len().max(1))
            || self.vertex_count() > MAX_POINTS
        {
            return Err(Refused::new(
                "bad_weights",
                "painted weights give every vertex one weight per bone, and only a painted binding has them",
            ));
        }
        if self.points.windows(2).any(|w| w[0] >= w[1]) {
            return Err(Refused::new(
                "bad_binding",
                "a binding's points are listed once each, in order",
            ));
        }
        finite(&[self.at], "a follow point")?;
        if !(0.0..=1.0).contains(&self.at) {
            return Err(Refused::new(
                "bad_binding",
                "a follow point is 0 (the head) to 1 (the tail)",
            ));
        }
        Ok(())
    }
}

pub fn check_all(bindings: &[Binding], skeleton: &Skeleton) -> Result<(), Refused> {
    if bindings.len() > MAX_BINDINGS {
        return Err(Refused::new(
            "too_many_bindings",
            format!("a rig holds at most {MAX_BINDINGS} bindings"),
        ));
    }
    for (i, b) in bindings.iter().enumerate() {
        b.check(skeleton)?;
        if bindings[..i]
            .iter()
            .any(|o| o.node == b.node && o.vset == b.vset)
        {
            return Err(Refused::new(
                "duplicate_binding",
                format!("{} is bound twice in one set", b.node),
            ));
        }
    }
    Ok(())
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SkinBone {
    pub head: [f32; 2],
    pub tail: [f32; 2],
    pub matrix: Affine,
    pub strength: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub region: Option<Region>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub up: Option<usize>,
}

impl SkinBone {
    fn distance(&self, p: [f32; 2]) -> f32 {
        let d = [self.tail[0] - self.head[0], self.tail[1] - self.head[1]];
        let q = [p[0] - self.head[0], p[1] - self.head[1]];
        let len2 = d[0] * d[0] + d[1] * d[1];
        let t = if len2 < 1e-12 {
            0.0
        } else {
            ((q[0] * d[0] + q[1] * d[1]) / len2).clamp(0.0, 1.0)
        };
        (q[0] - t * d[0]).hypot(q[1] - t * d[1])
    }

    fn flexible(&self, p: [f32; 2]) -> f32 {
        if self.strength <= 0.0 {
            return 0.0;
        }
        let t = 1.0 - self.distance(p) / self.strength;
        if t <= 0.0 { 0.0 } else { t * t }
    }

    fn region(&self, p: [f32; 2]) -> f32 {
        self.region
            .unwrap_or_else(|| self.default_region())
            .weight(p)
    }

    fn default_region(&self) -> Region {
        let d = [self.tail[0] - self.head[0], self.tail[1] - self.head[1]];
        let len = d[0].hypot(d[1]);
        let across = self.strength.max(1e-3);
        Region {
            center: [self.head[0] + d[0] / 2.0, self.head[1] + d[1] / 2.0],
            rx: (len / 2.0).max(across.min(1.0)),
            ry: across,
            angle: if len < 1e-6 { 0.0 } else { d[1].atan2(d[0]) },
            fade: (len * 0.25).min(across * 0.5).max(1.0),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Skin {
    pub node: String,
    pub mode: Mode,
    pub bones: Vec<SkinBone>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub points: Vec<u32>,
    pub smooth: bool,
    pub fallback: Affine,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub painted: Vec<u16>,
    #[serde(skip)]
    pub view: Affine,
}

fn wrap(a: f32) -> f32 {
    let tau = std::f32::consts::TAU;
    (a + std::f32::consts::PI).rem_euclid(tau) - std::f32::consts::PI
}

fn linear(m: Affine) -> Affine {
    Affine([m.0[0], m.0[1], m.0[2], m.0[3], 0.0, 0.0])
}

impl Skin {
    #[must_use]
    pub fn weights_at(&self, index: usize, p: [f32; 2]) -> Vec<f32> {
        let n = self.bones.len();
        if self.mode == Mode::Painted
            && let Some(row) = self.painted.get(index * n..index * n + n)
        {
            let total: u32 = row.iter().map(|&v| u32::from(v)).sum();
            if total > 0 {
                return row.iter().map(|&v| f32::from(v) / total as f32).collect();
            }
        }
        self.weights(p)
    }

    #[must_use]
    pub fn weights(&self, p: [f32; 2]) -> Vec<f32> {
        let mut w: Vec<f32> = self
            .bones
            .iter()
            .map(|b| match self.mode {
                Mode::Flexible => b.flexible(p),
                _ => b.region(p),
            })
            .collect();
        let total: f32 = w.iter().sum();
        if total <= 1e-6 {
            let near = self
                .bones
                .iter()
                .enumerate()
                .min_by(|a, b| a.1.distance(p).total_cmp(&b.1.distance(p)))
                .map_or(0, |(i, _)| i);
            w.iter_mut().for_each(|v| *v = 0.0);
            if let Some(v) = w.get_mut(near) {
                *v = 1.0;
            }
            return w;
        }
        w.iter_mut().for_each(|v| *v /= total);
        w
    }

    fn joint(&self, a: usize, b: usize) -> Option<(usize, [f32; 2])> {
        let (child, parent) = if self.bones.get(b)?.up == Some(a) {
            (b, a)
        } else if self.bones.get(a)?.up == Some(b) {
            (a, b)
        } else {
            return None;
        };
        let c = &self.bones[child];
        let p = &self.bones[parent];
        let gap = (c.head[0] - p.tail[0]).hypot(c.head[1] - p.tail[1]);
        (gap <= JOINT_GAP.max(p.strength * 0.05)).then_some((child, c.head))
    }

    #[must_use]
    pub fn deform(&self, index: usize, p: [f32; 2]) -> [f32; 2] {
        if self.mode == Mode::Points {
            let bound = self.points.binary_search(&(index as u32)).is_ok();
            return match (bound, self.bones.first()) {
                (true, Some(b)) => b.matrix.apply(p),
                _ => self.fallback.apply(p),
            };
        }
        let w = self.weights_at(index, p);
        let mut carried: Vec<(usize, f32)> = w
            .iter()
            .copied()
            .enumerate()
            .filter(|(_, v)| *v > 1e-4)
            .collect();
        let sum: f32 = carried.iter().map(|c| c.1).sum();
        carried.iter_mut().for_each(|c| c.1 /= sum.max(1e-6));
        carried.sort_by(|x, y| y.1.total_cmp(&x.1));
        if self.smooth && carried.len() == 2 {
            let (a, wa) = carried[0];
            let (b, wb) = carried[1];
            if let Some((child, joint)) = self.joint(a, b) {
                let ma = self.bones[a].matrix;
                let mb = self.bones[b].matrix;
                let ta = ma.parts().angle;
                let tb = ta + wrap(mb.parts().angle - ta);
                let la = Affine::rotate(-ta).compose(linear(ma));
                let lb = Affine::rotate(-tb).compose(linear(mb));
                let mut rest = [0.0; 4];
                for (k, v) in rest.iter_mut().enumerate() {
                    *v = wa * la.0[k] + wb * lb.0[k];
                }
                let spin = Affine::rotate(wa * ta + wb * tb)
                    .compose(Affine([rest[0], rest[1], rest[2], rest[3], 0.0, 0.0]));
                let moved = self.bones[child].matrix.apply(joint);
                let q = spin.apply([p[0] - joint[0], p[1] - joint[1]]);
                return [moved[0] + q[0], moved[1] + q[1]];
            }
        }
        let mut out = [0.0, 0.0];
        for (i, v) in carried {
            let q = self.bones[i].matrix.apply(p);
            out[0] += v * q[0];
            out[1] += v * q[1];
        }
        out
    }
}
