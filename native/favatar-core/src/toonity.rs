use catchlight_core::{Model, Puppet};
use favatar_catchlight::toonity_core::{Output, Pose, Refused, Rig, solve};
use favatar_catchlight::{Applied, apply, clear, extension};
use pyo3::PyResult;

use crate::error::refused;

#[derive(Default)]
pub struct Held {
    output: Output,
    nodes: Vec<String>,
}

fn said(why: Refused) -> pyo3::PyErr {
    refused(why.code, why.why)
}

pub fn run(
    model: &Model,
    puppet: &mut Puppet,
    held: &mut Option<Held>,
    rig: &str,
    pose: &str,
    time: f32,
) -> PyResult<Applied> {
    let rig = Rig::from_json(rig).map_err(said)?;
    let pose = Pose::from_json(pose).map_err(said)?;
    let output = solve(&rig, &pose, time).map_err(said)?;
    if let Some(old) = held.take() {
        clear(puppet, &old.nodes);
    }
    let applied = apply(model, puppet, &output);
    if !applied.nodes.is_empty() {
        *held = Some(Held {
            output,
            nodes: applied.nodes.clone(),
        });
    }
    Ok(applied)
}

pub fn again(model: &Model, puppet: &mut Puppet, held: &mut Option<Held>) {
    let Some(h) = held.as_mut() else {
        return;
    };
    let applied = apply(model, puppet, &h.output);
    if applied.nodes.is_empty() {
        *held = None;
    } else {
        h.nodes = applied.nodes;
    }
}

pub fn stop(puppet: &mut Puppet, held: &mut Option<Held>) -> usize {
    let Some(old) = held.take() else {
        return 0;
    };
    clear(puppet, &old.nodes);
    old.nodes.len()
}

#[must_use]
pub fn nodes(held: &Option<Held>) -> Vec<String> {
    held.as_ref().map(|h| h.nodes.clone()).unwrap_or_default()
}

pub fn mark(model: &mut Model) -> PyResult<bool> {
    extension::mark(model).map_err(|why| refused("toonity_unreadable", why))
}

#[must_use]
pub fn version(model: &Model) -> Option<u32> {
    extension::present(model)
}
