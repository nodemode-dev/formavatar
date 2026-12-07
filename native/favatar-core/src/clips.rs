use catchlight_core::Model;
use catchlight_extension_animations::{Animations, Clip, LaneTarget};
use pyo3::PyResult;

use crate::error::refused;

pub const MAX_FRAMES: u32 = 60 * 60 * 10;

pub fn read(model: &Model, name: &str) -> PyResult<Clip> {
    model
        .extension::<Animations>()
        .ok()
        .and_then(|a| a.clip(name))
        .ok_or_else(|| refused("no_clip", format!("the character has no clip {name}")))
}

pub fn to_json(clip: &Clip) -> PyResult<String> {
    serde_json::to_string(clip).map_err(|why| refused("clip_unreadable", why))
}

fn check(model: &Model, clip: &Clip) -> PyResult<()> {
    if clip.name.trim().is_empty() || clip.name.len() > 64 {
        return Err(refused(
            "clip_name",
            "a clip needs a name of 1 to 64 characters",
        ));
    }
    if !clip.timestep.is_finite() || !(1.0 / 240.0..=1.0).contains(&clip.timestep) {
        return Err(refused(
            "clip_rate",
            "a clip plays at 1 to 240 frames a second",
        ));
    }
    if clip.length == 0 || clip.length > MAX_FRAMES {
        return Err(refused(
            "clip_length",
            format!("a clip is 1 to {MAX_FRAMES} frames long"),
        ));
    }
    for lane in &clip.lanes {
        if let LaneTarget::Param(param) = &lane.target
            && model.param(param).is_none()
        {
            return Err(refused(
                "unknown_param",
                format!("the character has no param {}", param.as_str()),
            ));
        }
        for key in lane.keyframes() {
            if key.frame > clip.length || !key.value.is_finite() {
                return Err(refused(
                    "bad_key",
                    format!(
                        "a key of {} lies outside the clip or is not a number",
                        lane.target
                    ),
                ));
            }
        }
    }
    Ok(())
}

pub fn write(model: &mut Model, json: &str) -> PyResult<String> {
    let clip: Clip = serde_json::from_str(json).map_err(|why| refused("clip_unreadable", why))?;
    check(model, &clip)?;
    let name = clip.name.clone();
    model
        .extension_or_default::<Animations>()
        .map_err(|why| refused("clip_unreadable", why))?
        .insert(clip);
    Ok(name)
}

pub fn replace(model: &mut Model, old: &str, json: &str) -> PyResult<String> {
    remove(model, old)?;
    write(model, json)
}

pub fn remove(model: &mut Model, name: &str) -> PyResult<()> {
    read(model, name)?;
    model
        .extension_or_default::<Animations>()
        .map_err(|why| refused("clip_unreadable", why))?
        .remove(name);
    Ok(())
}

pub fn target_name(target: &LaneTarget) -> (&'static str, String) {
    match target {
        LaneTarget::Param(p) => ("param", p.as_str().to_string()),
        LaneTarget::Control(c) => ("control", c.clone()),
        LaneTarget::Expression(e) => ("expression", e.clone()),
        LaneTarget::Viseme(v) => ("viseme", v.clone()),
    }
}

pub fn sample_lane(
    model: &Model,
    name: &str,
    kind: &str,
    target: &str,
    frames: &[f64],
) -> PyResult<Vec<f32>> {
    let clip = read(model, name)?;
    let lane = clip
        .lanes
        .iter()
        .find(|l| {
            let (k, t) = target_name(&l.target);
            k == kind && t == target
        })
        .ok_or_else(|| refused("no_lane", format!("{name} has no lane for {kind} {target}")))?;
    if frames.len() > 20_000 {
        return Err(refused(
            "too_many",
            "at most 20000 frames are sampled at once",
        ));
    }
    Ok(frames
        .iter()
        .map(|f| lane.value_at((*f as f32).clamp(0.0, clip.length as f32)))
        .collect())
}

pub fn sample(model: &Model, name: &str, frame: f64) -> PyResult<Vec<(String, String, f32)>> {
    let clip = read(model, name)?;
    if !frame.is_finite() {
        return Err(refused("not_a_number", "the time is not a number"));
    }
    let t = (frame as f32).clamp(0.0, clip.length as f32);
    Ok(clip
        .lanes
        .iter()
        .filter(|lane| !lane.keyframes().is_empty())
        .map(|lane| {
            let (kind, target) = target_name(&lane.target);
            (kind.to_string(), target, lane.value_at(t))
        })
        .collect())
}
