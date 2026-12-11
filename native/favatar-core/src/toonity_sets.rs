use catchlight_core::Model;
use favatar_catchlight::toonity_core::{Doc, Kind, Shown, VGroup, VSet};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{frame, said, text};

fn group_index(doc: &Doc, name: &str) -> PyResult<usize> {
    doc.vgroups
        .iter()
        .position(|g| g.name == name)
        .ok_or_else(|| {
            refused(
                "no_group",
                format!("there is no Vitruvian Bones group {name}"),
            )
        })
}

fn strings(args: &Value, key: &str) -> PyResult<Vec<String>> {
    match args.get(key) {
        Some(Value::Array(items)) => items
            .iter()
            .map(|v| {
                v.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| refused("bad_list", format!("{key} are names")))
            })
            .collect(),
        _ => Err(refused("missing", format!("give {key}"))),
    }
}

fn check(doc: &Doc) -> PyResult<()> {
    doc.check().map_err(said)
}

pub fn edit(model: &Model, doc: &mut Doc, op: &str, args: &Value) -> PyResult<Value> {
    match op {
        "vitruvian_make" => {
            let name = text(args, "group")?.to_string();
            if doc.vgroups.iter().any(|g| g.name == name) {
                return Err(refused(
                    "duplicate_group",
                    format!("there is already a Vitruvian Bones group {name}"),
                ));
            }
            let sets = strings(args, "sets")?
                .into_iter()
                .map(|s| VSet {
                    name: s,
                    shows: Vec::new(),
                })
                .collect();
            doc.vgroups.push(VGroup {
                name: name.clone(),
                sets,
            });
            check(doc)?;
            Ok(json!({"group": name}))
        }
        "vitruvian_add" => {
            let g = group_index(doc, text(args, "group")?)?;
            let set = text(args, "set")?.to_string();
            doc.vgroups[g].sets.push(VSet {
                name: set.clone(),
                shows: Vec::new(),
            });
            check(doc)?;
            Ok(json!({"group": doc.vgroups[g].name, "set": set}))
        }
        "vitruvian_show" => {
            let g = group_index(doc, text(args, "group")?)?;
            let set = text(args, "set")?;
            let node = text(args, "node")?.to_string();
            let drawing = text(args, "shown")?.to_string();
            let sw = doc
                .rig
                .node(&node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            if sw.kind != Kind::Switch || !sw.drawings.contains(&drawing) {
                return Err(refused(
                    "no_drawing",
                    format!("{node} is not a switch with a drawing {drawing}"),
                ));
            }
            let s = doc.vgroups[g]
                .sets
                .iter_mut()
                .find(|s| s.name == set)
                .ok_or_else(|| refused("no_set", format!("there is no set {set}")))?;
            s.shows.retain(|x| x.node != node);
            s.shows.push(Shown {
                node: node.clone(),
                drawing: drawing.clone(),
            });
            check(doc)?;
            Ok(json!({"set": set, "node": node, "shown": drawing}))
        }
        "vitruvian_remove" => {
            let g = group_index(doc, text(args, "group")?)?;
            let name = doc.vgroups.remove(g).name;
            for b in &mut doc.skeleton.bones {
                if b.vset.as_ref().is_some_and(|r| r.group == name) {
                    b.vset = None;
                }
            }
            doc.bindings
                .retain(|b| b.vset.as_ref().is_none_or(|r| r.group != name));
            doc.timeline.forget(&name);
            check(doc)?;
            Ok(json!({"removed": name}))
        }
        "key_vitruvian" => {
            let g = group_index(doc, text(args, "group")?)?;
            let set = text(args, "set")?;
            if !doc.vgroups[g].sets.iter().any(|s| s.name == set) {
                return Err(refused("no_set", format!("there is no set {set}")));
            }
            let at = frame(args)?;
            let group = doc.vgroups[g].name.clone();
            doc.timeline.set_exposure(&group, at, set).map_err(said)?;
            Ok(json!({"group": group, "set": set, "frame": at}))
        }
        "exposure_keys" => {
            let node = text(args, "node")?.to_string();
            let sw = doc
                .rig
                .node(&node)
                .ok_or_else(|| refused("no_node", format!("the rig has no {node}")))?;
            if sw.kind != Kind::Switch {
                return Err(refused("not_a_switch", format!("{node} is not a switch")));
            }
            let drawings = sw.drawings.clone();
            let Some(Value::Array(keys)) = args.get("keys") else {
                return Err(refused("missing", "give keys: [{frame, drawing}]"));
            };
            let mut parsed = Vec::with_capacity(keys.len());
            for k in keys {
                let f = k
                    .get("frame")
                    .and_then(Value::as_u64)
                    .and_then(|v| u32::try_from(v).ok())
                    .ok_or_else(|| refused("bad_frame", "each key has a whole frame"))?;
                let d = k
                    .get("drawing")
                    .and_then(Value::as_str)
                    .filter(|d| drawings.iter().any(|x| x == d))
                    .ok_or_else(|| {
                        refused(
                            "no_drawing",
                            format!("each key shows one of {node}'s drawings"),
                        )
                    })?;
                parsed.push((f, d.to_string()));
            }
            if let (Some(lo), Some(hi)) = (
                parsed.iter().map(|p| p.0).min(),
                parsed.iter().map(|p| p.0).max(),
            ) && let Some(x) = doc.timeline.exposures.iter_mut().find(|x| x.node == node)
            {
                x.keys.retain(|k| k.frame < lo || k.frame > hi);
            }
            for (f, d) in &parsed {
                doc.timeline.set_exposure(&node, *f, d).map_err(said)?;
            }
            Ok(json!({"node": node, "keys": parsed.len()}))
        }
        other => {
            let _ = model;
            Err(refused(
                "unknown_op",
                format!("Toonity has no edit {other}"),
            ))
        }
    }
}
