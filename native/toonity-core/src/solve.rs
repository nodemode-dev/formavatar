use serde::{Deserialize, Serialize};

use crate::pose::Channel;
use crate::{Pose, Refused, Rig};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NodeTransform {
    pub node: String,
    pub pivot: [f32; 2],
    pub angle: f32,
    pub translate: [f32; 2],
    pub scale: [f32; 2],
}

impl NodeTransform {
    fn rest(node: &str, pivot: [f32; 2]) -> Self {
        Self {
            node: node.to_string(),
            pivot,
            angle: 0.0,
            translate: [0.0, 0.0],
            scale: [1.0, 1.0],
        }
    }

    fn set(&mut self, channel: Channel, value: f32) {
        match channel {
            Channel::Angle => self.angle = value,
            Channel::MoveX => self.translate[0] = value,
            Channel::MoveY => self.translate[1] = value,
            Channel::ScaleX => self.scale[0] = value,
            Channel::ScaleY => self.scale[1] = value,
            Channel::Skew | Channel::Opacity | Channel::Z => {}
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct Output {
    pub transforms: Vec<NodeTransform>,
    pub offsets: Vec<crate::Offsets>,
}

impl Output {
    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(self)
            .map_err(|why| Refused::new("output_unreadable", why.to_string()))
    }

    #[must_use]
    pub fn nodes(&self) -> Vec<&str> {
        let mut out: Vec<&str> = self.transforms.iter().map(|t| t.node.as_str()).collect();
        for o in &self.offsets {
            if !out.contains(&o.node.as_str()) {
                out.push(o.node.as_str());
            }
        }
        out
    }
}

pub fn solve(rig: &Rig, pose: &Pose, time: f32) -> Result<Output, Refused> {
    if !time.is_finite() {
        return Err(Refused::new("not_a_number", "the time must be a number"));
    }
    let mut out = Output::default();
    for track in &pose.tracks {
        let at = match out.transforms.iter().position(|t| t.node == track.node) {
            Some(at) => at,
            None => {
                out.transforms
                    .push(NodeTransform::rest(&track.node, rig.pivot(&track.node)));
                out.transforms.len() - 1
            }
        };
        let value = track.sample(time);
        if let Some(t) = out.transforms.get_mut(at) {
            t.set(track.channel, value);
        }
    }
    out.offsets.clone_from(&pose.offsets);
    Ok(out)
}
