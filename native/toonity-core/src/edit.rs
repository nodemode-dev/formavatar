use crate::affine::Affine;
use crate::hierarchy::{Worlds, Xf};
use crate::pose::Channel;
use crate::solve::solve_doc;
use crate::timeline::Interp;
use crate::{Doc, Refused};

fn index(doc: &Doc, node: &str) -> Result<usize, Refused> {
    doc.rig
        .index(node)
        .ok_or_else(|| Refused::new("no_node", format!("the rig has no {node}")))
}

pub fn parent_world(doc: &Doc, node: &str, frame: f32) -> Result<Affine, Refused> {
    let i = index(doc, node)?;
    let Some(parent) = doc.rig.nodes[i].parent.as_deref() else {
        return Ok(Affine::IDENTITY);
    };
    let p = index(doc, parent)?;
    let mut worlds = Worlds::default();
    solve_doc(doc, frame, &mut worlds)?;
    Ok(worlds.world.get(p).copied().unwrap_or(Affine::IDENTITY))
}

pub fn world_of(doc: &Doc, node: &str, frame: f32) -> Result<Affine, Refused> {
    let i = index(doc, node)?;
    let mut worlds = Worlds::default();
    solve_doc(doc, frame, &mut worlds)?;
    Ok(worlds.world.get(i).copied().unwrap_or(Affine::IDENTITY))
}

pub fn to_parent_space(
    doc: &Doc,
    node: &str,
    frame: f32,
    world: [f32; 2],
) -> Result<[f32; 2], Refused> {
    parent_world(doc, node, frame)?
        .inverse()
        .map(|m| m.apply(world))
        .ok_or_else(|| Refused::new("no_frame", format!("{node}'s parent is scaled to nothing")))
}

pub fn move_by_world(
    doc: &Doc,
    node: &str,
    frame: f32,
    xf: Xf,
    delta: [f32; 2],
) -> Result<Xf, Refused> {
    let m = parent_world(doc, node, frame)?;
    let inv = Affine([m.0[0], m.0[1], m.0[2], m.0[3], 0.0, 0.0])
        .inverse()
        .ok_or_else(|| Refused::new("no_frame", format!("{node}'s parent is scaled to nothing")))?;
    let d = inv.apply(delta);
    Ok(Xf {
        x: xf.x + d[0],
        y: xf.y + d[1],
        ..xf
    })
}

#[must_use]
pub fn turn_about(xf: Xf, pivot: [f32; 2], about: [f32; 2], angle: f32) -> Xf {
    let (s, c) = angle.sin_cos();
    let q = [about[0] - pivot[0], about[1] - pivot[1]];
    let rq = [c * q[0] - s * q[1], s * q[0] + c * q[1]];
    let moved = [c * xf.x - s * xf.y, s * xf.x + c * xf.y];
    Xf {
        x: moved[0] + q[0] - rq[0],
        y: moved[1] + q[1] - rq[1],
        angle: xf.angle + angle,
        ..xf
    }
}

pub fn key_xf(
    doc: &mut Doc,
    node: &str,
    frame: u32,
    xf: Xf,
    only: Option<&[Channel]>,
    interp: Interp,
) -> Result<usize, Refused> {
    xf.check()?;
    index(doc, node)?;
    let mut keyed = 0;
    for channel in Channel::ALL {
        if only.is_some_and(|o| !o.contains(&channel)) {
            continue;
        }
        let has_lane = doc
            .timeline
            .lanes
            .iter()
            .any(|l| l.node == node && l.channel == channel);
        let value = channel.get(&xf);
        if has_lane || (value - channel.rest()).abs() > 1e-6 || only.is_some() {
            doc.timeline.set_key(node, channel, frame, value, interp)?;
            keyed += 1;
        }
    }
    Ok(keyed)
}
