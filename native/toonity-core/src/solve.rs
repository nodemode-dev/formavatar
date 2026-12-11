use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::actions::Sampled;
use crate::affine::Affine;
use crate::hierarchy::{Kind, Worlds, Xf};
use crate::restrain::{Collider, back_off, clamp};
use crate::skin::{Mode, Skin, SkinBone};
use crate::{Doc, Pose, Refused, Rig, Timeline};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NodeTransform {
    pub node: String,
    pub matrix: Affine,
    pub opacity: f32,
    pub z: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub z_like: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BoneOut {
    pub bone: String,
    pub head: [f32; 2],
    pub tail: [f32; 2],
    pub live: bool,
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
    #[serde(skip)]
    pub fields: Vec<crate::shapes::Field>,
    #[serde(skip)]
    pub curves: Vec<crate::deformers::Curve>,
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

const ALONG: [f32; 5] = [0.35, 0.5, 0.65, 0.8, 1.0];

fn limb_points(pivot: [f32; 2], tip: [f32; 2], half_width: f32) -> Vec<[f32; 2]> {
    let d = [tip[0] - pivot[0], tip[1] - pivot[1]];
    let len = d[0].hypot(d[1]).max(1e-6);
    let n = [-d[1] / len * half_width, d[0] / len * half_width];
    let mut out = Vec::with_capacity(ALONG.len() * 3);
    for t in ALONG {
        let c = [pivot[0] + d[0] * t, pivot[1] + d[1] * t];
        out.extend([c, [c[0] + n[0], c[1] + n[1]], [c[0] - n[0], c[1] - n[1]]]);
    }
    out
}

fn free_points<'a>(c: &Collider, pts: &'a [[f32; 2]]) -> Vec<&'a [f32; 2]> {
    pts.iter().filter(|p| !c.shape.holds(**p)).collect()
}

fn touches(posed: &[(&Collider, Affine, Vec<&[f32; 2]>)], limb: Affine) -> bool {
    posed
        .iter()
        .any(|(c, m, pts)| pts.iter().any(|p| c.holds(*m, limb.apply(**p))))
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
        let len = (tip[0] - pivot[0]).hypot(tip[1] - pivot[1]);
        let pts = limb_points(pivot, tip, len * 0.2);
        let live: Vec<(&Collider, usize, Vec<&[f32; 2]>)> = rig
            .colliders
            .iter()
            .filter_map(|c| {
                let at = rig.index(&c.node)?;
                let own = at == i || rig.ancestors(&c.node).contains(&i);
                let free = free_points(c, &pts);
                (!own && !free.is_empty()).then_some((c, at, free))
            })
            .collect();
        if live.is_empty() {
            continue;
        }
        let mut blocked = |angle: f32| {
            locals[i] = local_of(n.rest, Xf { angle, ..anim }, pivot);
            worlds.update(rig, locals, alphas);
            let posed: Vec<(&Collider, Affine, Vec<&[f32; 2]>)> = live
                .iter()
                .map(|(c, at, free)| (*c, worlds.world[*at], free.clone()))
                .collect();
            touches(&posed, worlds.world[i])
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
    solve_sampled(rig, &Sampled::from_timeline(timeline, frame), pose, worlds)
}

fn solve_sampled(
    rig: &Rig,
    sampled: &Sampled,
    pose: Option<(&Pose, f32)>,
    worlds: &mut Worlds,
) -> Result<Output, Refused> {
    let extra = posed(rig, pose);
    let mut locals = Vec::with_capacity(rig.nodes.len());
    let mut alphas = Vec::with_capacity(rig.nodes.len());
    let mut zs = Vec::with_capacity(rig.nodes.len());
    let mut hidden: Vec<&str> = Vec::new();
    let mut fronts: Vec<(&str, usize)> = Vec::new();
    let mut anims: Vec<(Xf, [f32; 2])> = Vec::with_capacity(rig.nodes.len());
    for (i, n) in rig.nodes.iter().enumerate() {
        let mut anim = sampled.xf(&n.node);
        if let Some(over) = extra.get(i).copied().flatten() {
            anim = over;
        }
        let drawing = if n.kind == Kind::Switch {
            let shown = sampled
                .exposure(&n.node)
                .or(n.drawing.as_deref())
                .or_else(|| n.drawings.first().map(String::as_str));
            for d in &n.drawings {
                if Some(d.as_str()) != shown {
                    hidden.push(d.as_str());
                }
            }
            if let Some(s) = shown.filter(|s| *s != n.node) {
                fronts.push((s, i));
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
            z_like: None,
        });
    }
    for d in hidden {
        if rig.index(d).is_none() && !out.transforms.iter().any(|t| t.node == d) {
            out.transforms.push(NodeTransform {
                node: d.to_string(),
                matrix: Affine::IDENTITY,
                opacity: 0.0,
                z: 0.0,
                z_like: None,
            });
        }
    }
    for (d, sw) in fronts {
        let switch = &rig.nodes[sw];
        let z = zs.get(sw).copied().unwrap_or(0.0);
        match out.transforms.iter_mut().find(|t| t.node == d) {
            Some(t) => {
                t.z = z;
                t.z_like = Some(switch.node.clone());
            }
            None => out.transforms.push(NodeTransform {
                node: d.to_string(),
                matrix: worlds.world.get(sw).copied().unwrap_or(Affine::IDENTITY),
                opacity: worlds.opacity.get(sw).copied().unwrap_or(1.0),
                z,
                z_like: Some(switch.node.clone()),
            }),
        }
    }
    out.offsets.clone_from(&sampled.offsets);
    if let Some((pose, _)) = pose {
        for o in &pose.offsets {
            out.offsets.retain(|x| x.node != o.node);
            out.offsets.push(o.clone());
        }
    }
    Ok(out)
}

fn angle_of(m: Affine) -> f32 {
    m.parts().angle
}

fn correction(
    doc: &Doc,
    live: &[&crate::Binding],
    bones: &[Affine],
    layer: &dyn Fn(&str) -> Affine,
    i: usize,
) -> Option<Affine> {
    let node = &doc.rig.nodes.get(i)?.node;
    let b = *live.iter().find(|b| &b.node == node)?;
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
    sampled: &Sampled,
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
        let want = clamp(sampled.xf(&b.bone).angle, b.limit);
        if want == 0.0 || b.pin || !crate::vitruvian::live(doc, sampled, b.vset.as_ref()) {
            continue;
        }
        let pts = limb_points(b.head, b.tail, b.strength * 0.8);
        let live: Vec<(&Collider, Affine, Vec<&[f32; 2]>)> = posed
            .iter()
            .filter(|(c, _)| c.node != b.layer)
            .map(|(c, m)| (*c, *m, free_points(c, &pts)))
            .filter(|(_, _, free)| !free.is_empty())
            .collect();
        if live.is_empty() {
            continue;
        }
        let got = back_off(want, |angle| {
            let mut trial = held.clone();
            trial.insert(b.bone.clone(), angle);
            let ds = doc.skeleton.pose(
                |x| {
                    let mut xf = sampled.xf(x);
                    if let Some(a) = trial.get(x) {
                        xf.angle = *a;
                    }
                    xf
                },
                layer,
            );
            touches(&live, ds[i])
        });
        held.insert(b.bone.clone(), got);
    }
    held
}

pub fn rigged(doc: &Doc, sampled: &Sampled, out: &mut Output, springs: &HashMap<String, f32>) {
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
    let mut angles: HashMap<String, f32> = springs
        .iter()
        .map(|(b, off)| (b.clone(), sampled.xf(b).angle + off))
        .collect();
    let mut scales: HashMap<String, f32> = HashMap::new();
    crate::ik::solve(doc, sampled, &mut angles, &mut scales, layer);
    crate::ik::level(doc, sampled, &mut angles, layer);
    let held = held_angles(doc, sampled, &base, layer);
    let bones = doc.skeleton.pose(
        |b| {
            let mut xf = sampled.xf(b);
            if let Some(a) = angles.get(b) {
                xf.angle = *a;
            }
            if let Some(s) = scales.get(b) {
                xf.sx *= *s;
            }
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
            live: crate::vitruvian::live(doc, sampled, b.vset.as_ref()),
        });
    }
    let live: Vec<&crate::Binding> = doc
        .bindings
        .iter()
        .filter(|b| crate::vitruvian::live(doc, sampled, b.vset.as_ref()))
        .collect();
    let mut fixes: Vec<Option<Affine>> = vec![None; doc.rig.nodes.len()];
    for i in doc.rig.order() {
        let own = correction(doc, &live, &bones, &layer, i);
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
    for b in live.iter().filter(|b| b.mode.moves_mesh()) {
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
            painted: b.weights.clone(),
            view: Affine::IDENTITY,
        });
        if !out.transforms.iter().any(|t| t.node == b.node) {
            out.transforms.push(NodeTransform {
                node: b.node.clone(),
                matrix: fallback,
                opacity: 1.0,
                z: 0.0,
                z_like: None,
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
    if !frame.is_finite() {
        return Err(Refused::new("not_a_number", "the frame must be a number"));
    }
    let mut sampled = crate::actions::sample(doc, frame);
    crate::vitruvian::choose(doc, &mut sampled);
    let mut out = solve_sampled(&doc.rig, &sampled, pose, worlds)?;
    let springs = crate::ik::spring_offsets(doc, frame);
    rigged(doc, &sampled, &mut out, &springs);
    shaped(doc, &sampled, &mut out);
    if !worlds.camera_off {
        filmed(doc, &sampled, &mut out);
    }
    Ok(out)
}

#[must_use]
pub fn camera_view(cam: Xf, depth: f32, centre: [f32; 2]) -> Affine {
    let near = 1.0 / (1.0 + depth.clamp(-5.0, 50.0) * 0.1);
    let zoom = 1.0 + (cam.sx.max(0.05) - 1.0) * near;
    Affine::translate(centre[0], centre[1])
        .compose(Affine::scale(zoom, zoom))
        .compose(Affine::rotate(-cam.angle))
        .compose(Affine::translate(
            -centre[0] - cam.x * near,
            -centre[1] - cam.y * near,
        ))
}

#[must_use]
pub fn camera_centre(rig: &crate::Rig) -> [f32; 2] {
    let (lo, hi) = rig.nodes.iter().fold(
        ([f32::INFINITY; 2], [f32::NEG_INFINITY; 2]),
        |(lo, hi), n| {
            (
                [lo[0].min(n.pivot[0]), lo[1].min(n.pivot[1])],
                [hi[0].max(n.pivot[0]), hi[1].max(n.pivot[1])],
            )
        },
    );
    if lo[0].is_finite() && hi[0].is_finite() {
        [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5]
    } else {
        [0.0, 0.0]
    }
}

fn filmed(doc: &Doc, sampled: &Sampled, out: &mut Output) {
    let Some(cam) = sampled.camera() else {
        return;
    };
    let rig = &doc.rig;
    let top = |node: &str| {
        let mut i = rig.index(node)?;
        while let Some(p) = rig.parent_index(i) {
            i = p;
        }
        rig.nodes.get(i).map(|n| n.rest.z)
    };
    let centre = camera_centre(rig);
    for t in &mut out.transforms {
        let view = camera_view(cam, -top(&t.node).unwrap_or(0.0), centre);
        t.matrix = view.compose(t.matrix);
    }
    for s in &mut out.skins {
        s.view = camera_view(cam, -top(&s.node).unwrap_or(0.0), centre);
    }
}

fn shaped(doc: &Doc, sampled: &Sampled, out: &mut Output) {
    if doc.shapes.is_empty() && doc.deformers.is_empty() {
        return;
    }
    out.fields = crate::shapes::fields(doc, sampled);
    out.curves = crate::deformers::curves(doc, sampled);
    let nodes: Vec<&String> = doc
        .shapes
        .iter()
        .map(|l| &l.node)
        .chain(doc.deformers.iter().map(|d| &d.node))
        .collect();
    for node in nodes {
        if out.skins.iter().any(|s| s.node == *node) {
            continue;
        }
        let fallback = doc
            .rig
            .index(node)
            .and_then(|i| out.worlds.get(i).copied())
            .unwrap_or(Affine::IDENTITY);
        out.skins.push(Skin {
            node: node.clone(),
            mode: Mode::Points,
            bones: Vec::new(),
            points: Vec::new(),
            smooth: false,
            fallback,
            painted: Vec::new(),
            view: Affine::IDENTITY,
        });
        if !out.transforms.iter().any(|t| t.node == *node) {
            out.transforms.push(NodeTransform {
                node: node.clone(),
                matrix: fallback,
                opacity: 1.0,
                z: 0.0,
                z_like: None,
            });
        }
    }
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
