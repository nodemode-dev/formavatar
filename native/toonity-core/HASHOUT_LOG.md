# HASHOUT_LOG · Toonity solver (native/toonity-core/)

Why Toonity's solver is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## A crate of its own with no character runtime in it · 0.16.0 (Cargo.toml, src/lib.rs, src/error.rs)

Toonity's maths (hierarchy, pivots, bones, Intelligent Bones, Vitruvian Bones, Liquid Shapes, IK, deformers) lives here and knows nothing of catchlight: no catchlight type crosses its edge. What it hands back is plain numbers keyed by node id, and `native/favatar-catchlight` is the one crate that turns them into catchlight calls. If the character runtime under FormAvatar ever changes, only that adapter is rewritten. The same crate is built into the engine's native module and into the web player, so it takes no dependency that cannot build for `wasm32-unknown-unknown`: serde and serde_json, already in both trees, and nothing else. A refusal is a `Refused` with a short code and a sentence, the shape `favatar-core` turns into the engine's `ValueError`. `FORMAT` is the version of the data this crate reads and writes, which the `nodemode.toonity` extension carries. The lints are `favatar-core`'s: no `unsafe`, no `unwrap`, `expect` or `panic`, so a bad rig is refused, never a crash.
