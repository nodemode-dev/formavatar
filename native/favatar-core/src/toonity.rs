use catchlight_core::{Model, Puppet};
use favatar_catchlight::toonity_core::{
    Doc, Insert, Output, Pose, Refused, Rig, Timeline, Worlds, solve, solve_posed,
};
use favatar_catchlight::{Applied, apply, clear, extension};
use pyo3::PyResult;

use crate::error::refused;

#[derive(Default)]
pub struct Held {
    output: Output,
    nodes: Vec<String>,
    frame: Option<f32>,
    action: Option<String>,
    camera: bool,
}

fn previewing(doc: &Doc, action: &str) -> PyResult<Doc> {
    let a = doc
        .actions
        .iter()
        .find(|a| a.name == action)
        .ok_or_else(|| refused("no_action", format!("there is no action {action}")))?;
    let mut shown = doc.clone();
    shown.timeline = Timeline {
        fps: doc.timeline.fps,
        length: a.length(),
        ..Timeline::default()
    };
    if let Some(p) = shown.actions.iter_mut().find(|x| x.name == action) {
        p.relative = false;
    }
    shown.inserts = vec![Insert {
        action: action.to_string(),
        at: 0,
    }];
    Ok(shown)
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
            frame: None,
            action: None,
            camera: false,
        });
    }
    Ok(applied)
}

pub fn doc(model: &Model) -> PyResult<Doc> {
    extension::read(model)
        .map(Option::unwrap_or_default)
        .map_err(|why| refused("toonity_unreadable", why))
}

#[must_use]
pub fn baseline(model: &Model, puppet: &Puppet, held: &Option<Held>) -> Puppet {
    let mut base = puppet.clone();
    if let Some(h) = held {
        clear(&mut base, &h.nodes);
    }
    base.tick(model, 0.0);
    base
}

pub fn show(
    model: &Model,
    puppet: &mut Puppet,
    held: &mut Option<Held>,
    (frame, camera): (f32, bool),
    pose: Option<&str>,
    action: Option<&str>,
) -> PyResult<Applied> {
    let mut doc = doc(model)?;
    if let Some(a) = action {
        doc = previewing(&doc, a)?;
    }
    let pose = pose.map(Pose::from_json).transpose().map_err(said)?;
    let seconds = frame / doc.timeline.fps;
    let mut worlds = Worlds::default();
    worlds.camera_off = !camera;
    let output = solve_posed(
        &doc,
        frame,
        pose.as_ref().map(|p| (p, seconds)),
        &mut worlds,
    )
    .map_err(said)?;
    if let Some(old) = held.take() {
        clear(puppet, &old.nodes);
    }
    let applied = apply(model, puppet, &output);
    if !applied.nodes.is_empty() {
        *held = Some(Held {
            output,
            nodes: applied.nodes.clone(),
            frame: pose.is_none().then_some(frame),
            action: action.map(str::to_string),
            camera,
        });
    }
    Ok(applied)
}

pub fn write(model: &mut Model, doc: &Doc) -> PyResult<()> {
    extension::write(model, doc).map_err(|why| refused("toonity_unreadable", why))
}

pub fn again(model: &Model, puppet: &mut Puppet, held: &mut Option<Held>) {
    let Some(h) = held.as_mut() else {
        return;
    };
    if let Some(frame) = h.frame {
        let nodes = std::mem::take(&mut h.nodes);
        let action = h.action.take();
        let at = (frame, h.camera);
        let mut base = puppet.clone();
        clear(&mut base, &nodes);
        *held = None;
        *puppet = base;
        let shown = show(model, puppet, held, at, None, action.as_deref())
            .or_else(|_| show(model, puppet, held, at, None, None));
        if shown.is_err() {
            *held = None;
        }
        return;
    }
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
