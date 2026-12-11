use catchlight_core::formats::clm::{ClmIndices, ClmMesh, TextureAlpha, TextureEncoding};
use catchlight_core::{Model, ModelNode, ModelNodeKind, ModelPart, ModelTexture, NodeId, TexId};

pub const MAX_PARTS: usize = 512;
pub const MAX_SIDE: u32 = 16_384;
pub const CELL: f32 = 8.0;
pub const MAX_CELLS: usize = 48;

#[derive(Debug, Clone)]
pub struct CutPart {
    pub name: String,
    pub png: Vec<u8>,
    pub left: f32,
    pub top: f32,
    pub z: f32,
}

fn png_size(png: &[u8]) -> Option<(u32, u32)> {
    if png.len() < 24 || &png[..8] != b"\x89PNG\r\n\x1a\n" || &png[12..16] != b"IHDR" {
        return None;
    }
    let w = u32::from_be_bytes([png[16], png[17], png[18], png[19]]);
    let h = u32::from_be_bytes([png[20], png[21], png[22], png[23]]);
    Some((w, h))
}

#[must_use]
pub fn sheet(x0: f32, y0: f32, w: f32, h: f32) -> ClmMesh {
    let cols = ((w / CELL).ceil() as usize).clamp(1, MAX_CELLS);
    let rows = ((h / CELL).ceil() as usize).clamp(1, MAX_CELLS);
    let (mut verts, mut uvs, mut indices) = (Vec::new(), Vec::new(), Vec::new());
    for r in 0..=rows {
        for c in 0..=cols {
            let u = c as f32 / cols as f32;
            let v = r as f32 / rows as f32;
            verts.extend([x0 + u * w, y0 - v * h]);
            uvs.extend([u, v]);
        }
    }
    let side = (cols + 1) as u16;
    for r in 0..rows as u16 {
        for c in 0..cols as u16 {
            let at = r * side + c;
            let below = at + side;
            indices.extend([at, at + 1, below, at + 1, below + 1, below]);
        }
    }
    ClmMesh {
        verts,
        uvs,
        indices: ClmIndices::U16(indices),
        origin: [0.0; 2],
    }
}

#[must_use]
pub fn soup(x0: f32, y0: f32, w: f32, h: f32) -> ClmMesh {
    let cols = ((w / CELL).ceil() as usize).clamp(1, MAX_CELLS);
    let rows = ((h / CELL).ceil() as usize).clamp(1, MAX_CELLS);
    let (mut verts, mut uvs, mut indices) = (Vec::new(), Vec::new(), Vec::new());
    let mut next: u16 = 0;
    for r in 0..rows {
        for c in 0..cols {
            for (dc, dr) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                let u = (c + dc) as f32 / cols as f32;
                let v = (r + dr) as f32 / rows as f32;
                verts.extend([x0 + u * w, y0 - v * h]);
                uvs.extend([u, v]);
            }
            indices.extend([next, next + 1, next + 2, next + 1, next + 3, next + 2]);
            next += 4;
        }
    }
    ClmMesh {
        verts,
        uvs,
        indices: ClmIndices::U16(indices),
        origin: [0.0; 2],
    }
}

pub fn add_flat_part(
    model: &mut Model,
    name: &str,
    area: [f32; 4],
    z: f32,
    png: Vec<u8>,
) -> Result<(), String> {
    let [x0, y0, x1, y1] = area;
    if !(x1 > x0 && y1 > y0) || area.iter().any(|v| !v.is_finite()) {
        return Err(format!(
            "{name}'s area needs a left below its right and a bottom below its top"
        ));
    }
    let root = model
        .roots()
        .first()
        .cloned()
        .ok_or("the character has no root")?;
    let id = NodeId::new(name).map_err(|why| format!("{name}: {why}"))?;
    let mut node = ModelNode::new(
        name,
        ModelNodeKind::Part(ModelPart::new(soup(x0, y1, x1 - x0, y1 - y0))),
    );
    node.properties.z_order = z;
    model
        .add_node_with_id(id.clone(), &root, node)
        .map_err(|why| format!("{name}: {why}"))?;
    recolour(model, name, png, 0)
}

pub fn recolour(model: &mut Model, name: &str, png: Vec<u8>, serial: u32) -> Result<(), String> {
    let id = NodeId::new(name).map_err(|why| format!("{name}: {why}"))?;
    let texture = ModelTexture {
        encoding: TextureEncoding::Png,
        alpha: TextureAlpha::Straight,
        data: png.into(),
    };
    let tex = TexId::new(format!("tex-{name}-{serial}")).map_err(|why| why.to_string())?;
    model
        .add_texture_with_id(tex, &id, texture)
        .map_err(|why| format!("{name}: {why}"))
}

pub fn build(parts: &[CutPart], frame: [f32; 2]) -> Result<Model, String> {
    if parts.is_empty() {
        return Err("a cut-out puppet needs at least one part".to_string());
    }
    if parts.len() > MAX_PARTS {
        return Err(format!("a cut-out puppet has at most {MAX_PARTS} parts"));
    }
    if !(frame[0] > 0.0
        && frame[1] > 0.0
        && frame[0] <= MAX_SIDE as f32
        && frame[1] <= MAX_SIDE as f32)
    {
        return Err(format!("the frame is 1 to {MAX_SIDE} pixels each way"));
    }
    let mut model = Model::new();
    let root = model
        .roots()
        .first()
        .cloned()
        .ok_or("a new character has no root")?;
    let cx = frame[0] / 2.0;
    for p in parts {
        let (w, h) = png_size(&p.png).ok_or_else(|| format!("{} is not a PNG", p.name))?;
        if w == 0 || h == 0 || w > MAX_SIDE || h > MAX_SIDE {
            return Err(format!("{} is 1 to {MAX_SIDE} pixels each way", p.name));
        }
        if ![p.left, p.top, p.z].iter().all(|v| v.is_finite()) {
            return Err(format!("{}'s place is not a number", p.name));
        }
        let id = NodeId::new(&p.name).map_err(|why| format!("{}: {why}", p.name))?;
        let mesh = sheet(p.left - cx, frame[1] - p.top, w as f32, h as f32);
        let mut node = ModelNode::new(&p.name, ModelNodeKind::Part(ModelPart::new(mesh)));
        node.properties.z_order = p.z;
        model
            .add_node_with_id(id.clone(), &root, node)
            .map_err(|why| format!("{}: {why}", p.name))?;
        let texture = ModelTexture {
            encoding: TextureEncoding::Png,
            alpha: TextureAlpha::Straight,
            data: p.png.clone().into(),
        };
        let tex = TexId::new(format!("tex-{}", p.name)).map_err(|why| why.to_string())?;
        model
            .add_texture_with_id(tex, &id, texture)
            .map_err(|why| format!("{}: {why}", p.name))?;
    }
    Ok(model)
}
