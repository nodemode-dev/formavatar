use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::rig::{check_key, finite};

pub const MAX_TRACKS: usize = 4096;
pub const MAX_KEYS: usize = 100_000;
pub const MAX_OFFSETS: usize = 65_536;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Channel {
    Angle,
    MoveX,
    MoveY,
    ScaleX,
    ScaleY,
    Skew,
    Opacity,
    Z,
}

impl Channel {
    pub const ALL: [Self; 8] = [
        Self::MoveX,
        Self::MoveY,
        Self::Angle,
        Self::ScaleX,
        Self::ScaleY,
        Self::Skew,
        Self::Opacity,
        Self::Z,
    ];

    #[must_use]
    pub const fn rest(self) -> f32 {
        match self {
            Self::ScaleX | Self::ScaleY | Self::Opacity => 1.0,
            Self::Angle | Self::MoveX | Self::MoveY | Self::Skew | Self::Z => 0.0,
        }
    }

    pub fn set(self, xf: &mut crate::Xf, value: f32) {
        match self {
            Self::MoveX => xf.x = value,
            Self::MoveY => xf.y = value,
            Self::Angle => xf.angle = value,
            Self::ScaleX => xf.sx = value,
            Self::ScaleY => xf.sy = value,
            Self::Skew => xf.skew = value,
            Self::Opacity => xf.opacity = value,
            Self::Z => xf.z = value,
        }
    }

    #[must_use]
    pub const fn get(self, xf: &crate::Xf) -> f32 {
        match self {
            Self::MoveX => xf.x,
            Self::MoveY => xf.y,
            Self::Angle => xf.angle,
            Self::ScaleX => xf.sx,
            Self::ScaleY => xf.sy,
            Self::Skew => xf.skew,
            Self::Opacity => xf.opacity,
            Self::Z => xf.z,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Key {
    pub time: f32,
    pub value: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Track {
    pub node: String,
    pub channel: Channel,
    pub keys: Vec<Key>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Offsets {
    pub node: String,
    pub offsets: Vec<[f32; 2]>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub struct Pose {
    #[serde(default)]
    pub tracks: Vec<Track>,
    #[serde(default)]
    pub offsets: Vec<Offsets>,
}

impl Track {
    #[must_use]
    pub fn sample(&self, time: f32) -> f32 {
        let Some(first) = self.keys.first() else {
            return self.channel.rest();
        };
        if time <= first.time {
            return first.value;
        }
        for pair in self.keys.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            if time <= b.time {
                let span = b.time - a.time;
                if span <= 0.0 {
                    return b.value;
                }
                return a.value + (b.value - a.value) * ((time - a.time) / span);
            }
        }
        self.keys.last().map_or(first.value, |k| k.value)
    }
}

impl Pose {
    pub fn from_json(text: &str) -> Result<Self, Refused> {
        let mut pose: Self = serde_json::from_str(text)
            .map_err(|why| Refused::new("pose_unreadable", why.to_string()))?;
        pose.check()?;
        for t in &mut pose.tracks {
            t.keys.sort_by(|a, b| a.time.total_cmp(&b.time));
        }
        Ok(pose)
    }

    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(self).map_err(|why| Refused::new("pose_unreadable", why.to_string()))
    }

    pub fn check(&self) -> Result<(), Refused> {
        if self.tracks.len() > MAX_TRACKS || self.offsets.len() > MAX_TRACKS {
            return Err(Refused::new(
                "too_many_tracks",
                format!("a pose holds at most {MAX_TRACKS} tracks and {MAX_TRACKS} offset sets"),
            ));
        }
        let mut keys = 0usize;
        for t in &self.tracks {
            check_key(&t.node)?;
            keys += t.keys.len();
            for k in &t.keys {
                finite(&[k.time, k.value], "a key's time and value")?;
            }
        }
        if keys > MAX_KEYS {
            return Err(Refused::new(
                "too_many_keys",
                format!("a pose holds at most {MAX_KEYS} keys"),
            ));
        }
        for o in &self.offsets {
            check_key(&o.node)?;
            if o.offsets.len() > MAX_OFFSETS {
                return Err(Refused::new(
                    "too_many_offsets",
                    format!("a part takes at most {MAX_OFFSETS} vertex offsets"),
                ));
            }
            for v in &o.offsets {
                finite(v, "a vertex offset")?;
            }
        }
        Ok(())
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.tracks.is_empty() && self.offsets.is_empty()
    }
}
