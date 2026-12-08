use catchlight_core::{
    BindingKey, BindingTarget, Model, ModelComposite, ModelNode, ModelNodeKind, ModelPart, NodeId,
    SeededHex,
};
use pyo3::prelude::*;

use crate::error::refused;

pub struct Swapped {
    pub root: NodeId,
    pub nodes: usize,
    pub bindings: usize,
    pub skipped: usize,
}

pub fn swap_group(
    next: &mut Model,
    from: &Model,
    source: &NodeId,
    target: &NodeId,
) -> PyResult<Swapped> {
    let parent = next
        .node(target)
        .and_then(|n| n.parent().cloned())
        .ok_or_else(|| refused("refused_edit", "the root cannot be swapped"))?;
    let index = next
        .node(&parent)
        .and_then(|p| p.children().iter().position(|c| c == target))
        .unwrap_or(0);
    if from.node(source).is_none_or(|n| n.parent().is_none()) {
        return Err(refused(
            "refused_edit",
            "the source group is missing or is the root",
        ));
    }
    let mut hex = SeededHex::new(seed(source, target, next.node_count()));
    next.delete_node(target)
        .map_err(|why| refused("refused_edit", why))?;
    let mut out = Swapped {
        root: parent.clone(),
        nodes: 0,
        bindings: 0,
        skipped: 0,
    };
    let mut walk = vec![(source.clone(), parent)];
    let mut first = true;
    while let Some((src, under)) = walk.pop() {
        let Some(node) = from.node(&src) else {
            continue;
        };
        let Some(copy) = copy_node(node) else {
            continue;
        };
        let id = if next.node(&src).is_none() {
            next.add_node_with_id(src.clone(), &under, copy)
                .map(|()| src.clone())
        } else {
            next.add_node(&under, copy, &mut hex)
        }
        .map_err(|why| refused("refused_edit", why))?;
        if let ModelNodeKind::Part(p) = &node.kind
            && let Some(texture) = p.albedo().and_then(|t| from.texture(t))
        {
            next.add_texture(&id, texture.clone(), &mut hex)
                .map_err(|why| refused("refused_edit", why))?;
        }
        let (done, skip) = copy_bindings(next, from, &src, &id);
        out.bindings += done;
        out.skipped += skip;
        out.nodes += 1;
        if first {
            next.reorder(&id, index)
                .map_err(|why| refused("refused_edit", why))?;
            out.root = id.clone();
            first = false;
        }
        for child in node.children().iter().rev() {
            walk.push((child.clone(), id.clone()));
        }
    }
    Ok(out)
}

fn copy_node(node: &ModelNode) -> Option<ModelNode> {
    let kind = match &node.kind {
        ModelNodeKind::Group => ModelNodeKind::Group,
        ModelNodeKind::MeshGroup(g) => ModelNodeKind::MeshGroup(g.clone()),
        ModelNodeKind::Part(p) => {
            let mut part = ModelPart::new(p.shared_mesh());
            part.opacity = p.opacity;
            part.blend_mode = p.blend_mode;
            part.tint = p.tint;
            part.screen_tint = p.screen_tint;
            part.mask_threshold = p.mask_threshold;
            ModelNodeKind::Part(part)
        }
        ModelNodeKind::Composite(c) => {
            let mut comp = ModelComposite::new();
            comp.opacity = c.opacity;
            comp.blend_mode = c.blend_mode;
            comp.tint = c.tint;
            comp.screen_tint = c.screen_tint;
            comp.mask_threshold = c.mask_threshold;
            comp.propagate_meshgroup = c.propagate_meshgroup;
            ModelNodeKind::Composite(comp)
        }
        ModelNodeKind::MotionResponse(_) => return None,
    };
    let mut copy = ModelNode::new(node.properties.name.as_str(), kind);
    copy.properties = node.properties.clone();
    Some(copy)
}

fn copy_bindings(next: &mut Model, from: &Model, src: &NodeId, id: &NodeId) -> (usize, usize) {
    let (mut done, mut skip) = (0, 0);
    for binding in from.bindings_of_node(src) {
        let key = BindingKey {
            params: binding.params().clone(),
            node: id.clone(),
            target: binding.target(),
        };
        if key.params.iter().any(|p| next.param(p).is_none()) {
            skip += 1;
            continue;
        }
        if copy_binding(next, binding, &key).is_ok() {
            done += 1;
        } else {
            let _ = next.delete_binding(&key);
            skip += 1;
        }
    }
    (done, skip)
}

fn copy_binding(
    next: &mut Model,
    binding: &catchlight_core::ModelBinding,
    key: &BindingKey,
) -> Result<(), catchlight_core::ModelError> {
    next.add_binding_with_positions(key, binding.key_positions().to_vec())?;
    let values = binding.values();
    if key.target == BindingTarget::Deform {
        for cell in values.deform_cells().unwrap_or_default() {
            next.set_deform_vertices(key, [cell.x, cell.y], cell.value.clone())?;
        }
    } else {
        for cell in values.scalar_cells().unwrap_or_default() {
            next.set_binding_key(key, [cell.x, cell.y], cell.value)?;
        }
    }
    next.set_binding_interpolate(key, binding.interpolate_mode())
}

fn seed(source: &NodeId, target: &NodeId, count: usize) -> u32 {
    source
        .as_str()
        .bytes()
        .chain(target.as_str().bytes())
        .fold(count as u32, |h, b| h.rotate_left(5) ^ u32::from(b))
}
