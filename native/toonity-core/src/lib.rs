pub mod affine;
pub mod error;
pub mod pose;
pub mod rig;
pub mod solve;

pub use affine::Affine;
pub use error::Refused;
pub use pose::{Channel, Key, Offsets, Pose, Track};
pub use rig::{Rig, RigNode};
pub use solve::{NodeTransform, Output, solve};

pub const FORMAT: u32 = 1;
