use serde::{Deserialize, Serialize};

use crate::affine::Affine;
use crate::hierarchy::{Kind, Worlds, Xf};
use crate::restrain::{Collider, back_off, clamp, hits};
use crate::skin::{Mode, Skin, SkinBone};
use crate::{Doc, Pose, Refused, Rig, Timeline};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NodeTransform {
    pub node: String,
    pub matrix: Affine,
    pub opacity: f32,
    pub z: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BoneOut {
    pub bone: String,
    pub head: [f32; 2],
    pub tail: [f32; 2],
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct Output {
    pub transforms: Vec<NodeTransform>,
    pub offsets: Vec<crate::Offsets>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bones: Vec<BoneOut>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skins: Vec<Skin>,
    #[serde(skip)]
    pub worlds: Vec<Affine>,
}

impl Output {
    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(self)
            .map_err(|why| Refused::new("output_unreadable", why.to_string()))
    }

    #[must_use]
    pub fn nodes(&self) -> Vec<&str> {
        let mut out: Vec<&str> = self.transforms.iter().map(|t| t.node.as_str()).collect();
        for o in &self.offsets {
            if !out.contains(&o.node.as_str()) {
                out.push(o.node.as_str());
            }
        }
        out
    }
}

fn posed(rig: &Rig, pose: Option<(&Pose, f32)>) -> Vec<Option<Xf>> {
    let mut out = vec![None; rig.nodes.len()];
    let Some((pose, seconds)) = pose else {
        return out;
    };
    for track in &pose.tracks {
        let Some(i) = rig.index(&track.node) else {
            continue;
        };
        let xf = out[i].get_or_insert_with(Xf::default);
        track.channel.set(xf, track.sample(seconds));
    }
    out
}

fn local_of(rest: Xf, anim: Xf, pivot: [f32; 2]) -> Affine {
    rest.matrix()
        .about(pivot)
        .compose(anim.matrix().about(pivot))
}

fn limb_points(pivot: [f32; 2], tip: [f32; 2]) -> [[f32; 2]; 2] {
    [
        tip,
        [
            pivot[0] + (tip[0] - pivot[0]) * 0.6,
            pivot[1] + (tip[1] - pivot[1]) * 0.6,
        ],
    ]
}

fn collide_nodes(
    rig: &Rig,
    anims: &[(Xf, [f32; 2])],
    locals: &mut [Affine],
    alphas: &[f32],
    worlds: &mut Worlds,
) {
    for i in rig.order() {
        let n = &rig.nodes[i];
        let (Some(tip), Some(&(anim, pivot))) = (n.tip, anims.get(i)) else {
            continue;
        };
        if anim.angle == 0.0 {
            continue;
        }
        let pts = limb_points(pivot, tip);
        let live: Vec<(&Collider, usize)> = rig
            .colliders
            .iter()
            .filter_map(|c| {
                let at = rig.index(&c.node)?;
                let own = at == i || rig.ancestors(&c.node).contains(&i);
                let resting = pts.iter().any(|p| c.shape.holds(*p));
                (!own && !resting).then_some((c, at))
            })
            .collect();
        if live.is_empty() {
            continue;
        }
        let mut blocked = |angle: f32| {
            locals[i] = local_of(n.rest, Xf { angle, ..anim }, pivot);
            worlds.update(rig, locals, alphas);
            let moved: Vec<[f32; 2]> = pts.iter().map(|p| worlds.world[i].apply(*p)).collect();
            let posed: Vec<(&Collider, Affine)> =
                live.iter().map(|(c, at)| (*c, worlds.world[*at])).collect();
            hits(&posed, &moved)
        };
        let got = back_off(anim.angle, &mut blocked);
        blocked(got);
    }
}

pub fn solve_at(
    rig: &Rig,
    timeline: &Timeline,
    frame: f32,
    pose: Option<(&Pose, f32)>,
    worlds: &mut Worlds,
) -> Result<Output, Refused> {
    if !frame.is_finite() {
        return Err(Refused::new("not_a_number", "the frame must be a number"));
    }
    let extra = posed(rig, pose);
    let mut locals = Vec::with_capacity(rig.nodes.len());
    let mut alphas = Vec::with_capacity(rig.nodes.len());
    let mut zs = Vec::with_capacity(rig.nodes.len());
    let mut hidden: Vec<&str> = Vec::new();
    let mut anims: Vec<(Xf, [f32; 2])> = Vec::with_capacity(rig.nodes.len());
    for (i, n) in rig.nodes.iter().enumerate() {
        let mut anim = timeline.xf(&n.node, frame);
        if let Some(over) = extra.get(i).copied().flatten() {
            anim = over;
        }
        let drawing = if n.kind == Kind::Switch {
            let shown = timeline
                .exposure(&n.node, frame)
                .or(n.drawing.as_deref())
                .or_else(|| n.drawings.first().map(String::as_str));
            for d in &n.drawings {
                if Some(d.as_str()) != shown {
                    hidden.push(d.as_str());
                }
            }
            shown
        } else {
            None
        };
        let pivot = rig.pivot_for(i, drawing);
        anim.angle = clamp(anim.angle, n.limit);
        locals.push(local_of(n.rest, anim, pivot));
        anims.push((anim, pivot));
        alphas.push(n.rest.opacity * anim.opacity);
        zs.push(n.rest.z + anim.z);
    }
    worlds.update(rig, &locals, &alphas);
    if !rig.colliders.is_empty() {
        collide_nodes(rig, &anims, &mut locals, &alphas, worlds);
    }
    let mut out = Output {
        worlds: worlds.world.clone(),
        ..Output::default()
    };
    for (i, n) in rig.nodes.iter().enumerate() {
        if !n.kind.in_character() {
            continue;
        }
        let gone = hidden.contains(&n.node.as_str());
        out.transforms.push(NodeTransform {
            node: n.node.clone(),
            matrix: worlds.world.get(i).copied().unwrap_or(Affine::IDENTITY),
            opacity: if gone {
                0.0
            } else {
                worlds.opacity.get(i).copied().unwrap_or(1.0)
            },
            z: zs.get(i).copied().unwrap_or(0.0),
        });
    }
    for d in hidden {
        if rig.index(d).is_none() && !out.transforms.iter().any(|t| t.node == d) {
            out.transforms.push(NodeTransform {
                node: d.to_string(),
                matrix: Affine::IDENTITY,
                opacity: 0.0,
                z: 0.0,
            });
        }
    }
    if let Some((pose, _)) = pose {
        out.offsets.clone_from(&pose.offsets);
    }
    Ok(out)
}

fn angle_of(m: Affine) -> f32 {
    m.parts().angle
}

fn correction(
    doc: &Doc,
    bones: &[Affine],
    layer: &dyn Fn(&str) -> Affine,
    i: usize,
) -> Option<Affine> {
    let node = &doc.rig.nodes.get(i)?.node;
    let b = doc.bindings.iter().find(|b| &b.node == node)?;
    let bone_at = |k: usize| {
        let j = doc.skeleton.index(b.bones.get(k)?)?;
        Some((&doc.skeleton.bones[j], bones[j]))
    };
    let (bone, d) = bone_at(0)?;
    let base = layer(&bone.layer);
    match b.mode {
        Mode::Layer => Some(d.compose(base.inverse()?)),
        Mode::Follow => {
            let p = bone.point_at(b.at);
            let now = d.apply(p);
            let was = base.apply(p);
            Some(Affine::translate(now[0] - was[0], now[1] - was[1]))
        }
        Mode::Patch => {
            let (other, e) = bone_at(1)?;
            let joint = if other.up.as_deref() == Some(bone.bone.as_str()) {
                other.head
            } else {
                bone.tail
            };
            let inv = base.inverse()?;
            let ta = angle_of(d.compose(inv));
            let tb = ta
                + (angle_of(e.compose(inv)) - ta + std::f32::consts::PI)
                    .rem_euclid(std::f32::consts::TAU)
                - std::f32::consts::PI;
            let now = d.apply(joint);
            let was = base.apply(joint);
            Some(
                Affine::translate(now[0], now[1])
                    .compose(Affine::rotate((ta + tb) / 2.0))
                    .compose(Affine::translate(-was[0], -was[1])),
            )
        }
        _ => None,
    }
}

fn held_angles(
    doc: &Doc,
    frame: f32,
    base: &[Affine],
    layer: impl Fn(&str) -> Affine + Copy,
) -> std::collections::HashMap<String, f32> {
    let mut held = std::collections::HashMap::new();
    if doc.rig.colliders.is_empty() {
        return held;
    }
    let posed: Vec<(&Collider, Affine)> = doc
        .rig
        .colliders
        .iter()
        .filter_map(|c| Some((c, *base.get(doc.rig.index(&c.node)?)?)))
        .collect();
    for i in doc.skeleton.order() {
        let b = &doc.skeleton.bones[i];
        let want = clamp(doc.timeline.xf(&b.bone, frame).angle, b.limit);
        if want == 0.0 || b.pin {
            continue;
        }
        let pts = limb_points(b.head, b.tail);
        let live: Vec<(&Collider, Affine)> = posed
            .iter()
            .filter(|(c, _)| c.node != b.layer && !pts.iter().any(|p| c.shape.holds(*p)))
            .copied()
            .collect();
        if live.is_empty() {
            continue;
        }
        let got = back_off(want, |angle| {
            let mut trial = held.clone();
            trial.insert(b.bone.clone(), angle);
            let ds = doc.skeleton.pose(
                |x| {
                    let mut xf = doc.timeline.xf(x, frame);
                    if let Some(a) = trial.get(x) {
                        xf.angle = *a;
                    }
                    xf
                },
                layer,
            );
            let moved: Vec<[f32; 2]> = pts.iter().map(|p| ds[i].apply(*p)).collect();
            hits(&live, &moved)
        });
        held.insert(b.bone.clone(), got);
    }
    held
}

pub fn rigged(doc: &Doc, frame: f32, out: &mut Output) {
    if doc.skeleton.is_empty() {
        return;
    }
    let base = out.worlds.clone();
    let layer = |node: &str| {
        doc.rig
            .index(node)
            .and_then(|i| base.get(i).copied())
            .unwrap_or(Affine::IDENTITY)
    };
    let held = held_angles(doc, frame, &base, layer);
    let bones = doc.skeleton.pose(
        |b| {
            let mut xf = doc.timeline.xf(b, frame);
            if let Some(a) = held.get(b) {
                xf.angle = *a;
            }
            xf
        },
        layer,
    );
    for (b, d) in doc.skeleton.bones.iter().zip(&bones) {
        out.bones.push(BoneOut {
            bone: b.bone.clone(),
            head: d.apply(b.head),
            tail: d.apply(b.tail),
        });
    }
    let mut fixes: Vec<Option<Affine>> = vec![None; doc.rig.nodes.len()];
    for i in doc.rig.order() {
        let own = correction(doc, &bones, &layer, i);
        let inherited = doc.rig.nodes[i]
            .parent
            .as_deref()
            .and_then(|p| doc.rig.index(p))
            .and_then(|p| fixes[p]);
        fixes[i] = own.or(inherited);
    }
    for (i, fix) in fixes.iter().enumerate() {
        let Some(c) = fix else { continue };
        if let Some(w) = out.worlds.get_mut(i) {
            *w = c.compose(*w);
        }
        let node = &doc.rig.nodes[i].node;
        if let Some(t) = out.transforms.iter_mut().find(|t| &t.node == node) {
            t.matrix = c.compose(t.matrix);
        }
    }
    for b in doc.bindings.iter().filter(|b| b.mode.moves_mesh()) {
        let picked: Vec<usize> = b
            .bones
            .iter()
            .filter_map(|x| doc.skeleton.index(x))
            .collect();
        let skin_bones = picked
            .iter()
            .map(|&j| {
                let bone = &doc.skeleton.bones[j];
                SkinBone {
                    head: bone.head,
                    tail: bone.tail,
                    matrix: bones[j],
                    strength: bone.strength,
                    region: bone.region,
                    up: doc
                        .skeleton
                        .up_index(j)
                        .and_then(|u| picked.iter().position(|&k| k == u)),
                }
            })
            .collect();
        let fallback = doc
            .rig
            .index(&b.node)
            .and_then(|i| out.worlds.get(i).copied())
            .unwrap_or(Affine::IDENTITY);
        out.skins.push(Skin {
            node: b.node.clone(),
            mode: b.mode,
            bones: skin_bones,
            points: b.points.clone(),
            smooth: b.smooth,
            fallback,
        });
        if !out.transforms.iter().any(|t| t.node == b.node) {
            out.transforms.push(NodeTransform {
                node: b.node.clone(),
                matrix: fallback,
                opacity: 1.0,
                z: 0.0,
            });
        }
    }
}

pub fn solve_posed(
    doc: &Doc,
    frame: f32,
    pose: Option<(&Pose, f32)>,
    worlds: &mut Worlds,
) -> Result<Output, Refused> {
    let mut out = solve_at(&doc.rig, &doc.timeline, frame, pose, worlds)?;
    rigged(doc, frame, &mut out);
    Ok(out)
}

pub fn solve_doc(doc: &Doc, frame: f32, worlds: &mut Worlds) -> Result<Output, Refused> {
    solve_posed(doc, frame, None, worlds)
}

pub fn solve(rig: &Rig, pose: &Pose, time: f32) -> Result<Output, Refused> {
    if !time.is_finite() {
        return Err(Refused::new("not_a_number", "the time must be a number"));
    }
    let mut rig = rig.clone();
    for t in &pose.tracks {
        if rig.index(&t.node).is_none() {
            rig.set_pivot(&t.node, [0.0, 0.0])?;
        }
    }
    for o in &pose.offsets {
        if rig.index(&o.node).is_none() {
            rig.set_pivot(&o.node, [0.0, 0.0])?;
        }
    }
    let mut worlds = Worlds::default();
    let mut out = solve_at(
        &rig,
        &Timeline::default(),
        0.0,
        Some((pose, time)),
        &mut worlds,
    )?;
    let named: Vec<&str> = pose.tracks.iter().map(|t| t.node.as_str()).collect();
    out.transforms
        .retain(|t| named.contains(&t.node.as_str()) || !t.matrix.is_identity(0.0));
    Ok(out)
}
