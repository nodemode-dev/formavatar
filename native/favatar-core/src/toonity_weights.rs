use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::{Model, NodeId, Puppet};
use favatar_catchlight::toonity_core::skin::FULL;
use favatar_catchlight::toonity_core::{Doc, Mode, Skin, Worlds, solve_posed};
use pyo3::PyResult;
use serde_json::{Value, json};

use crate::error::refused;
use crate::toonity_edit::{num, opt_text, point, said, text};

struct Mesh {
    points: Vec<[f32; 2]>,
    neighbours: Vec<Vec<usize>>,
}

fn mesh(model: &Model, base: &Puppet, node: &str) -> PyResult<Mesh> {
    let id = NodeId::new(node).map_err(|why| refused("bad_node", format!("{node}: {why}")))?;
    let seen = EvaluatedGeometry::new(model, base).map_err(|why| refused("no_mesh", why))?;
    let found = seen
        .mesh(&id)
        .map_err(|_| refused("no_mesh", format!("{node} has no mesh to weight")))?;
    let points: Vec<[f32; 2]> = found.vertices().map(|v| [v.world.x, v.world.y]).collect();
    let mut neighbours = vec![Vec::new(); points.len()];
    for (_, [a, b, c]) in found.triangles() {
        for (x, y) in [(a, b), (b, c), (c, a)] {
            let (x, y) = (x as usize, y as usize);
            if x < points.len() && y < points.len() {
                if !neighbours[x].contains(&y) {
                    neighbours[x].push(y);
                }
                if !neighbours[y].contains(&x) {
                    neighbours[y].push(x);
                }
            }
        }
    }
    Ok(Mesh { points, neighbours })
}

fn pack(row: &[f32]) -> Vec<u16> {
    let total: f32 = row.iter().map(|v| v.max(0.0)).sum();
    if total <= 1e-9 {
        let mut out = vec![0; row.len()];
        if let Some(first) = out.first_mut() {
            *first = FULL;
        }
        return out;
    }
    let scaled: Vec<f32> = row
        .iter()
        .map(|v| v.max(0.0) / total * f32::from(FULL))
        .collect();
    let mut out: Vec<u16> = scaled.iter().map(|v| v.floor() as u16).collect();
    let mut left = u32::from(FULL) - out.iter().map(|&v| u32::from(v)).sum::<u32>();
    let mut order: Vec<usize> = (0..row.len()).collect();
    order.sort_by(|&a, &b| {
        (scaled[b] - scaled[b].floor()).total_cmp(&(scaled[a] - scaled[a].floor()))
    });
    for i in order.into_iter().cycle().take(row.len() * 2) {
        if left == 0 {
            break;
        }
        if out[i] < FULL {
            out[i] += 1;
            left -= 1;
        }
    }
    out
}

fn unpack(row: &[u16]) -> Vec<f32> {
    let total: u32 = row.iter().map(|&v| u32::from(v)).sum();
    row.iter()
        .map(|&v| f32::from(v) / total.max(1) as f32)
        .collect()
}

fn which(doc: &Doc, args: &Value) -> PyResult<usize> {
    let node = text(args, "node")?;
    let set = opt_text(args, "set");
    doc.bindings
        .iter()
        .position(|b| {
            b.node == node
                && match (&b.vset, set) {
                    (None, None) => true,
                    (Some(v), Some(s)) => format!("{}/{}", v.group, v.set) == s,
                    _ => false,
                }
        })
        .ok_or_else(|| {
            refused(
                "not_bound",
                format!("{node} is not bound; bind it to its bones first"),
            )
        })
}

fn rest_skin(doc: &Doc, node: &str) -> PyResult<Skin> {
    let out = solve_posed(doc, 0.0, None, &mut Worlds::default()).map_err(said)?;
    out.skins
        .into_iter()
        .find(|s| s.node == node)
        .ok_or_else(|| refused("not_bound", format!("{node} is not bound in the live set")))
}

fn rows(doc: &Doc, at: usize, mesh: &Mesh) -> PyResult<Vec<Vec<f32>>> {
    let b = &doc.bindings[at];
    if b.mode != Mode::Painted {
        return Err(refused(
            "not_painted",
            format!(
                "{} has no painted weights yet; make them with weights_auto",
                b.node
            ),
        ));
    }
    if b.vertex_count() != mesh.points.len() {
        return Err(refused(
            "mesh_changed",
            format!(
                "{}'s mesh has {} vertices but its weights cover {}; make them again with weights_auto",
                b.node,
                mesh.points.len(),
                b.vertex_count()
            ),
        ));
    }
    Ok(b.weights.chunks(b.bones.len()).map(unpack).collect())
}

fn store(doc: &mut Doc, at: usize, rows: &[Vec<f32>]) {
    let b = &mut doc.bindings[at];
    b.mode = Mode::Painted;
    b.points.clear();
    b.weights = rows.iter().flat_map(|r| pack(r)).collect();
}

fn bone_index(doc: &Doc, at: usize, args: &Value) -> PyResult<usize> {
    let bone = text(args, "bone")?;
    doc.bindings[at]
        .bones
        .iter()
        .position(|b| b == bone)
        .ok_or_else(|| {
            refused(
                "not_bound",
                format!("{} is not bound to {bone}", doc.bindings[at].node),
            )
        })
}

fn give(row: &mut [f32], k: usize, value: f32) {
    let value = value.clamp(0.0, 1.0);
    let others: f32 = row
        .iter()
        .enumerate()
        .filter(|(i, _)| *i != k)
        .map(|(_, v)| *v)
        .sum();
    let n = row.len();
    for (i, v) in row.iter_mut().enumerate() {
        if i == k {
            *v = value;
        } else if others > 1e-6 {
            *v *= (1.0 - value) / others;
        } else if n > 1 {
            *v = (1.0 - value) / (n - 1) as f32;
        }
    }
}

fn swapped(name: &str) -> String {
    for (a, b) in [
        ("-l", "-r"),
        ("_l", "_r"),
        (".l", ".r"),
        ("-L", "-R"),
        ("_L", "_R"),
    ] {
        if let Some(stem) = name.strip_suffix(a) {
            return format!("{stem}{b}");
        }
        if let Some(stem) = name.strip_suffix(b) {
            return format!("{stem}{a}");
        }
    }
    for (a, b) in [("left", "right"), ("Left", "Right")] {
        if name.contains(a) {
            return name.replace(a, b);
        }
        if name.contains(b) {
            return name.replace(b, a);
        }
    }
    name.to_string()
}

fn summary(doc: &Doc, at: usize) -> Value {
    let b = &doc.bindings[at];
    let n = b.bones.len().max(1);
    let count = b.vertex_count().max(1);
    let mean: Vec<f32> = (0..n)
        .map(|k| {
            let s: f32 = b
                .weights
                .chunks(n)
                .map(|r| unpack(r).get(k).copied().unwrap_or(0.0))
                .sum();
            (s / count as f32 * 1000.0).round() / 1000.0
        })
        .collect();
    json!({"node": b.node, "bones": b.bones, "vertices": b.vertex_count(), "mean": mean})
}

pub fn edit(
    model: &Model,
    base: &Puppet,
    doc: &mut Doc,
    op: &str,
    args: &Value,
) -> PyResult<Value> {
    match op {
        "weights_auto" => {
            let at = which(doc, args)?;
            let node = doc.bindings[at].node.clone();
            if !matches!(
                doc.bindings[at].mode,
                Mode::Region | Mode::Flexible | Mode::Painted
            ) {
                return Err(refused(
                    "bad_binding",
                    format!("{node} must be bound by region or flexible to start painted weights"),
                ));
            }
            let mesh = mesh(model, base, &node)?;
            let mut skin = rest_skin(doc, &node)?;
            if skin.mode == Mode::Painted {
                skin.mode = Mode::Region;
            }
            let rows: Vec<Vec<f32>> = mesh.points.iter().map(|&p| skin.weights(p)).collect();
            store(doc, at, &rows);
            doc.check().map_err(said)?;
            Ok(summary(doc, at))
        }
        "weights_get" => {
            let at = which(doc, args)?;
            let node = doc.bindings[at].node.clone();
            let mesh = mesh(model, base, &node)?;
            let rows = rows(doc, at, &mesh)?;
            let round = |v: f32| (v * 1000.0).round() / 1000.0;
            let mut out = summary(doc, at);
            out["weights"] = json!(
                rows.iter()
                    .map(|r| r.iter().map(|&v| round(v)).collect::<Vec<_>>())
                    .collect::<Vec<_>>()
            );
            if args.get("points").and_then(Value::as_bool).unwrap_or(false) {
                out["points"] = json!(mesh.points);
            }
            Ok(out)
        }
        "weights_set" => {
            let at = which(doc, args)?;
            let node = doc.bindings[at].node.clone();
            let mesh = mesh(model, base, &node)?;
            let mut rows = rows(doc, at, &mesh)?;
            let k = bone_index(doc, at, args)?;
            let value =
                num(args, "value")?.ok_or_else(|| refused("missing", "give value, 0 to 1"))?;
            if !(0.0..=1.0).contains(&value) {
                return Err(refused("bad_value", "a weight is 0 to 1"));
            }
            let Some(Value::Array(items)) = args.get("points") else {
                return Err(refused("missing", "give points: the vertex numbers to set"));
            };
            let mut set = 0;
            for v in items {
                let i = v
                    .as_u64()
                    .map(|i| i as usize)
                    .filter(|&i| i < rows.len())
                    .ok_or_else(|| {
                        refused(
                            "bad_points",
                            format!("{node} has vertices 0 to {}", rows.len().saturating_sub(1)),
                        )
                    })?;
                give(&mut rows[i], k, value);
                set += 1;
            }
            store(doc, at, &rows);
            Ok(json!({"node": node, "set": set}))
        }
        "weights_brush" => {
            let at = which(doc, args)?;
            let node = doc.bindings[at].node.clone();
            let mesh = mesh(model, base, &node)?;
            let mut rows = rows(doc, at, &mesh)?;
            let k = bone_index(doc, at, args)?;
            let radius = num(args, "radius")?.unwrap_or(40.0);
            let strength = num(args, "strength")?.unwrap_or(0.5);
            if !(radius > 0.0 && radius <= 10_000.0) || !(0.0..=1.0).contains(&strength) {
                return Err(refused(
                    "bad_brush",
                    "a brush's radius is above 0 and its strength 0 to 1",
                ));
            }
            let how = opt_text(args, "mode").unwrap_or("add");
            let stroke: Vec<[f32; 2]> = match args.get("stroke") {
                Some(Value::Array(items)) if !items.is_empty() && items.len() <= 4096 => items
                    .iter()
                    .map(|p| {
                        let xy = p.as_array().filter(|a| a.len() == 2);
                        xy.and_then(|a| Some([a[0].as_f64()? as f32, a[1].as_f64()? as f32]))
                            .filter(|q| q[0].is_finite() && q[1].is_finite())
                            .ok_or_else(|| {
                                refused("bad_stroke", "a stroke is a list of [x, y] points")
                            })
                    })
                    .collect::<PyResult<_>>()?,
                _ => match point(args, "at")? {
                    Some(p) => vec![p],
                    None => {
                        return Err(refused(
                            "missing",
                            "give stroke: [[x, y], ...], up to 4096 points",
                        ));
                    }
                },
            };
            let reach: Vec<f32> = mesh
                .points
                .iter()
                .map(|p| {
                    stroke
                        .iter()
                        .map(|s| {
                            let t = 1.0 - (p[0] - s[0]).hypot(p[1] - s[1]) / radius;
                            if t <= 0.0 {
                                0.0
                            } else {
                                t * t * (3.0 - 2.0 * t)
                            }
                        })
                        .fold(0.0, f32::max)
                })
                .collect();
            let before = rows.clone();
            let mut touched = 0;
            for (i, f) in reach.iter().enumerate() {
                if *f <= 0.0 {
                    continue;
                }
                touched += 1;
                let w = before[i][k];
                let next = match how {
                    "add" => w + strength * f * (1.0 - w),
                    "subtract" => w - strength * f * w,
                    "smooth" => {
                        let near = &mesh.neighbours[i];
                        if near.is_empty() {
                            w
                        } else {
                            let avg =
                                near.iter().map(|&j| before[j][k]).sum::<f32>() / near.len() as f32;
                            w + strength * f * (avg - w)
                        }
                    }
                    other => {
                        return Err(refused(
                            "bad_brush",
                            format!("{other} is not add, subtract or smooth"),
                        ));
                    }
                };
                give(&mut rows[i], k, next);
            }
            store(doc, at, &rows);
            Ok(json!({"node": node, "touched": touched}))
        }
        "weights_normalize" => {
            let at = which(doc, args)?;
            let node = doc.bindings[at].node.clone();
            let mesh = mesh(model, base, &node)?;
            let mut rows = rows(doc, at, &mesh)?;
            let prune = num(args, "prune")?.unwrap_or(0.0);
            if !(0.0..0.5).contains(&prune) {
                return Err(refused("bad_value", "prune is 0 to under 0.5"));
            }
            let mut pruned = 0;
            for r in &mut rows {
                for v in r.iter_mut() {
                    if *v > 0.0 && *v < prune {
                        *v = 0.0;
                        pruned += 1;
                    }
                }
            }
            store(doc, at, &rows);
            Ok(json!({"node": node, "pruned": pruned}))
        }
        "weights_mirror" => {
            let from = text(args, "from")?.to_string();
            let to = text(args, "node")?.to_string();
            let source_at = which(doc, &json!({"node": from, "set": opt_text(args, "set")}))?;
            let target_at = which(doc, args)?;
            let axis = num(args, "axis")?.unwrap_or(0.0);
            let source_mesh = mesh(model, base, &from)?;
            let target_mesh = mesh(model, base, &to)?;
            let source = rows(doc, source_at, &source_mesh)?;
            let source_bones = doc.bindings[source_at].bones.clone();
            let target_bones = doc.bindings[target_at].bones.clone();
            let map: Vec<usize> = source_bones
                .iter()
                .map(|b| {
                    let want = swapped(b);
                    target_bones.iter().position(|t| *t == want || (*t == *b && from == to)).ok_or_else(|| {
                        refused(
                            "no_counterpart",
                            format!("{to} is not bound to {want}, the mirror of {b}; bind it to the mirrored bones first"),
                        )
                    })
                })
                .collect::<PyResult<_>>()?;
            let mirrored: Vec<Vec<f32>> = target_mesh
                .points
                .iter()
                .map(|p| {
                    let q = [2.0 * axis - p[0], p[1]];
                    let near = source_mesh
                        .points
                        .iter()
                        .enumerate()
                        .min_by(|a, b| {
                            let da = (a.1[0] - q[0]).hypot(a.1[1] - q[1]);
                            let db = (b.1[0] - q[0]).hypot(b.1[1] - q[1]);
                            da.total_cmp(&db)
                        })
                        .map_or(0, |(i, _)| i);
                    let mut row = vec![0.0; target_bones.len()];
                    for (s, &t) in map.iter().enumerate() {
                        row[t] += source[near][s];
                    }
                    row
                })
                .collect();
            store(doc, target_at, &mirrored);
            doc.check().map_err(said)?;
            Ok(summary(doc, target_at))
        }
        other => crate::toonity_actions::edit(model, doc, other, args),
    }
}
