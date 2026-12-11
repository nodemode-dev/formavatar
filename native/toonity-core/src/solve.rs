use serde::{Deserialize, Serialize};

use crate::affine::Affine;
use crate::hierarchy::{Kind, Worlds, Xf};
use crate::{Doc, Pose, Refused, Rig, Timeline};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NodeTransform {
    pub node: String,
    pub matrix: Affine,
    pub opacity: f32,
    pub z: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct Output {
    pub transforms: Vec<NodeTransform>,
    pub offsets: Vec<crate::Offsets>,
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
        locals.push(
            n.rest
                .matrix()
                .about(pivot)
                .compose(anim.matrix().about(pivot)),
        );
        alphas.push(n.rest.opacity * anim.opacity);
        zs.push(n.rest.z + anim.z);
    }
    worlds.update(rig, &locals, &alphas);
    let mut out = Output::default();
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

pub fn solve_doc(doc: &Doc, frame: f32, worlds: &mut Worlds) -> Result<Output, Refused> {
    solve_at(&doc.rig, &doc.timeline, frame, None, worlds)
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
