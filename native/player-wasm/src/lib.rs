pub use catchlight_player_wasm::Playback;

#[cfg(target_arch = "wasm32")]
mod stage;
#[cfg(target_arch = "wasm32")]
pub use catchlight_player_wasm::{Drawn, Gpu, HitTester, Player, Scene, SharedScene, Viewport};
#[cfg(target_arch = "wasm32")]
pub use stage::ToonityStage;
