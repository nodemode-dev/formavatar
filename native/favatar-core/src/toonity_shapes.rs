use catchlight_core::{Model, NodeId};
use favatar_catchlight::cutout::{add_flat_part, recolour};
use favatar_catchlight::toonity_core::shapes::lane_id;
use favatar_catchlight::toonity_core::{
    Channel, Doc, Kind, Op, Prim, PrimKind, RigNode, ShapeLayer,
};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, interp, num, opt_text, point, said, text};

fn solid(color: [f32; 4]) -> PyResult<Vec<u8>> {
    let px: Vec<u8> = (0..16)
        .flat_map(|_| color.map(|c| (c.clamp(0.0, 1.0) * 255.0).round() as u8))
        .collect();
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, 4, 4);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut w = enc
            .write_header()
            .map_err(|why| refused("png_failed", why.to_string()))?;
        w.write_image_data(&px)
            .map_err(|why| refused("png_failed", why.to_string()))?;
    }
    Ok(out)
}

fn color(args: &Value) -> PyResult<[f32; 4]> {
    let Some(Value::Array(c)) = args.get("color") else {
        return Err(refused("missing", "give color: [r, g, b, a], each 0 to 1"));
    };
    let v: Vec<f32> = c
        .iter()
        .filter_map(Value::as_f64)
        .map(|v| v as f32)
        .collect();
    match v.as_slice() {
        [r, g, b] => Ok([*r, *g, *b, 1.0]),
        [r, g, b, a] => Ok([*r, *g, *b, *a]),
        _ => Err(refused(
            "bad_color",
            "a colour is [r, g, b] or [r, g, b, a], each 0 to 1",
        )),
    }
    .and_then(|c| {
        if c.iter().all(|x| (0.0..=1.0).contains(x)) {
            Ok(c)
        } else {
            Err(refused("bad_color", "each colour channel is 0 to 1"))
        }
    })
}

fn prim(v: &Value) -> PyResult<Prim> {
    let mut p: Prim =
        serde_json::from_value(v.clone()).map_err(|why| refused("bad_shape", why.to_string()))?;
    p.angle = p.angle.to_radians();
    p.check().map_err(said)?;
    Ok(p)
}

fn bounds(prims: &[Prim]) -> [f32; 4] {
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in prims {
        let pts: Vec<[f32; 2]> = match p.kind {
            PrimKind::Polygon => p.points.clone(),
            PrimKind::Ellipse => {
                let r = p.size[0].max(p.size[1]);
                vec![
                    [p.center[0] - r, p.center[1] - r],
                    [p.center[0] + r, p.center[1] + r],
                ]
            }
            PrimKind::Rect => {
                let r = p.size[0].hypot(p.size[1]);
                vec![
                    [p.center[0] - r, p.center[1] - r],
                    [p.center[0] + r, p.center[1] + r],
                ]
            }
        };
        for q in pts {
            b = [
                b[0].min(q[0]),
                b[1].min(q[1]),
                b[2].max(q[0]),
                b[3].max(q[1]),
            ];
        }
    }
    let m = (b[2] - b[0]).max(b[3] - b[1]) * 0.25 + 10.0;
    [b[0] - m, b[1] - m, b[2] + m, b[3] + m]
}

fn layer(doc: &mut Doc, node: &str) -> PyResult<usize> {
    doc.shapes
        .iter()
        .position(|s| s.node == node)
        .ok_or_else(|| refused("no_shape", format!("{node} is not a shape layer")))
}

pub fn model_edit(model: &mut Model, doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "shape_add" => {
            let node = text(args, "node")?.to_string();
            if doc.rig.index(&node).is_some()
                || NodeId::new(&node)
                    .ok()
                    .is_some_and(|id| model.node(&id).is_some())
            {
                return Err(refused(
                    "duplicate_node",
                    format!("{node} already names a part or node"),
                ));
            }
            let Some(Value::Array(items)) = args.get("prims") else {
                return Err(refused("missing", "give prims: the shapes to combine"));
            };
            if items.is_empty() {
                return Err(refused("missing", "a shape layer needs at least one shape"));
            }
            let prims = items.iter().map(prim).collect::<PyResult<Vec<_>>>()?;
            let area = match args.get("area") {
                Some(Value::Array(a)) if a.len() == 4 => {
                    let v: Vec<f32> = a
                        .iter()
                        .filter_map(Value::as_f64)
                        .map(|x| x as f32)
                        .collect();
                    [v[0], v[1], v[2], v[3]]
                }
                _ => bounds(&prims),
            };
            let col = color(args)?;
            let z = num(args, "z")?.unwrap_or(0.0);
            add_flat_part(model, &node, area, z, solid(col)?)
                .map_err(|why| refused("shape_failed", why))?;
            doc.rig
                .add(RigNode {
                    node: node.clone(),
                    kind: Kind::Part,
                    parent: opt_text(args, "parent").map(str::to_string),
                    pivot: [(area[0] + area[2]) / 2.0, (area[1] + area[3]) / 2.0],
                    ..RigNode::default()
                })
                .map_err(said)?;
            doc.shapes.push(ShapeLayer {
                node: node.clone(),
                color: col,
                prims,
            });
            doc.check().map_err(said)?;
            Ok(json!({"node": node, "area": area}))
        }
        "shape_style_set" => {
            let node = text(args, "node")?.to_string();
            let i = layer(doc, &node)?;
            let col = color(args)?;
            let png = solid(col)?;
            let mut serial = 1;
            while let Err(why) = recolour(model, &node, png.clone(), serial) {
                serial += 1;
                if serial > 100_000 {
                    return Err(refused("shape_failed", why));
                }
            }
            doc.shapes[i].color = col;
            Ok(json!({"node": node, "color": col}))
        }
        other => Err(refused(
            "unknown_op",
            format!("Toonity has no edit {other}"),
        )),
    }
}

pub fn edit(doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "shape_prim_add" => {
            let node = text(args, "node")?.to_string();
            let i = layer(doc, &node)?;
            let p = prim(
                args.get("prim")
                    .ok_or_else(|| refused("missing", "give prim"))?,
            )?;
            let id = p.id.clone();
            doc.shapes[i].prims.push(p);
            doc.check().map_err(said)?;
            Ok(json!({"node": node, "added": id}))
        }
        "shape_prim_set" => {
            let node = text(args, "node")?.to_string();
            let i = layer(doc, &node)?;
            let id = text(args, "id")?;
            let p = doc.shapes[i]
                .prims
                .iter_mut()
                .find(|p| p.id == id)
                .ok_or_else(|| refused("no_shape", format!("{node} has no shape {id}")))?;
            if let Some(c) = point(args, "center")? {
                p.center = c;
            }
            if let Some(s) = point(args, "size")? {
                p.size = s;
            }
            if let Some(a) = num(args, "angle")? {
                p.angle = a.to_radians();
            }
            if let Some(o) = opt_text(args, "op") {
                p.op = match o {
                    "union" => Op::Union,
                    "subtract" => Op::Subtract,
                    "intersect" => Op::Intersect,
                    "blend" => Op::Blend,
                    other => {
                        return Err(refused(
                            "bad_op",
                            format!("{other} is not union, subtract, intersect or blend"),
                        ));
                    }
                };
            }
            if let Some(s) = num(args, "soft")? {
                p.soft = s;
            }
            p.check().map_err(said)?;
            Ok(json!({"node": node, "id": id}))
        }
        "shape_prim_remove" => {
            let node = text(args, "node")?.to_string();
            let i = layer(doc, &node)?;
            let id = text(args, "id")?;
            if doc.shapes[i].prims.len() <= 1 {
                return Err(refused(
                    "last_shape",
                    "a shape layer keeps at least one shape; remove the layer instead",
                ));
            }
            doc.shapes[i].prims.retain(|p| p.id != id);
            doc.timeline.forget(&lane_id(&node, id));
            Ok(json!({"node": node, "removed": id}))
        }
        "key_shape" => {
            let node = text(args, "node")?.to_string();
            let i = layer(doc, &node)?;
            let id = text(args, "id")?;
            if !doc.shapes[i].prims.iter().any(|p| p.id == id) {
                return Err(refused("no_shape", format!("{node} has no shape {id}")));
            }
            let lane = lane_id(&node, id);
            let at = frame(args)?;
            let how = interp(args)?;
            let mut keyed = 0;
            for (key, channel, unit) in [
                ("x", Channel::MoveX, 1.0),
                ("y", Channel::MoveY, 1.0),
                ("angle", Channel::Angle, std::f32::consts::PI / 180.0),
                ("sx", Channel::ScaleX, 1.0),
                ("sy", Channel::ScaleY, 1.0),
            ] {
                if let Some(v) = num(args, key)? {
                    doc.timeline
                        .set_key(&lane, channel, at, v * unit, how)
                        .map_err(said)?;
                    keyed += 1;
                }
            }
            if keyed == 0 {
                return Err(refused("nothing", "give x, y, angle, sx or sy"));
            }
            Ok(json!({"node": node, "id": id, "frame": at, "keyed": keyed}))
        }
        other => Err(refused(
            "unknown_op",
            format!("Toonity has no edit {other}"),
        )),
    }
}
