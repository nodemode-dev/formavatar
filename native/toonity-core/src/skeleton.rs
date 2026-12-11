use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::affine::Affine;
use crate::hierarchy::Xf;
use crate::rig::{check_key, finite};

pub const MAX_BONES: usize = 4096;
pub const MAX_SPAN: f32 = 1_000_000.0;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Region {
    pub center: [f32; 2],
    pub rx: f32,
    pub ry: f32,
    #[serde(default)]
    pub angle: f32,
    #[serde(default)]
    pub fade: f32,
}

impl Region {
    pub fn check(&self) -> Result<(), Refused> {
        finite(
            &[
                self.center[0],
                self.center[1],
                self.rx,
                self.ry,
                self.angle,
                self.fade,
            ],
            "a region",
        )?;
        if !(self.rx > 0.0 && self.ry > 0.0 && self.rx < MAX_SPAN && self.ry < MAX_SPAN) {
            return Err(Refused::new(
                "bad_region",
                "a region's radii are more than 0 and under a million",
            ));
        }
        if !(0.0..MAX_SPAN).contains(&self.fade) {
            return Err(Refused::new(
                "bad_region",
                "a region's fade is 0 or more and under a million",
            ));
        }
        Ok(())
    }

    #[must_use]
    pub fn weight(&self, p: [f32; 2]) -> f32 {
        let (s, c) = (-self.angle).sin_cos();
        let d = [p[0] - self.center[0], p[1] - self.center[1]];
        let x = c * d[0] - s * d[1];
        let y = s * d[0] + c * d[1];
        let r = (x / self.rx).hypot(y / self.ry);
        if r <= 1.0 {
            return 1.0;
        }
        if self.fade <= 0.0 {
            return 0.0;
        }
        let out = (r - 1.0) * self.rx.min(self.ry);
        smooth(1.0 - out / self.fade)
    }
}

#[must_use]
pub fn smooth(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

const fn is_false(b: &bool) -> bool {
    !*b
}

const fn strength_default() -> f32 {
    24.0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bone {
    pub bone: String,
    pub layer: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub up: Option<String>,
    pub head: [f32; 2],
    pub tail: [f32; 2],
    #[serde(default, skip_serializing_if = "is_false")]
    pub pin: bool,
    #[serde(default = "strength_default")]
    pub strength: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub region: Option<Region>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<[f32; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vset: Option<crate::vitruvian::VRef>,
}

impl Bone {
    #[must_use]
    pub fn length(&self) -> f32 {
        (self.tail[0] - self.head[0]).hypot(self.tail[1] - self.head[1])
    }

    #[must_use]
    pub fn angle(&self) -> f32 {
        if self.pin || self.length() < 1e-6 {
            0.0
        } else {
            (self.tail[1] - self.head[1]).atan2(self.tail[0] - self.head[0])
        }
    }

    #[must_use]
    pub fn local(&self, xf: &Xf) -> Affine {
        let phi = self.angle();
        let inner = Affine::rotate(xf.angle)
            .compose(Affine::skew(xf.skew))
            .compose(Affine::scale(xf.sx, xf.sy));
        Affine::translate(xf.x, xf.y).compose(
            Affine::rotate(phi)
                .compose(inner)
                .compose(Affine::rotate(-phi))
                .about(self.head),
        )
    }

    #[must_use]
    pub fn distance(&self, p: [f32; 2]) -> f32 {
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

    #[must_use]
    pub fn point_at(&self, t: f32) -> [f32; 2] {
        [
            self.head[0] + (self.tail[0] - self.head[0]) * t,
            self.head[1] + (self.tail[1] - self.head[1]) * t,
        ]
    }

    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.bone)?;
        check_key(&self.layer)?;
        if let Some(up) = &self.up {
            check_key(up)?;
        }
        finite(
            &[
                self.head[0],
                self.head[1],
                self.tail[0],
                self.tail[1],
                self.strength,
            ],
            "a bone",
        )?;
        if self
            .head
            .iter()
            .chain(&self.tail)
            .any(|v| v.abs() > MAX_SPAN)
        {
            return Err(Refused::new(
                "bad_bone",
                "a bone's ends are within a million units",
            ));
        }
        if !(0.0..MAX_SPAN).contains(&self.strength) {
            return Err(Refused::new(
                "bad_strength",
                "a bone's strength is 0 or more and under a million",
            ));
        }
        if let Some(r) = &self.region {
            r.check()?;
        }
        crate::restrain::check_limit(self.limit)?;
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub struct Skeleton {
    #[serde(default)]
    pub bones: Vec<Bone>,
}

impl Skeleton {
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.bones.is_empty()
    }

    #[must_use]
    pub fn index(&self, bone: &str) -> Option<usize> {
        self.bones.iter().position(|b| b.bone == bone)
    }

    #[must_use]
    pub fn get(&self, bone: &str) -> Option<&Bone> {
        self.bones.iter().find(|b| b.bone == bone)
    }

    #[must_use]
    pub fn up_index(&self, i: usize) -> Option<usize> {
        self.bones
            .get(i)
            .and_then(|b| b.up.as_deref())
            .and_then(|u| self.index(u))
    }

    #[must_use]
    pub fn ancestors(&self, i: usize) -> Vec<usize> {
        let mut out = Vec::new();
        let mut at = self.up_index(i);
        while let Some(j) = at {
            if out.contains(&j) {
                break;
            }
            out.push(j);
            at = self.up_index(j);
        }
        out
    }

    #[must_use]
    pub fn below(&self, i: usize) -> Vec<usize> {
        (0..self.bones.len())
            .filter(|&j| self.ancestors(j).contains(&i))
            .collect()
    }

    pub fn add(&mut self, bone: Bone) -> Result<(), Refused> {
        if self.index(&bone.bone).is_some() {
            return Err(Refused::new(
                "duplicate_bone",
                format!("the skeleton already has {}", bone.bone),
            ));
        }
        if self.bones.len() >= MAX_BONES {
            return Err(Refused::new(
                "too_many_bones",
                format!("a skeleton holds at most {MAX_BONES} bones"),
            ));
        }
        if let Some(up) = bone.up.as_deref() {
            let Some(u) = self.get(up) else {
                return Err(Refused::new(
                    "no_bone",
                    format!("the skeleton has no {up} to hang {} from", bone.bone),
                ));
            };
            if u.layer != bone.layer {
                return Err(Refused::new(
                    "other_layer",
                    format!("{up} belongs to {}, not {}", u.layer, bone.layer),
                ));
            }
        }
        bone.check()?;
        self.bones.push(bone);
        Ok(())
    }

    pub fn set_up(&mut self, bone: &str, up: Option<&str>) -> Result<(), Refused> {
        let i = self
            .index(bone)
            .ok_or_else(|| Refused::new("no_bone", format!("the skeleton has no {bone}")))?;
        if let Some(u) = up {
            let j = self
                .index(u)
                .ok_or_else(|| Refused::new("no_bone", format!("the skeleton has no {u}")))?;
            if i == j || self.ancestors(j).contains(&i) {
                return Err(Refused::new(
                    "cycle",
                    format!("{u} hangs from {bone}, so {bone} cannot hang from it"),
                ));
            }
            if self.bones[j].layer != self.bones[i].layer {
                return Err(Refused::new(
                    "other_layer",
                    format!("{u} and {bone} belong to different layers"),
                ));
            }
        }
        if let Some(b) = self.bones.get_mut(i) {
            b.up = up.map(str::to_string);
        }
        Ok(())
    }

    pub fn remove(&mut self, bone: &str) -> Result<(), Refused> {
        let i = self
            .index(bone)
            .ok_or_else(|| Refused::new("no_bone", format!("the skeleton has no {bone}")))?;
        let up = self.bones[i].up.clone();
        self.bones.remove(i);
        for b in &mut self.bones {
            if b.up.as_deref() == Some(bone) {
                b.up.clone_from(&up);
            }
        }
        Ok(())
    }

    #[must_use]
    pub fn order(&self) -> Vec<usize> {
        let n = self.bones.len();
        let mut out = Vec::with_capacity(n);
        let mut placed = vec![false; n];
        while out.len() < n {
            let before = out.len();
            for i in 0..n {
                if placed[i] {
                    continue;
                }
                if self.up_index(i).is_none_or(|u| placed[u]) {
                    placed[i] = true;
                    out.push(i);
                }
            }
            if out.len() == before {
                for (i, done) in placed.iter_mut().enumerate() {
                    if !*done {
                        *done = true;
                        out.push(i);
                    }
                }
            }
        }
        out
    }

    pub fn check(&self) -> Result<(), Refused> {
        if self.bones.len() > MAX_BONES {
            return Err(Refused::new(
                "too_many_bones",
                format!("a skeleton holds at most {MAX_BONES} bones"),
            ));
        }
        for (i, b) in self.bones.iter().enumerate() {
            b.check()?;
            if self.bones[..i].iter().any(|o| o.bone == b.bone) {
                return Err(Refused::new(
                    "duplicate_bone",
                    format!("the skeleton names {} twice", b.bone),
                ));
            }
            if let Some(up) = b.up.as_deref() {
                let Some(u) = self.get(up) else {
                    return Err(Refused::new(
                        "no_bone",
                        format!("{} hangs from {up}, which is not in the skeleton", b.bone),
                    ));
                };
                if u.layer != b.layer {
                    return Err(Refused::new(
                        "other_layer",
                        format!("{} and {up} belong to different layers", b.bone),
                    ));
                }
            }
            if self.ancestors(i).contains(&i) {
                return Err(Refused::new(
                    "cycle",
                    format!("{} hangs from itself", b.bone),
                ));
            }
        }
        Ok(())
    }

    pub fn pose(
        &self,
        xf_of: impl Fn(&str) -> Xf,
        layer_of: impl Fn(&str) -> Affine,
    ) -> Vec<Affine> {
        let mut out = vec![Affine::IDENTITY; self.bones.len()];
        for i in self.order() {
            let b = &self.bones[i];
            let above = self
                .up_index(i)
                .map_or_else(|| layer_of(&b.layer), |u| out[u]);
            let mut xf = xf_of(&b.bone);
            xf.angle = crate::restrain::clamp(xf.angle, b.limit);
            out[i] = above.compose(b.local(&xf));
        }
        out
    }
}
