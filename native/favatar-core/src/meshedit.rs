//! Editing a part's mesh as Spine does, on catchlight-editor-core's `MeshDraft`: the draft holds its own undo, works
//! in the part's rest space, and Apply hands the finished mesh to the model with every deform refitted
//! (`set_mesh_with_refit`), so the part's expressions, clips and keyed deforms follow the new topology. The window sees
//! the draft in world units (Y up), mapped from rest space by the affine the part has at the rest pose.

use catchlight_core::geometry::EvaluatedGeometry;
use catchlight_core::{Model, ModelNodeKind, NodeId, Puppet};
use catchlight_editor_core::{AlphaMask, MeshDraft, ModelMeshExt, UvMap};
use pyo3::PyResult;

use crate::error::refused;
use crate::mesh::MAX_VERTICES;

/// Rest space to world: x' = a*x + b*y + c, y' = d*x + e*y + f.
#[derive(Clone, Copy, Debug)]
pub struct Affine([f32; 6]);

impl Affine {
    pub fn apply(&self, p: [f32; 2]) -> [f32; 2] {
        let m = self.0;
        [
            m[0] * p[0] + m[1] * p[1] + m[2],
            m[3] * p[0] + m[4] * p[1] + m[5],
        ]
    }

    /// A world-space displacement as a rest-space one.
    pub fn back_delta(&self, d: [f32; 2]) -> [f32; 2] {
        let m = self.0;
        let det = m[0] * m[4] - m[1] * m[3];
        if det.abs() < 1e-12 {
            return d;
        }
        [
            (m[4] * d[0] - m[1] * d[1]) / det,
            (-m[3] * d[0] + m[0] * d[1]) / det,
        ]
    }

    pub fn back(&self, p: [f32; 2]) -> [f32; 2] {
        let m = self.0;
        self.back_delta([p[0] - m[2], p[1] - m[5]])
    }

    /// The least-squares affine taking `rest` points onto `world` points.
    fn fit(rest: &[[f32; 2]], world: &[[f32; 2]]) -> Self {
        let n = rest.len().min(world.len());
        if n < 3 {
            return Self([1.0, 0.0, 0.0, 0.0, 1.0, 0.0]);
        }
        let (mut sx, mut sy, mut sxx, mut sxy, mut syy) = (0.0f64, 0.0, 0.0, 0.0, 0.0);
        let (mut su, mut sxu, mut syu, mut sv, mut sxv, mut syv) =
            (0.0f64, 0.0, 0.0, 0.0, 0.0, 0.0);
        for i in 0..n {
            let (x, y) = (f64::from(rest[i][0]), f64::from(rest[i][1]));
            let (u, v) = (f64::from(world[i][0]), f64::from(world[i][1]));
            sx += x;
            sy += y;
            sxx += x * x;
            sxy += x * y;
            syy += y * y;
            su += u;
            sxu += x * u;
            syu += y * u;
            sv += v;
            sxv += x * v;
            syv += y * v;
        }
        let nn = n as f64;
        let m = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, nn]];
        let solve = |r: [f64; 3]| -> [f64; 3] {
            let det = |a: [[f64; 3]; 3]| {
                a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
                    - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
                    + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
            };
            let d = det(m);
            if d.abs() < 1e-12 {
                return [1.0, 0.0, 0.0];
            }
            let mut out = [0.0; 3];
            for (k, slot) in out.iter_mut().enumerate() {
                let mut a = m;
                for row in 0..3 {
                    a[row][k] = r[row];
                }
                *slot = det(a) / d;
            }
            out
        };
        let x = solve([sxu, syu, su]);
        let y = solve([sxv, syv, sv]);
        Self([
            x[0] as f32,
            x[1] as f32,
            x[2] as f32,
            y[0] as f32,
            y[1] as f32,
            y[2] as f32,
        ])
    }
}

pub struct Edit {
    pub node: NodeId,
    pub draft: MeshDraft,
    pub map: Affine,
    /// Where the part's texture lies in world units at rest: its top-left, top-right and bottom-left corners;
    /// `None` when the mesh's texture mapping is not the plain one the tracer makes.
    pub corners: Option<[[f32; 2]; 3]>,
}

/// The draft's vertices in world units, its triangles and its constraint edges.
pub type View = (Vec<(f32, f32)>, Vec<(u32, u32, u32)>, Vec<(u32, u32)>);

pub fn begin(model: &Model, id: &NodeId) -> PyResult<Edit> {
    let node = model
        .node(id)
        .ok_or_else(|| refused("unknown_node", format!("no node {}", id.as_str())))?;
    let mesh = node
        .mesh()
        .ok_or_else(|| refused("not_meshed", format!("{} has no mesh", id.as_str())))?
        .clone();
    let tex = match &node.kind {
        ModelNodeKind::Part(p) => p.albedo().cloned(),
        _ => None,
    }
    .ok_or_else(|| {
        refused(
            "not_a_part",
            format!(
                "{} is not a drawn part; only a part's mesh is edited here",
                id.as_str()
            ),
        )
    })?;
    let texture = model
        .texture(&tex)
        .ok_or_else(|| refused("no_texture", "the part's picture is missing"))?;
    let alpha = AlphaMask::decode_as(&texture.data, texture.encoding)
        .ok_or_else(|| refused("no_texture", "the part's picture could not be read"))?;
    let draft = MeshDraft::new(&mesh, alpha).map_err(|why| refused("mesh_refused", why))?;
    let mut rest_pose = Puppet::new(model);
    rest_pose.tick(model, 0.0);
    let seen = EvaluatedGeometry::new(model, &rest_pose).map_err(|why| refused("no_mesh", why))?;
    let posed = seen.mesh(id).map_err(|why| refused("no_mesh", why))?;
    let world: Vec<[f32; 2]> = posed.vertices().map(|v| [v.world.x, v.world.y]).collect();
    let rest: Vec<[f32; 2]> = mesh.verts.as_chunks::<2>().0.to_vec();
    let map = Affine::fit(&rest, &world);
    let corners = UvMap::fit(&mesh.verts, &mesh.uvs)
        .map(|uv| [[0.0, 0.0], [1.0, 0.0], [0.0, 1.0]].map(|c| map.apply(uv.local(c))));
    Ok(Edit {
        node: id.clone(),
        draft,
        map,
        corners,
    })
}

pub fn view(edit: &Edit) -> PyResult<View> {
    let w = edit.draft.working();
    let verts = w.verts();
    if verts.len() / 2 > MAX_VERTICES {
        return Err(refused(
            "mesh_too_large",
            format!("more than {MAX_VERTICES} vertices"),
        ));
    }
    let points = verts
        .as_chunks::<2>()
        .0
        .iter()
        .map(|p| {
            let q = edit.map.apply(*p);
            (q[0], q[1])
        })
        .collect();
    let tris = w
        .triangulate()
        .unwrap_or_default()
        .into_iter()
        .map(|t| (t[0], t[1], t[2]))
        .collect();
    Ok((points, tris, w.constraints().to_vec()))
}

pub fn apply(model: &mut Model, edit: &Edit) -> PyResult<()> {
    let mesh = edit
        .draft
        .finish()
        .map_err(|why| refused("mesh_refused", why))?;
    model
        .set_mesh_with_refit(&edit.node, mesh)
        .map_err(|why| refused("refused_edit", why))?;
    Ok(())
}
