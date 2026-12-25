use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::texture::unpremultiply_linear_from_srgb_inplace;
use catchlight_core::{Model, ModelNodeKind, Puppet};
use catchlight_extension_animations::{AnimationPlayer, Clip, LiveInputs, Rig};
use catchlight_wgpu::{DeformSet, Framing, PrepareOptions, RenderCache, RenderContext, RenderList};
use glam::Vec2;
use pyo3::prelude::*;
use pyo3::types::{PyBytes, PyDict};

use crate::character::Character;
use crate::clips;
use crate::error::refused;

pub const MAX_SIDE: u32 = 8192;
pub const MAX_PIXELS: u64 = 8192 * 8192;
const FIT_SAMPLES: u32 = 600;

/// One clip played from its first frame and drawn frame by frame on the GPU,
/// headless. Each frame is straight-alpha RGBA, ready for a PNG or an encoder.
#[pyclass(module = "favatar_core")]
pub struct Render {
    ctx: RenderContext,
    cache: RenderCache,
    deform: Option<DeformSet>,
    model: Model,
    puppet: Puppet,
    player: AnimationPlayer,
    step: f32,
    frames: u32,
    index: u32,
    drawn: bool,
    framing: Framing,
    clear: wgpu::Color,
    adapter: String,
}

#[pymethods]
impl Render {
    #[new]
    #[pyo3(signature = (character, clip, width, height, background=None, margin=0.08, area=None))]
    #[allow(clippy::too_many_arguments)]
    fn new(
        py: Python<'_>,
        character: &Character,
        clip: Option<&str>,
        width: u32,
        height: u32,
        background: Option<(f64, f64, f64, f64)>,
        margin: f64,
        area: Option<(f32, f32, f32, f32)>,
    ) -> PyResult<Self> {
        if let Some((l, b, r, t)) = area
            && !(l.is_finite() && b.is_finite() && r > l && t > b)
        {
            return Err(refused(
                "bad_area",
                "the area is left, bottom, right, top with right past left and top above bottom",
            ));
        }
        size_ok(width, height)?;
        if !margin.is_finite() || !(0.0..=1.0).contains(&margin) {
            return Err(refused("bad_margin", "the margin is 0 to 1"));
        }
        let model = character.model.clone();
        let clip = clip.map(|name| clips::read(&model, name)).transpose()?;
        let pose = clip.is_none().then(|| character.puppet.clone());
        let clear = clear_colour(background)?;
        let area = area.map(|(l, b, r, t)| (Vec2::new(l, b), Vec2::new(r, t)));
        py.detach(|| {
            Self::build(
                model,
                clip,
                pose,
                (width, height),
                clear,
                margin as f32,
                area,
            )
        })
    }

    /// How many frames the clip gives: one for a still.
    #[getter]
    fn frames(&self) -> u32 {
        self.frames
    }

    /// The frame `next` draws, from 0.
    #[getter]
    fn index(&self) -> u32 {
        self.index
    }

    #[getter]
    fn seconds_per_frame(&self) -> f32 {
        self.step
    }

    #[getter]
    fn width(&self) -> u32 {
        self.ctx.width()
    }

    #[getter]
    fn height(&self) -> u32 {
        self.ctx.height()
    }

    /// The GPU drawing the frames, as wgpu names it.
    #[getter]
    fn adapter(&self) -> String {
        self.adapter.clone()
    }

    /// Where the camera looks and how much of the world it holds, in world
    /// units: (centre x, centre y, height).
    #[getter]
    fn framing(&self) -> (f32, f32, f32) {
        (
            self.framing.center.x,
            self.framing.center.y,
            self.framing.height,
        )
    }

    /// The next frame as straight-alpha RGBA, or None after the last one.
    fn next_rgba<'py>(&mut self, py: Python<'py>) -> PyResult<Option<Bound<'py, PyBytes>>> {
        if self.index >= self.frames {
            return Ok(None);
        }
        let pixels = py.detach(|| self.draw())?;
        Ok(Some(PyBytes::new(py, &pixels)))
    }

    /// The next frame as a PNG with its alpha, or None after the last one.
    fn next_png<'py>(&mut self, py: Python<'py>) -> PyResult<Option<Bound<'py, PyBytes>>> {
        if self.index >= self.frames {
            return Ok(None);
        }
        let (w, h) = (self.ctx.width(), self.ctx.height());
        let png = py.detach(|| self.draw().and_then(|pixels| encode_png(&pixels, w, h)))?;
        Ok(Some(PyBytes::new(py, &png)))
    }

    /// Skips frames without drawing them, so a range can start late; the
    /// character still moves through them, as hair keeps swinging.
    fn skip(&mut self, py: Python<'_>, count: u32) {
        py.detach(|| {
            for _ in 0..count.min(self.frames.saturating_sub(self.index)) {
                self.advance();
                self.index += 1;
            }
        });
    }
}

impl Render {
    fn build(
        model: Model,
        clip: Option<Clip>,
        pose: Option<Puppet>,
        (width, height): (u32, u32),
        clear: wgpu::Color,
        margin: f32,
        area: Option<(Vec2, Vec2)>,
    ) -> PyResult<Self> {
        let mut ctx = pollster::block_on(RenderContext::new(width, height))
            .map_err(|why| refused("no_gpu", gpu_sentence(&why)))?;
        let info = ctx.renderer.device.adapter_info();
        let adapter = format!("{} ({:?})", info.name, info.backend);
        let cache = RenderCache::prepare(&mut ctx.renderer, &model, PrepareOptions::default())
            .map_err(|why| refused("render_failed", why))?;
        let deform = Some(ctx.renderer.acquire_deform_set());
        let (frames, step) = clip
            .as_ref()
            .map_or((1, 1.0 / 30.0), |c| (c.length.max(1), c.timestep));
        let bounds = match area {
            Some(a) => a,
            None => fit(&model, clip.as_ref(), pose.clone(), frames, step)?,
        };
        let framing = frame(bounds, width, height, margin);
        let (puppet, player) = start(&model, clip.as_ref(), pose);
        Ok(Self {
            ctx,
            cache,
            deform,
            model,
            puppet,
            player,
            step,
            frames,
            index: 0,
            drawn: false,
            framing,
            clear,
            adapter,
        })
    }

    fn advance(&mut self) {
        self.player.advance_with(
            &mut self.puppet,
            self.step,
            Rig::of(&self.model),
            &LiveInputs::default(),
        );
        self.puppet.tick(&self.model, self.step);
    }

    fn draw(&mut self) -> PyResult<Vec<u8>> {
        if self.drawn {
            self.advance();
        }
        let set = self
            .deform
            .ok_or_else(|| refused("render_failed", "the render was closed"))?;
        let mut list = RenderList::default();
        self.cache
            .refresh_puppet(
                &mut self.ctx.renderer,
                &self.model,
                &self.puppet,
                set,
                &mut list,
            )
            .map_err(|why| refused("render_failed", why))?;
        let (w, h) = (self.ctx.width(), self.ctx.height());
        let mut pixels = self
            .ctx
            .render_rgba(&list, self.framing, w, h, Some(self.clear))
            .map_err(|why| refused("render_failed", why))?;
        unpremultiply_linear_from_srgb_inplace(&mut pixels);
        self.index += 1;
        self.drawn = true;
        Ok(pixels)
    }
}

impl Drop for Render {
    fn drop(&mut self) {
        if let Some(set) = self.deform.take() {
            let _ = self.ctx.renderer.release_deform_set(set);
        }
    }
}

fn size_ok(width: u32, height: u32) -> PyResult<()> {
    if width < 16 || height < 16 || width > MAX_SIDE || height > MAX_SIDE {
        return Err(refused(
            "bad_size",
            format!("a frame is 16 to {MAX_SIDE} pixels a side, not {width} by {height}"),
        ));
    }
    if u64::from(width) * u64::from(height) > MAX_PIXELS {
        return Err(refused("bad_size", "the frame holds too many pixels"));
    }
    Ok(())
}

fn clear_colour(background: Option<(f64, f64, f64, f64)>) -> PyResult<wgpu::Color> {
    let (r, g, b, a) = background.unwrap_or((0.0, 0.0, 0.0, 0.0));
    if [r, g, b, a]
        .iter()
        .any(|v| !v.is_finite() || !(0.0..=1.0).contains(v))
    {
        return Err(refused(
            "bad_background",
            "a background is red, green, blue and alpha from 0 to 1",
        ));
    }
    Ok(wgpu::Color {
        r: linear(r) * a,
        g: linear(g) * a,
        b: linear(b) * a,
        a,
    })
}

fn linear(c: f64) -> f64 {
    if c <= 0.04045 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

fn gpu_sentence(why: &impl std::fmt::Display) -> String {
    format!(
        "no GPU adapter answered for rendering ({why}); on Linux install a Vulkan driver (Mesa's lavapipe works without a GPU)"
    )
}

/// A still starts from the character's current pose; a clip from its rest.
fn start(model: &Model, clip: Option<&Clip>, pose: Option<Puppet>) -> (Puppet, AnimationPlayer) {
    let mut puppet = pose.unwrap_or_else(|| Puppet::new(model));
    let mut player = AnimationPlayer::default();
    if let Some(clip) = clip {
        for lane in &clip.lanes {
            if let Some(param) = lane.param() {
                puppet.set_param_value(param, lane.value_at(0.0));
            }
        }
        player.set_clips(vec![clip.clone()]);
        player.play(&clip.name);
    }
    player.advance_with(&mut puppet, 0.0, Rig::of(model), &LiveInputs::default());
    puppet.tick(model, 0.0);
    (puppet, player)
}

/// The world box every drawn part covers over the clip, sampled on at most
/// FIT_SAMPLES frames, so the camera holds still and nothing leaves the frame.
fn fit(
    model: &Model,
    clip: Option<&Clip>,
    pose: Option<Puppet>,
    frames: u32,
    step: f32,
) -> PyResult<(Vec2, Vec2)> {
    let (mut puppet, mut player) = start(model, clip, pose);
    let stride = frames.div_ceil(FIT_SAMPLES).max(1);
    let mut lo = Vec2::splat(f32::INFINITY);
    let mut hi = Vec2::splat(f32::NEG_INFINITY);
    for index in 0..frames {
        if index > 0 {
            player.advance_with(&mut puppet, step, Rig::of(model), &LiveInputs::default());
            puppet.tick(model, step);
        }
        if index % stride != 0 && index + 1 != frames {
            continue;
        }
        let Ok(seen) = EvaluatedGeometry::new(model, &puppet) else {
            continue;
        };
        for id in model.node_ids() {
            let drawn = model
                .node(id)
                .is_some_and(|n| n.properties.enabled && matches!(n.kind, ModelNodeKind::Part(_)));
            if !drawn {
                continue;
            }
            if let Ok(Some(b)) = seen.mesh(id).and_then(|m| m.world_bounds()) {
                lo = lo.min(b.min);
                hi = hi.max(b.max);
            }
        }
    }
    if !(lo.is_finite() && hi.is_finite()) || hi.x <= lo.x || hi.y <= lo.y {
        return Err(refused(
            "nothing_drawn",
            "the character has no visible part to frame",
        ));
    }
    Ok((lo, hi))
}

fn frame((lo, hi): (Vec2, Vec2), width: u32, height: u32, margin: f32) -> Framing {
    let size = hi - lo;
    let aspect = width as f32 / height as f32;
    let tall = size.y.max(size.x / aspect);
    Framing {
        center: (lo + hi) * 0.5,
        height: tall * (1.0 + 2.0 * margin),
    }
}

pub fn encode_png(pixels: &[u8], width: u32, height: u32) -> PyResult<Vec<u8>> {
    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut writer = encoder
            .write_header()
            .map_err(|why| refused("png_failed", why))?;
        writer
            .write_image_data(pixels)
            .map_err(|why| refused("png_failed", why))?;
    }
    Ok(out)
}

/// The GPU the renderer would use, or the sentence saying why there is none.
#[pyfunction]
pub fn gpu(py: Python<'_>) -> PyResult<Bound<'_, PyDict>> {
    let found = py.detach(|| pollster::block_on(catchlight_wgpu::GpuContext::headless_adapter()));
    let out = PyDict::new(py);
    match found {
        Ok((_, adapter)) => {
            let info = adapter.get_info();
            out.set_item("ok", true)?;
            out.set_item("name", info.name)?;
            out.set_item("backend", format!("{:?}", info.backend))?;
            out.set_item("kind", format!("{:?}", info.device_type))?;
        }
        Err(why) => {
            out.set_item("ok", false)?;
            out.set_item("why", gpu_sentence(&why))?;
        }
    }
    Ok(out)
}
