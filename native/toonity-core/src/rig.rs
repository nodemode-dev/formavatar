use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::hierarchy::{DrawingPivot, Kind, Xf};
use crate::restrain::{Collider, MAX_COLLIDERS, check_limit};

pub const MAX_NODES: usize = 4096;
pub const MAX_KEY: usize = 128;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub struct Rig {
    #[serde(default)]
    pub nodes: Vec<RigNode>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub colliders: Vec<Collider>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub struct RigNode {
    pub node: String,
    #[serde(default)]
    pub pivot: [f32; 2],
    #[serde(default)]
    pub kind: Kind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    #[serde(default, skip_serializing_if = "Xf::is_rest")]
    pub rest: Xf,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub drawings: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drawing: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub drawing_pivots: Vec<DrawingPivot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<[f32; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tip: Option<[f32; 2]>,
}

pub fn check_key(key: &str) -> Result<(), Refused> {
    if key.is_empty() || key.len() > MAX_KEY {
        return Err(Refused::new(
            "bad_node",
            format!("a node is named by an id of 1 to {MAX_KEY} characters"),
        ));
    }
    if key.starts_with('#') {
        return Err(Refused::new(
            "bad_node",
            "a node id cannot start with #, which Toonity keeps for its own references",
        ));
    }
    Ok(())
}

pub fn finite(values: &[f32], what: &str) -> Result<(), Refused> {
    if values.iter().all(|v| v.is_finite()) {
        Ok(())
    } else {
        Err(Refused::new(
            "not_a_number",
            format!("{what} must be numbers"),
        ))
    }
}

impl Rig {
    pub fn from_json(text: &str) -> Result<Self, Refused> {
        let rig: Self = serde_json::from_str(text)
            .map_err(|why| Refused::new("rig_unreadable", why.to_string()))?;
        rig.check()?;
        Ok(rig)
    }

    pub fn to_json(&self) -> Result<String, Refused> {
        serde_json::to_string(self).map_err(|why| Refused::new("rig_unreadable", why.to_string()))
    }

    pub fn check(&self) -> Result<(), Refused> {
        if self.nodes.len() > MAX_NODES {
            return Err(Refused::new(
                "too_many_nodes",
                format!("a rig holds at most {MAX_NODES} nodes"),
            ));
        }
        for (i, n) in self.nodes.iter().enumerate() {
            check_key(&n.node)?;
            finite(&n.pivot, "a pivot")?;
            if self.nodes[..i].iter().any(|m| m.node == n.node) {
                return Err(Refused::new(
                    "duplicate_node",
                    format!("the rig names {} twice", n.node),
                ));
            }
            check_limit(n.limit)?;
            if let Some(t) = n.tip {
                finite(&t, "a tip")?;
            }
        }
        if self.colliders.len() > MAX_COLLIDERS {
            return Err(Refused::new(
                "too_many_colliders",
                format!("a rig holds at most {MAX_COLLIDERS} colliders"),
            ));
        }
        for c in &self.colliders {
            c.check()?;
            if !self.nodes.iter().any(|n| n.node == c.node) {
                return Err(Refused::new(
                    "no_node",
                    format!("a collider hangs on {}, which is not in the rig", c.node),
                ));
            }
        }
        self.check_tree()
    }

    #[must_use]
    pub fn node(&self, key: &str) -> Option<&RigNode> {
        self.nodes.iter().find(|n| n.node == key)
    }

    #[must_use]
    pub fn pivot(&self, key: &str) -> [f32; 2] {
        self.node(key).map_or([0.0, 0.0], |n| n.pivot)
    }

    pub fn set_pivot(&mut self, key: &str, pivot: [f32; 2]) -> Result<(), Refused> {
        check_key(key)?;
        finite(&pivot, "a pivot")?;
        if let Some(n) = self.nodes.iter_mut().find(|n| n.node == key) {
            n.pivot = pivot;
            return Ok(());
        }
        if self.nodes.len() >= MAX_NODES {
            return Err(Refused::new(
                "too_many_nodes",
                format!("a rig holds at most {MAX_NODES} nodes"),
            ));
        }
        self.nodes.push(RigNode {
            node: key.to_string(),
            pivot,
            ..RigNode::default()
        });
        Ok(())
    }
}
