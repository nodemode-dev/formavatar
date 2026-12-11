# HASHOUT_LOG · Toonity solver (native/toonity-core/)

Why Toonity's solver is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## solve(rig, pose, time) gives each moved node a turn about its pivot, and each bent part its offsets · 0.17.0 (src/solve.rs)

`solve` samples every track at `time` (seconds) and gathers the channels per node into one `NodeTransform`: the pivot from the rig (the node's origin when the rig does not name it), the angle, the move and the scale, each at rest where no track sets it. `offsets` pass through. The output says what should happen in Toonity's own terms (turn by this much about this point) and not how a runtime stores it; turning that into an absolute transform about the node's origin is the adapter's work, because the compensation depends on the runtime's rest transform and its order of translate, rotate and scale. Only nodes a track or an offset set names are in the output, so the adapter writes, and later clears, exactly those. A time that is not a number is refused rather than sampled.

## A rig names nodes and their pivots; a pose is keyed tracks and vertex offsets · 0.17.0 (src/rig.rs, src/pose.rs)

A `Rig` is, for now, the list of nodes Toonity knows and each one's pivot: the point the node turns and scales about, in the node's own frame, so a pivot drawn on the art stays on the art when a parent moves. Phase 1 grows it into the hierarchy with pegs, drawing pivots and rest transforms; the JSON keeps its shape by adding fields, never renaming them. Nodes are named by the character's node id, a string, since the solver must not hold catchlight's indices.

A `Pose` holds `tracks` (one channel of one node, keyed in seconds) and `offsets` (a part's per-vertex movement, in its own frame). The channels are angle in radians, move x and y in the parent's units, and scale x and y; each has a rest value (0, or 1 for scale) that a track with no keys gives. A track samples linearly and holds its first and last keys beyond them, the least surprising behaviour until Phase 9 brings per-key modes. Keys are sorted on read, so a caller may send them in any order.

Both are read from JSON with unknown fields refused, so a typo in an agent's call is an error rather than a silent no-op, and both are bounded (4,096 nodes or tracks, 100,000 keys, 65,536 offsets a part, ids of 1 to 128 characters) and every number must be finite, because the engine and the web page hand them over from outside.

## A crate of its own with no character runtime in it · 0.17.0 (Cargo.toml, src/lib.rs, src/error.rs)

Toonity's maths (hierarchy, pivots, bones, Intelligent Bones, Vitruvian Bones, Liquid Shapes, IK, deformers) lives here and knows nothing of catchlight: no catchlight type crosses its edge. What it hands back is plain numbers keyed by node id, and `native/favatar-catchlight` is the one crate that turns them into catchlight calls. If the character runtime under FormAvatar ever changes, only that adapter is rewritten. The same crate is built into the engine's native module and into the web player, so it takes no dependency that cannot build for `wasm32-unknown-unknown`: serde and serde_json, already in both trees, and nothing else. A refusal is a `Refused` with a short code and a sentence, the shape `favatar-core` turns into the engine's `ValueError`. `FORMAT` is the version of the data this crate reads and writes, which the `nodemode.toonity` extension carries. The lints are `favatar-core`'s: no `unsafe`, no `unwrap`, `expect` or `panic`, so a bad rig is refused, never a crash.
