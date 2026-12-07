use catchlight_core::{Model, Puppet};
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

    pub fn step(&mut self, back: bool) -> PyResult<Option<Model>> {
        self.revision += 1;
        let action = if back {
            HistoryNavigation::Undo
        } else {
            HistoryNavigation::Redo
        };
        match self.history.navigate(action, self.revision) {
            Ok(model) => Ok(model),
            Err(HistoryError::NothingToUndo | HistoryError::NothingToRedo) => Ok(None),
            Err(why) => Err(refused("history", why)),
        }
    }

    pub fn depths(&self) -> (usize, usize) {
        self.history.depths()
    }

    pub const fn revision(&self) -> u64 {
        self.revision
    }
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
