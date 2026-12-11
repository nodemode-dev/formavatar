use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::affine::Affine;
use crate::rig::{check_key, finite};
use crate::skeleton::MAX_SPAN;

pub const MAX_COLLIDERS: usize = 256;
const STEPS: usize = 14;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Shape {
    pub center: [f32; 2],
    pub rx: f32,
    pub ry: f32,
    #[serde(default)]
    pub angle: f32,
}

impl Shape {
    #[must_use]
    pub fn holds(&self, p: [f32; 2]) -> bool {
        let (s, c) = (-self.angle).sin_cos();
        let d = [p[0] - self.center[0], p[1] - self.center[1]];
        let x = c * d[0] - s * d[1];
        let y = s * d[0] + c * d[1];
        (x / self.rx).powi(2) + (y / self.ry).powi(2) < 1.0
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Collider {
    pub node: String,
    #[serde(flatten)]
    pub shape: Shape,
}

impl Collider {
    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.node)?;
        let s = &self.shape;
        finite(
            &[s.center[0], s.center[1], s.rx, s.ry, s.angle],
            "a collider",
        )?;
        if !(s.rx > 0.0 && s.ry > 0.0 && s.rx < MAX_SPAN && s.ry < MAX_SPAN) {
            return Err(Refused::new(
                "bad_collider",
                "a collider's radii are more than 0 and under a million",
            ));
        }
        Ok(())
    }

    #[must_use]
    pub fn holds(&self, moved: Affine, p: [f32; 2]) -> bool {
        moved
            .inverse()
            .is_some_and(|back| self.shape.holds(back.apply(p)))
    }
}

pub fn check_limit(limit: Option<[f32; 2]>) -> Result<(), Refused> {
    let Some([lo, hi]) = limit else {
        return Ok(());
    };
    finite(&[lo, hi], "a joint limit")?;
    if lo > hi || lo < -std::f32::consts::TAU || hi > std::f32::consts::TAU {
        return Err(Refused::new(
            "bad_limit",
            "a joint limit is a lowest then a highest angle, each within a full turn either way",
        ));
    }
    Ok(())
}

#[must_use]
pub fn clamp(angle: f32, limit: Option<[f32; 2]>) -> f32 {
    limit.map_or(angle, |[lo, hi]| angle.clamp(lo, hi))
}

#[must_use]
pub fn hits(colliders: &[(&Collider, Affine)], points: &[[f32; 2]]) -> bool {
    colliders
        .iter()
        .any(|(c, m)| points.iter().any(|p| c.holds(*m, *p)))
}

pub fn back_off(full: f32, mut blocked: impl FnMut(f32) -> bool) -> f32 {
    if !blocked(full) {
        return full;
    }
    let (mut ok, mut bad) = (0.0_f32, 1.0_f32);
    for _ in 0..STEPS {
        let mid = (ok + bad) / 2.0;
        if blocked(full * mid) {
            bad = mid;
        } else {
            ok = mid;
        }
    }
    full * ok
}
