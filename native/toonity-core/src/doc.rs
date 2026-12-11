use serde::{Deserialize, Serialize};

use crate::{FORMAT, Refused, Rig, Timeline};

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

    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(self).map_err(|why| Refused::new("doc_unreadable", why.to_string()))
    }

    pub fn to_value(&self) -> Result<serde_json::Value, Refused> {
        serde_json::to_value(self).map_err(|why| Refused::new("doc_unreadable", why.to_string()))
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
        self.timeline.check()
    }

    pub fn forget(&mut self, node: &str) -> Result<(), Refused> {
        self.rig.remove(node)?;
        self.timeline.forget(node);
        Ok(())
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.rig.nodes.is_empty()
            && self.timeline.lanes.is_empty()
            && self.timeline.exposures.is_empty()
    }
}
