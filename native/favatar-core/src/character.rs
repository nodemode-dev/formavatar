use catchlight_core::{Model, Puppet};
use pyo3::prelude::*;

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
}
