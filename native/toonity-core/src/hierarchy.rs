use serde::{Deserialize, Serialize};

use crate::Refused;
use crate::affine::Affine;
use crate::rig::{Rig, RigNode, check_key, finite};

pub const MAX_DRAWINGS: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    #[default]
    Part,
    Group,
    Peg,
    Switch,
}

impl Kind {
    #[must_use]
    pub const fn in_character(self) -> bool {
        !matches!(self, Self::Peg)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct Xf {
    pub x: f32,
    pub y: f32,
    pub angle: f32,
    pub sx: f32,
    pub sy: f32,
    pub skew: f32,
    pub opacity: f32,
    pub z: f32,
}

impl Default for Xf {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            angle: 0.0,
            sx: 1.0,
            sy: 1.0,
            skew: 0.0,
            opacity: 1.0,
            z: 0.0,
        }
    }
}

impl Xf {
    #[must_use]
    pub fn matrix(&self) -> Affine {
        Affine::translate(self.x, self.y)
            .compose(Affine::rotate(self.angle))
            .compose(Affine::skew(self.skew))
            .compose(Affine::scale(self.sx, self.sy))
    }

    pub fn check(&self) -> Result<(), Refused> {
        finite(
            &[
                self.x,
                self.y,
                self.angle,
                self.sx,
                self.sy,
                self.skew,
                self.opacity,
                self.z,
            ],
            "a transform",
        )?;
        if self.skew.abs() >= 1.5 {
            return Err(Refused::new(
                "bad_skew",
                "a skew is an angle under 86 degrees either way",
            ));
        }
        Ok(())
    }

    #[must_use]
    pub fn is_rest(&self) -> bool {
        *self == Self::default()
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DrawingPivot {
    pub drawing: String,
    pub pivot: [f32; 2],
}

impl Rig {
    #[must_use]
    pub fn index(&self, key: &str) -> Option<usize> {
        self.nodes.iter().position(|n| n.node == key)
    }

    pub(crate) fn parent_index(&self, i: usize) -> Option<usize> {
        self.nodes
            .get(i)
            .and_then(|n| n.parent.as_deref())
            .and_then(|p| self.index(p))
    }

    #[must_use]
    pub fn ancestors(&self, key: &str) -> Vec<usize> {
        let mut out = Vec::new();
        let mut at = self.index(key).and_then(|i| self.parent_index(i));
        while let Some(i) = at {
            if out.contains(&i) {
                break;
            }
            out.push(i);
            at = self.parent_index(i);
        }
        out
    }

    #[must_use]
    pub fn children(&self, key: &str) -> Vec<&RigNode> {
        self.nodes
            .iter()
            .filter(|n| n.parent.as_deref() == Some(key))
            .collect()
    }

    pub fn add(&mut self, node: RigNode) -> Result<(), Refused> {
        check_key(&node.node)?;
        if self.index(&node.node).is_some() {
            return Err(Refused::new(
                "duplicate_node",
                format!("the rig already has {}", node.node),
            ));
        }
        if let Some(p) = node.parent.as_deref()
            && self.index(p).is_none()
        {
            return Err(Refused::new(
                "no_parent",
                format!("the rig has no {p} to put {} under", node.node),
            ));
        }
        let key = node.node.clone();
        let parent = node.parent.clone();
        self.nodes.push(node);
        if let Err(why) = self.check() {
            self.nodes.retain(|n| n.node != key || n.parent != parent);
            return Err(why);
        }
        Ok(())
    }

    pub fn set_parent(&mut self, key: &str, parent: Option<&str>) -> Result<(), Refused> {
        let i = self
            .index(key)
            .ok_or_else(|| Refused::new("no_node", format!("the rig has no {key}")))?;
        if let Some(p) = parent {
            if p == key {
                return Err(Refused::new("cycle", "a node cannot be its own parent"));
            }
            let pi = self
                .index(p)
                .ok_or_else(|| Refused::new("no_parent", format!("the rig has no {p}")))?;
            if self.ancestors(&self.nodes[pi].node).contains(&i) {
                return Err(Refused::new(
                    "cycle",
                    format!("{p} is under {key}, so {key} cannot go under it"),
                ));
            }
        }
        if let Some(n) = self.nodes.get_mut(i) {
            n.parent = parent.map(str::to_string);
        }
        Ok(())
    }

    pub fn remove(&mut self, key: &str) -> Result<(), Refused> {
        let i = self
            .index(key)
            .ok_or_else(|| Refused::new("no_node", format!("the rig has no {key}")))?;
        let parent = self.nodes[i].parent.clone();
        self.nodes.remove(i);
        self.colliders.retain(|c| c.node != key);
        for n in &mut self.nodes {
            if n.parent.as_deref() == Some(key) {
                n.parent.clone_from(&parent);
            }
        }
        Ok(())
    }

    #[must_use]
    pub fn order(&self) -> Vec<usize> {
        let mut out = Vec::with_capacity(self.nodes.len());
        let mut placed = vec![false; self.nodes.len()];
        while out.len() < self.nodes.len() {
            let before = out.len();
            for i in 0..self.nodes.len() {
                if placed[i] {
                    continue;
                }
                let ready = match self.parent_index(i) {
                    Some(p) => placed[p],
                    None => true,
                };
                if ready {
                    placed[i] = true;
                    out.push(i);
                }
            }
            if out.len() == before {
                for (i, done) in placed.iter_mut().enumerate() {
                    if !*done {
                        *done = true;
                        out.push(i);
                    }
                }
            }
        }
        out
    }

    pub fn check_tree(&self) -> Result<(), Refused> {
        for (i, n) in self.nodes.iter().enumerate() {
            if self.ancestors(&n.node).contains(&i) {
                return Err(Refused::new("cycle", format!("{} is under itself", n.node)));
            }
            n.rest.check()?;
            if n.drawings.len() > MAX_DRAWINGS {
                return Err(Refused::new(
                    "too_many_drawings",
                    format!("a switch holds at most {MAX_DRAWINGS} drawings"),
                ));
            }
            for d in &n.drawings {
                check_key(d)?;
            }
            for dp in &n.drawing_pivots {
                check_key(&dp.drawing)?;
                finite(&dp.pivot, "a drawing pivot")?;
            }
        }
        Ok(())
    }

    #[must_use]
    pub fn pivot_for(&self, i: usize, drawing: Option<&str>) -> [f32; 2] {
        let Some(n) = self.nodes.get(i) else {
            return [0.0, 0.0];
        };
        drawing
            .and_then(|d| n.drawing_pivots.iter().find(|dp| dp.drawing == d))
            .map_or(n.pivot, |dp| dp.pivot)
    }
}

#[derive(Debug, Clone, Default)]
pub struct Worlds {
    locals: Vec<Affine>,
    opacities: Vec<f32>,
    pub world: Vec<Affine>,
    pub opacity: Vec<f32>,
    pub recomputed: usize,
    pub camera_off: bool,
}

impl Worlds {
    pub fn update(&mut self, rig: &Rig, locals: &[Affine], opacities: &[f32]) {
        let n = rig.nodes.len();
        let sized = self.locals.len() == n && self.world.len() == n;
        let mut dirty = vec![!sized; n];
        if sized {
            for (i, flag) in dirty.iter_mut().enumerate() {
                *flag = self.locals.get(i) != locals.get(i)
                    || self.opacities.get(i) != opacities.get(i);
            }
        }
        self.world.resize(n, Affine::IDENTITY);
        self.opacity.resize(n, 1.0);
        self.recomputed = 0;
        for i in rig.order() {
            let parent = rig.parent_index(i);
            if let Some(p) = parent
                && dirty[p]
            {
                dirty[i] = true;
            }
            if !dirty[i] {
                continue;
            }
            let local = locals.get(i).copied().unwrap_or(Affine::IDENTITY);
            let alpha = opacities.get(i).copied().unwrap_or(1.0);
            let (pw, po) = parent.map_or((Affine::IDENTITY, 1.0), |p| {
                (self.world[p], self.opacity[p])
            });
            self.world[i] = pw.compose(local);
            self.opacity[i] = po * alpha;
            self.recomputed += 1;
        }
        self.locals = locals.to_vec();
        self.opacities = opacities.to_vec();
    }
}
