use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};

use catchlight_auto_rig::see_through::{Export, SeeThrough};
use catchlight_auto_rig::{ExpressionArt, Options, build_model};
use catchlight_core::Model;
use favatar_catchlight::cutout::{self, CutPart};
use favatar_catchlight::extension;
use pyo3::prelude::*;

use crate::character::Character;
use crate::error::refused;
use crate::humanoid;

fn run(source: SeeThrough, art: ExpressionArt) -> PyResult<Model> {
    let built = catch_unwind(AssertUnwindSafe(|| {
        build_model(&source, &art, Options::default())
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
/// A drawn `mouth_sheet` (nine mouths, three by three, on white) and a drawing
/// with `closed_eyes` give the rig its mouths and blink from the artist's hand.
#[pyfunction]
#[pyo3(signature = (info, images, drawing = None, mouth_sheet = None, closed_eyes = None))]
pub fn rig_layers(
    py: Python<'_>,
    info: Vec<u8>,
    images: BTreeMap<String, Vec<u8>>,
    drawing: Option<Vec<u8>>,
    mouth_sheet: Option<Vec<u8>>,
    closed_eyes: Option<Vec<u8>>,
) -> PyResult<Character> {
    let source = SeeThrough {
        export: Export::Optimized { info, images },
        drawing,
        head: None,
    };
    let art = ExpressionArt {
        mouth_sheet,
        closed_eyes,
    };
    let model = py.detach(move || run(source, art))?;
    Ok(Character::from_model(model))
}

/// Rigs from a layered PSD, the secondary way in.
#[pyfunction]
#[pyo3(signature = (data, drawing = None, mouth_sheet = None, closed_eyes = None))]
pub fn rig_psd(
    py: Python<'_>,
    data: Vec<u8>,
    drawing: Option<Vec<u8>>,
    mouth_sheet: Option<Vec<u8>>,
    closed_eyes: Option<Vec<u8>>,
) -> PyResult<Character> {
    let source = SeeThrough {
        export: Export::Psd(data),
        drawing,
        head: None,
    };
    let art = ExpressionArt {
        mouth_sheet,
        closed_eyes,
    };
    let model = py.detach(move || run(source, art))?;
    Ok(Character::from_model(model))
}

/// Builds a cut-out puppet with no auto-rig: `parts` are (name, PNG, left, top, z)
/// in pixels of a `width` by `height` frame. The Toonity extension is added.
#[pyfunction]
pub fn rig_cutout(
    py: Python<'_>,
    parts: Vec<(String, Vec<u8>, f32, f32, f32)>,
    width: f32,
    height: f32,
) -> PyResult<Character> {
    let parts: Vec<CutPart> = parts
        .into_iter()
        .map(|(name, png, left, top, z)| CutPart {
            name,
            png,
            left,
            top,
            z,
        })
        .collect();
    let model = py.detach(move || -> PyResult<Model> {
        let mut model =
            cutout::build(&parts, [width, height]).map_err(|why| refused("rig_failed", why))?;
        extension::mark(&mut model).map_err(|why| refused("extension", why))?;
        Ok(model)
    })?;
    Ok(Character::from_model(model))
}
