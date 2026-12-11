use catchlight_core::formats::clm::ClmTransform;
use catchlight_core::{Model, NodeId, Puppet, ScratchTransform};
use glam::{Vec2, Vec3};
use toonity_core::{NodeTransform, Output};

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Applied {
    pub nodes: Vec<String>,
    pub missing: Vec<String>,
}

fn turn(v: Vec2, angle: f32) -> Vec2 {
    let (s, c) = angle.sin_cos();
    Vec2::new(c * v.x - s * v.y, s * v.x + c * v.y)
}

#[must_use]
pub fn scratch_for(rest: &ClmTransform, t: &NodeTransform) -> ScratchTransform {
    let t0 = Vec2::new(rest.translation[0], rest.translation[1]);
    let r0 = rest.rotation[2];
    let s0 = Vec2::new(rest.scale[0], rest.scale[1]);
    let p = Vec2::from(t.pivot);
    let k = Vec2::from(t.scale);
    let pivot = t0 + turn(s0 * p, r0);
    let scaled = t0 + turn(s0 * (p - k * p), r0);
    let moved = pivot + turn(scaled - pivot, t.angle) + Vec2::from(t.translate);
    ScratchTransform {
        translation: Some(Vec3::new(moved.x, moved.y, rest.translation[2])),
        rotation: Some(Vec3::new(rest.rotation[0], rest.rotation[1], r0 + t.angle)),
        scale: Some(s0 * k),
        z_order: None,
        opacity: None,
    }
}

pub fn apply(model: &Model, puppet: &mut Puppet, out: &Output) -> Applied {
    let mut done = Applied::default();
    for t in &out.transforms {
        let found = NodeId::new(&t.node).ok().and_then(|id| {
            let rest = model.node(&id)?.properties.transform;
            Some((puppet.node_idx(&id)?, rest))
        });
        match found {
            Some((idx, rest)) if puppet.set_scratch_transform(idx, scratch_for(&rest, t)) => {
                done.nodes.push(t.node.clone());
            }
            _ => done.missing.push(t.node.clone()),
        }
    }
    for o in &out.offsets {
        let idx = NodeId::new(&o.node)
            .ok()
            .and_then(|id| puppet.node_idx(&id));
        let offsets: Vec<Vec2> = o.offsets.iter().map(|v| Vec2::from(*v)).collect();
        match idx {
            Some(idx) if puppet.set_scratch_deform(idx, &offsets) => {
                if !done.nodes.contains(&o.node) {
                    done.nodes.push(o.node.clone());
                }
            }
            _ => {
                if !done.missing.contains(&o.node) {
                    done.missing.push(o.node.clone());
                }
            }
        }
    }
    if !out.offsets.is_empty() {
        puppet.combine_deforms();
    }
    done
}

#[must_use]
pub fn local_point(
    model: &Model,
    puppet: &Puppet,
    node: &str,
    world: [f32; 2],
) -> Option<[f32; 2]> {
    let id = NodeId::new(node).ok()?;
    let idx = puppet.node_idx(&id)?;
    let mut posed = puppet.clone();
    posed.tick(model, 0.0);
    let m = posed.transforms().get(idx);
    if m.determinant().abs() < f32::EPSILON {
        return None;
    }
    let p = m
        .inverse()
        .transform_point3(Vec3::new(world[0], world[1], 0.0));
    p.is_finite().then_some([p.x, p.y])
}

pub fn clear(puppet: &mut Puppet, nodes: &[String]) {
    let mut deformed = false;
    for node in nodes {
        let Some(idx) = NodeId::new(node).ok().and_then(|id| puppet.node_idx(&id)) else {
            continue;
        };
        puppet.clear_scratch_transform(idx);
        deformed |= puppet.clear_scratch_deform(idx);
    }
    if deformed {
        puppet.combine_deforms();
    }
}
