use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::actions::Sampled;
use crate::affine::Affine;
use crate::doc::Doc;
use crate::rig::{check_key, finite};

pub const MAX_CHAINS: usize = 64;
pub const MAX_CHAIN: usize = 16;
pub const MAX_SPRINGS: usize = 256;
pub const SPRING_WINDOW: u32 = 48;
const FABRIK_PASSES: usize = 24;

const fn one() -> f32 {
    1.0
}

const fn is_one(v: &f32) -> bool {
    *v == 1.0
}

const fn is_false(b: &bool) -> bool {
    !*b
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Ik {
    pub name: String,
    pub bones: Vec<String>,
    pub target: [f32; 2],
    #[serde(default = "one", skip_serializing_if = "is_one")]
    pub bend: f32,
    #[serde(default, skip_serializing_if = "is_false")]
    pub nailed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub stretch: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Spring {
    pub bone: String,
    pub stiffness: f32,
    pub damping: f32,
}

#[must_use]
pub fn lane_id(name: &str) -> String {
    format!("ik:{name}")
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.iks.len() > MAX_CHAINS {
        return Err(Refused::new(
            "too_many_iks",
            format!("a rig holds at most {MAX_CHAINS} IK chains"),
        ));
    }
    for (i, ik) in doc.iks.iter().enumerate() {
        check_key(&ik.name)?;
        if doc.iks[..i].iter().any(|o| o.name == ik.name) {
            return Err(Refused::new(
                "duplicate_ik",
                format!("there are two IK chains named {}", ik.name),
            ));
        }
        if ik.bones.is_empty() || ik.bones.len() > MAX_CHAIN {
            return Err(Refused::new(
                "bad_ik",
                format!("an IK chain holds 1 to {MAX_CHAIN} bones"),
            ));
        }
        finite(&[ik.target[0], ik.target[1], ik.bend], "an IK target")?;
        if ik.bend != 1.0 && ik.bend != -1.0 {
            return Err(Refused::new("bad_ik", "an IK chain bends 1 or -1"));
        }
        for (k, b) in ik.bones.iter().enumerate() {
            let Some(at) = doc.skeleton.index(b) else {
                return Err(Refused::new("no_bone", format!("the skeleton has no {b}")));
            };
            if k + 1 == ik.bones.len()
                && let Some(keep) = &ik.keep
                && doc
                    .skeleton
                    .index(keep)
                    .is_none_or(|i| doc.skeleton.up_index(i) != Some(at))
            {
                return Err(Refused::new(
                    "bad_ik",
                    format!("{keep} must hang from {b}, the chain's last bone, to stay level"),
                ));
            }
            if k > 0 && doc.skeleton.up_index(at) != doc.skeleton.index(&ik.bones[k - 1]) {
                return Err(Refused::new(
                    "bad_ik",
                    format!(
                        "{b} does not hang from {}, so they are not one chain",
                        ik.bones[k - 1]
                    ),
                ));
            }
        }
    }
    if doc.springs.len() > MAX_SPRINGS {
        return Err(Refused::new(
            "too_many_springs",
            format!("a rig holds at most {MAX_SPRINGS} springs"),
        ));
    }
    for (i, b) in doc.levels.iter().enumerate() {
        if doc.skeleton.index(b).is_none() || doc.levels[..i].contains(b) {
            return Err(Refused::new(
                "bad_level",
                format!("{b} is not a bone, or is already independent"),
            ));
        }
    }
    for (i, s) in doc.springs.iter().enumerate() {
        if doc.skeleton.index(&s.bone).is_none() {
            return Err(Refused::new(
                "no_bone",
                format!("the skeleton has no {}", s.bone),
            ));
        }
        if doc.springs[..i].iter().any(|o| o.bone == s.bone) {
            return Err(Refused::new(
                "duplicate_spring",
                format!("{} has two springs", s.bone),
            ));
        }
        finite(&[s.stiffness, s.damping], "a spring")?;
        if !(s.stiffness > 0.0 && s.stiffness <= 10_000.0) || !(0.0..=1000.0).contains(&s.damping) {
            return Err(Refused::new(
                "bad_spring",
                "a spring's stiffness is above 0 up to 10000, and its damping 0 to 1000",
            ));
        }
    }
    Ok(())
}

fn wrap(a: f32) -> f32 {
    (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

fn dir(a: [f32; 2], b: [f32; 2]) -> f32 {
    (b[1] - a[1]).atan2(b[0] - a[0])
}

fn dist(a: [f32; 2], b: [f32; 2]) -> f32 {
    (b[0] - a[0]).hypot(b[1] - a[1])
}

fn world_target(ik: &Ik, sampled: &Sampled) -> ([f32; 2], f32) {
    if ik.nailed {
        return (ik.target, 1.0);
    }
    let xf = sampled.xf(&lane_id(&ik.name));
    (
        [ik.target[0] + xf.x, ik.target[1] + xf.y],
        xf.opacity.clamp(0.0, 1.0),
    )
}

pub fn solve(
    doc: &Doc,
    sampled: &Sampled,
    angles: &mut HashMap<String, f32>,
    scales: &mut HashMap<String, f32>,
    layer: impl Fn(&str) -> Affine + Copy,
) {
    for ik in &doc.iks {
        let (target, weight) = world_target(ik, sampled);
        if weight <= 0.0 {
            continue;
        }
        let pose = doc.skeleton.pose(
            |b| {
                let mut xf = sampled.xf(b);
                if let Some(a) = angles.get(b) {
                    xf.angle = *a;
                }
                xf
            },
            layer,
        );
        let idx: Vec<usize> = ik
            .bones
            .iter()
            .filter_map(|b| doc.skeleton.index(b))
            .collect();
        if idx.len() != ik.bones.len() {
            continue;
        }
        let joints: Vec<[f32; 2]> = idx
            .iter()
            .map(|&i| pose[i].apply(doc.skeleton.bones[i].head))
            .chain(std::iter::once({
                let last = *idx.last().unwrap_or(&0);
                pose[last].apply(doc.skeleton.bones[last].tail)
            }))
            .collect();
        let mut lengths: Vec<f32> = joints.windows(2).map(|w| dist(w[0], w[1])).collect();
        let total: f32 = lengths.iter().sum();
        let reach = dist(joints[0], target);
        if ik.stretch && total > 1e-6 && reach > total {
            let grow = 1.0 + (reach / total - 1.0) * weight;
            lengths.iter_mut().for_each(|l| *l *= grow);
            scales.insert(doc.skeleton.bones[idx[0]].bone.clone(), grow);
        }
        let wanted = if idx.len() == 2 {
            two_bone(&joints, &lengths, target, ik.bend)
        } else {
            fabrik(&joints, &lengths, target)
        };
        let mut turned = 0.0;
        for (k, &i) in idx.iter().enumerate() {
            let now = dir(joints[k], joints[k + 1]) + turned;
            let want = dir(wanted[k], wanted[k + 1]);
            let delta = wrap(want - now) * weight;
            let name = &doc.skeleton.bones[i].bone;
            let base = angles
                .get(name)
                .copied()
                .unwrap_or_else(|| sampled.xf(name).angle);
            angles.insert(name.clone(), base + delta);
            turned += delta;
        }
        if let Some(keep) = &ik.keep
            && let Some(i) = doc.skeleton.index(keep)
        {
            let after = doc.skeleton.pose(
                |b| {
                    let mut xf = sampled.xf(b);
                    if let Some(a) = angles.get(b) {
                        xf.angle = *a;
                    }
                    xf
                },
                layer,
            );
            let bone = &doc.skeleton.bones[i];
            let rest = dir(bone.head, bone.tail) + layer(&bone.layer).parts().angle;
            let now = dir(after[i].apply(bone.head), after[i].apply(bone.tail));
            let base = angles
                .get(keep)
                .copied()
                .unwrap_or_else(|| sampled.xf(keep).angle);
            angles.insert(keep.clone(), base + wrap(rest - now) * weight);
        }
    }
}

fn two_bone(joints: &[[f32; 2]], lengths: &[f32], target: [f32; 2], bend: f32) -> Vec<[f32; 2]> {
    let (h, l1, l2) = (joints[0], lengths[0], lengths[1]);
    let reach = dist(h, target)
        .clamp((l1 - l2).abs() + 1e-3, l1 + l2 - 1e-3)
        .max(1e-3);
    let base = dir(h, target);
    let cos = ((l1 * l1 + reach * reach - l2 * l2) / (2.0 * l1.max(1e-6) * reach)).clamp(-1.0, 1.0);
    let a = base + bend * cos.acos();
    let elbow = [h[0] + l1 * a.cos(), h[1] + l1 * a.sin()];
    let toward = dir(elbow, target);
    let end = [elbow[0] + l2 * toward.cos(), elbow[1] + l2 * toward.sin()];
    vec![h, elbow, end]
}

fn fabrik(joints: &[[f32; 2]], lengths: &[f32], target: [f32; 2]) -> Vec<[f32; 2]> {
    let mut p = joints.to_vec();
    let n = p.len();
    let root = p[0];
    let total: f32 = lengths.iter().sum();
    if dist(root, target) >= total {
        let a = dir(root, target);
        for k in 1..n {
            p[k] = [
                p[k - 1][0] + lengths[k - 1] * a.cos(),
                p[k - 1][1] + lengths[k - 1] * a.sin(),
            ];
        }
        return p;
    }
    for _ in 0..FABRIK_PASSES {
        p[n - 1] = target;
        for k in (0..n - 1).rev() {
            let a = dir(p[k + 1], p[k]);
            p[k] = [
                p[k + 1][0] + lengths[k] * a.cos(),
                p[k + 1][1] + lengths[k] * a.sin(),
            ];
        }
        p[0] = root;
        for k in 1..n {
            let a = dir(p[k - 1], p[k]);
            p[k] = [
                p[k - 1][0] + lengths[k - 1] * a.cos(),
                p[k - 1][1] + lengths[k - 1] * a.sin(),
            ];
        }
        if dist(p[n - 1], target) < 0.01 {
            break;
        }
    }
    p
}

pub fn level(
    doc: &Doc,
    sampled: &Sampled,
    angles: &mut HashMap<String, f32>,
    layer: impl Fn(&str) -> Affine + Copy,
) {
    for keep in &doc.levels {
        let Some(i) = doc.skeleton.index(keep) else {
            continue;
        };
        let after = doc.skeleton.pose(
            |b| {
                let mut xf = sampled.xf(b);
                if let Some(a) = angles.get(b) {
                    xf.angle = *a;
                }
                xf
            },
            layer,
        );
        let bone = &doc.skeleton.bones[i];
        let rest = dir(bone.head, bone.tail);
        let now = dir(after[i].apply(bone.head), after[i].apply(bone.tail));
        let own = sampled.xf(keep).angle;
        let base = angles.get(keep).copied().unwrap_or(own);
        angles.insert(keep.clone(), base + wrap(rest + own - now));
    }
}

pub fn spring_offsets(doc: &Doc, frame: f32) -> HashMap<String, f32> {
    let mut out = HashMap::new();
    if doc.springs.is_empty() {
        return out;
    }
    let mut plain = doc.clone();
    plain.springs.clear();
    let fps = doc.timeline.fps.max(1.0);
    let dt = 1.0 / fps;
    let end = frame.floor().max(0.0);
    let start = (end - SPRING_WINDOW as f32).max(0.0);
    let mut track: Vec<Vec<f32>> = vec![Vec::new(); doc.springs.len()];
    let mut f = start;
    while f <= end {
        if let Ok(o) = crate::solve::solve_posed(&plain, f, None, &mut crate::Worlds::default()) {
            for (s, t) in doc.springs.iter().zip(track.iter_mut()) {
                if let Some(b) = o.bones.iter().find(|b| b.bone == s.bone) {
                    let prev = t.last().copied();
                    let a = dir(b.head, b.tail);
                    t.push(prev.map_or(a, |p| p + wrap(a - p)));
                }
            }
        }
        f += 1.0;
    }
    for (s, t) in doc.springs.iter().zip(&track) {
        let Some(&first) = t.first() else {
            continue;
        };
        let (mut at, mut speed) = (first, 0.0f32);
        let steps = (dt * s.stiffness.sqrt().max(s.damping) / 0.5)
            .ceil()
            .max(4.0) as u32;
        let h = dt / steps as f32;
        for &goal in &t[1..] {
            for _ in 0..steps {
                speed += (s.stiffness * (goal - at) - s.damping * speed) * h;
                at += speed * h;
            }
        }
        if let Some(&last) = t.last().filter(|_| at.is_finite()) {
            out.insert(s.bone.clone(), wrap(at - last));
        }
    }
    out
}
