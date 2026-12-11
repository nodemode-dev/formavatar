use catchlight_core::{
    BindingKey, BindingTarget, Model, ModelNode, ModelParam, NodeId, ParamId, Puppet,
};
use catchlight_extension_animations::Animations;
use catchlight_extension_expressions::{Expressions, Group};
use catchlight_extension_humanoid::Humanoid;
use pyo3::prelude::*;
use pyo3::types::{PyBytes, PyDict};

use crate::edit::{Edits, carry_pose, name, node_id};
use crate::error::refused;
use crate::humanoid;
use crate::{clips, mesh, meshedit, parts, picture, swap, toonity, toonity_edit, voice};

#[pyclass(module = "favatar_core")]
pub struct Character {
    pub(crate) model: Model,
    pub(crate) puppet: Puppet,
    edits: Edits,
    mesh_edit: Option<meshedit::Edit>,
    toonity: Option<toonity::Held>,
}

#[pymethods]
impl Character {
    #[new]
    fn open(data: &[u8]) -> PyResult<Self> {
        let model = Model::from_clm_bytes(data).map_err(|why| refused("unreadable", why))?;
        let puppet = Puppet::new(&model);
        let edits = Edits::new(&model);
        Ok(Self {
            model,
            puppet,
            edits,
            mesh_edit: None,
            toonity: None,
        })
    }

    /// Toonity: solve a rig and pose at a time and lay the result on the puppet, in place of the last one.
    fn toonity_apply(
        &mut self,
        rig: &str,
        pose: &str,
        time: f32,
    ) -> PyResult<(Vec<String>, Vec<String>)> {
        let applied = toonity::run(
            &self.model,
            &mut self.puppet,
            &mut self.toonity,
            rig,
            pose,
            time,
        )?;
        Ok((applied.nodes, applied.missing))
    }

    fn toonity_local(&self, node: &str, x: f32, y: f32) -> PyResult<(f32, f32)> {
        node_id(&self.model, node)?;
        favatar_catchlight::local_point(&self.model, &self.puppet, node, [x, y])
            .map(|[a, b]| (a, b))
            .ok_or_else(|| {
                refused(
                    "no_frame",
                    format!("{node} is scaled to nothing, so it has no frame to map into"),
                )
            })
    }

    /// Toonity: the rig and timeline this character carries, as JSON.
    fn toonity_doc(&self) -> PyResult<String> {
        toonity::doc(&self.model)?
            .to_json()
            .map_err(|why| refused(why.code, why.why))
    }

    /// Toonity: one rig or timeline edit, as one undo step; gives back what it did, as JSON.
    fn toonity_edit(&mut self, op: &str, args: &str) -> PyResult<String> {
        if args.len() > 1024 * 1024 {
            return Err(refused(
                "too_large",
                "a Toonity edit's arguments are at most 1 MB",
            ));
        }
        let args: serde_json::Value =
            serde_json::from_str(args).map_err(|why| refused("bad_args", why))?;
        let mut doc = toonity::doc(&self.model)?;
        let mut next = self.model.clone();
        let result = if matches!(op, "shape_add" | "shape_style_set") {
            crate::toonity_shapes::model_edit(&mut next, &mut doc, op, &args)?
        } else {
            let base = toonity::baseline(&self.model, &self.puppet, &self.toonity);
            toonity_edit::edit(&self.model, &base, &mut doc, op, &args)?
        };
        if op == "weights_get" || op == "pose_get" {
            return Ok(result.to_string());
        }
        toonity::write(&mut next, &doc)?;
        self.commit(next)?;
        Ok(result.to_string())
    }

    /// Toonity: show the timeline at a frame (fractional frames between keys), with an agent's pose over it, or one action alone while it is edited.
    #[pyo3(signature = (frame, pose=None, action=None, camera=false))]
    fn toonity_show(
        &mut self,
        frame: f32,
        pose: Option<&str>,
        action: Option<&str>,
        camera: bool,
    ) -> PyResult<(Vec<String>, Vec<String>)> {
        let applied = toonity::show(
            &self.model,
            &mut self.puppet,
            &mut self.toonity,
            (frame, camera),
            pose,
            action,
        )?;
        Ok((applied.nodes, applied.missing))
    }

    fn toonity_clear(&mut self) -> usize {
        toonity::stop(&mut self.puppet, &mut self.toonity)
    }

    fn toonity_mark(&mut self) -> PyResult<bool> {
        let mut next = self.model.clone();
        if !toonity::mark(&mut next)? {
            return Ok(false);
        }
        self.commit(next)?;
        Ok(true)
    }

    fn toonity_state<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let out = PyDict::new(py);
        out.set_item("extension", toonity::version(&self.model))?;
        out.set_item("posed", toonity::nodes(&self.toonity))?;
        Ok(out)
    }

    fn undo(&mut self) -> PyResult<bool> {
        self.step(true)
    }

    fn redo(&mut self) -> PyResult<bool> {
        self.step(false)
    }

    fn rename_node(&mut self, node: &str, text: &str) -> PyResult<String> {
        let id = node_id(&self.model, node)?;
        let label = name(text)?;
        let same = self
            .model
            .node(&id)
            .is_some_and(|n| n.properties.name == label);
        if !same {
            let mut next = self.model.clone();
            next.update_node(&id, |p| p.name = label.clone())
                .map_err(|why| refused("refused_edit", why))?;
            self.commit(next)?;
        }
        Ok(label.as_str().to_owned())
    }

    fn show_node(&mut self, node: &str, shown: bool) -> PyResult<bool> {
        let id = node_id(&self.model, node)?;
        let same = self
            .model
            .node(&id)
            .is_some_and(|n| n.properties.enabled == shown);
        if !same {
            let mut next = self.model.clone();
            next.update_node(&id, |p| p.enabled = shown)
                .map_err(|why| refused("refused_edit", why))?;
            self.commit(next)?;
        }
        Ok(shown)
    }

    fn set_depth(&mut self, node: &str, z: f64) -> PyResult<f32> {
        let id = node_id(&self.model, node)?;
        if !z.is_finite() {
            return Err(refused(
                "not_a_number",
                format!("{node}'s depth cannot be {z}"),
            ));
        }
        let depth = z as f32;
        let same = self
            .model
            .node(&id)
            .is_some_and(|n| n.properties.z_order == depth);
        if !same {
            let mut next = self.model.clone();
            next.update_node(&id, |p| p.z_order = depth)
                .map_err(|why| refused("refused_edit", why))?;
            self.commit(next)?;
        }
        Ok(depth)
    }

    fn rename_param(&mut self, param: &str, text: &str) -> PyResult<String> {
        let id = self.param_id(param)?;
        let label = name(text)?;
        let same = self.model.param(&id).is_some_and(|p| p.name == label);
        if !same {
            let mut next = self.model.clone();
            next.set_param_name(&id, label.clone())
                .map_err(|why| refused("refused_edit", why))?;
            self.commit(next)?;
        }
        Ok(label.as_str().to_owned())
    }

    fn set_default(&mut self, param: &str, value: f64) -> PyResult<f32> {
        let id = self.param_id(param)?;
        if !value.is_finite() {
            return Err(refused(
                "not_a_number",
                format!("{param}'s default cannot be {value}"),
            ));
        }
        let range = self.model.param(&id).map_or((0.0, 0.0), |p| (p.min, p.max));
        let set = (value as f32).clamp(range.0, range.1);
        let same = self.model.param(&id).is_some_and(|p| p.default == set);
        if !same {
            let mut next = self.model.clone();
            next.set_param_default(&id, set)
                .map_err(|why| refused("refused_edit", why))?;
            self.commit(next)?;
        }
        Ok(set)
    }

    /// Start editing a part's mesh: the draft is held here until Apply or Cancel, with its own undo.
    fn mesh_begin(&mut self, node: &str) -> PyResult<meshedit::View> {
        let id = node_id(&self.model, node)?;
        let edit = meshedit::begin(&self.model, &id)?;
        let view = meshedit::view(&edit)?;
        self.mesh_edit = Some(edit);
        Ok(view)
    }

    /// The draft part's texture as a PNG no larger than `max`, with where its top-left, top-right and bottom-left
    /// corners lie in world units at rest, so the window can lay it under the draft; no draft, or a texture
    /// mapping the tracer did not make, is refused.
    #[pyo3(signature = (max = 1024))]
    fn mesh_texture<'py>(
        &self,
        py: Python<'py>,
        max: u32,
    ) -> PyResult<(Bound<'py, PyBytes>, [[f32; 2]; 3])> {
        let Some(edit) = &self.mesh_edit else {
            return Err(refused("no_draft", "no mesh is being edited"));
        };
        let Some(corners) = edit.corners else {
            return Err(refused(
                "custom_mapping",
                "this part's texture is mapped in a way the texture view cannot lay under its mesh",
            ));
        };
        let (png, _, _) = picture::part_png(&self.model, &edit.node, max)?;
        Ok((PyBytes::new(py, &png), corners))
    }

    /// A part's own texture as a PNG no larger than `max` on its longer side, with the texture's full size.
    #[pyo3(signature = (node, max = 128))]
    fn part_image<'py>(
        &self,
        py: Python<'py>,
        node: &str,
        max: u32,
    ) -> PyResult<(Bound<'py, PyBytes>, u32, u32)> {
        let id = node_id(&self.model, node)?;
        let (png, width, height) = picture::part_png(&self.model, &id, max)?;
        Ok((PyBytes::new(py, &png), width, height))
    }

    /// The draft as it is now, with which part, whether it changed, and whether it can undo and redo.
    #[allow(clippy::type_complexity)]
    fn mesh_state(&self) -> PyResult<Option<(String, meshedit::View, bool, bool, bool)>> {
        let Some(edit) = &self.mesh_edit else {
            return Ok(None);
        };
        Ok(Some((
            edit.node.as_str().to_owned(),
            meshedit::view(edit)?,
            edit.draft.dirty(),
            edit.draft.can_undo(),
            edit.draft.can_redo(),
        )))
    }

    /// One mesh edit: move (indices, dx, dy in world units), add (x, y), delete (indices), edge (a, b), contour
    /// (spacing, margin in texels), grid (columns, rows), undo or redo.
    #[pyo3(signature = (op, indices = Vec::new(), a = 0.0, b = 0.0))]
    fn mesh_op(&mut self, op: &str, indices: Vec<u32>, a: f64, b: f64) -> PyResult<meshedit::View> {
        let edit = self
            .mesh_edit
            .as_mut()
            .ok_or_else(|| refused("no_mesh_edit", "no mesh is being edited; begin with a part"))?;
        let bad = |why: catchlight_editor_core::MeshError| refused("mesh_refused", why);
        match op {
            "move" => {
                let d = edit.map.back_delta([a as f32, b as f32]);
                edit.draft.begin_gesture();
                let done = edit.draft.translate_vertices(&indices, d);
                edit.draft.end_gesture(done.is_ok());
                done.map_err(bad)?;
            }
            "add" => {
                let p = edit.map.back([a as f32, b as f32]);
                edit.draft.add_vertex(p).map_err(bad)?;
            }
            "delete" => edit.draft.delete_vertices(&indices).map_err(bad)?,
            "edge" => {
                let (Some(&x), Some(&y)) = (indices.first(), indices.get(1)) else {
                    return Err(refused("bad_edge", "an edge needs two vertices"));
                };
                edit.draft.toggle_edge(x, y).map_err(bad)?;
            }
            "contour" => edit
                .draft
                .generate_contour(a.max(1.0) as u32, b.max(0.0) as u32)
                .map_err(bad)?,
            "grid" => edit
                .draft
                .generate_grid(a.max(2.0) as u32, b.max(2.0) as u32)
                .map_err(bad)?,
            "undo" => edit.draft.undo(),
            "redo" => edit.draft.redo(),
            other => {
                return Err(refused(
                    "unknown_op",
                    format!("there is no mesh edit {other}"),
                ));
            }
        }
        if matches!(op, "add" | "contour" | "grid")
            && edit.draft.working().verts().len() / 2 > mesh::MAX_VERTICES
        {
            edit.draft.undo();
            return Err(refused(
                "mesh_too_large",
                format!(
                    "A part's mesh can hold at most {} vertices, and this would go past it, so it was not done. Use fewer points.",
                    mesh::MAX_VERTICES
                ),
            ));
        }
        meshedit::view(edit)
    }

    /// Give the part its new mesh as one undo step, every deform refitted; the draft ends.
    fn mesh_apply(&mut self) -> PyResult<String> {
        let edit = self
            .mesh_edit
            .take()
            .ok_or_else(|| refused("no_mesh_edit", "no mesh is being edited"))?;
        let mut next = self.model.clone();
        meshedit::apply(&mut next, &edit)?;
        self.commit(next)?;
        Ok(edit.node.as_str().to_owned())
    }

    fn mesh_cancel(&mut self) -> bool {
        self.mesh_edit.take().is_some()
    }

    /// The node's rest mesh bounds as (min x, min y, max x, max y), in the space its keyed deforms are written in.
    fn rest_bounds(&self, node: &str) -> PyResult<(f32, f32, f32, f32)> {
        let id = node_id(&self.model, node)?;
        let mesh = self
            .model
            .node(&id)
            .and_then(ModelNode::mesh)
            .ok_or_else(|| refused("not_meshed", format!("{node} has no mesh")))?;
        let mut b = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for v in mesh.verts.as_chunks::<2>().0 {
            b = (b.0.min(v[0]), b.1.min(v[1]), b.2.max(v[0]), b.3.max(v[1]));
        }
        Ok(b)
    }

    /// A new param driving a keyed deform of one meshed node: each key is (position 0 to 1 along the param's range,
    /// angle in degrees, scale x, scale y, move x, move y), applied to the rest mesh about the pivot. This is how arms
    /// get a raise and a swing, and how a look gets a head size, on characters rigged without them. One undo step.
    /// With `reuse`, an existing param drives this node too, so one param can bind both eyes.
    #[allow(clippy::too_many_arguments)]
    #[pyo3(signature = (param, node, min, max, pivot, keys, reuse = false))]
    fn add_motion_param(
        &mut self,
        param: &str,
        node: &str,
        min: f64,
        max: f64,
        pivot: (f64, f64),
        keys: Vec<(f64, f64, f64, f64, f64, f64)>,
        reuse: bool,
    ) -> PyResult<usize> {
        let pid = ParamId::new(param).map_err(|why| refused("bad_param", why))?;
        let exists = self.model.param(&pid).is_some();
        if exists && !reuse {
            return Err(refused(
                "exists",
                format!("the character already has a param {param}"),
            ));
        }
        let nid = node_id(&self.model, node)?;
        let verts = self
            .model
            .node(&nid)
            .and_then(ModelNode::mesh)
            .map(|m| m.verts.clone())
            .ok_or_else(|| refused("not_meshed", format!("{node} has no mesh")))?;
        if keys.len() < 2 {
            return Err(refused(
                "too_few_keys",
                "a motion param needs at least two keys",
            ));
        }
        let mut next = self.model.clone();
        let default = 0.0_f32.clamp(min as f32, max as f32);
        if !exists {
            next.add_param_with_id(
                pid.clone(),
                ModelParam::new(name(param)?, min as f32, max as f32, default),
            )
            .map_err(|why| refused("refused_edit", why))?;
        }
        let key = BindingKey::new(pid, nid, BindingTarget::Deform);
        let positions: Vec<f32> = keys.iter().map(|k| k.0 as f32).collect();
        next.add_binding_with_positions(&key, vec![positions])
            .map_err(|why| refused("refused_edit", why))?;
        let (px, py) = (pivot.0 as f32, pivot.1 as f32);
        for (i, &(_, angle, sx, sy, dx, dy)) in keys.iter().enumerate() {
            let (sin, cos) = (angle as f32).to_radians().sin_cos();
            let mut offsets = Vec::with_capacity(verts.len());
            for v in verts.as_chunks::<2>().0 {
                let (x, y) = ((v[0] - px) * sx as f32, (v[1] - py) * sy as f32);
                offsets.push(x * cos - y * sin + px + dx as f32 - v[0]);
                offsets.push(x * sin + y * cos + py + dy as f32 - v[1]);
            }
            next.set_deform_vertices(&key, [i as u32, 0], offsets)
                .map_err(|why| refused("refused_edit", why))?;
        }
        self.commit(next)?;
        Ok(keys.len())
    }

    fn history<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let (undo, redo) = self.edits.depths();
        let out = PyDict::new(py);
        out.set_item("undo", undo)?;
        out.set_item("redo", redo)?;
        out.set_item("revision", self.edits.revision())?;
        out.set_item("entry", self.edits.entry())?;
        Ok(out)
    }

    fn summary<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let out = PyDict::new(py);
        out.set_item("nodes", self.model.node_count())?;
        out.set_item("params", self.model.param_ids().len())?;
        out.set_item("textures", self.model.texture_ids().len())?;
        let roots: Vec<&str> = self.model.roots().iter().map(|id| id.as_str()).collect();
        out.set_item("roots", roots)?;
        Ok(out)
    }

    fn tree<'py>(&self, py: Python<'py>) -> PyResult<Vec<Bound<'py, PyDict>>> {
        let mut out = Vec::with_capacity(self.model.node_count());
        for id in self.model.nodes_in_order() {
            if self.model.node(&id).is_some() {
                out.push(self.row(py, &id)?);
            }
        }
        Ok(out)
    }

    fn node<'py>(&self, py: Python<'py>, node: &str) -> PyResult<Bound<'py, PyDict>> {
        let id = node_id(&self.model, node)?;
        self.row(py, &id)
    }

    fn params<'py>(&self, py: Python<'py>) -> PyResult<Vec<Bound<'py, PyDict>>> {
        let mut out = Vec::with_capacity(self.model.param_ids().len());
        for id in self.model.param_ids() {
            let Some(param) = self.model.param(id) else {
                continue;
            };
            let row = PyDict::new(py);
            row.set_item("id", id.as_str())?;
            row.set_item("name", param.name.as_str())?;
            row.set_item("min", param.min)?;
            row.set_item("max", param.max)?;
            row.set_item("default", param.default)?;
            row.set_item(
                "value",
                self.puppet.param_value(id).unwrap_or(param.default),
            )?;
            out.push(row);
        }
        Ok(out)
    }

    fn pose(&mut self, param: &str, value: f64) -> PyResult<f32> {
        let id = self.param_id(param)?;
        if !value.is_finite() {
            return Err(refused(
                "not_a_number",
                format!("{param} cannot be set to {value}"),
            ));
        }
        let range = self.model.param(&id).map_or((0.0, 0.0), |p| (p.min, p.max));
        let set = (value as f32).clamp(range.0, range.1);
        self.puppet.set_param_value(&id, set);
        Ok(set)
    }

    fn pose_many(&mut self, values: Vec<(String, f64)>) -> PyResult<Vec<f32>> {
        let mut checked = Vec::with_capacity(values.len());
        for (param, value) in &values {
            let id = self.param_id(param)?;
            if !value.is_finite() {
                return Err(refused(
                    "not_a_number",
                    format!("{param} cannot be set to {value}"),
                ));
            }
            let range = self.model.param(&id).map_or((0.0, 0.0), |p| (p.min, p.max));
            checked.push((id, (*value as f32).clamp(range.0, range.1)));
        }
        let mut set = Vec::with_capacity(checked.len());
        for (id, value) in checked {
            self.puppet.set_param_value(&id, value);
            set.push(value);
        }
        Ok(set)
    }

    fn value(&self, param: &str) -> PyResult<f32> {
        let id = self.param_id(param)?;
        let default = self.model.param(&id).map_or(0.0, |p| p.default);
        Ok(self.puppet.param_value(&id).unwrap_or(default))
    }

    fn reset(&mut self) {
        self.puppet = Puppet::new(&self.model);
        self.toonity = None;
    }

    fn tick(&mut self, seconds: f64) -> PyResult<bool> {
        if !seconds.is_finite() || !(0.0..=1.0).contains(&seconds) {
            return Err(refused(
                "bad_step",
                format!("a step is 0 to 1 second, not {seconds}"),
            ));
        }
        Ok(self
            .puppet
            .tick(&self.model, seconds as f32)
            .motion_responses)
    }

    fn save<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyBytes>> {
        let data = self
            .model
            .to_clm_bytes()
            .map_err(|why| refused("unwritable", why))?;
        Ok(PyBytes::new(py, &data))
    }

    fn check<'py>(&self, py: Python<'py>) -> PyResult<Vec<Bound<'py, PyDict>>> {
        let mut out = Vec::new();
        for warning in self.model.check() {
            let row = PyDict::new(py);
            row.set_item("node", warning.node.as_ref().map(|n| n.as_str()))?;
            row.set_item("message", warning.message)?;
            out.push(row);
        }
        Ok(out)
    }

    fn controls<'py>(&self, py: Python<'py>) -> PyResult<Vec<Bound<'py, PyDict>>> {
        let Ok(humanoid) = self.model.extension::<Humanoid>() else {
            return Ok(Vec::new());
        };
        let mut out = Vec::with_capacity(humanoid.len());
        for (control, mapping) in humanoid.mappings() {
            let row = PyDict::new(py);
            row.set_item("control", control)?;
            row.set_item("param", mapping.param.as_str())?;
            row.set_item("stops", mapping.stops.to_vec())?;
            out.push(row);
        }
        Ok(out)
    }

    fn expressions<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let out = PyDict::new(py);
        let (faces, visemes): (Vec<&str>, Vec<&str>) = match self.model.extension::<Expressions>() {
            Ok(set) => (
                set.names(Group::Expression).collect(),
                set.names(Group::Viseme).collect(),
            ),
            Err(_) => (Vec::new(), Vec::new()),
        };
        out.set_item("expressions", faces)?;
        out.set_item("visemes", visemes)?;
        Ok(out)
    }

    fn map_standard<'py>(&mut self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let mut next = self.model.clone();
        let done = humanoid::map_standard(&mut next)?;
        if !done.controls.is_empty() || !done.zones.is_empty() {
            self.commit(next)?;
        }
        let out = PyDict::new(py);
        out.set_item("controls", done.controls)?;
        out.set_item("zones", done.zones)?;
        Ok(out)
    }

    fn map_control(&mut self, control: &str, param: &str) -> PyResult<Vec<f32>> {
        let mut next = self.model.clone();
        let stops = humanoid::map_one(&mut next, control, param)?;
        self.commit(next)?;
        Ok(stops.to_vec())
    }

    fn unmap_control(&mut self, control: &str) -> PyResult<String> {
        let mut next = self.model.clone();
        let param = humanoid::unmap_one(&mut next, control)?;
        self.commit(next)?;
        Ok(param)
    }

    fn pose_control(&mut self, control: &str, value: f64) -> PyResult<(String, f32)> {
        humanoid::pose_control(&self.model, &mut self.puppet, control, value)
    }

    fn control_values(&self) -> Vec<(String, f32)> {
        let Ok(h) = self.model.extension::<Humanoid>() else {
            return Vec::new();
        };
        h.mappings()
            .map(|(c, m)| {
                let default = self.model.param(&m.param).map_or(0.0, |p| p.default);
                let v = self.puppet.param_value(&m.param).unwrap_or(default);
                (c.to_string(), humanoid::control_value(m.stops, v))
            })
            .collect()
    }

    fn add_expression(&mut self, name: &str) -> PyResult<usize> {
        let mut next = self.model.clone();
        let count = humanoid::expression_from_pose(&mut next, &self.puppet, name)?;
        self.commit(next)?;
        Ok(count)
    }

    fn remove_expression(&mut self, name: &str) -> PyResult<()> {
        let mut next = self.model.clone();
        humanoid::remove_expression(&mut next, name)?;
        self.commit(next)
    }

    fn zones(&self) -> Vec<(String, Vec<String>)> {
        let Ok(h) = self.model.extension::<Humanoid>() else {
            return Vec::new();
        };
        h.zones()
            .map(|(z, nodes)| {
                (
                    z.to_string(),
                    nodes.iter().map(|n| n.as_str().to_string()).collect(),
                )
            })
            .collect()
    }

    fn add_standard_visemes(&mut self) -> PyResult<Vec<String>> {
        let mut next = self.model.clone();
        let added = voice::add_standard_visemes(&mut next)?;
        if !added.is_empty() {
            self.commit(next)?;
        }
        Ok(added)
    }

    fn sample_lane(
        &self,
        name: &str,
        kind: &str,
        target: &str,
        frames: Vec<f64>,
    ) -> PyResult<Vec<f32>> {
        clips::sample_lane(&self.model, name, kind, target, &frames)
    }

    fn clip(&self, name: &str) -> PyResult<String> {
        clips::to_json(&clips::read(&self.model, name)?)
    }

    fn set_clip(&mut self, json: &str) -> PyResult<String> {
        let mut next = self.model.clone();
        let name = clips::write(&mut next, json)?;
        self.commit(next)?;
        Ok(name)
    }

    fn replace_clip(&mut self, old: &str, json: &str) -> PyResult<String> {
        let mut next = self.model.clone();
        let name = clips::replace(&mut next, old, json)?;
        self.commit(next)?;
        Ok(name)
    }

    fn remove_clip(&mut self, name: &str) -> PyResult<()> {
        let mut next = self.model.clone();
        clips::remove(&mut next, name)?;
        self.commit(next)
    }

    /// Before its first edit: take every clip of another character, lanes renamed through the alias table, lanes it cannot play left out.
    #[allow(clippy::type_complexity)]
    fn carry_clips(
        &mut self,
        other: PyRef<'_, Character>,
    ) -> PyResult<(Vec<String>, Vec<(String, String)>, Vec<(String, String)>)> {
        if self.edits.depths() != (0, 0) {
            return Err(refused(
                "edited",
                "clips are carried only into a character nobody has changed yet",
            ));
        }
        let mut next = self.model.clone();
        let carried = clips::carry(&other.model, &mut next)?;
        self.edits = Edits::new(&next);
        self.puppet = carry_pose(&next, &self.puppet);
        self.model = next;
        Ok((carried.clips, carried.renamed, carried.dropped))
    }

    fn mesh(&self, node: &str) -> PyResult<mesh::Wire> {
        let id = node_id(&self.model, node)?;
        mesh::wire(&self.model, &self.puppet, &id)
    }

    fn sample_clip(&self, name: &str, frame: f64) -> PyResult<Vec<(String, String, f32)>> {
        clips::sample(&self.model, name, frame)
    }

    /// Multiply and screen tints laid on many parts in one undo step: how a look recolours hair, eyes, skin or clothes.
    fn set_tints(
        &mut self,
        nodes: Vec<String>,
        tint: (f64, f64, f64),
        screen: (f64, f64, f64),
    ) -> PyResult<usize> {
        let mut next = self.model.clone();
        let t = [tint.0 as f32, tint.1 as f32, tint.2 as f32];
        let s = [screen.0 as f32, screen.1 as f32, screen.2 as f32];
        let mut done = 0;
        for node in &nodes {
            let id = node_id(&self.model, node)?;
            if parts::set_tint(&mut next, &id, t, s)? {
                done += 1;
            }
        }
        if done > 0 {
            self.commit(next)?;
        }
        Ok(done)
    }

    /// A part's (multiply, screen) tints, or None for a node without them.
    #[allow(clippy::type_complexity)]
    fn tint(&self, node: &str) -> PyResult<Option<([f32; 3], [f32; 3])>> {
        let id = node_id(&self.model, node)?;
        Ok(parts::tint(&self.model, &id))
    }

    fn set_opacity(&mut self, node: &str, opacity: f64) -> PyResult<f32> {
        let id = node_id(&self.model, node)?;
        let mut next = self.model.clone();
        let set = parts::set_opacity(&mut next, &id, opacity)?;
        if parts::look(&self.model, &id).map(|l| l.0) != Some(set) {
            self.commit(next)?;
        }
        Ok(set)
    }

    fn set_blend(&mut self, node: &str, blend: &str) -> PyResult<&'static str> {
        let id = node_id(&self.model, node)?;
        let mut next = self.model.clone();
        let set = parts::set_blend(&mut next, &id, blend)?;
        if parts::look(&self.model, &id).map(|l| l.1) != Some(set) {
            self.commit(next)?;
        }
        Ok(set)
    }

    #[staticmethod]
    fn blend_modes() -> Vec<&'static str> {
        parts::blend_modes()
    }

    fn motion(&self) -> Vec<(String, String, f32, f32, Option<String>)> {
        parts::motion(&self.model)
    }

    fn set_motion(&mut self, node: &str, period: f64, damping: f64) -> PyResult<(f32, f32)> {
        let id = node_id(&self.model, node)?;
        let mut next = self.model.clone();
        let set = parts::set_motion(&mut next, &id, period, damping)?;
        self.commit(next)?;
        Ok(set)
    }

    fn move_node(&mut self, node: &str, index: usize) -> PyResult<usize> {
        let id = node_id(&self.model, node)?;
        let mut next = self.model.clone();
        let at = parts::reorder(&mut next, &id, index)?;
        self.commit(next)?;
        Ok(at)
    }

    fn swap_group(
        &mut self,
        other: PyRef<'_, Character>,
        source: &str,
        target: &str,
    ) -> PyResult<(String, usize, usize, usize)> {
        let from = node_id(&other.model, source)?;
        let id = node_id(&self.model, target)?;
        let mut next = self.model.clone();
        let done = swap::swap_group(&mut next, &other.model, &from, &id)?;
        self.commit(next)?;
        Ok((
            done.root.as_str().to_owned(),
            done.nodes,
            done.bindings,
            done.skipped,
        ))
    }

    fn clips<'py>(&self, py: Python<'py>) -> PyResult<Vec<Bound<'py, PyDict>>> {
        let Ok(animations) = self.model.extension::<Animations>() else {
            return Ok(Vec::new());
        };
        let mut out = Vec::new();
        for clip in animations.clips() {
            let row = PyDict::new(py);
            row.set_item("name", clip.name.as_str())?;
            row.set_item("frames", clip.length)?;
            row.set_item("seconds_per_frame", clip.timestep)?;
            row.set_item("seconds", clip.timestep * clip.length as f32)?;
            out.push(row);
        }
        Ok(out)
    }
}

impl Character {
    pub(crate) fn from_model(model: Model) -> Self {
        let puppet = Puppet::new(&model);
        let edits = Edits::new(&model);
        Self {
            model,
            puppet,
            edits,
            mesh_edit: None,
            toonity: None,
        }
    }

    fn row<'py>(&self, py: Python<'py>, id: &NodeId) -> PyResult<Bound<'py, PyDict>> {
        let row = PyDict::new(py);
        if let Some(n) = self.model.node(id) {
            row.set_item("id", id.as_str())?;
            row.set_item("name", n.properties.name.as_str())?;
            row.set_item("kind", n.kind.name())?;
            row.set_item("parent", n.parent().map(|p| p.as_str()))?;
            row.set_item("enabled", n.properties.enabled)?;
            row.set_item("z", n.properties.z_order)?;
            if let Some((opacity, blend)) = parts::look(&self.model, id) {
                row.set_item("opacity", opacity)?;
                row.set_item("blend", blend)?;
            }
        }
        Ok(row)
    }

    fn commit(&mut self, next: Model) -> PyResult<()> {
        self.edits.record(&next)?;
        self.puppet = carry_pose(&next, &self.puppet);
        self.model = next;
        toonity::again(&self.model, &mut self.puppet, &mut self.toonity);
        Ok(())
    }

    fn step(&mut self, back: bool) -> PyResult<bool> {
        let Some(model) = self.edits.step(back)? else {
            return Ok(false);
        };
        self.puppet = carry_pose(&model, &self.puppet);
        self.model = model;
        toonity::again(&self.model, &mut self.puppet, &mut self.toonity);
        Ok(true)
    }

    fn param_id(&self, param: &str) -> PyResult<ParamId> {
        let id = ParamId::new(param).map_err(|why| refused("unknown_param", why))?;
        if self.model.param(&id).is_none() {
            return Err(refused(
                "unknown_param",
                format!("the character has no param {param}"),
            ));
        }
        Ok(id)
    }
}
