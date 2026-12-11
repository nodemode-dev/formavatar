use serde::{Deserialize, Serialize};

use crate::pose::Channel;
use crate::rig::{check_key, finite};
use crate::{Refused, Xf};

pub const MAX_FRAMES: u32 = 100_000;
pub const MAX_LANES: usize = 8192;
pub const MAX_KEYS: usize = 200_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Interp {
    #[default]
    Linear,
    Step,
    Ease,
    EaseIn,
    EaseOut,
    Bounce,
    Elastic,
}

impl Interp {
    #[must_use]
    pub fn shape(self, t: f32) -> f32 {
        match self {
            Self::Linear => t,
            Self::Step => 0.0,
            Self::Ease => t * t * (3.0 - 2.0 * t),
            Self::EaseIn => t * t,
            Self::EaseOut => 1.0 - (1.0 - t) * (1.0 - t),
            Self::Bounce => {
                let u = 1.0 - t;
                let b = if u < 1.0 / 2.75 {
                    7.5625 * u * u
                } else if u < 2.0 / 2.75 {
                    let v = u - 1.5 / 2.75;
                    7.5625 * v * v + 0.75
                } else if u < 2.5 / 2.75 {
                    let v = u - 2.25 / 2.75;
                    7.5625 * v * v + 0.9375
                } else {
                    let v = u - 2.625 / 2.75;
                    7.5625 * v * v + 0.984_375
                };
                1.0 - b
            }
            Self::Elastic => {
                if t <= 0.0 || t >= 1.0 {
                    t
                } else {
                    let p = 0.3;
                    1.0 + 2f32.powf(-10.0 * t) * ((t - p / 4.0) * std::f32::consts::TAU / p).sin()
                }
            }
        }
    }
}

const fn is_zero_u32(v: &u32) -> bool {
    *v <= 1
}

const fn is_false(b: &bool) -> bool {
    !*b
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrameKey {
    pub frame: u32,
    pub value: f32,
    #[serde(default, skip_serializing_if = "is_linear")]
    pub interp: Interp,
}

fn is_linear(i: &Interp) -> bool {
    *i == Interp::Linear
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Lane {
    pub node: String,
    pub channel: Channel,
    pub keys: Vec<FrameKey>,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub every: u32,
    #[serde(default, skip_serializing_if = "is_false")]
    pub muted: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExposureKey {
    pub frame: u32,
    pub drawing: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Exposure {
    pub node: String,
    pub keys: Vec<ExposureKey>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Timeline {
    #[serde(default = "default_fps")]
    pub fps: f32,
    #[serde(default = "default_length")]
    pub length: u32,
    #[serde(default)]
    pub lanes: Vec<Lane>,
    #[serde(default)]
    pub exposures: Vec<Exposure>,
}

const fn default_fps() -> f32 {
    24.0
}

const fn default_length() -> u32 {
    24
}

impl Default for Timeline {
    fn default() -> Self {
        Self {
            fps: default_fps(),
            length: default_length(),
            lanes: Vec::new(),
            exposures: Vec::new(),
        }
    }
}

impl Lane {
    #[must_use]
    pub fn sample(&self, frame: f32) -> Option<f32> {
        if self.muted {
            return None;
        }
        let frame = if self.every > 1 {
            (frame / self.every as f32).floor() * self.every as f32
        } else {
            frame
        };
        let first = self.keys.first()?;
        if frame <= first.frame as f32 {
            return Some(first.value);
        }
        for pair in self.keys.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            if frame < b.frame as f32 {
                let span = (b.frame - a.frame) as f32;
                let t = (frame - a.frame as f32) / span;
                let t = a.interp.shape(t);
                return Some(a.value + (b.value - a.value) * t);
            }
        }
        self.keys.last().map(|k| k.value)
    }
}

impl Exposure {
    #[must_use]
    pub fn at(&self, frame: f32) -> Option<&str> {
        let mut found = None;
        for k in &self.keys {
            if k.frame as f32 <= frame + 1e-4 {
                found = Some(k.drawing.as_str());
            } else {
                break;
            }
        }
        found.or_else(|| self.keys.first().map(|k| k.drawing.as_str()))
    }
}

impl Timeline {
    pub fn check(&self) -> Result<(), Refused> {
        if !(self.fps.is_finite() && (1.0..=240.0).contains(&self.fps)) {
            return Err(Refused::new("bad_fps", "the frame rate is 1 to 240"));
        }
        if self.length == 0 || self.length > MAX_FRAMES {
            return Err(Refused::new(
                "bad_length",
                format!("a timeline is 1 to {MAX_FRAMES} frames"),
            ));
        }
        if self.lanes.len() + self.exposures.len() > MAX_LANES {
            return Err(Refused::new(
                "too_many_lanes",
                format!("a timeline holds at most {MAX_LANES} lanes"),
            ));
        }
        let mut keys = 0usize;
        for (i, l) in self.lanes.iter().enumerate() {
            check_key(&l.node)?;
            if self.lanes[..i]
                .iter()
                .any(|m| m.node == l.node && m.channel == l.channel)
            {
                return Err(Refused::new(
                    "duplicate_lane",
                    format!("{} has two lanes on one channel", l.node),
                ));
            }
            keys += l.keys.len();
            for pair in l.keys.windows(2) {
                if pair[0].frame >= pair[1].frame {
                    return Err(Refused::new(
                        "keys_out_of_order",
                        format!("{}'s keys are not in frame order", l.node),
                    ));
                }
            }
            for k in &l.keys {
                finite(&[k.value], "a key's value")?;
            }
        }
        for x in &self.exposures {
            check_key(&x.node)?;
            keys += x.keys.len();
            for pair in x.keys.windows(2) {
                if pair[0].frame >= pair[1].frame {
                    return Err(Refused::new(
                        "keys_out_of_order",
                        format!("{}'s exposures are not in frame order", x.node),
                    ));
                }
            }
            for k in &x.keys {
                check_key(&k.drawing)?;
            }
        }
        if keys > MAX_KEYS {
            return Err(Refused::new(
                "too_many_keys",
                format!("a timeline holds at most {MAX_KEYS} keys"),
            ));
        }
        Ok(())
    }

    #[must_use]
    pub fn xf(&self, node: &str, frame: f32) -> Xf {
        let mut xf = Xf::default();
        for l in self.lanes.iter().filter(|l| l.node == node) {
            if let Some(v) = l.sample(frame) {
                l.channel.set(&mut xf, v);
            }
        }
        xf
    }

    #[must_use]
    pub fn exposure(&self, node: &str, frame: f32) -> Option<&str> {
        self.exposures
            .iter()
            .find(|x| x.node == node)
            .and_then(|x| x.at(frame))
    }

    pub fn set_key(
        &mut self,
        node: &str,
        channel: Channel,
        frame: u32,
        value: f32,
        interp: Interp,
    ) -> Result<(), Refused> {
        check_key(node)?;
        finite(&[value], "a key's value")?;
        if frame >= MAX_FRAMES {
            return Err(Refused::new(
                "bad_frame",
                "the frame is past the longest timeline",
            ));
        }
        let at = match self
            .lanes
            .iter()
            .position(|l| l.node == node && l.channel == channel)
        {
            Some(at) => at,
            None => {
                self.lanes.push(Lane {
                    node: node.to_string(),
                    channel,
                    keys: Vec::new(),
                    every: 1,
                    muted: false,
                });
                self.lanes.len() - 1
            }
        };
        if let Some(lane) = self.lanes.get_mut(at) {
            let key = FrameKey {
                frame,
                value,
                interp,
            };
            match lane.keys.binary_search_by_key(&frame, |k| k.frame) {
                Ok(i) => lane.keys[i] = key,
                Err(i) => lane.keys.insert(i, key),
            }
        }
        if frame >= self.length {
            self.length = frame + 1;
        }
        Ok(())
    }

    pub fn remove_key(&mut self, node: &str, channel: Option<Channel>, frame: u32) -> usize {
        let mut removed = 0;
        for lane in self
            .lanes
            .iter_mut()
            .filter(|l| l.node == node && channel.is_none_or(|c| c == l.channel))
        {
            let before = lane.keys.len();
            lane.keys.retain(|k| k.frame != frame);
            removed += before - lane.keys.len();
        }
        self.lanes.retain(|l| !l.keys.is_empty());
        removed
    }

    pub fn set_exposure(&mut self, node: &str, frame: u32, drawing: &str) -> Result<(), Refused> {
        check_key(node)?;
        check_key(drawing)?;
        if frame >= MAX_FRAMES {
            return Err(Refused::new(
                "bad_frame",
                "the frame is past the longest timeline",
            ));
        }
        let at = match self.exposures.iter().position(|x| x.node == node) {
            Some(at) => at,
            None => {
                self.exposures.push(Exposure {
                    node: node.to_string(),
                    keys: Vec::new(),
                });
                self.exposures.len() - 1
            }
        };
        if let Some(x) = self.exposures.get_mut(at) {
            let key = ExposureKey {
                frame,
                drawing: drawing.to_string(),
            };
            match x.keys.binary_search_by_key(&frame, |k| k.frame) {
                Ok(i) => x.keys[i] = key,
                Err(i) => x.keys.insert(i, key),
            }
        }
        if frame >= self.length {
            self.length = frame + 1;
        }
        Ok(())
    }

    pub fn forget(&mut self, node: &str) {
        self.lanes.retain(|l| l.node != node);
        self.exposures.retain(|x| x.node != node);
    }

    #[must_use]
    pub fn key_frames(&self, node: &str) -> (Vec<u32>, Vec<u32>) {
        let mut moves: Vec<u32> = self
            .lanes
            .iter()
            .filter(|l| l.node == node)
            .flat_map(|l| l.keys.iter().map(|k| k.frame))
            .collect();
        moves.sort_unstable();
        moves.dedup();
        let swaps = self
            .exposures
            .iter()
            .filter(|x| x.node == node)
            .flat_map(|x| x.keys.iter().map(|k| k.frame))
            .collect();
        (moves, swaps)
    }
}
