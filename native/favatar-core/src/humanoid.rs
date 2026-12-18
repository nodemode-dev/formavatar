use catchlight_core::{Model, NodeId, ParamId, Puppet};
use catchlight_extension_expressions::authoring as faces;
use catchlight_extension_expressions::{Group, Setting};
use catchlight_extension_humanoid::authoring::{self, ControlNames, MarkKeys};
use catchlight_extension_humanoid::{CONTROLS, ControlMapping, Humanoid, control};
use pyo3::PyResult;

use crate::error::refused;

const ALIASES: [(&str, &str); 10] = [
    ("blush", "face_blush"),
    ("brow_left_height", "eyebrow_left_height"),
    ("brow_right_height", "eyebrow_right_height"),
    ("brow_left_inner_height", "eyebrow_left_inner_height"),
    ("brow_right_inner_height", "eyebrow_right_inner_height"),
    ("cheek_left_raise", "cheek_raise_left"),
    ("cheek_right_raise", "cheek_raise_right"),
    ("lip_lower_drop", "lip_lower_height"),
    ("mouth_smile", "mouth_expression"),
    ("teeth_upper_raise", "teeth_upper_height"),
];

pub fn other_name(name: &str) -> Option<&'static str> {
    ALIASES.iter().find_map(|(standard, old)| {
        if *standard == name {
            Some(*old)
        } else if *old == name {
            Some(*standard)
        } else {
            None
        }
    })
}

const ZONES: [(&str, &str); 2] = [("head", "mg-head"), ("full_body", "mg-body")];

fn param_named(model: &Model, name: &str) -> Option<ParamId> {
    let id = ParamId::new(name).ok()?;
    model.param(&id).map(|_| id)
}

fn mapping(model: &Model, name: &str) -> Option<ControlMapping> {
    model
        .extension::<Humanoid>()
        .ok()
        .and_then(|h| h.mapping(name))
}

fn has_zone(model: &Model, name: &str) -> bool {
    model
        .extension::<Humanoid>()
        .ok()
        .is_some_and(|h| h.zone(name).is_some())
}

pub struct Standard {
    pub controls: Vec<(String, String)>,
    pub zones: Vec<(String, String)>,
}

pub fn map_standard(model: &mut Model) -> PyResult<Standard> {
    let mut done = Standard {
        controls: Vec::new(),
        zones: Vec::new(),
    };
    for c in &CONTROLS {
        if mapping(model, c.name).is_some() {
            continue;
        }
        let alias = ALIASES.iter().find(|(k, _)| *k == c.name).map(|(_, v)| *v);
        let Some(param) =
            param_named(model, c.name).or_else(|| alias.and_then(|a| param_named(model, a)))
        else {
            continue;
        };
        authoring::map(model, c.name, &param, None, ControlNames::StandardOnly)
            .map_err(|why| refused("map_failed", why))?;
        done.controls
            .push((c.name.to_string(), param.as_str().to_string()));
    }
    for (zone, node) in ZONES {
        let Ok(id) = NodeId::new(node) else { continue };
        if has_zone(model, zone) || model.node(&id).is_none() {
            continue;
        }
        authoring::mark_zone(model, zone, &[id], MarkKeys::StandardOrCustom)
            .map_err(|why| refused("zone_failed", why))?;
        done.zones.push((zone.to_string(), node.to_string()));
    }
    Ok(done)
}

pub fn map_one(model: &mut Model, name: &str, param: &str) -> PyResult<[f32; 3]> {
    let Some(id) = param_named(model, param) else {
        return Err(refused(
            "unknown_param",
            format!("the character has no param {param}"),
        ));
    };
    authoring::map(model, name, &id, None, ControlNames::StandardOnly)
        .map(|m| m.mapping.stops)
        .map_err(|why| refused("map_failed", why))
}

pub fn unmap_one(model: &mut Model, name: &str) -> PyResult<String> {
    authoring::unmap(model, name)
        .map(|m| m.param.as_str().to_string())
        .map_err(|why| refused("not_mapped", why))
}

pub fn control_value(stops: [f32; 3], value: f32) -> f32 {
    let [low, mid, high] = stops;
    let t = if value >= mid {
        if (high - mid).abs() > f32::EPSILON {
            (value - mid) / (high - mid)
        } else {
            0.0
        }
    } else if (low - mid).abs() > f32::EPSILON {
        -(value - mid) / (low - mid)
    } else {
        0.0
    };
    t.clamp(-1.0, 1.0)
}

pub fn pose_control(
    model: &Model,
    puppet: &mut Puppet,
    name: &str,
    value: f64,
) -> PyResult<(String, f32)> {
    let Some(m) = mapping(model, name) else {
        return Err(refused(
            "not_mapped",
            format!("the character does not map the control {name}"),
        ));
    };
    if !value.is_finite() {
        return Err(refused(
            "not_a_number",
            format!("{name} cannot be set to {value}"),
        ));
    }
    let clamped = control(name).map_or((value as f32).clamp(-1.0, 1.0), |c| c.clamp(value as f32));
    let set = m.value_at(clamped);
    puppet.set_param_value(&m.param, set);
    Ok((m.param.as_str().to_string(), set))
}

pub fn expression_from_pose(model: &mut Model, puppet: &Puppet, name: &str) -> PyResult<usize> {
    let humanoid = model.extension::<Humanoid>().ok();
    let mut settings = Vec::new();
    let mut driven: Vec<ParamId> = Vec::new();
    if let Some(h) = &humanoid {
        for (c, m) in h.mappings() {
            let Some(value) = puppet.param_value(&m.param) else {
                continue;
            };
            let t = control_value(m.stops, value);
            let t = control(c).map_or(t, |std| std.clamp(t));
            if t.abs() > 1e-3 {
                settings.push(Setting::control(c, t));
            }
            driven.push(m.param.clone());
        }
    }
    for id in model.param_ids() {
        if driven.contains(id) {
            continue;
        }
        let default = model.param(id).map_or(0.0, |p| p.default);
        if let Some(value) = puppet.param_value(id)
            && (value - default).abs() > 1e-3
        {
            settings.push(Setting::param(id.clone(), value));
        }
    }
    let count = settings.len();
    faces::set(
        model,
        Group::Expression,
        name.trim(),
        settings,
        ControlNames::StandardOnly,
    )
    .map_err(|why| refused("expression_refused", why))?;
    Ok(count)
}

pub fn remove_expression(model: &mut Model, name: &str) -> PyResult<()> {
    faces::remove(model, Group::Expression, name)
        .map(|_| ())
        .map_err(|why| refused("no_expression", why))
}
