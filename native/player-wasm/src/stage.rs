use std::cell::RefCell;
use std::rc::Rc;

use catchlight_player_wasm::{Drawn, Player, SharedScene};
use favatar_catchlight::toonity_core::{Doc, Output, Pose, Rig, Worlds, solve, solve_posed};
use favatar_catchlight::{apply, clear, extension};
use wasm_bindgen::prelude::*;

use crate::Playback;

#[wasm_bindgen]
pub struct ToonityStage {
    scene: Rc<RefCell<Drawn<Playback>>>,
    posed: Vec<String>,
    doc: Option<Doc>,
    worlds: Worlds,
    last: Output,
}

fn thrown(why: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&why.to_string())
}

#[wasm_bindgen]
impl ToonityStage {
    #[wasm_bindgen(constructor)]
    pub fn new(clm: &[u8]) -> Result<Self, JsValue> {
        let playback = Playback::from_clm(clm).map_err(thrown)?;
        Ok(Self {
            scene: Rc::new(RefCell::new(Drawn::new(playback))),
            posed: Vec::new(),
            doc: None,
            worlds: filming(false),
            last: Output::default(),
        })
    }

    #[wasm_bindgen(js_name = setDoc)]
    pub fn set_doc(&mut self, doc: &str) -> Result<(), JsValue> {
        self.doc = Some(Doc::from_json(doc).map_err(thrown)?);
        self.worlds = filming(!self.worlds.camera_off);
        Ok(())
    }

    /// Look through the scene camera (true) or at the rig as posed (false), from the next showFrame.
    #[wasm_bindgen(js_name = setCamera)]
    pub fn set_camera(&mut self, on: bool) {
        self.worlds.camera_off = !on;
    }

    /// Whether the document keys a scene camera.
    #[must_use]
    #[wasm_bindgen(js_name = hasCamera)]
    pub fn has_camera(&self) -> bool {
        self.doc
            .as_ref()
            .is_some_and(|d| d.timeline.lanes.iter().any(|l| l.node == "camera"))
    }

    #[wasm_bindgen(js_name = showFrame)]
    pub fn show_frame(&mut self, frame: f32, pose: Option<String>) -> Result<Vec<String>, JsValue> {
        let Some(doc) = self.doc.as_ref() else {
            return Err(thrown("no Toonity document has been set"));
        };
        let pose = pose
            .as_deref()
            .map(Pose::from_json)
            .transpose()
            .map_err(thrown)?;
        let seconds = frame / doc.timeline.fps;
        let output = solve_posed(
            doc,
            frame,
            pose.as_ref().map(|p| (p, seconds)),
            &mut self.worlds,
        )
        .map_err(thrown)?;
        let missing = self.lay(&output);
        self.last = output;
        missing
    }

    /// Where each bone is after the last showFrame, in world units: head x, head y, tail x, tail y, then 1 when its Vitruvian Bones set is showing and 0 when not, per bone, in skeleton order.
    #[must_use]
    pub fn bones(&self) -> Vec<f32> {
        self.last
            .bones
            .iter()
            .flat_map(|b| {
                [
                    b.head[0],
                    b.head[1],
                    b.tail[0],
                    b.tail[1],
                    f32::from(u8::from(b.live)),
                ]
            })
            .collect()
    }

    /// Where each rig node's pivot is on screen after the last showFrame, in world units: x and y pairs in rig order.
    #[must_use]
    pub fn pivots(&self) -> Vec<f32> {
        let Some(doc) = self.doc.as_ref() else {
            return Vec::new();
        };
        let mut out = Vec::with_capacity(doc.rig.nodes.len() * 2);
        for (i, n) in doc.rig.nodes.iter().enumerate() {
            let p = self
                .last
                .worlds
                .get(i)
                .map_or(n.pivot, |w| w.apply(n.pivot));
            out.extend(p);
        }
        out
    }

    #[must_use]
    #[wasm_bindgen(js_name = docLength)]
    pub fn doc_length(&self) -> Option<Vec<f32>> {
        self.doc
            .as_ref()
            .map(|d| vec![d.timeline.length as f32, d.timeline.fps])
    }

    fn lay(&mut self, output: &Output) -> Result<Vec<String>, JsValue> {
        let mut scene = self.scene.try_borrow_mut().map_err(thrown)?;
        let playback = &mut scene.scene;
        let model = playback.model().clone();
        let puppet = playback.puppet_mut();
        clear(puppet, &self.posed);
        let applied = apply(&model, puppet, output);
        self.posed = applied.nodes;
        Ok(applied.missing)
    }

    #[must_use]
    pub fn player(&self) -> Player {
        let shared: SharedScene = self.scene.clone();
        Player::of(shared)
    }

    pub fn apply(&mut self, rig: &str, pose: &str, time: f32) -> Result<Vec<String>, JsValue> {
        let rig = Rig::from_json(rig).map_err(thrown)?;
        let pose = Pose::from_json(pose).map_err(thrown)?;
        let output = solve(&rig, &pose, time).map_err(thrown)?;
        self.lay(&output)
    }

    pub fn clear(&mut self) -> Result<usize, JsValue> {
        let mut scene = self.scene.try_borrow_mut().map_err(thrown)?;
        clear(scene.scene.puppet_mut(), &self.posed);
        let released = self.posed.len();
        self.posed.clear();
        Ok(released)
    }

    #[must_use]
    pub fn posed(&self) -> Vec<String> {
        self.posed.clone()
    }

    #[must_use]
    #[wasm_bindgen(js_name = extensionVersion)]
    pub fn extension_version(&self) -> Option<u32> {
        let scene = self.scene.try_borrow().ok()?;
        extension::present(scene.scene.model())
    }
}

fn filming(on: bool) -> Worlds {
    let mut worlds = Worlds::default();
    worlds.camera_off = !on;
    worlds
}
