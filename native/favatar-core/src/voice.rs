use catchlight_core::Model;
use catchlight_extension_expressions::authoring::{self as faces, OnExisting};
use catchlight_extension_expressions::{LIP_SYNC_VISEMES, LipSync, ShapeReader};
use pyo3::PyResult;

use crate::error::refused;

pub type Row = (f32, Vec<f32>, f32);
pub type Listened = (Vec<&'static str>, Vec<Row>, f32);

pub struct Heard {
    pub visemes: Vec<&'static str>,
    pub rows: Vec<Row>,
    pub latency: f32,
}

pub fn reader(name: &str) -> PyResult<ShapeReader> {
    match name {
        "fitted" => Ok(ShapeReader::Fitted),
        "formants" => Ok(ShapeReader::Formants),
        _ => Err(refused(
            "bad_reader",
            format!("the lip-sync reader is fitted or formants, not {name}"),
        )),
    }
}

pub fn listen(
    samples: &[f32],
    sample_rate: u32,
    frame_seconds: f64,
    shapes: ShapeReader,
) -> PyResult<Heard> {
    if !(8_000..=192_000).contains(&sample_rate) {
        return Err(refused(
            "bad_rate",
            format!("a voice is 8000 to 192000 samples a second, not {sample_rate}"),
        ));
    }
    if !frame_seconds.is_finite() || !(1.0 / 240.0..=1.0).contains(&frame_seconds) {
        return Err(refused("bad_step", "a frame is 1/240 to 1 second"));
    }
    let step = ((frame_seconds * f64::from(sample_rate)).round() as usize).max(1);
    let latency = LipSync::latency(sample_rate);
    let mut sync = LipSync::with_reader(sample_rate, shapes);
    let mut rows = Vec::with_capacity(samples.len() / step + 1);
    for (i, chunk) in samples.chunks(step).enumerate() {
        sync.push(chunk);
        let at = ((i + 1) * step) as f32 / sample_rate as f32 - latency;
        rows.push((
            at.max(0.0),
            sync.visemes().map(|(_, w)| w).collect(),
            sync.level(),
        ));
    }
    Ok(Heard {
        visemes: LIP_SYNC_VISEMES.to_vec(),
        rows,
        latency,
    })
}

/// Reads a voice the way the player's lip sync does, one row per frame:
/// the time the mouth should show it (already moved earlier by the latency),
/// the weight of each lip-sync viseme, and the level. `reader` is `fitted`
/// (catchlight's default, its fitted shapes) or `formants` (rules only).
#[pyo3::pyfunction]
#[pyo3(name = "listen", signature = (samples, sample_rate, frame_seconds, reader = "fitted"))]
pub fn listen_py(
    py: pyo3::Python<'_>,
    samples: Vec<f32>,
    sample_rate: u32,
    frame_seconds: f64,
    reader: &str,
) -> PyResult<Listened> {
    let shapes = self::reader(reader)?;
    let heard = py.detach(|| listen(&samples, sample_rate, frame_seconds, shapes))?;
    Ok((heard.visemes, heard.rows, heard.latency))
}

pub fn add_standard_visemes(model: &mut Model) -> PyResult<Vec<String>> {
    faces::add_standard_visemes(model, OnExisting::Keep)
        .map(|r| r.added)
        .map_err(|why| refused("visemes_refused", why))
}
