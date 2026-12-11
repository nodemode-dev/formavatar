use serde::{Deserialize, Serialize};

use crate::actions::Sampled;
use crate::rig::check_key;
use crate::{Doc, Refused};

pub const MAX_GROUPS: usize = 256;
pub const MAX_SETS: usize = 64;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Shown {
    pub node: String,
    pub drawing: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VSet {
    pub name: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub shows: Vec<Shown>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VGroup {
    pub name: String,
    pub sets: Vec<VSet>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VRef {
    pub group: String,
    pub set: String,
}

impl VGroup {
    pub fn check(&self) -> Result<(), Refused> {
        check_key(&self.name)?;
        if self.sets.is_empty() || self.sets.len() > MAX_SETS {
            return Err(Refused::new(
                "bad_group",
                format!("a Vitruvian Bones group holds 1 to {MAX_SETS} sets"),
            ));
        }
        for (i, s) in self.sets.iter().enumerate() {
            check_key(&s.name)?;
            if self.sets[..i].iter().any(|o| o.name == s.name) {
                return Err(Refused::new(
                    "duplicate_set",
                    format!("{} has two sets named {}", self.name, s.name),
                ));
            }
            for sh in &s.shows {
                check_key(&sh.node)?;
                check_key(&sh.drawing)?;
            }
        }
        Ok(())
    }
}

pub fn check_all(doc: &Doc) -> Result<(), Refused> {
    if doc.vgroups.len() > MAX_GROUPS {
        return Err(Refused::new(
            "too_many_groups",
            format!("a rig holds at most {MAX_GROUPS} Vitruvian Bones groups"),
        ));
    }
    for (i, g) in doc.vgroups.iter().enumerate() {
        g.check()?;
        if doc.vgroups[..i].iter().any(|o| o.name == g.name) {
            return Err(Refused::new(
                "duplicate_group",
                format!("there are two Vitruvian Bones groups named {}", g.name),
            ));
        }
        if doc.rig.index(&g.name).is_some() || doc.skeleton.index(&g.name).is_some() {
            return Err(Refused::new(
                "duplicate_node",
                format!(
                    "{} names both a Vitruvian Bones group and a node or bone",
                    g.name
                ),
            ));
        }
    }
    let known = |r: &VRef| {
        doc.vgroups
            .iter()
            .any(|g| g.name == r.group && g.sets.iter().any(|s| s.name == r.set))
    };
    for b in &doc.skeleton.bones {
        if let Some(r) = &b.vset
            && !known(r)
        {
            return Err(Refused::new(
                "no_set",
                format!(
                    "{} belongs to {}/{}, which does not exist",
                    b.bone, r.group, r.set
                ),
            ));
        }
    }
    for b in &doc.bindings {
        if let Some(r) = &b.vset
            && !known(r)
        {
            return Err(Refused::new(
                "no_set",
                format!(
                    "{}'s binding belongs to {}/{}, which does not exist",
                    b.node, r.group, r.set
                ),
            ));
        }
    }
    Ok(())
}

#[must_use]
pub fn active<'a>(doc: &'a Doc, sampled: &'a Sampled, group: &str) -> Option<&'a str> {
    let g = doc.vgroups.iter().find(|g| g.name == group)?;
    sampled
        .exposure(group)
        .filter(|s| g.sets.iter().any(|x| x.name == *s))
        .or_else(|| g.sets.first().map(|s| s.name.as_str()))
}

#[must_use]
pub fn live(doc: &Doc, sampled: &Sampled, r: Option<&VRef>) -> bool {
    r.is_none_or(|r| active(doc, sampled, &r.group) == Some(r.set.as_str()))
}

pub fn choose(doc: &Doc, sampled: &mut Sampled) {
    let mut shows: Vec<(String, String)> = Vec::new();
    for g in &doc.vgroups {
        let Some(on) = active(doc, sampled, &g.name) else {
            continue;
        };
        if let Some(s) = g.sets.iter().find(|s| s.name == on) {
            shows.extend(s.shows.iter().map(|x| (x.node.clone(), x.drawing.clone())));
        }
    }
    for (node, drawing) in shows {
        sampled.show(&node, &drawing);
    }
}
