use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};

use catchlight_auto_rig::see_through::{Export, SeeThrough};
use catchlight_auto_rig::{ExpressionArt, Options, build_model};
use catchlight_core::Model;
use pyo3::prelude::*;

use crate::character::Character;
use crate::error::refused;
use crate::humanoid;

fn run(source: SeeThrough) -> PyResult<Model> {
    let built = catch_unwind(AssertUnwindSafe(|| {
        build_model(&source, &ExpressionArt::default(), Options::default())
    }));
    match built {
        Ok(Ok(mut model)) => {
            humanoid::map_standard(&mut model)?;
            Ok(model)
        }
        Ok(Err(why)) => Err(refused("rig_failed", why)),
        Err(_) => Err(refused(
            "rig_failed",
            "the rigger stopped on these layers; check the layer names and that each part is its own layer",
        )),
    }
}

/// Rigs from named part layers: `info` is the layer list (`parts` with `xyxy` and
/// `depth_median`, `frame_size` as height and width), `images` one PNG per part.
#[pyfunction]
#[pyo3(signature = (info, images, drawing = None))]
pub fn rig_layers(
    py: Python<'_>,
    info: Vec<u8>,
    images: BTreeMap<String, Vec<u8>>,
    drawing: Option<Vec<u8>>,
) -> PyResult<Character> {
    let source = SeeThrough {
        export: Export::Optimized { info, images },
        drawing,
        head: None,
    };
    let model = py.detach(move || run(source))?;
    Ok(Character::from_model(model))
}

/// Rigs from a layered PSD, the secondary way in.
#[pyfunction]
#[pyo3(signature = (data, drawing = None))]
pub fn rig_psd(py: Python<'_>, data: Vec<u8>, drawing: Option<Vec<u8>>) -> PyResult<Character> {
    let source = SeeThrough {
        export: Export::Psd(data),
        drawing,
        head: None,
    };
    let model = py.detach(move || run(source))?;
    Ok(Character::from_model(model))
}
