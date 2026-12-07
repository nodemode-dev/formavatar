use catchlight_core::{Model, Name, NodeId, Puppet};
use catchlight_editor_core::{HistoryError, HistoryLimits, HistoryNavigation, ModelHistory};
use pyo3::PyResult;

use crate::error::refused;

pub struct Edits {
    history: ModelHistory,
    revision: u64,
}

impl Edits {
    pub fn new(model: &Model) -> Self {
        Self {
            history: ModelHistory::new(model.clone(), HistoryLimits::default()),
            revision: 0,
        }
    }

    pub fn record(&mut self, model: &Model) -> PyResult<u64> {
        self.revision += 1;
        self.history
            .record(model.clone(), self.revision)
            .map_err(|why| refused("history", why))?;
        Ok(self.revision)
    }

    pub fn step(&mut self, back: bool) -> PyResult<Option<Model>> {
        let next = self.revision + 1;
        let action = if back {
            HistoryNavigation::Undo
        } else {
            HistoryNavigation::Redo
        };
        match self.history.navigate(action, next) {
            Ok(model) => {
                self.revision = next;
                Ok(model)
            }
            Err(HistoryError::NothingToUndo | HistoryError::NothingToRedo) => Ok(None),
            Err(why) => Err(refused("history", why)),
        }
    }

    pub fn entry(&self) -> u64 {
        self.history.metadata().current
    }

    pub fn depths(&self) -> (usize, usize) {
        self.history.depths()
    }

    pub const fn revision(&self) -> u64 {
        self.revision
    }
}

pub fn node_id(model: &Model, node: &str) -> PyResult<NodeId> {
    let id = NodeId::new(node).map_err(|why| refused("unknown_node", why))?;
    if model.node(&id).is_none() {
        return Err(refused(
            "unknown_node",
            format!("the character has no node {node}"),
        ));
    }
    Ok(id)
}

pub fn name(text: &str) -> PyResult<Name> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err(refused("empty_name", "a name needs at least one letter"));
    }
    Name::new(trimmed).map_err(|why| refused("long_name", why))
}

pub fn carry_pose(model: &Model, old: &Puppet) -> Puppet {
    let mut puppet = Puppet::new(model);
    for id in model.param_ids() {
        if let Some(value) = old.param_value(id) {
            puppet.set_param_value(id, value);
        }
    }
    puppet
}
