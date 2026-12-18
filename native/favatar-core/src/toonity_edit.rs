use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::model::ModelNodeKind;
use catchlight_core::{Model, NodeId, Puppet};
use favatar_catchlight::toonity_core::edit::{key_xf, move_by_world, to_parent_space, turn_about};
use favatar_catchlight::toonity_core::{
    Channel, Doc, DrawingPivot, Interp, Kind, Refused, RigNode, Xf,
};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;

pub(crate) fn said(why: Refused) -> pyo3::PyErr {
    refused(why.code, why.why)
}

pub(crate) fn text<'a>(args: &'a Value, key: &str) -> PyResult<&'a str> {
    args.get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| refused("missing", format!("give {key}")))
}

pub(crate) fn opt_text<'a>(args: &'a Value, key: &str) -> Option<&'a str> {
    args.get(key).and_then(Value::as_str)
}

pub(crate) fn num(args: &Value, key: &str) -> PyResult<Option<f32>> {
    match args.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => {
            let n = v
                .as_f64()
                .ok_or_else(|| refused("not_a_number", format!("{key} must be a number")))?;
            let n = n as f32;
            if n.is_finite() {
                Ok(Some(n))
            } else {
                Err(refused("not_a_number", format!("{key} must be a number")))
            }
        }
    }
}

pub(crate) fn point(args: &Value, key: &str) -> PyResult<Option<[f32; 2]>> {
    match args.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Array(a)) if a.len() == 2 => {
            let x = a[0].as_f64().map(|v| v as f32);
            let y = a[1].as_f64().map(|v| v as f32);
            match (x, y) {
                (Some(x), Some(y)) if x.is_finite() && y.is_finite() => Ok(Some([x, y])),
                _ => Err(refused(
                    "not_a_number",
                    format!("{key} is [x, y] in numbers"),
                )),
            }
        }
        _ => Err(refused("bad_point", format!("{key} is [x, y]"))),
    }
}

pub(crate) fn frame(args: &Value) -> PyResult<u32> {
    let f = num(args, "frame")?.unwrap_or(0.0);
    if !(0.0..100_000.0).contains(&f) {
        return Err(refused("bad_frame", "the frame is 0 to 99,999"));
    }
    Ok(f.round() as u32)
}

pub(crate) fn interp(args: &Value) -> PyResult<Interp> {
    match opt_text(args, "interp") {
        None | Some("linear") => Ok(Interp::Linear),
        Some("step") => Ok(Interp::Step),
        Some("ease") => Ok(Interp::Ease),
        Some("ease_in") => Ok(Interp::EaseIn),
        Some("ease_out") => Ok(Interp::EaseOut),
        Some("bounce") => Ok(Interp::Bounce),
        Some("elastic") => Ok(Interp::Elastic),
        Some(other) => Err(refused(
            "bad_interp",
            format!("{other} is not linear, step, ease, ease_in, ease_out, bounce or elastic"),
        )),
    }
}

pub(crate) fn rig_mode(args: &Value) -> PyResult<bool> {
    match opt_text(args, "mode") {
        None | Some("animate") => Ok(false),
        Some("rig") => Ok(true),
        Some(other) => Err(refused(
            "bad_mode",
            format!("{other} is not rig or animate"),
        )),
    }
}

fn kind(name: &str) -> PyResult<Kind> {
    match name {
        "part" => Ok(Kind::Part),
        "group" => Ok(Kind::Group),
        "peg" => Ok(Kind::Peg),
        "switch" => Ok(Kind::Switch),
        other => Err(refused(
            "bad_kind",
            format!("{other} is not part, group, peg or switch"),
        )),
    }
}

fn in_model(model: &Model, node: &str) -> PyResult<NodeId> {
    let id = NodeId::new(node).map_err(|why| refused("bad_node", why))?;
    model
        .node(&id)
        .map(|_| id.clone())
        .ok_or_else(|| refused("no_node", format!("the character has no node {node}")))
}

fn guess_kind(model: &Model, id: &NodeId) -> Kind {
    match model.node(id).map(|n| &n.kind) {
        Some(ModelNodeKind::Part(_)) => Kind::Part,
        _ => Kind::Group,
    }
}

pub fn rest_point(model: &Model, base: &Puppet, id: &NodeId) -> [f32; 2] {
    if let Ok(seen) = EvaluatedGeometry::new(model, base)
        && let Ok(mesh) = seen.mesh(id)
    {
        let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
        for v in mesh.vertices() {
            lo = [lo[0].min(v.world.x), lo[1].min(v.world.y)];
            hi = [hi[0].max(v.world.x), hi[1].max(v.world.y)];
        }
        if lo[0] <= hi[0] {
            return [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0];
        }
    }
    base.node_idx(id).map_or([0.0, 0.0], |idx| {
        let w = base.transforms().get(idx).w_axis;
        [w.x, w.y]
    })
}

fn current(doc: &Doc, node: &str, rig: bool, at: u32) -> PyResult<Xf> {
    let i = doc
        .rig
        .index(node)
        .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
    Ok(if rig {
        doc.rig.nodes[i].rest
    } else {
        doc.timeline.xf(node, at as f32)
    })
}

fn transform_set(doc: &mut Doc, args: &Value) -> PyResult<Value> {
    let node = text(args, "node")?;
    let rig = rig_mode(args)?;
    let at = frame(args)?;
    let mut xf = current(doc, node, rig, at)?;
    let mut touched: Vec<Channel> = Vec::new();
    let fields = [
        ("x", Channel::MoveX, 1.0),
        ("y", Channel::MoveY, 1.0),
        ("angle", Channel::Angle, std::f32::consts::PI / 180.0),
        ("sx", Channel::ScaleX, 1.0),
        ("sy", Channel::ScaleY, 1.0),
        ("skew", Channel::Skew, std::f32::consts::PI / 180.0),
        ("opacity", Channel::Opacity, 1.0),
        ("z", Channel::Z, 1.0),
    ];
    for (key, channel, unit) in fields {
        if let Some(v) = num(args, key)? {
            channel.set(&mut xf, v * unit);
            touched.push(channel);
        }
    }
    if let Some(delta) = point(args, "move")? {
        xf = move_by_world(doc, node, at as f32, xf, delta).map_err(said)?;
        touched.extend([Channel::MoveX, Channel::MoveY]);
    }
    if let Some(deg) = num(args, "turn")? {
        let i = doc.rig.index(node).unwrap_or_default();
        let shown = doc.timeline.exposure(node, at as f32).map(str::to_string);
        let pivot = doc.rig.pivot_for(i, shown.as_deref());
        let about = match point(args, "about")? {
            Some(q) => to_parent_space(doc, node, at as f32, q).map_err(said)?,
            None => pivot,
        };
        xf = turn_about(xf, pivot, about, deg.to_radians());
        touched.extend([Channel::MoveX, Channel::MoveY, Channel::Angle]);
    }
    if touched.is_empty() {
        return Err(refused(
            "nothing",
            "give at least one of x, y, angle, sx, sy, skew, opacity, z, move or turn",
        ));
    }
    if !rig && let Some(n) = doc.rig.node(node) {
        xf.angle = favatar_catchlight::toonity_core::restrain::clamp(xf.angle, n.limit);
    }
    xf.check().map_err(said)?;
    touched.sort_by_key(|c| *c as u8);
    touched.dedup();
    if rig {
        if let Some(i) = doc.rig.index(node)
            && let Some(n) = doc.rig.nodes.get_mut(i)
        {
            n.rest = xf;
        }
        return Ok(json!({"node": node, "rest": xf_json(&xf)}));
    }
    let keyed = key_xf(doc, node, at, xf, Some(&touched), interp(args)?).map_err(said)?;
    Ok(json!({"node": node, "frame": at, "keyed": keyed, "now": xf_json(&xf)}))
}

fn xf_json(xf: &Xf) -> Value {
    json!({
        "x": xf.x, "y": xf.y, "angle": xf.angle.to_degrees(),
        "sx": xf.sx, "sy": xf.sy, "skew": xf.skew.to_degrees(),
        "opacity": xf.opacity, "z": xf.z,
    })
}

fn switch_drawings(doc: &Doc, node: &str) -> PyResult<Vec<String>> {
    let n = doc
        .rig
        .node(node)
        .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
    if n.kind != Kind::Switch {
        return Err(refused("not_a_switch", format!("{node} is not a switch")));
    }
    Ok(n.drawings.clone())
}

fn drawing_of(doc: &Doc, node: &str, args: &Value) -> PyResult<String> {
    let drawings = switch_drawings(doc, node)?;
    let drawing = text(args, "drawing")?;
    if !drawings.iter().any(|d| d == drawing) {
        return Err(refused(
            "no_drawing",
            format!(
                "{node} has no drawing {drawing}; it has {}",
                drawings.join(", ")
            ),
        ));
    }
    Ok(drawing.to_string())
}

pub fn edit(
    model: &Model,
    base: &Puppet,
    doc: &mut Doc,
    op: &str,
    args: &Value,
) -> PyResult<Value> {
    if opt_text(args, "action").is_some() && crate::toonity_actions::KEYED.contains(&op) {
        let mut inner = args.clone();
        if let Some(map) = inner.as_object_mut() {
            map.remove("action");
        }
        return crate::toonity_actions::in_action(doc, args, |d| edit(model, base, d, op, &inner));
    }
    match op {
        "node_add" => {
            let node = text(args, "node")?;
            let k = match opt_text(args, "kind") {
                Some(name) => kind(name)?,
                None => NodeId::new(node)
                    .ok()
                    .filter(|id| model.node(id).is_some())
                    .map_or(Kind::Peg, |id| guess_kind(model, &id)),
            };
            let mut pivot = point(args, "pivot")?;
            if k.in_character() {
                let id = in_model(model, node)?;
                pivot = pivot.or_else(|| Some(rest_point(model, base, &id)));
            }
            let mut drawings = Vec::new();
            if let Some(Value::Array(items)) = args.get("drawings") {
                for d in items {
                    let d = d
                        .as_str()
                        .ok_or_else(|| refused("bad_drawing", "drawings are node ids"))?;
                    in_model(model, d)?;
                    drawings.push(d.to_string());
                }
            }
            if k == Kind::Switch
                && drawings.is_empty()
                && let Ok(id) = in_model(model, node)
            {
                drawings = model
                    .node(&id)
                    .map(|n| {
                        n.children()
                            .iter()
                            .map(|c| c.as_str().to_string())
                            .collect()
                    })
                    .unwrap_or_default();
            }
            doc.rig
                .add(RigNode {
                    node: node.to_string(),
                    kind: k,
                    parent: opt_text(args, "parent").map(str::to_string),
                    pivot: pivot.unwrap_or([0.0, 0.0]),
                    drawing: drawings.first().cloned(),
                    drawings,
                    ..RigNode::default()
                })
                .map_err(said)?;
            let named = format!("{k:?}").to_lowercase();
            let pivot = pivot.unwrap_or([0.0, 0.0]);
            Ok(json!({"node": node, "kind": named, "pivot": pivot}))
        }
        "node_parent" => {
            let node = text(args, "node")?;
            doc.rig
                .set_parent(node, opt_text(args, "parent"))
                .map_err(said)?;
            Ok(json!({"node": node, "parent": opt_text(args, "parent")}))
        }
        "node_set" => {
            let node = text(args, "node")?;
            let new_kind = opt_text(args, "kind").map(kind).transpose()?;
            let i = doc
                .rig
                .index(node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            let mut drawings = None;
            if let Some(Value::Array(items)) = args.get("drawings") {
                let mut list = Vec::new();
                for d in items {
                    let d = d
                        .as_str()
                        .ok_or_else(|| refused("bad_drawing", "drawings are node ids"))?;
                    in_model(model, d)?;
                    list.push(d.to_string());
                }
                drawings = Some(list);
            }
            if let Some(n) = doc.rig.nodes.get_mut(i) {
                if let Some(k) = new_kind {
                    n.kind = k;
                }
                if let Some(list) = drawings {
                    n.drawing = list.first().cloned();
                    n.drawings = list;
                }
            }
            doc.rig.check().map_err(said)?;
            Ok(json!({"node": node}))
        }
        "node_remove" => {
            let node = text(args, "node")?;
            doc.forget(node).map_err(said)?;
            Ok(json!({"removed": node}))
        }
        "pivot_set" => {
            let node = text(args, "node")?;
            let at = frame(args)?;
            let q = point(args, "at")?.ok_or_else(|| refused("missing", "give at: [x, y]"))?;
            let p = to_parent_space(doc, node, at as f32, q).map_err(said)?;
            let i = doc
                .rig
                .index(node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            if let Some(n) = doc.rig.nodes.get_mut(i) {
                match opt_text(args, "drawing") {
                    Some(d) => {
                        if !n.drawings.iter().any(|x| x == d) {
                            return Err(refused(
                                "no_drawing",
                                format!("{node} has no drawing {d}"),
                            ));
                        }
                        n.drawing_pivots.retain(|dp| dp.drawing != d);
                        n.drawing_pivots.push(DrawingPivot {
                            drawing: d.to_string(),
                            pivot: p,
                        });
                    }
                    None => n.pivot = p,
                }
            }
            Ok(json!({"node": node, "pivot": p}))
        }
        "z_nudge" => {
            let node = text(args, "node")?;
            let by = num(args, "by")?.ok_or_else(|| refused("missing", "give by"))?;
            let i = doc
                .rig
                .index(node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            let z = doc.rig.nodes.get_mut(i).map_or(0.0, |n| {
                n.rest.z += by;
                n.rest.z
            });
            Ok(json!({"node": node, "z": z}))
        }
        "transform_set" => transform_set(doc, args),
        "key_transform" => {
            let node = text(args, "node")?;
            let at = frame(args)?;
            let xf = current(doc, node, false, at)?;
            let keyed =
                key_xf(doc, node, at, xf, Some(&Channel::ALL), interp(args)?).map_err(said)?;
            Ok(json!({"node": node, "frame": at, "keyed": keyed}))
        }
        "key_remove" => {
            let node = text(args, "node")?;
            let at = frame(args)?;
            let removed = doc.timeline.remove_key(node, None, at);
            if let Some(x) = doc.timeline.exposures.iter_mut().find(|x| x.node == node) {
                x.keys.retain(|k| k.frame != at);
            }
            doc.timeline.exposures.retain(|x| !x.keys.is_empty());
            Ok(json!({"node": node, "frame": at, "removed": removed}))
        }
        "exposure_set" => {
            let node = text(args, "node")?;
            let drawing = drawing_of(doc, node, args)?;
            if let Some(i) = doc.rig.index(node)
                && let Some(n) = doc.rig.nodes.get_mut(i)
            {
                n.drawing = Some(drawing.clone());
            }
            Ok(json!({"node": node, "drawing": drawing}))
        }
        "key_exposure" => {
            let node = text(args, "node")?;
            let drawing = drawing_of(doc, node, args)?;
            let at = frame(args)?;
            doc.timeline
                .set_exposure(node, at, &drawing)
                .map_err(said)?;
            Ok(json!({"node": node, "frame": at, "drawing": drawing}))
        }
        "swap_drawing" => {
            let node = text(args, "node")?;
            let drawings = switch_drawings(doc, node)?;
            if drawings.is_empty() {
                return Err(refused("no_drawing", format!("{node} has no drawings")));
            }
            let rig = rig_mode(args)?;
            let at = frame(args)?;
            let step = num(args, "step")?.unwrap_or(1.0).round() as i64;
            let shown = if rig {
                doc.rig.node(node).and_then(|n| n.drawing.clone())
            } else {
                doc.timeline
                    .exposure(node, at as f32)
                    .map(str::to_string)
                    .or_else(|| doc.rig.node(node).and_then(|n| n.drawing.clone()))
            };
            let now = shown
                .and_then(|s| drawings.iter().position(|d| *d == s))
                .unwrap_or(0) as i64;
            let len = drawings.len() as i64;
            let next = drawings[((now + step).rem_euclid(len)) as usize].clone();
            if rig {
                if let Some(i) = doc.rig.index(node)
                    && let Some(n) = doc.rig.nodes.get_mut(i)
                {
                    n.drawing = Some(next.clone());
                }
            } else {
                doc.timeline.set_exposure(node, at, &next).map_err(said)?;
            }
            Ok(json!({"node": node, "drawing": next}))
        }
        "timeline_set" => {
            if let Some(fps) = num(args, "fps")? {
                doc.timeline.fps = fps;
            }
            if let Some(length) = num(args, "length")? {
                doc.timeline.length = length.round().max(1.0) as u32;
            }
            doc.timeline.check().map_err(said)?;
            Ok(json!({"fps": doc.timeline.fps, "length": doc.timeline.length}))
        }
        "rig_from_tree" => {
            let mut added = Vec::new();
            let root = opt_text(args, "root")
                .map(|r| in_model(model, r))
                .transpose()?;
            let mut stack: Vec<(NodeId, Option<String>)> = match root {
                Some(r) => vec![(r, opt_text(args, "parent").map(str::to_string))],
                None => model
                    .node_ids()
                    .filter(|id| model.node(id).is_some_and(|n| n.parent().is_none()))
                    .map(|id| (id.clone(), opt_text(args, "parent").map(str::to_string)))
                    .collect(),
            };
            while let Some((id, parent)) = stack.pop() {
                let Some(n) = model.node(&id) else { continue };
                let key = id.as_str().to_string();
                let parent_now = if doc.rig.index(&key).is_none() {
                    doc.rig
                        .add(RigNode {
                            node: key.clone(),
                            kind: guess_kind(model, &id),
                            parent: parent.clone(),
                            pivot: rest_point(model, base, &id),
                            ..RigNode::default()
                        })
                        .map_err(said)?;
                    added.push(key.clone());
                    Some(key)
                } else {
                    Some(key)
                };
                for c in n.children().iter().rev() {
                    stack.push((c.clone(), parent_now.clone()));
                }
            }
            Ok(json!({"added": added.len(), "nodes": doc.rig.nodes.len()}))
        }
        other => crate::toonity_bones::edit(model, base, doc, other, args),
    }
}
