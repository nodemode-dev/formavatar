use std::cell::RefCell;
use std::rc::Rc;

use catchlight_player_wasm::{Drawn, Player, SharedScene};
use favatar_catchlight::toonity_core::{Pose, Rig, solve};
use favatar_catchlight::{apply, clear, extension};
use wasm_bindgen::prelude::*;

use crate::Playback;

#[wasm_bindgen]
pub struct ToonityStage {
    scene: Rc<RefCell<Drawn<Playback>>>,
    posed: Vec<String>,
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
        })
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
        let mut scene = self.scene.try_borrow_mut().map_err(thrown)?;
        let playback = &mut scene.scene;
        let model = playback.model().clone();
        let puppet = playback.puppet_mut();
        clear(puppet, &self.posed);
        let applied = apply(&model, puppet, &output);
        self.posed = applied.nodes;
        Ok(applied.missing)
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
