use catchlight_core::{BlendMode, Model, ModelNodeKind, NodeId};
use pyo3::PyResult;

use crate::error::refused;

pub fn look(model: &Model, id: &NodeId) -> Option<(f32, &'static str)> {
    match &model.node(id)?.kind {
        ModelNodeKind::Part(p) => Some((p.opacity, p.blend_mode.as_str())),
        _ => None,
    }
}

/// A part's or composite's multiply and screen tints, each channel 0 to 1; false for any other node.
pub fn set_tint(
    model: &mut Model,
    id: &NodeId,
    tint: [f32; 3],
    screen: [f32; 3],
) -> PyResult<bool> {
    let clamp = |c: [f32; 3]| {
        c.map(|v| {
            if v.is_finite() {
                v.clamp(0.0, 1.0)
            } else {
                0.0
            }
        })
    };
    let (tint, screen) = (clamp(tint), clamp(screen));
    model
        .update_node_kind(id, |kind| match kind {
            ModelNodeKind::Part(p) => {
                p.tint = tint;
                p.screen_tint = screen;
                true
            }
            ModelNodeKind::Composite(c) => {
                c.tint = tint;
                c.screen_tint = screen;
                true
            }
            _ => false,
        })
        .map_err(|why| refused("refused_edit", why))
}

/// A part's or composite's tints, if it has them.
pub fn tint(model: &Model, id: &NodeId) -> Option<([f32; 3], [f32; 3])> {
    match model.node(id).map(|n| &n.kind) {
        Some(ModelNodeKind::Part(p)) => Some((p.tint, p.screen_tint)),
        Some(ModelNodeKind::Composite(c)) => Some((c.tint, c.screen_tint)),
        _ => None,
    }
}

pub fn set_opacity(model: &mut Model, id: &NodeId, opacity: f64) -> PyResult<f32> {
    if !opacity.is_finite() {
        return Err(refused(
            "not_a_number",
            "an opacity is a number from 0 to 1",
        ));
    }
    let value = (opacity as f32).clamp(0.0, 1.0);
    model
        .update_node_kind(id, |kind| match kind {
            ModelNodeKind::Part(p) => {
                p.opacity = value;
                true
            }
            _ => false,
        })
        .map_err(|why| refused("refused_edit", why))?
        .then_some(value)
        .ok_or_else(|| {
            refused(
                "not_a_part",
                format!("{} is not a part, so it has no opacity", id.as_str()),
            )
        })
}

pub fn set_blend(model: &mut Model, id: &NodeId, name: &str) -> PyResult<&'static str> {
    let mode = BlendMode::from_name(name).ok_or_else(|| {
        let known: Vec<&str> = BlendMode::ALL.iter().map(|m| m.as_str()).collect();
        refused(
            "unknown_blend",
            format!(
                "{name} is not a blend mode; the modes are {}",
                known.join(", ")
            ),
        )
    })?;
    model
        .update_node_kind(id, |kind| match kind {
            ModelNodeKind::Part(p) => {
                p.blend_mode = mode;
                true
            }
            _ => false,
        })
        .map_err(|why| refused("refused_edit", why))?
        .then_some(mode.as_str())
        .ok_or_else(|| {
            refused(
                "not_a_part",
                format!("{} is not a part, so it has no blend mode", id.as_str()),
            )
        })
}

pub fn blend_modes() -> Vec<&'static str> {
    BlendMode::ALL.iter().map(|m| m.as_str()).collect()
}

pub fn motion(model: &Model) -> Vec<(String, String, f32, f32, Option<String>)> {
    let mut out: Vec<_> = model
        .node_ids()
        .filter_map(|id| {
            let node = model.node(id)?;
            match &node.kind {
                ModelNodeKind::MotionResponse(r) => Some((
                    id.as_str().to_string(),
                    node.properties.name.as_str().to_string(),
                    r.period_s,
                    r.damping_ratio,
                    r.output_param.as_ref().map(|p| p.as_str().to_string()),
                )),
                _ => None,
            }
        })
        .collect();
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

pub fn set_motion(
    model: &mut Model,
    id: &NodeId,
    period: f64,
    damping: f64,
) -> PyResult<(f32, f32)> {
    if !period.is_finite() || !damping.is_finite() || period <= 0.0 || damping < 0.0 {
        return Err(refused(
            "bad_motion",
            "a period is above 0 seconds and a damping 0 or more",
        ));
    }
    let (p, d) = (
        (period as f32).clamp(0.02, 10.0),
        (damping as f32).clamp(0.0, 4.0),
    );
    model
        .update_node_kind(id, |kind| match kind {
            ModelNodeKind::MotionResponse(r) => {
                r.period_s = p;
                r.damping_ratio = d;
                true
            }
            _ => false,
        })
        .map_err(|why| refused("refused_edit", why))?
        .then_some((p, d))
        .ok_or_else(|| {
            refused(
                "not_motion",
                format!("{} is not a moving part", id.as_str()),
            )
        })
}

pub fn reorder(model: &mut Model, id: &NodeId, index: usize) -> PyResult<usize> {
    model
        .reorder(id, index)
        .map_err(|why| refused("refused_edit", why))?;
    Ok(index)
}
