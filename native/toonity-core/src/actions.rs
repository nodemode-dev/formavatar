use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::pose::{Channel, Offsets};
use crate::rig::{check_key, finite};
use crate::timeline::Lane;
use crate::{Doc, Refused, Timeline, Xf};

pub const CAMERA: &str = "camera";
pub const MAX_ACTIONS: usize = 1024;
pub const MAX_DRIVERS: usize = 1024;
pub const MAX_INSERTS: usize = 8192;
pub const MAX_OFFSET_POINTS: usize = 65_536;

const fn is_false(b: &bool) -> bool {
    !*b
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OffsetKey {
    pub frame: u32,
    pub offsets: Vec<[f32; 2]>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OffsetLane {
    pub node: String,
    pub keys: Vec<OffsetKey>,
}

impl OffsetLane {
    fn sample(&self, t: f32) -> Option<Vec<[f32; 2]>> {
        let first = self.keys.first()?;
        if t <= first.frame as f32 {
            return Some(first.offsets.clone());
        }
        for pair in self.keys.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            if t < b.frame as f32 {
                let w = (t - a.frame as f32) / (b.frame - a.frame) as f32;
                if a.offsets.len() != b.offsets.len() {
                    return Some(if w < 0.5 {
                        a.offsets.clone()
                    } else {
                        b.offsets.clone()
                    });
                }
                return Some(
                    a.offsets
                        .iter()
                        .zip(&b.offsets)
                        .map(|(p, q)| [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w])
                        .collect(),
                );
            }
        }
        self.keys.last().map(|k| k.offsets.clone())
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Action {
    pub name: String,
    #[serde(default, skip_serializing_if = "is_false")]
    pub relative: bool,
    #[serde(default)]
    pub timeline: Timeline,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub offsets: Vec<OffsetLane>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    #[default]
    Angle,
    Stretch,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Driver {
    pub bone: String,
    pub action: String,
    #[serde(default)]
    pub source: Source,
    pub lo: f32,
    pub hi: f32,
    #[serde(default, skip_serializing_if = "is_false")]
    pub ring: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Insert {
    pub action: String,
    pub at: u32,
}

impl Action {
    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.name)?;
        self.timeline.check()?;
        let mut points = 0usize;
        for l in &self.offsets {
            check_key(&l.node)?;
            for pair in l.keys.windows(2) {
                if pair[0].frame >= pair[1].frame {
                    return Err(Refused::new(
                        "keys_out_of_order",
                        format!("{}'s point keys are not in frame order", l.node),
                    ));
                }
            }
            for k in &l.keys {
                points += k.offsets.len();
                for p in &k.offsets {
                    finite(p, "a point offset")?;
                }
            }
        }
        if points > MAX_OFFSET_POINTS {
            return Err(Refused::new(
                "too_many_points",
                format!("an action holds at most {MAX_OFFSET_POINTS} point offsets"),
            ));
        }
        Ok(())
    }

    #[must_use]
    pub fn length(&self) -> u32 {
        self.timeline.length.max(1)
    }
}

impl Driver {
    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.bone)?;
        check_key(&self.action)?;
        finite(&[self.lo, self.hi], "an Intelligent Bone's range")?;
        if !self.ring && (self.hi - self.lo).abs() < 1e-6 {
            return Err(Refused::new(
                "bad_range",
                "an Intelligent Bone's range needs two different ends",
            ));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Default)]
pub struct Sampled {
    xfs: HashMap<String, Xf>,
    exposures: HashMap<String, String>,
    pub offsets: Vec<Offsets>,
}

impl Sampled {
    #[must_use]
    pub fn from_timeline(timeline: &Timeline, frame: f32) -> Self {
        let mut s = Self::default();
        for l in &timeline.lanes {
            if !s.xfs.contains_key(&l.node) {
                s.xfs.insert(l.node.clone(), timeline.xf(&l.node, frame));
            }
        }
        for x in &timeline.exposures {
            if let Some(d) = x.at(frame) {
                s.exposures.insert(x.node.clone(), d.to_string());
            }
        }
        s
    }

    #[must_use]
    pub fn xf(&self, id: &str) -> Xf {
        self.xfs.get(id).copied().unwrap_or_default()
    }

    #[must_use]
    pub fn camera(&self) -> Option<Xf> {
        self.xfs.get(CAMERA).copied()
    }

    #[must_use]
    pub fn exposure(&self, id: &str) -> Option<&str> {
        self.exposures.get(id).map(String::as_str)
    }

    pub fn show(&mut self, id: &str, drawing: &str) {
        self.exposures.insert(id.to_string(), drawing.to_string());
    }

    fn put(&mut self, lane: &Lane, value: f32, relative: bool) {
        let xf = self.xfs.entry(lane.node.clone()).or_default();
        let c = lane.channel;
        let now = c.get(xf);
        let v = if !relative {
            value
        } else if matches!(c, Channel::ScaleX | Channel::ScaleY | Channel::Opacity) {
            now * value
        } else {
            now + value - c.rest()
        };
        c.set(xf, v);
    }

    fn offset(&mut self, node: &str, add: &[[f32; 2]]) {
        match self.offsets.iter_mut().find(|o| o.node == node) {
            Some(o) => {
                if o.offsets.len() < add.len() {
                    o.offsets.resize(add.len(), [0.0, 0.0]);
                }
                for (p, q) in o.offsets.iter_mut().zip(add) {
                    p[0] += q[0];
                    p[1] += q[1];
                }
            }
            None => self.offsets.push(Offsets {
                node: node.to_string(),
                offsets: add.to_vec(),
            }),
        }
    }

    fn play(&mut self, action: &Action, t: f32, relative: bool, ring: bool) {
        let len = action.length() as f32;
        for lane in &action.timeline.lanes {
            let v = if ring {
                ring_sample(lane, t, len)
            } else {
                lane.sample(t)
            };
            if let Some(v) = v {
                self.put(lane, v, relative);
            }
        }
        for x in &action.timeline.exposures {
            let Some(d) = x.at(t) else { continue };
            let at_rest = x.keys.first().map(|k| k.drawing.as_str());
            if relative && Some(d) == at_rest {
                continue;
            }
            self.exposures.insert(x.node.clone(), d.to_string());
        }
        for l in &action.offsets {
            if let Some(o) = l.sample(t) {
                self.offset(&l.node, &o);
            }
        }
    }
}

impl Sampled {
    pub fn mix(&mut self, action: &Action, weight: f32, shows: bool) {
        if weight <= 0.0 {
            return;
        }
        for lane in &action.timeline.lanes {
            let Some(v) = lane.sample(0.0) else { continue };
            let xf = self.xfs.entry(lane.node.clone()).or_default();
            let c = lane.channel;
            let now = c.get(xf);
            let next = if matches!(c, Channel::ScaleX | Channel::ScaleY | Channel::Opacity) {
                now * (1.0 + (v - 1.0) * weight)
            } else {
                now + (v - c.rest()) * weight
            };
            c.set(xf, next);
        }
        if shows {
            for x in &action.timeline.exposures {
                if let Some(d) = x.at(0.0) {
                    self.exposures.insert(x.node.clone(), d.to_string());
                }
            }
        }
        for l in &action.offsets {
            if let Some(o) = l.sample(0.0) {
                let scaled: Vec<[f32; 2]> =
                    o.iter().map(|p| [p[0] * weight, p[1] * weight]).collect();
                self.offset(&l.node, &scaled);
            }
        }
    }
}

fn ring_sample(lane: &Lane, t: f32, len: f32) -> Option<f32> {
    let first = lane.keys.first()?;
    let last = lane.keys.last()?;
    if t >= last.frame as f32 && len > last.frame as f32 {
        let span = len - last.frame as f32 + first.frame as f32;
        let w = (t - last.frame as f32) / span.max(1e-6);
        return Some(last.value + (first.value - last.value) * w);
    }
    if t < first.frame as f32 {
        let span = len - last.frame as f32 + first.frame as f32;
        let w = (t + len - last.frame as f32) / span.max(1e-6);
        return Some(last.value + (first.value - last.value) * w);
    }
    lane.sample(t)
}

#[must_use]
pub fn driven_time(d: &Driver, xf: &Xf, len: f32) -> f32 {
    let tau = std::f32::consts::TAU;
    let input = match d.source {
        Source::Angle => xf.angle,
        Source::Stretch => xf.sx,
    };
    if d.ring {
        let turned = (input - d.lo).rem_euclid(tau);
        return turned / tau * len;
    }
    let u = ((input - d.lo) / (d.hi - d.lo)).clamp(0.0, 1.0);
    u * (len - 1.0).max(0.0)
}

#[must_use]
pub fn sample(doc: &Doc, frame: f32) -> Sampled {
    let mut s = Sampled::from_timeline(&doc.timeline, frame);
    for ins in &doc.inserts {
        let Some(a) = doc.actions.iter().find(|a| a.name == ins.action) else {
            continue;
        };
        let t = frame - ins.at as f32;
        if t >= 0.0 && t < a.length() as f32 {
            s.play(a, t, a.relative, false);
        }
    }
    for d in &doc.drivers {
        let Some(a) = doc.actions.iter().find(|a| a.name == d.action) else {
            continue;
        };
        let xf = s.xf(&d.bone);
        let t = driven_time(d, &xf, a.length() as f32);
        s.play(a, t, true, d.ring);
    }
    crate::controllers::apply(doc, &mut s);
    s
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.actions.len() > MAX_ACTIONS
        || doc.drivers.len() > MAX_DRIVERS
        || doc.inserts.len() > MAX_INSERTS
    {
        return Err(Refused::new(
            "too_many_actions",
            format!(
                "a rig holds at most {MAX_ACTIONS} actions, {MAX_DRIVERS} Intelligent Bones and {MAX_INSERTS} insertions"
            ),
        ));
    }
    for (i, a) in doc.actions.iter().enumerate() {
        a.check()?;
        if doc.actions[..i].iter().any(|b| b.name == a.name) {
            return Err(Refused::new(
                "duplicate_action",
                format!("there are two actions named {}", a.name),
            ));
        }
    }
    let known = |name: &str| doc.actions.iter().any(|a| a.name == name);
    for d in &doc.drivers {
        d.check()?;
        if !known(&d.action) {
            return Err(Refused::new(
                "no_action",
                format!("{} drives {}, which is not an action", d.bone, d.action),
            ));
        }
        if doc.skeleton.index(&d.bone).is_none() {
            return Err(Refused::new(
                "no_bone",
                format!("{} drives an action but is not a bone", d.bone),
            ));
        }
    }
    for ins in &doc.inserts {
        if !known(&ins.action) {
            return Err(Refused::new(
                "no_action",
                format!("{} is inserted but is not an action", ins.action),
            ));
        }
    }
    Ok(())
}
