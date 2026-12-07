use catchlight_core::{Model, NodeId, ParamId, Puppet};
use catchlight_extension_animations::Animations;
use catchlight_extension_expressions::{Expressions, Group};
use catchlight_extension_humanoid::Humanoid;
use pyo3::prelude::*;
use pyo3::types::{PyBytes, PyDict};

use crate::edit::{Edits, carry_pose, name, node_id};
use crate::error::refused;
use crate::humanoid;
use crate::{clips, mesh, parts, voice};

#[pyclass(module = "favatar_core")]
pub struct Character {
    pub(crate) model: Model,
    pub(crate) puppet: Puppet,
    edits: Edits,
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
        })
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

    fn mesh(&self, node: &str) -> PyResult<mesh::Wire> {
        let id = node_id(&self.model, node)?;
        mesh::wire(&self.model, &self.puppet, &id)
    }

    fn sample_clip(&self, name: &str, frame: f64) -> PyResult<Vec<(String, String, f32)>> {
        clips::sample(&self.model, name, frame)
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
        Ok(())
    }

    fn step(&mut self, back: bool) -> PyResult<bool> {
        let Some(model) = self.edits.step(back)? else {
            return Ok(false);
        };
        self.puppet = carry_pose(&model, &self.puppet);
        self.model = model;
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
