use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::{Model, NodeId, Puppet};
use pyo3::PyResult;

use crate::error::refused;

pub const MAX_VERTICES: usize = 65_536;

pub type Wire = (Vec<(f32, f32)>, Vec<(u32, u32, u32)>);

/// A meshed node's vertices in world units (Y up) and its triangles, as the
/// character is posed now.
pub fn wire(model: &Model, puppet: &Puppet, id: &NodeId) -> PyResult<Wire> {
    let mut posed = puppet.clone();
    posed.tick(model, 0.0);
    let seen = EvaluatedGeometry::new(model, &posed).map_err(|why| refused("no_mesh", why))?;
    let mesh = seen.mesh(id).map_err(|why| refused("no_mesh", why))?;
    if mesh.vertex_count() > MAX_VERTICES {
        return Err(refused(
            "mesh_too_large",
            format!("{} has more than {MAX_VERTICES} vertices", id.as_str()),
        ));
    }
    let points = mesh.vertices().map(|v| (v.world.x, v.world.y)).collect();
    let triangles = mesh.triangles().map(|(_, [a, b, c])| (a, b, c)).collect();
    Ok((points, triangles))
}
