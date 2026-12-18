use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::{Model, NodeId, Puppet};
use favatar_catchlight::toonity_core::affine::Affine;
use favatar_catchlight::toonity_core::restrain::{check_limit, clamp};
use favatar_catchlight::toonity_core::{
    Binding, Bone, Channel, Collider, Doc, Mode, Region, Shape, VRef, Xf,
};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, interp, num, opt_text, point, rig_mode, said, text};

const MAX_SKETCH: usize = 64;

fn bone_index(doc: &Doc, bone: &str) -> PyResult<usize> {
    doc.skeleton
        .index(bone)
        .ok_or_else(|| refused("no_bone", format!("the skeleton has no {bone}")))
}

fn fresh_id(model: &Model, doc: &Doc, bone: &str) -> PyResult<()> {
    if doc.rig.index(bone).is_some()
        || NodeId::new(bone)
            .ok()
            .is_some_and(|id| model.node(&id).is_some())
    {
        return Err(refused(
            "duplicate_node",
            format!("{bone} already names a part or node; give the bone its own name"),
        ));
    }
    Ok(())
}

fn layer_of(doc: &Doc, args: &Value) -> PyResult<String> {
    let layer = text(args, "layer")?;
    if doc.rig.index(layer).is_none() {
        return Err(refused(
            "no_node",
            format!("the rig has no {layer} to hang bones from; add it to the puppet first"),
        ));
    }
    Ok(layer.to_string())
}

fn strength_for(head: [f32; 2], tail: [f32; 2]) -> f32 {
    ((tail[0] - head[0]).hypot(tail[1] - head[1]) * 0.35).max(8.0)
}

fn bone_json(b: &Bone) -> Value {
    json!({
        "bone": b.bone, "layer": b.layer, "up": b.up, "head": b.head, "tail": b.tail,
        "pin": b.pin, "strength": b.strength, "region": b.region,
    })
}

fn moved_with(doc: &mut Doc, i: usize, map: Affine, ends: bool) {
    let mut all = doc.skeleton.below(i);
    if ends {
        all.push(i);
    }
    for j in all {
        if let Some(b) = doc.skeleton.bones.get_mut(j) {
            b.head = map.apply(b.head);
            b.tail = map.apply(b.tail);
            if let Some(r) = b.region.as_mut() {
                r.center = map.apply(r.center);
            }
        }
    }
}

fn pose_rig(doc: &mut Doc, i: usize, args: &Value) -> PyResult<Value> {
    if let Some(d) = point(args, "move")? {
        moved_with(doc, i, Affine::translate(d[0], d[1]), true);
    }
    if let Some(deg) = num(args, "turn")? {
        let map = Affine::rotate(deg.to_radians()).about(doc.skeleton.bones[i].head);
        let b = &mut doc.skeleton.bones[i];
        b.tail = map.apply(b.tail);
        moved_with(doc, i, map, false);
    }
    if let Some(s) = num(args, "stretch")? {
        if !(0.01..100.0).contains(&s) {
            return Err(refused("bad_stretch", "a stretch is 0.01 to 100"));
        }
        let b = &doc.skeleton.bones[i];
        let new_tail = [
            b.head[0] + (b.tail[0] - b.head[0]) * s,
            b.head[1] + (b.tail[1] - b.head[1]) * s,
        ];
        let shift = Affine::translate(new_tail[0] - b.tail[0], new_tail[1] - b.tail[1]);
        doc.skeleton.bones[i].tail = new_tail;
        moved_with(doc, i, shift, false);
    }
    let asked = point(args, "move")?.is_some()
        || num(args, "turn")?.is_some()
        || num(args, "stretch")?.is_some();
    if !asked {
        return Err(refused("nothing", "give turn, move or stretch"));
    }
    doc.skeleton.check().map_err(said)?;
    Ok(json!({"rest": bone_json(&doc.skeleton.bones[i])}))
}

fn pose_animate(doc: &mut Doc, bone: &str, args: &Value) -> PyResult<Value> {
    let at = frame(args)?;
    let mut xf = doc.timeline.xf(bone, at as f32);
    let mut touched = Vec::new();
    if let Some(deg) = num(args, "turn")? {
        xf.angle += deg.to_radians();
        touched.push(Channel::Angle);
    }
    if let Some(deg) = num(args, "angle")? {
        xf.angle = deg.to_radians();
        touched.push(Channel::Angle);
    }
    if let Some(d) = point(args, "move")? {
        xf.x += d[0];
        xf.y += d[1];
        touched.extend([Channel::MoveX, Channel::MoveY]);
    }
    if let Some(s) = num(args, "stretch")? {
        xf.sx = s;
        touched.push(Channel::ScaleX);
    }
    if touched.is_empty() {
        return Err(refused("nothing", "give turn, angle, move or stretch"));
    }
    let asked = xf.angle;
    if let Some(b) = doc.skeleton.get(bone) {
        xf.angle = clamp(xf.angle, b.limit);
    }
    let limited = (asked - xf.angle).abs() > 1e-6;
    xf.check().map_err(said)?;
    let how = interp(args)?;
    touched.dedup();
    for c in &touched {
        doc.timeline
            .set_key(bone, *c, at, c.get(&xf), how)
            .map_err(said)?;
    }
    Ok(
        json!({"bone": bone, "frame": at, "keyed": touched.len(), "angle": xf.angle.to_degrees(), "limited": limited}),
    )
}

fn bind(doc: &mut Doc, binding: Binding) -> PyResult<Value> {
    if doc.rig.index(&binding.node).is_none() {
        return Err(refused(
            "no_node",
            format!(
                "the rig has no {}; add it to the puppet first",
                binding.node
            ),
        ));
    }
    binding.check(&doc.skeleton).map_err(said)?;
    doc.bindings
        .retain(|b| !(b.node == binding.node && b.vset == binding.vset));
    let out = json!({"node": binding.node, "mode": binding.mode, "bones": binding.bones});
    doc.bindings.push(binding);
    Ok(out)
}

pub(crate) fn vref(doc: &Doc, args: &Value) -> PyResult<Option<VRef>> {
    let Some(raw) = opt_text(args, "set") else {
        return Ok(None);
    };
    let (group, set) = raw
        .split_once('/')
        .ok_or_else(|| refused("bad_set", "a set is named group/set, such as body/front"))?;
    let known = doc
        .vgroups
        .iter()
        .any(|g| g.name == group && g.sets.iter().any(|s| s.name == set));
    if !known {
        return Err(refused(
            "no_set",
            format!("there is no Vitruvian Bones set {group}/{set}"),
        ));
    }
    Ok(Some(VRef {
        group: group.to_string(),
        set: set.to_string(),
    }))
}

fn names(args: &Value, key: &str) -> PyResult<Vec<String>> {
    match args.get(key) {
        Some(Value::Array(items)) => items
            .iter()
            .map(|v| {
                v.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| refused("bad_bone", format!("{key} are bone names")))
            })
            .collect(),
        Some(Value::String(s)) => Ok(vec![s.clone()]),
        _ => Err(refused("missing", format!("give {key}"))),
    }
}

fn mode(name: &str) -> PyResult<Mode> {
    Ok(match name {
        "layer" => Mode::Layer,
        "points" => Mode::Points,
        "flexible" => Mode::Flexible,
        "region" => Mode::Region,
        "follow" => Mode::Follow,
        "patch" => Mode::Patch,
        "painted" => {
            return Err(refused(
                "bad_mode",
                "bind by region or flexible first, then make painted weights from it with weights_auto",
            ));
        }
        other => {
            return Err(refused(
                "bad_mode",
                format!("{other} is not layer, points, flexible, region, follow or patch"),
            ));
        }
    })
}

fn art_points(model: &Model, base: &Puppet, node: &str) -> Vec<[f32; 2]> {
    let Some(id) = NodeId::new(node).ok() else {
        return Vec::new();
    };
    let Ok(seen) = EvaluatedGeometry::new(model, base) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let mut stack = vec![id];
    while let Some(at) = stack.pop() {
        if let Ok(mesh) = seen.mesh(&at) {
            out.extend(mesh.vertices().map(|v| [v.world.x, v.world.y]));
        }
        if let Some(n) = model.node(&at) {
            stack.extend(n.children().iter().cloned());
        }
    }
    out
}

fn art_box(model: &Model, base: &Puppet, node: &str) -> Option<([f32; 2], [f32; 2])> {
    let pts = art_points(model, base, node);
    let lo = pts
        .iter()
        .fold([f32::MAX; 2], |a, p| [a[0].min(p[0]), a[1].min(p[1])]);
    let hi = pts
        .iter()
        .fold([f32::MIN; 2], |a, p| [a[0].max(p[0]), a[1].max(p[1])]);
    (lo[0] < hi[0] && lo[1] < hi[1]).then_some((lo, hi))
}

pub fn edit(
    model: &Model,
    base: &Puppet,
    doc: &mut Doc,
    op: &str,
    args: &Value,
) -> PyResult<Value> {
    match op {
        "bone_add" => {
            let bone = text(args, "bone")?;
            fresh_id(model, doc, bone)?;
            let up = opt_text(args, "up").map(str::to_string);
            let layer = match &up {
                Some(u) => doc.skeleton.bones[bone_index(doc, u)?].layer.clone(),
                None => layer_of(doc, args)?,
            };
            let head = match (point(args, "head")?, &up) {
                (Some(h), _) => h,
                (None, Some(u)) => doc.skeleton.bones[bone_index(doc, u)?].tail,
                (None, None) => return Err(refused("missing", "give head: [x, y]")),
            };
            let pin = args.get("pin").and_then(Value::as_bool).unwrap_or(false);
            let tail = if pin {
                head
            } else {
                point(args, "tail")?.ok_or_else(|| refused("missing", "give tail: [x, y]"))?
            };
            let strength = num(args, "strength")?.unwrap_or_else(|| strength_for(head, tail));
            let b = Bone {
                bone: bone.to_string(),
                layer,
                up,
                head,
                tail,
                pin,
                strength,
                region: None,
                limit: None,
                vset: vref(doc, args)?,
            };
            let out = bone_json(&b);
            doc.skeleton.add(b).map_err(said)?;
            Ok(out)
        }
        "bone_sketch" => {
            let layer = match opt_text(args, "up") {
                Some(u) => doc.skeleton.bones[bone_index(doc, u)?].layer.clone(),
                None => layer_of(doc, args)?,
            };
            let prefix = text(args, "prefix")?;
            let Some(Value::Array(items)) = args.get("points") else {
                return Err(refused("missing", "give points: [[x, y], ...]"));
            };
            if items.len() < 2 || items.len() > MAX_SKETCH + 1 {
                return Err(refused(
                    "bad_sketch",
                    format!("a sketch is 2 to {} points", MAX_SKETCH + 1),
                ));
            }
            let mut pts = Vec::with_capacity(items.len());
            for (k, v) in items.iter().enumerate() {
                let p = point(&json!({ "p": v }), "p")?
                    .ok_or_else(|| refused("bad_point", format!("point {k} is [x, y]")))?;
                pts.push(p);
            }
            let mut up = opt_text(args, "up").map(str::to_string);
            let vset = vref(doc, args)?;
            let mut made = Vec::new();
            for (k, pair) in pts.windows(2).enumerate() {
                let bone = format!("{prefix}-{}", k + 1);
                fresh_id(model, doc, &bone)?;
                doc.skeleton
                    .add(Bone {
                        bone: bone.clone(),
                        layer: layer.clone(),
                        up: up.clone(),
                        head: pair[0],
                        tail: pair[1],
                        pin: false,
                        strength: strength_for(pair[0], pair[1]),
                        region: None,
                        limit: None,
                        vset: vset.clone(),
                    })
                    .map_err(said)?;
                up = Some(bone.clone());
                made.push(bone);
            }
            Ok(json!({"bones": made}))
        }
        "bone_set" => {
            let bone = text(args, "bone")?;
            let i = bone_index(doc, bone)?;
            if let Some(h) = point(args, "head")? {
                doc.skeleton.bones[i].head = h;
            }
            if let Some(t) = point(args, "tail")? {
                doc.skeleton.bones[i].tail = t;
            }
            if let Some(p) = args.get("pin").and_then(Value::as_bool) {
                doc.skeleton.bones[i].pin = p;
                if p {
                    doc.skeleton.bones[i].tail = doc.skeleton.bones[i].head;
                }
            }
            doc.skeleton.check().map_err(said)?;
            Ok(bone_json(&doc.skeleton.bones[i]))
        }
        "bone_parent" => {
            let bone = text(args, "bone")?;
            doc.skeleton
                .set_up(bone, opt_text(args, "up"))
                .map_err(said)?;
            Ok(json!({"bone": bone, "up": opt_text(args, "up")}))
        }
        "bone_remove" => {
            let bone = text(args, "bone")?;
            doc.forget_bone(bone).map_err(said)?;
            Ok(json!({"removed": bone}))
        }
        "strength_set" => {
            let bone = text(args, "bone")?;
            let i = bone_index(doc, bone)?;
            let s = num(args, "strength")?.ok_or_else(|| refused("missing", "give strength"))?;
            doc.skeleton.bones[i].strength = s;
            doc.skeleton.check().map_err(said)?;
            Ok(json!({"bone": bone, "strength": s}))
        }
        "region_set" => {
            let bone = text(args, "bone")?;
            let i = bone_index(doc, bone)?;
            if args.get("clear").and_then(Value::as_bool) == Some(true) {
                doc.skeleton.bones[i].region = None;
                return Ok(json!({"bone": bone, "region": null}));
            }
            let b = &doc.skeleton.bones[i];
            let mid = b.point_at(0.5);
            let was = b.region.unwrap_or(Region {
                center: mid,
                rx: (b.length() / 2.0).max(1.0),
                ry: b.strength.max(1.0),
                angle: b.angle(),
                fade: b.strength * 0.5,
            });
            let region = Region {
                center: point(args, "center")?.unwrap_or(was.center),
                rx: num(args, "rx")?.unwrap_or(was.rx),
                ry: num(args, "ry")?.unwrap_or(was.ry),
                angle: num(args, "angle")?.map_or(was.angle, f32::to_radians),
                fade: num(args, "fade")?.unwrap_or(was.fade),
            };
            region.check().map_err(said)?;
            doc.skeleton.bones[i].region = Some(region);
            Ok(json!({"bone": bone, "region": region}))
        }
        "bind" => {
            let points = match args.get("points") {
                Some(Value::Array(items)) => {
                    let mut p: Vec<u32> = items
                        .iter()
                        .map(|v| {
                            v.as_u64()
                                .and_then(|n| u32::try_from(n).ok())
                                .ok_or_else(|| refused("bad_points", "points are vertex numbers"))
                        })
                        .collect::<PyResult<_>>()?;
                    p.sort_unstable();
                    p.dedup();
                    p
                }
                _ => Vec::new(),
            };
            bind(
                doc,
                Binding {
                    node: text(args, "node")?.to_string(),
                    mode: mode(text(args, "mode")?)?,
                    bones: names(args, "bones")?,
                    points,
                    at: num(args, "at")?.unwrap_or(0.0),
                    smooth: args.get("smooth").and_then(Value::as_bool).unwrap_or(true),
                    vset: vref(doc, args)?,
                    weights: Vec::new(),
                },
            )
        }
        "follow_set" => bind(
            doc,
            Binding {
                node: text(args, "node")?.to_string(),
                mode: Mode::Follow,
                bones: vec![text(args, "bone")?.to_string()],
                points: Vec::new(),
                at: num(args, "at")?.unwrap_or(1.0),
                smooth: true,
                vset: vref(doc, args)?,
                weights: Vec::new(),
            },
        ),
        "joint_patch" => bind(
            doc,
            Binding {
                node: text(args, "node")?.to_string(),
                mode: Mode::Patch,
                bones: names(args, "bones")?,
                points: Vec::new(),
                at: 0.0,
                smooth: true,
                vset: vref(doc, args)?,
                weights: Vec::new(),
            },
        ),
        "unbind" => {
            let node = text(args, "node")?;
            let before = doc.bindings.len();
            let only = vref(doc, args)?;
            doc.bindings.retain(|b| {
                b.node != node || only.as_ref().is_some_and(|o| b.vset.as_ref() != Some(o))
            });
            Ok(json!({"node": node, "unbound": before != doc.bindings.len()}))
        }
        "pose_bone" => {
            let bone = text(args, "bone")?.to_string();
            let i = bone_index(doc, &bone)?;
            if rig_mode(args)? {
                pose_rig(doc, i, args)
            } else {
                pose_animate(doc, &bone, args)
            }
        }
        "limit_set" => {
            let id = text(args, "node")?;
            let limit = if args.get("clear").and_then(Value::as_bool) == Some(true) {
                None
            } else {
                let lo = num(args, "min")?.ok_or_else(|| refused("missing", "give min"))?;
                let hi = num(args, "max")?.ok_or_else(|| refused("missing", "give max"))?;
                Some([lo.to_radians(), hi.to_radians()])
            };
            check_limit(limit).map_err(said)?;
            if let Some(i) = doc.skeleton.index(id) {
                doc.skeleton.bones[i].limit = limit;
            } else if let Some(i) = doc.rig.index(id) {
                doc.rig.nodes[i].limit = limit;
            } else {
                return Err(refused(
                    "no_node",
                    format!("{id} is neither a puppet node nor a bone"),
                ));
            }
            Ok(json!({"node": id, "limit": limit.map(|[a, b]| [a.to_degrees(), b.to_degrees()])}))
        }
        "tip_set" => {
            let node = text(args, "node")?;
            let i = doc
                .rig
                .index(node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            let pivot = doc.rig.nodes[i].pivot;
            let tip = if args.get("clear").and_then(Value::as_bool) == Some(true) {
                None
            } else if let Some(at) = point(args, "at")? {
                Some(at)
            } else {
                let far = art_points(model, base, node).into_iter().max_by(|a, b| {
                    let da = (a[0] - pivot[0]).hypot(a[1] - pivot[1]);
                    let db = (b[0] - pivot[0]).hypot(b[1] - pivot[1]);
                    da.total_cmp(&db)
                });
                Some(far.ok_or_else(|| {
                    refused(
                        "missing",
                        format!("{node} has no art to find a tip on; give at"),
                    )
                })?)
            };
            doc.rig.nodes[i].tip = tip;
            Ok(json!({"node": node, "tip": tip}))
        }
        "collider_set" => {
            let node = text(args, "node")?;
            if doc.rig.index(node).is_none() {
                return Err(refused(
                    "no_node",
                    format!("the rig has no {node}; add it to the puppet first"),
                ));
            }
            let was = doc
                .rig
                .colliders
                .iter()
                .find(|c| c.node == node)
                .map(|c| c.shape)
                .or_else(|| {
                    art_box(model, base, node).map(|(lo, hi)| Shape {
                        center: [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0],
                        rx: (hi[0] - lo[0]) / 2.0 * 0.9,
                        ry: (hi[1] - lo[1]) / 2.0 * 0.9,
                        angle: 0.0,
                    })
                });
            let shape = Shape {
                center: match point(args, "center")? {
                    Some(c) => c,
                    None => was
                        .map(|s| s.center)
                        .ok_or_else(|| refused("missing", "give center: [x, y]"))?,
                },
                rx: num(args, "rx")?
                    .or(was.map(|s| s.rx))
                    .ok_or_else(|| refused("missing", "give rx"))?,
                ry: num(args, "ry")?
                    .or(was.map(|s| s.ry))
                    .ok_or_else(|| refused("missing", "give ry"))?,
                angle: num(args, "angle")?.map_or(was.map_or(0.0, |s| s.angle), f32::to_radians),
            };
            let made = Collider {
                node: node.to_string(),
                shape,
            };
            made.check().map_err(said)?;
            doc.rig.colliders.retain(|c| c.node != node);
            doc.rig.colliders.push(made);
            doc.rig.check().map_err(said)?;
            Ok(json!({"node": node, "collider": shape}))
        }
        "collider_remove" => {
            let node = text(args, "node")?;
            let before = doc.rig.colliders.len();
            doc.rig.colliders.retain(|c| c.node != node);
            Ok(json!({"node": node, "removed": before != doc.rig.colliders.len()}))
        }
        "pose_reset" => {
            let at = frame(args)?;
            let bones: Vec<String> = doc.skeleton.bones.iter().map(|b| b.bone.clone()).collect();
            let how = interp(args)?;
            let rest = Xf::default();
            let mut keyed = 0;
            for bone in &bones {
                for c in Channel::ALL {
                    if doc
                        .timeline
                        .lanes
                        .iter()
                        .any(|l| &l.node == bone && l.channel == c)
                    {
                        doc.timeline
                            .set_key(bone, c, at, c.get(&rest), how)
                            .map_err(said)?;
                        keyed += 1;
                    }
                }
            }
            Ok(json!({"frame": at, "keyed": keyed}))
        }
        other => crate::toonity_weights::edit(model, base, doc, other, args),
    }
}
