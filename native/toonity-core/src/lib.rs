pub mod error;
pub mod pose;
pub mod rig;

pub use error::Refused;
pub use pose::{Channel, Key, Offsets, Pose, Track};
pub use rig::{Rig, RigNode};

pub const FORMAT: u32 = 1;
