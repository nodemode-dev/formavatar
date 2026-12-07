use catchlight_core::{Model, Puppet};
use pyo3::prelude::*;
use pyo3::types::PyDict;

use crate::error::refused;

#[pyclass(module = "favatar_core")]
pub struct Character {
    pub(crate) model: Model,
    pub(crate) puppet: Puppet,
}

#[pymethods]
impl Character {
    #[new]
    fn open(data: &[u8]) -> PyResult<Self> {
        let model = Model::from_clm_bytes(data).map_err(|why| refused("unreadable", why))?;
        let puppet = Puppet::new(&model);
        Ok(Self { model, puppet })
    }

    fn summary<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let out = PyDict::new(py);
        out.set_item("nodes", self.model.node_count())?;
        out.set_item("params", self.model.param_ids().len())?;
        out.set_item("textures", self.model.texture_ids().len())?;
        let roots: Vec<&str> = self.model.roots().iter().map(|id| id.as_str()).collect();
        out.set_item("roots", roots)?;
        Ok(out)
    }
}
