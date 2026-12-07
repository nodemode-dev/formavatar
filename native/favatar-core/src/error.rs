use pyo3::PyErr;
use pyo3::exceptions::PyValueError;

pub fn refused(code: &str, why: impl std::fmt::Display) -> PyErr {
    PyValueError::new_err(format!("{code}: {why}"))
}
