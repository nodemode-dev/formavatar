use catchlight_core::formats::clm::{TextureAlpha, TextureEncoding};
use catchlight_core::{Model, ModelNodeKind, NodeId};
use pyo3::prelude::*;

use crate::error::refused;
use crate::render::encode_png;

/// A part's own texture as a straight-alpha PNG no larger than `max` on its longer side, with its full size.
pub fn part_png(model: &Model, id: &NodeId, max: u32) -> PyResult<(Vec<u8>, u32, u32)> {
    let Some(node) = model.node(id) else {
        return Err(refused(
            "unknown_node",
            format!("the character has no node {id}"),
        ));
    };
    let ModelNodeKind::Part(part) = &node.kind else {
        return Err(refused(
            "not_a_part",
            format!("{id} is a group, which has no picture of its own"),
        ));
    };
    let Some(texture) = part.albedo().and_then(|tex| model.texture(tex)) else {
        return Err(refused("no_texture", format!("{id} has no texture")));
    };
    let format = match texture.encoding {
        TextureEncoding::Png => image::ImageFormat::Png,
        TextureEncoding::Tga => image::ImageFormat::Tga,
    };
    let picture = image::load_from_memory_with_format(&texture.data, format)
        .map_err(|why| refused("unreadable_texture", why))?;
    let (width, height) = (picture.width(), picture.height());
    let side = max.clamp(16, 2048);
    let small = if width > side || height > side {
        picture.thumbnail(side, side)
    } else {
        picture
    };
    let mut rgba = small.into_rgba8();
    if texture.alpha == TextureAlpha::PremultipliedSrgb {
        for px in rgba.pixels_mut() {
            let a = u32::from(px.0[3]);
            if a > 0 && a < 255 {
                for c in px.0.iter_mut().take(3) {
                    *c = u8::try_from((u32::from(*c) * 255 + a / 2) / a).unwrap_or(255);
                }
            }
        }
    }
    let (w, h) = rgba.dimensions();
    Ok((encode_png(rgba.as_raw(), w, h)?, width, height))
}
