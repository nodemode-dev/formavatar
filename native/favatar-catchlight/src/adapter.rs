use std::collections::HashMap;

use catchlight_core::model::ModelNodeKind;
use catchlight_core::{Model, NodeId, NodeIdx, Puppet, ScratchTransform, Transform};
use glam::{Mat4, Vec2, Vec3, Vec4};
use toonity_core::deformers::Curve;
use toonity_core::{Affine, Field, NodeTransform, Output, Skin};

const SHEAR_EPS: f32 = 1e-4;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Applied {
    pub nodes: Vec<String>,
    pub missing: Vec<String>,
}

#[must_use]
pub fn mat4(m: Affine) -> Mat4 {
    let [a, b, c, d, e, f] = m.0;
    Mat4::from_cols(
        Vec4::new(a, b, 0.0, 0.0),
        Vec4::new(c, d, 0.0, 0.0),
        Vec4::new(0.0, 0.0, 1.0, 0.0),
        Vec4::new(e, f, 0.0, 1.0),
    )
}

fn depth(model: &Model, id: &NodeId) -> usize {
    let mut n = 0;
    let mut at = model.node(id).and_then(|m| m.parent().cloned());
    while let Some(p) = at {
        n += 1;
        if n > 4096 {
            break;
        }
        at = model.node(&p).and_then(|m| m.parent().cloned());
    }
    n
}

fn carries_opacity(model: &Model, id: &NodeId) -> Option<f32> {
    match &model.node(id)?.kind {
        ModelNodeKind::Part(p) => Some(p.opacity),
        ModelNodeKind::Composite(c) => Some(c.opacity),
        _ => None,
    }
}

struct Frames<'a> {
    model: &'a Model,
    base: &'a Puppet,
    puppet: &'a Puppet,
    actual: HashMap<NodeIdx, Mat4>,
}

impl Frames<'_> {
    fn baseline(&self, idx: NodeIdx) -> Mat4 {
        self.base.transforms().get(idx)
    }

    fn parent_actual(&self, id: &NodeId) -> Mat4 {
        let Some(parent) = self.model.node(id).and_then(|m| m.parent().cloned()) else {
            return Mat4::IDENTITY;
        };
        let Some(pidx) = self.puppet.node_idx(&parent) else {
            return Mat4::IDENTITY;
        };
        let mut at = Some(parent);
        while let Some(a) = at {
            if let Some(aidx) = self.puppet.node_idx(&a)
                && let Some(moved) = self.actual.get(&aidx)
            {
                return *moved * self.baseline(aidx).inverse() * self.baseline(pidx);
            }
            at = self.model.node(&a).and_then(|m| m.parent().cloned());
        }
        self.baseline(pidx)
    }

    fn has_moved_ancestor(&self, id: &NodeId) -> bool {
        let mut at = self.model.node(id).and_then(|m| m.parent().cloned());
        while let Some(a) = at {
            if self
                .puppet
                .node_idx(&a)
                .is_some_and(|i| self.actual.contains_key(&i))
            {
                return true;
            }
            at = self.model.node(&a).and_then(|m| m.parent().cloned());
        }
        false
    }
}

fn shear_offsets(model: &Model, id: &NodeId, shear: f32, sx: f32) -> Option<Vec<Vec2>> {
    if shear.abs() < SHEAR_EPS || sx.abs() < 1e-9 {
        return None;
    }
    let mesh = model.node(id)?.mesh()?;
    let k = shear / sx;
    Some(
        mesh.verts
            .as_chunks::<2>()
            .0
            .iter()
            .map(|v| Vec2::new(k * v[1], 0.0))
            .collect(),
    )
}

fn place(
    frames: &mut Frames<'_>,
    id: &NodeId,
    idx: NodeIdx,
    t: &NodeTransform,
) -> (ScratchTransform, Option<Vec<Vec2>>) {
    let model = frames.model;
    let rest = model.node(id).map(|m| m.properties.transform);
    let rest_z = model.node(id).map_or(0.0, |m| m.properties.z_order);
    let rx = rest.map_or(0.0, |r| r.rotation[0]);
    let ry = rest.map_or(0.0, |r| r.rotation[1]);
    let desired = mat4(t.matrix) * frames.baseline(idx);
    let parent = frames.parent_actual(id);
    let local = parent.inverse() * desired;
    let parts = Affine([
        local.x_axis.x,
        local.x_axis.y,
        local.y_axis.x,
        local.y_axis.y,
        local.w_axis.x,
        local.w_axis.y,
    ])
    .parts();
    let scratch = ScratchTransform {
        translation: Some(Vec3::new(parts.x, parts.y, local.w_axis.z)),
        rotation: Some(Vec3::new(rx, ry, parts.angle)),
        scale: Some(Vec2::new(parts.sx, parts.sy)),
        z_order: match t.z_like.as_deref().and_then(|n| NodeId::new(n).ok()) {
            Some(like) => {
                Some(model.node(&like).map_or(rest_z, |m| m.properties.z_order) + t.z + 1e-3)
            }
            None => (t.z != 0.0).then_some(rest_z + t.z),
        },
        opacity: carries_opacity(model, id).map(|o| o * t.opacity.clamp(0.0, 1.0)),
    };
    let placed = Transform {
        translation: Vec3::new(parts.x, parts.y, local.w_axis.z),
        rotation: Vec3::new(rx, ry, parts.angle),
        scale: Vec2::new(parts.sx, parts.sy),
    }
    .to_matrix();
    frames.actual.insert(idx, parent * placed);
    (scratch, shear_offsets(model, id, parts.shear, parts.sx))
}

fn fade(
    model: &Model,
    puppet: &mut Puppet,
    id: &NodeId,
    alpha: f32,
    named: &[String],
    done: &mut Applied,
) {
    let Some(node) = model.node(id) else {
        return;
    };
    for child in node.children() {
        if named.iter().any(|n| n == child.as_str()) {
            continue;
        }
        if let (Some(o), Some(idx)) = (carries_opacity(model, child), puppet.node_idx(child)) {
            let scratch = ScratchTransform {
                opacity: Some(o * alpha),
                ..ScratchTransform::default()
            };
            if puppet.set_scratch_transform(idx, scratch) {
                done.nodes.push(child.as_str().to_string());
            }
        }
        fade(model, puppet, child, alpha, named, done);
    }
}

fn skin_offsets(
    model: &Model,
    base: &Puppet,
    actual: &HashMap<NodeIdx, Mat4>,
    puppet: &Puppet,
    skin: &Skin,
    field: Option<&Field>,
    curve: Option<&Curve>,
) -> Option<(NodeIdx, Vec<Vec2>, String)> {
    let id = NodeId::new(&skin.node).ok()?;
    let idx = puppet.node_idx(&id)?;
    let mesh = model.node(&id)?.mesh()?;
    let rest = base.transforms().get(idx);
    let placed = actual.get(&idx).copied().unwrap_or(rest);
    if placed.determinant().abs() < f32::EPSILON {
        return None;
    }
    let back = placed.inverse();
    let verts = mesh.verts.as_chunks::<2>().0;
    let world: Vec<Vec3> = verts
        .iter()
        .map(|v| rest.transform_point3(Vec3::new(v[0], v[1], 0.0)))
        .collect();
    let mut at: Vec<[f32; 2]> = world.iter().map(|w| [w.x, w.y]).collect();
    if let Some(f) = field {
        for cell in at.chunks_mut(4) {
            let n = cell.len() as f32;
            let c = cell
                .iter()
                .fold([0.0, 0.0], |s, p| [s[0] + p[0] / n, s[1] + p[1] / n]);
            let span = |q: &[[f32; 2]]| {
                q.iter()
                    .flat_map(|a| q.iter().map(move |b| (a[0] - b[0]).hypot(a[1] - b[1])))
                    .fold(0.0, f32::max)
            };
            let size = span(cell);
            let snapped: Vec<[f32; 2]> = cell.iter().map(|p| f.snap(*p)).collect();
            let missed = snapped.iter().any(|p| f.sdf(*p) > size * 0.1);
            if missed || f.sdf(c) > size * 0.5 || span(&snapped) > size * 1.5 {
                cell.fill(c);
            } else {
                cell.copy_from_slice(&snapped);
            }
        }
    }
    if let Some(c) = curve {
        for p in &mut at {
            *p = c.map(*p);
        }
    }
    let offsets = verts
        .iter()
        .zip(&world)
        .enumerate()
        .map(|(i, (v, w))| {
            let moved = skin.view.apply(skin.deform(i, at[i]));
            let local = back.transform_point3(Vec3::new(moved[0], moved[1], w.z));
            Vec2::new(local.x - v[0], local.y - v[1])
        })
        .collect();
    Some((idx, offsets, skin.node.clone()))
}

pub fn apply(model: &Model, puppet: &mut Puppet, out: &Output) -> Applied {
    let mut done = Applied::default();
    let mut base = puppet.clone();
    base.tick(model, 0.0);
    let mut found: Vec<(usize, NodeId, NodeIdx, &NodeTransform)> = Vec::new();
    for t in &out.transforms {
        match NodeId::new(&t.node)
            .ok()
            .and_then(|id| puppet.node_idx(&id).map(|idx| (id, idx)))
        {
            Some((id, idx)) => found.push((depth(model, &id), id, idx, t)),
            None => done.missing.push(t.node.clone()),
        }
    }
    found.sort_by_key(|f| f.0);
    let named: Vec<String> = found.iter().map(|f| f.1.as_str().to_string()).collect();
    let mut writes: Vec<(NodeIdx, String, ScratchTransform, Option<Vec<Vec2>>)> = Vec::new();
    let mut fades: Vec<(NodeId, f32)> = Vec::new();
    let actual;
    {
        let snapshot = puppet.clone();
        let mut frames = Frames {
            model,
            base: &base,
            puppet: &snapshot,
            actual: HashMap::new(),
        };
        for (_, id, idx, t) in &found {
            let still = t.matrix.is_identity(1e-6)
                && t.z == 0.0
                && t.z_like.is_none()
                && !frames.has_moved_ancestor(id);
            if still && t.opacity >= 1.0 {
                continue;
            }
            let (scratch, shear) = if still {
                (
                    ScratchTransform {
                        opacity: carries_opacity(model, id).map(|o| o * t.opacity.clamp(0.0, 1.0)),
                        ..ScratchTransform::default()
                    },
                    None,
                )
            } else {
                place(&mut frames, id, *idx, t)
            };
            if t.opacity < 1.0 && carries_opacity(model, id).is_none() {
                fades.push((id.clone(), t.opacity.clamp(0.0, 1.0)));
            }
            writes.push((*idx, id.as_str().to_string(), scratch, shear));
        }
        actual = std::mem::take(&mut frames.actual);
    }
    let mut skinned: Vec<(NodeIdx, Vec<Vec2>, String)> = out
        .skins
        .iter()
        .filter_map(|s| {
            let field = out.fields.iter().find(|f| f.node == s.node);
            let curve = out.curves.iter().find(|c| c.node == s.node);
            skin_offsets(model, &base, &actual, puppet, s, field, curve)
        })
        .collect();
    for (_, offsets, node) in &mut skinned {
        if let Some(o) = out.offsets.iter().find(|o| &o.node == node) {
            for (p, q) in offsets.iter_mut().zip(&o.offsets) {
                *p += Vec2::from(*q);
            }
        }
    }
    let mut deformed = false;
    for (idx, node, scratch, shear) in writes {
        if puppet.set_scratch_transform(idx, scratch) {
            if let Some(offsets) = shear
                && !skinned.iter().any(|s| s.0 == idx)
            {
                deformed |= puppet.set_scratch_deform(idx, &offsets);
            }
            done.nodes.push(node);
        } else {
            done.missing.push(node);
        }
    }
    for (idx, offsets, node) in &skinned {
        deformed |= puppet.set_scratch_deform(*idx, offsets);
        if !done.nodes.contains(node) {
            done.nodes.push(node.clone());
        }
    }
    for (id, alpha) in fades {
        fade(model, puppet, &id, alpha, &named, &mut done);
    }
    if deformed {
        puppet.combine_deforms();
    }
    for o in &out.offsets {
        if skinned.iter().any(|s| s.2 == o.node) {
            continue;
        }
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
