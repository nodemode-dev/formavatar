mod character;
mod clips;
mod edit;
mod error;
mod humanoid;
mod mesh;
mod meshedit;
mod parts;
mod picture;
mod render;
mod rig;
mod swap;
mod toonity;
mod toonity_actions;
mod toonity_bones;
mod toonity_controls;
mod toonity_edit;
mod toonity_ik;
mod toonity_sets;
mod toonity_shapes;
mod toonity_weights;
mod voice;

use catchlight_core::extension::{register, register_official};
use catchlight_core::formats::clm::{FORMAT_VERSION, MAGIC};
use catchlight_extension_animations::Animations;
use catchlight_extension_expressions::Expressions;
use catchlight_extension_humanoid::Humanoid;
use pyo3::prelude::*;
use pyo3::types::PyDict;

const METHODS: [&str; 53] = [
    "summary",
    "tree",
    "params",
    "pose",
    "pose_many",
    "value",
    "reset",
    "tick",
    "save",
    "check",
    "controls",
    "expressions",
    "clips",
    "undo",
    "redo",
    "history",
    "rename_node",
    "show_node",
    "set_depth",
    "rename_param",
    "set_default",
    "node",
    "map_standard",
    "map_control",
    "unmap_control",
    "pose_control",
    "control_values",
    "add_expression",
    "remove_expression",
    "zones",
    "clip",
    "set_clip",
    "replace_clip",
    "remove_clip",
    "carry_clips",
    "sample_clip",
    "set_opacity",
    "set_blend",
    "blend_modes",
    "motion",
    "set_motion",
    "move_node",
    "add_standard_visemes",
    "sample_lane",
    "mesh",
    "toonity_apply",
    "toonity_local",
    "toonity_doc",
    "toonity_edit",
    "toonity_show",
    "toonity_clear",
    "toonity_mark",
    "toonity_state",
];

#[pyfunction]
fn capabilities(py: Python<'_>) -> PyResult<Bound<'_, PyDict>> {
    let out = PyDict::new(py);
    out.set_item("module", env!("CARGO_PKG_VERSION"))?;
    out.set_item("file_format", FORMAT_VERSION)?;
    out.set_item("file_reads_previous", true)?;
    out.set_item("sniff", MAGIC.to_vec())?;
    out.set_item("methods", METHODS.to_vec())?;
    out.set_item("rigs_from", ["layers", "psd"].to_vec())?;
    out.set_item(
        "lip_sync_visemes",
        catchlight_extension_expressions::LIP_SYNC_VISEMES.to_vec(),
    )?;
    out.set_item("renders", ["png", "rgba"].to_vec())?;
    out.set_item("render_max_side", render::MAX_SIDE)?;
    out.set_item(
        "clip_lanes",
        ["param", "control", "expression", "viseme"].to_vec(),
    )?;
    out.set_item("toonity", favatar_catchlight::toonity_core::FORMAT)?;
    Ok(out)
}

#[pyfunction]
fn is_character(data: &[u8]) -> bool {
    data.starts_with(&MAGIC)
}

fn register_extensions() -> PyResult<()> {
    register_official::<Humanoid>().map_err(|why| error::refused("extension", why))?;
    register_official::<Expressions>().map_err(|why| error::refused("extension", why))?;
    register_official::<Animations>().map_err(|why| error::refused("extension", why))?;
    register::<favatar_catchlight::Toonity>().map_err(|why| error::refused("extension", why))?;
    Ok(())
}

#[pymodule]
fn favatar_core(m: &Bound<'_, PyModule>) -> PyResult<()> {
    register_extensions()?;
    m.add("__version__", env!("CARGO_PKG_VERSION"))?;
    m.add_class::<character::Character>()?;
    m.add_function(wrap_pyfunction!(capabilities, m)?)?;
    m.add_function(wrap_pyfunction!(is_character, m)?)?;
    m.add_function(wrap_pyfunction!(rig::rig_layers, m)?)?;
    m.add_function(wrap_pyfunction!(rig::rig_psd, m)?)?;
    m.add_function(wrap_pyfunction!(rig::rig_cutout, m)?)?;
    m.add_function(wrap_pyfunction!(voice::listen_py, m)?)?;
    m.add_class::<render::Render>()?;
    m.add_function(wrap_pyfunction!(render::gpu, m)?)?;
    Ok(())
}
