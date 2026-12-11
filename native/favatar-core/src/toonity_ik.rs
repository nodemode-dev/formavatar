use catchlight_core::Model;
use favatar_catchlight::toonity_core::actions::{CAMERA, sample};
use favatar_catchlight::toonity_core::deformers::lane_id as point_lane;
use favatar_catchlight::toonity_core::ik::{Ik, Spring, lane_id};
use favatar_catchlight::toonity_core::{Channel, Doc, Worlds, solve_posed};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, interp, num, opt_text, point, rig_mode, said, text};

fn chain(doc: &Doc, name: &str) -> PyResult<usize> {
    doc.iks
        .iter()
        .position(|ik| ik.name == name)
        .ok_or_else(|| refused("no_ik", format!("there is no IK chain {name}")))
}

fn end_at(doc: &Doc, ik: &Ik, at: u32) -> PyResult<[f32; 2]> {
    let out = solve_posed(doc, at as f32, None, &mut Worlds::default()).map_err(said)?;
    let last = ik.bones.last().map(String::as_str).unwrap_or_default();
    out.bones
        .iter()
        .find(|b| b.bone == last)
        .map(|b| b.tail)
        .ok_or_else(|| refused("no_bone", format!("the skeleton has no {last}")))
}

pub fn edit(model: &Model, doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "ik_add" => {
            let name = text(args, "name")?.to_string();
            let bones: Vec<String> = match args.get("bones") {
                Some(Value::Array(items)) => items
                    .iter()
                    .map(|v| {
                        v.as_str()
                            .map(str::to_string)
                            .ok_or_else(|| refused("bad_ik", "bones are names"))
                    })
                    .collect::<PyResult<_>>()?,
                _ => return Err(refused("missing", "give bones: the chain, root first")),
            };
            let bend = num(args, "bend")?.unwrap_or(1.0);
            let mut ik = Ik {
                name: name.clone(),
                bones,
                target: [0.0, 0.0],
                bend,
                nailed: false,
                keep: opt_text(args, "keep").map(str::to_string),
                stretch: args
                    .get("stretch")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
            };
            ik.target = match point(args, "target")? {
                Some(p) => p,
                None => {
                    let last = ik.bones.last().cloned().unwrap_or_default();
                    doc.skeleton
                        .index(&last)
                        .map(|i| doc.skeleton.bones[i].tail)
                        .ok_or_else(|| refused("no_bone", format!("the skeleton has no {last}")))?
                }
            };
            doc.iks.push(ik);
            doc.check().map_err(said)?;
            Ok(json!({"ik": name}))
        }
        "ik_remove" => {
            let name = text(args, "name")?;
            let i = chain(doc, name)?;
            doc.iks.remove(i);
            doc.timeline.forget(&lane_id(name));
            for a in &mut doc.actions {
                a.timeline.forget(&lane_id(name));
            }
            Ok(json!({"removed": name}))
        }
        "ik_set" => {
            let name = text(args, "name")?;
            let i = chain(doc, name)?;
            if let Some(b) = num(args, "bend")? {
                doc.iks[i].bend = b;
            }
            if let Some(s) = args.get("stretch").and_then(Value::as_bool) {
                doc.iks[i].stretch = s;
            }
            if let Some(n) = args.get("nailed").and_then(Value::as_bool) {
                doc.iks[i].nailed = n;
            }
            doc.check().map_err(said)?;
            Ok(json!({"ik": name, "bend": doc.iks[i].bend, "nailed": doc.iks[i].nailed}))
        }
        "ik_target_set" => {
            let name = text(args, "name")?.to_string();
            let i = chain(doc, &name)?;
            let at = point(args, "at")?.ok_or_else(|| refused("missing", "give at: [x, y]"))?;
            if rig_mode(args)? || doc.iks[i].nailed {
                doc.iks[i].target = at;
                return Ok(json!({"ik": name, "target": at}));
            }
            let f = frame(args)?;
            let how = interp(args)?;
            let rest = doc.iks[i].target;
            let lane = lane_id(&name);
            doc.timeline
                .set_key(&lane, Channel::MoveX, f, at[0] - rest[0], how)
                .map_err(said)?;
            doc.timeline
                .set_key(&lane, Channel::MoveY, f, at[1] - rest[1], how)
                .map_err(said)?;
            Ok(json!({"ik": name, "frame": f, "at": at}))
        }
        "ik_weight_set" => {
            let name = text(args, "name")?.to_string();
            chain(doc, &name)?;
            let w =
                num(args, "weight")?.ok_or_else(|| refused("missing", "give weight, 0 to 1"))?;
            if !(0.0..=1.0).contains(&w) {
                return Err(refused("bad_value", "an IK weight is 0 to 1"));
            }
            let f = frame(args)?;
            doc.timeline
                .set_key(&lane_id(&name), Channel::Opacity, f, w, interp(args)?)
                .map_err(said)?;
            Ok(json!({"ik": name, "frame": f, "weight": w}))
        }
        "nail" => {
            let name = text(args, "name")?.to_string();
            let i = chain(doc, &name)?;
            let at = match point(args, "at")? {
                Some(p) => p,
                None => end_at(doc, &doc.iks[i], frame(args)?)?,
            };
            doc.iks[i].target = at;
            doc.iks[i].nailed = true;
            Ok(json!({"ik": name, "nailed": at}))
        }
        "unnail" => {
            let name = text(args, "name")?.to_string();
            let i = chain(doc, &name)?;
            doc.iks[i].nailed = false;
            Ok(json!({"ik": name, "nailed": false}))
        }
        "pose_get" => {
            let at = num(args, "frame")?.unwrap_or(0.0);
            let out = solve_posed(doc, at, None, &mut Worlds::default()).map_err(said)?;
            let bones: Vec<Value> = out
                .bones
                .iter()
                .map(|b| json!({"bone": b.bone, "head": b.head, "tail": b.tail, "live": b.live}))
                .collect();
            let iks: Vec<Value> = doc
                .iks
                .iter()
                .map(|ik| {
                    let last = ik.bones.last().map(String::as_str).unwrap_or_default();
                    let end = out.bones.iter().find(|b| b.bone == last).map(|b| b.tail);
                    json!({"name": ik.name, "end": end, "nailed": ik.nailed})
                })
                .collect();
            let sampled = sample(doc, at);
            let curves: Vec<Value> = doc
                .deformers
                .iter()
                .map(|d| {
                    let pts: Vec<[f32; 2]> = d
                        .points
                        .iter()
                        .enumerate()
                        .map(|(i, p)| {
                            let xf = sampled.xf(&point_lane(&d.name, i));
                            [p[0] + xf.x, p[1] + xf.y]
                        })
                        .collect();
                    json!({"name": d.name, "node": d.node, "points": pts})
                })
                .collect();
            Ok(json!({"frame": at, "bones": bones, "iks": iks, "curves": curves}))
        }
        "camera_set" => {
            let f = frame(args)?;
            let how = interp(args)?;
            let mut keyed = 0;
            for (key, channel, unit) in [
                ("x", Channel::MoveX, 1.0),
                ("y", Channel::MoveY, 1.0),
                ("zoom", Channel::ScaleX, 1.0),
                ("angle", Channel::Angle, std::f32::consts::PI / 180.0),
            ] {
                if let Some(v) = num(args, key)? {
                    if key == "zoom" && !(0.05..=20.0).contains(&v) {
                        return Err(refused("bad_value", "a camera zoom is 0.05 to 20"));
                    }
                    doc.timeline
                        .set_key(CAMERA, channel, f, v * unit, how)
                        .map_err(said)?;
                    keyed += 1;
                }
            }
            if keyed == 0 {
                return Err(refused("nothing", "give x, y, zoom or angle"));
            }
            Ok(json!({"camera": f, "keyed": keyed}))
        }
        "lane_set" => {
            let node = text(args, "node")?.to_string();
            let mut found = 0;
            for l in doc.timeline.lanes.iter_mut().filter(|l| l.node == node) {
                let name = format!("{:?}", l.channel).to_lowercase();
                if let Some(c) = opt_text(args, "channel")
                    && c.replace('_', "") != name
                {
                    continue;
                }
                if let Some(e) = num(args, "every")? {
                    if !(1.0..=12.0).contains(&e) {
                        return Err(refused("bad_value", "every is 1 (every frame) to 12"));
                    }
                    l.every = e as u32;
                }
                if let Some(m) = args.get("muted").and_then(Value::as_bool) {
                    l.muted = m;
                }
                found += 1;
            }
            if found == 0 {
                return Err(refused(
                    "no_lane",
                    format!("{node} has no keyed channels to change"),
                ));
            }
            Ok(json!({"node": node, "lanes": found}))
        }
        "level_set" => {
            let bone = text(args, "bone")?.to_string();
            doc.levels.retain(|b| *b != bone);
            let on = args.get("on").and_then(Value::as_bool).unwrap_or(true);
            if on {
                doc.levels.push(bone.clone());
            }
            doc.check().map_err(said)?;
            Ok(json!({"bone": bone, "independent": on}))
        }
        "spring_set" => {
            let bone = text(args, "bone")?.to_string();
            doc.springs.retain(|s| s.bone != bone);
            if args.get("clear").and_then(Value::as_bool).unwrap_or(false) {
                return Ok(json!({"bone": bone, "spring": null}));
            }
            let stiffness = num(args, "stiffness")?.unwrap_or(120.0);
            let damping = num(args, "damping")?.unwrap_or(8.0);
            doc.springs.push(Spring {
                bone: bone.clone(),
                stiffness,
                damping,
            });
            doc.check().map_err(said)?;
            Ok(json!({"bone": bone, "stiffness": stiffness, "damping": damping}))
        }
        other => crate::toonity_controls::edit(model, doc, other, args),
    }
}
