mod error;

use pyo3::prelude::*;

#[pymodule]
fn favatar_core(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add("__version__", env!("CARGO_PKG_VERSION"))?;
    Ok(())
}
