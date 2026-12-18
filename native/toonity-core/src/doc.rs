use serde::{Deserialize, Serialize};

use crate::actions::{Action, Driver, Insert};
use crate::skin::check_all;
use crate::vitruvian::VGroup;
use crate::{Binding, FORMAT, Refused, Rig, Skeleton, Timeline};

pub const MAX_JSON: usize = 32 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Doc {
    #[serde(default = "format_one")]
    pub format: u32,
    #[serde(default)]
    pub rig: Rig,
    #[serde(default)]
    pub timeline: Timeline,
    #[serde(default, skip_serializing_if = "Skeleton::is_empty")]
    pub skeleton: Skeleton,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bindings: Vec<Binding>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub actions: Vec<Action>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub drivers: Vec<Driver>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub inserts: Vec<Insert>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub vgroups: Vec<VGroup>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub shapes: Vec<crate::shapes::ShapeLayer>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub iks: Vec<crate::ik::Ik>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub springs: Vec<crate::ik::Spring>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub levels: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub controllers: Vec<crate::controllers::Controller>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub deformers: Vec<crate::deformers::Deformer>,
}

const fn format_one() -> u32 {
    1
}

impl Default for Doc {
    fn default() -> Self {
        Self {
            format: FORMAT,
            rig: Rig::default(),
            timeline: Timeline::default(),
            skeleton: Skeleton::default(),
            bindings: Vec::new(),
            actions: Vec::new(),
            drivers: Vec::new(),
            inserts: Vec::new(),
            vgroups: Vec::new(),
            shapes: Vec::new(),
            iks: Vec::new(),
            springs: Vec::new(),
            levels: Vec::new(),
            controllers: Vec::new(),
            deformers: Vec::new(),
        }
    }
}

impl Doc {
    pub fn from_json(text: &str) -> Result<Self, Refused> {
        if text.len() > MAX_JSON {
            return Err(Refused::new(
                "too_large",
                "a Toonity document is at most 32 MB",
            ));
        }
        let doc: Self = serde_json::from_str(text)
            .map_err(|why| Refused::new("doc_unreadable", why.to_string()))?;
        doc.check()?;
        Ok(doc)
    }

    pub fn from_value(value: serde_json::Value) -> Result<Self, Refused> {
        let doc: Self = serde_json::from_value(value)
            .map_err(|why| Refused::new("doc_unreadable", why.to_string()))?;
        doc.check()?;
        Ok(doc)
    }

    #[must_use]
    pub fn needed_format(&self) -> u32 {
        let crafted = self.timeline.lanes.iter().any(|l| {
            l.every > 1
                || l.muted
                || l.node == crate::actions::CAMERA
                || l.keys.iter().any(|k| {
                    !matches!(
                        k.interp,
                        crate::Interp::Linear | crate::Interp::Step | crate::Interp::Ease
                    )
                })
        });
        if crafted {
            return 9;
        }
        if !self.levels.is_empty() || self.iks.iter().any(|ik| ik.stretch) {
            return 8;
        }
        if !self.controllers.is_empty() || !self.deformers.is_empty() {
            return 7;
        }
        if !self.iks.is_empty() || !self.springs.is_empty() {
            return 6;
        }
        if self.bindings.iter().any(|b| b.mode == crate::Mode::Painted) {
            return 5;
        }
        if !self.vgroups.is_empty() || !self.shapes.is_empty() {
            return 4;
        }
        if !(self.actions.is_empty() && self.drivers.is_empty() && self.inserts.is_empty()) {
            return 3;
        }
        let restrained = !self.rig.colliders.is_empty()
            || self
                .rig
                .nodes
                .iter()
                .any(|n| n.limit.is_some() || n.tip.is_some());
        if self.skeleton.is_empty() && self.bindings.is_empty() && !restrained {
            1
        } else {
            2
        }
    }

    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(&self.to_value()?)
            .map_err(|why| Refused::new("doc_unreadable", why.to_string()))
    }

    pub fn to_value(&self) -> Result<serde_json::Value, Refused> {
        let mut value = serde_json::to_value(self)
            .map_err(|why| Refused::new("doc_unreadable", why.to_string()))?;
        if let Some(map) = value.as_object_mut() {
            map.insert("format".to_string(), self.needed_format().into());
        }
        Ok(value)
    }

    pub fn check(&self) -> Result<(), Refused> {
        if self.format == 0 || self.format > FORMAT {
            return Err(Refused::new(
                "newer_format",
                format!(
                    "this Toonity data is format {}, and this build reads up to {FORMAT}",
                    self.format
                ),
            ));
        }
        self.rig.check()?;
        self.timeline.check()?;
        self.skeleton.check()?;
        for b in &self.skeleton.bones {
            if self.rig.index(&b.bone).is_some() {
                return Err(Refused::new(
                    "duplicate_node",
                    format!("{} names both a bone and a rig node", b.bone),
                ));
            }
            if self.rig.index(&b.layer).is_none() {
                return Err(Refused::new(
                    "no_node",
                    format!("{}'s layer {} is not in the rig", b.bone, b.layer),
                ));
            }
        }
        check_all(&self.bindings, &self.skeleton)?;
        for b in &self.bindings {
            if self.rig.index(&b.node).is_none() {
                return Err(Refused::new(
                    "no_node",
                    format!("{} is bound but not in the rig", b.node),
                ));
            }
        }
        crate::actions::check_all(self)?;
        crate::vitruvian::check_all(self)?;
        crate::shapes::check_all(self)?;
        crate::ik::check_all(self)?;
        crate::controllers::check_all(self)?;
        crate::deformers::check_all(self)
    }

    pub fn forget(&mut self, node: &str) -> Result<(), Refused> {
        self.rig.remove(node)?;
        self.timeline.forget(node);
        self.bindings.retain(|b| b.node != node);
        self.shapes.retain(|s| s.node != node);
        self.deformers.retain(|d| d.node != node);
        for a in &mut self.actions {
            a.timeline.forget(node);
            a.offsets.retain(|o| o.node != node);
        }
        let gone: Vec<String> = self
            .skeleton
            .bones
            .iter()
            .filter(|b| b.layer == node)
            .map(|b| b.bone.clone())
            .collect();
        for bone in gone {
            self.forget_bone(&bone)?;
        }
        Ok(())
    }

    pub fn forget_bone(&mut self, bone: &str) -> Result<(), Refused> {
        self.skeleton.remove(bone)?;
        self.timeline.forget(bone);
        self.bindings.retain(|b| !b.bones.iter().any(|x| x == bone));
        self.drivers.retain(|d| d.bone != bone);
        for a in &mut self.actions {
            a.timeline.forget(bone);
        }
        let gone: Vec<String> = self
            .iks
            .iter()
            .filter(|ik| ik.bones.iter().any(|b| b == bone))
            .map(|ik| ik.name.clone())
            .collect();
        for name in gone {
            self.timeline.forget(&crate::ik::lane_id(&name));
        }
        self.iks.retain(|ik| !ik.bones.iter().any(|b| b == bone));
        self.springs.retain(|s| s.bone != bone);
        self.levels.retain(|b| b != bone);
        Ok(())
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.rig.nodes.is_empty()
            && self.skeleton.is_empty()
            && self.timeline.lanes.is_empty()
            && self.timeline.exposures.is_empty()
    }
}
