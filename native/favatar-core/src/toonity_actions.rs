use catchlight_core::{Model, NodeId};
use favatar_catchlight::toonity_core::{
    Action, Bone, Channel, Doc, Driver, Insert, OffsetKey, OffsetLane, Source, Timeline,
};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, num, opt_text, point, said, text};

pub const KEYED: [&str; 16] = [
    "camera_set",
    "controller_set",
    "deformer_point_set",
    "ik_target_set",
    "ik_weight_set",
    "key_shape",
    "key_vitruvian",
    "exposure_keys",
    "transform_set",
    "key_transform",
    "key_remove",
    "key_exposure",
    "swap_drawing",
    "pose_bone",
    "pose_reset",
    "timeline_set",
];

fn action_index(doc: &Doc, name: &str) -> PyResult<usize> {
    doc.actions
        .iter()
        .position(|a| a.name == name)
        .ok_or_else(|| refused("no_action", format!("there is no action {name}")))
}

fn new_action(doc: &mut Doc, name: &str, length: u32, relative: bool) -> PyResult<()> {
    if doc.actions.iter().any(|a| a.name == name) {
        return Err(refused(
            "duplicate_action",
            format!("there is already an action {name}"),
        ));
    }
    let action = Action {
        name: name.to_string(),
        relative,
        timeline: Timeline {
            fps: doc.timeline.fps,
            length: length.max(1),
            ..Timeline::default()
        },
        offsets: Vec::new(),
    };
    action.check().map_err(said)?;
    doc.actions.push(action);
    Ok(())
}

fn degrees(args: &Value, key: &str) -> PyResult<Option<f32>> {
    Ok(num(args, key)?.map(f32::to_radians))
}

fn source(args: &Value) -> PyResult<Source> {
    match opt_text(args, "source") {
        None | Some("angle") => Ok(Source::Angle),
        Some("stretch") => Ok(Source::Stretch),
        Some(other) => Err(refused(
            "bad_source",
            format!("{other} is not angle or stretch"),
        )),
    }
}

fn drive(doc: &mut Doc, d: Driver) -> PyResult<Value> {
    d.check().map_err(said)?;
    if doc.skeleton.index(&d.bone).is_none() {
        return Err(refused(
            "no_bone",
            format!("the skeleton has no {}", d.bone),
        ));
    }
    action_index(doc, &d.action)?;
    doc.drivers
        .retain(|x| !(x.bone == d.bone && x.action == d.action));
    let out = json!({
        "bone": d.bone, "action": d.action, "ring": d.ring,
        "lo": d.lo.to_degrees(), "hi": d.hi.to_degrees(),
    });
    doc.drivers.push(d);
    Ok(out)
}

pub fn in_action(
    doc: &mut Doc,
    args: &Value,
    run: impl FnOnce(&mut Doc) -> PyResult<Value>,
) -> PyResult<Value> {
    let name = text(args, "action")?;
    let i = action_index(doc, name)?;
    std::mem::swap(&mut doc.timeline, &mut doc.actions[i].timeline);
    let done = run(doc);
    std::mem::swap(&mut doc.timeline, &mut doc.actions[i].timeline);
    let did = done?;
    doc.actions[i].check().map_err(said)?;
    Ok(json!({"action": name, "did": did}))
}

fn copy_in(doc: &mut Doc, i: usize, at: u32) -> PyResult<usize> {
    let a = doc.actions[i].clone();
    let mut keyed = 0;
    for lane in &a.timeline.lanes {
        for k in &lane.keys {
            let f = at + k.frame;
            let value = if a.relative {
                let now = lane.channel.get(&doc.timeline.xf(&lane.node, f as f32));
                match lane.channel {
                    Channel::ScaleX | Channel::ScaleY | Channel::Opacity => now * k.value,
                    c => now + k.value - c.rest(),
                }
            } else {
                k.value
            };
            doc.timeline
                .set_key(&lane.node, lane.channel, f, value, k.interp)
                .map_err(said)?;
            keyed += 1;
        }
    }
    for x in &a.timeline.exposures {
        for k in &x.keys {
            doc.timeline
                .set_exposure(&x.node, at + k.frame, &k.drawing)
                .map_err(said)?;
            keyed += 1;
        }
    }
    Ok(keyed)
}

pub fn edit(model: &Model, doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "action_new" => {
            let name = text(args, "name")?;
            let length = num(args, "length")?.unwrap_or(24.0).round().max(1.0) as u32;
            let relative = args
                .get("relative")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            new_action(doc, name, length, relative)?;
            Ok(json!({"action": name, "length": length, "relative": relative}))
        }
        "action_set" => {
            let name = text(args, "name")?;
            let i = action_index(doc, name)?;
            let a = &mut doc.actions[i];
            if let Some(l) = num(args, "length")? {
                a.timeline.length = l.round().max(1.0) as u32;
            }
            if let Some(r) = args.get("relative").and_then(Value::as_bool) {
                a.relative = r;
            }
            if let Some(new) = opt_text(args, "rename") {
                let new = new.to_string();
                if doc.actions.iter().any(|x| x.name == new) {
                    return Err(refused(
                        "duplicate_action",
                        format!("there is already an action {new}"),
                    ));
                }
                for d in &mut doc.drivers {
                    if d.action == name {
                        d.action.clone_from(&new);
                    }
                }
                for ins in &mut doc.inserts {
                    if ins.action == name {
                        ins.action.clone_from(&new);
                    }
                }
                doc.actions[i].name = new;
            }
            doc.actions[i].check().map_err(said)?;
            let a = &doc.actions[i];
            Ok(json!({"action": a.name, "length": a.length(), "relative": a.relative}))
        }
        "action_remove" => {
            let name = text(args, "name")?;
            let i = action_index(doc, name)?;
            doc.actions.remove(i);
            doc.drivers.retain(|d| d.action != name);
            doc.inserts.retain(|x| x.action != name);
            Ok(json!({"removed": name}))
        }
        "action_insert" => {
            let name = text(args, "name")?;
            let i = action_index(doc, name)?;
            let at = frame(args)?;
            let linked = args.get("linked").and_then(Value::as_bool).unwrap_or(true);
            if linked {
                doc.inserts.retain(|x| !(x.action == name && x.at == at));
                doc.inserts.push(Insert {
                    action: name.to_string(),
                    at,
                });
                doc.inserts.sort_by_key(|x| x.at);
                let end = at + doc.actions[i].length();
                if end > doc.timeline.length {
                    doc.timeline.length = end;
                }
                return Ok(json!({"action": name, "at": at, "linked": true}));
            }
            let keyed = copy_in(doc, i, at)?;
            Ok(json!({"action": name, "at": at, "linked": false, "keyed": keyed}))
        }
        "action_uninsert" => {
            let name = text(args, "name")?;
            let at = frame(args)?;
            let before = doc.inserts.len();
            doc.inserts.retain(|x| !(x.action == name && x.at == at));
            Ok(json!({"action": name, "at": at, "removed": before != doc.inserts.len()}))
        }
        "action_import" => {
            let raw = args
                .get("data")
                .cloned()
                .ok_or_else(|| refused("missing", "give data"))?;
            let mut a: Action = serde_json::from_value(raw)
                .map_err(|why| refused("action_unreadable", why.to_string()))?;
            if let Some(n) = opt_text(args, "name") {
                a.name = n.to_string();
            }
            a.check().map_err(said)?;
            if doc.actions.iter().any(|x| x.name == a.name) {
                return Err(refused(
                    "duplicate_action",
                    format!("there is already an action {}", a.name),
                ));
            }
            for l in &a.timeline.lanes {
                let known =
                    doc.rig.index(&l.node).is_some() || doc.skeleton.index(&l.node).is_some();
                if !known {
                    return Err(refused(
                        "no_node",
                        format!(
                            "the action keys {}, which this puppet does not have",
                            l.node
                        ),
                    ));
                }
            }
            let name = a.name.clone();
            doc.actions.push(a);
            Ok(json!({"action": name}))
        }
        "action_offsets" => {
            let name = text(args, "name")?;
            let i = action_index(doc, name)?;
            let node = text(args, "node")?;
            let id = NodeId::new(node).map_err(|why| refused("bad_node", why))?;
            let count = model
                .node(&id)
                .and_then(|n| n.mesh())
                .map(|m| m.verts.len() / 2)
                .ok_or_else(|| refused("no_mesh", format!("{node} has no mesh to offset")))?;
            let at = frame(args)?;
            let mut offsets = vec![[0.0f32; 2]; count];
            match args.get("offsets") {
                Some(Value::Array(items)) => {
                    for item in items {
                        let k = item
                            .get("point")
                            .and_then(Value::as_u64)
                            .and_then(|v| usize::try_from(v).ok())
                            .filter(|&k| k < count)
                            .ok_or_else(|| {
                                refused(
                                    "bad_point",
                                    format!("{node} has points 0 to {}", count - 1),
                                )
                            })?;
                        let by = point(item, "by")?.ok_or_else(|| {
                            refused("bad_point", "each offset is {point, by: [dx, dy]}")
                        })?;
                        offsets[k] = by;
                    }
                }
                _ => return Err(refused("missing", "give offsets: [{point, by: [dx, dy]}]")),
            }
            let a = &mut doc.actions[i];
            let lane = match a.offsets.iter().position(|l| l.node == node) {
                Some(p) => &mut a.offsets[p],
                None => {
                    a.offsets.push(OffsetLane {
                        node: node.to_string(),
                        keys: Vec::new(),
                    });
                    let last = a.offsets.len() - 1;
                    &mut a.offsets[last]
                }
            };
            let key = OffsetKey { frame: at, offsets };
            match lane.keys.binary_search_by_key(&at, |k| k.frame) {
                Ok(p) => lane.keys[p] = key,
                Err(p) => lane.keys.insert(p, key),
            }
            if at >= a.timeline.length {
                a.timeline.length = at + 1;
            }
            a.check().map_err(said)?;
            Ok(json!({"action": name, "node": node, "frame": at}))
        }
        "intelligent_bone_make" => {
            let bone = text(args, "bone")?.to_string();
            if doc.skeleton.index(&bone).is_none() {
                return Err(refused("no_bone", format!("the skeleton has no {bone}")));
            }
            let ring = args.get("ring").and_then(Value::as_bool).unwrap_or(false);
            let action = opt_text(args, "action").map_or_else(|| bone.clone(), str::to_string);
            if !doc.actions.iter().any(|a| a.name == action) {
                new_action(doc, &action, if ring { 8 } else { 11 }, true)?;
            }
            drive(
                doc,
                Driver {
                    bone,
                    action,
                    source: source(args)?,
                    lo: degrees(args, "from")?.unwrap_or(0.0),
                    hi: degrees(args, "to")?.unwrap_or(if ring { 0.0 } else { 90f32.to_radians() }),
                    ring,
                },
            )
        }
        "intelligent_bone_remove" => {
            let bone = text(args, "bone")?;
            let action = opt_text(args, "action");
            let before = doc.drivers.len();
            doc.drivers
                .retain(|d| !(d.bone == bone && action.is_none_or(|a| d.action == a)));
            Ok(json!({"bone": bone, "removed": before - doc.drivers.len()}))
        }
        "control_make" => {
            let name = text(args, "name")?.to_string();
            let kind = text(args, "kind")?;
            let ring = match kind {
                "dial" => true,
                "lever" => false,
                other => {
                    return Err(refused("bad_kind", format!("{other} is not dial or lever")));
                }
            };
            let layer = text(args, "layer")?;
            if doc.rig.index(layer).is_none() {
                return Err(refused("no_node", format!("the rig has no {layer}")));
            }
            if doc.rig.index(&name).is_some()
                || NodeId::new(&name)
                    .ok()
                    .is_some_and(|id| model.node(&id).is_some())
            {
                return Err(refused(
                    "duplicate_node",
                    format!("{name} already names a part or node"),
                ));
            }
            let at = point(args, "at")?.ok_or_else(|| refused("missing", "give at: [x, y]"))?;
            let tail = if ring {
                [at[0], at[1] + 80.0]
            } else {
                [at[0] + 80.0, at[1]]
            };
            doc.skeleton
                .add(Bone {
                    bone: name.clone(),
                    layer: layer.to_string(),
                    up: None,
                    head: at,
                    tail,
                    pin: false,
                    strength: 0.0,
                    region: None,
                    limit: (!ring).then(|| [0.0, 90f32.to_radians()]),
                    vset: None,
                })
                .map_err(said)?;
            new_action(doc, &name, if ring { 8 } else { 11 }, true)?;
            drive(
                doc,
                Driver {
                    bone: name.clone(),
                    action: name.clone(),
                    source: Source::Angle,
                    lo: 0.0,
                    hi: if ring { 0.0 } else { 90f32.to_radians() },
                    ring,
                },
            )?;
            Ok(json!({"control": name, "kind": kind, "action": name}))
        }
        other => crate::toonity_sets::edit(model, doc, other, args),
    }
}
