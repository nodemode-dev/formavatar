# HASHOUT_LOG · native module (native/favatar-core/)

Why the native character module is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## A range export starts on its first frame · 0.28.2 (src/render.rs)

`draw` moves the player on before every frame but the first, and used `index > 0` to know the first. `skip` raises `index` without drawing, so after it the player already stood on the wanted frame and `draw` moved it once more: every range was one frame late. `drawn` now says whether a frame has been drawn. `index` still counts skipped frames, since `next_rgba` and `next_png` stop on it after the clip's last frame.

## Camera, lane timing and fixed render areas · 0.26.0 (src/toonity_ik.rs, src/toonity.rs, src/character.rs, src/render.rs, src/toonity_edit.rs)

`camera_set` keys only the values given, with zoom held to 0.05 to 20. `lane_set` matches channels by name with underscores dropped, so move_x finds MoveX. `toonity_show` takes whether to look through the camera and the held show remembers it, so a re-show after an edit keeps the same view. `Render` takes an optional fixed area: fitting the drawn bounds each frame cancelled any camera push-in, so a camera render names the area it frames.

## Stretch and independent angle edits · 0.25.0 (src/toonity_ik.rs)

`ik_add` and `ik_set` take `stretch`; `level_set` adds or removes a bone from the independent list and checks the document, so a name that is not a bone is refused.

## Controller and deformer edits · 0.24.0 (src/toonity_controls.rs, src/toonity_ik.rs, src/toonity_actions.rs)

`controller_add` makes one empty relative action per pose, named from the controller and the pose's place (`look@m1_1` for -1, 1). `controller_pose_save` copies how the listed parts and bones are keyed at a frame into a pose, channel by channel where they differ from rest, with switch drawings; posing then saving is the Setup step. `controller_bake` samples each frame in the span through the same path the solver uses, keys the parts the poses touch, then removes the controller, its pose actions and its handle lane. Curve points follow the IK pattern: rest places in Rig mode, offsets from rest keyed in Animate mode. `pose_get` also reports each curve's points where they are at the frame, so the window can draw handles without sampling lanes itself.

## IK, nail, spring and posed bone edits · 0.23.0 (src/toonity_ik.rs, src/toonity_actions.rs, src/character.rs)

IK targets are world points. In Rig mode, or on a nailed chain, a target edit moves the rest target; in Animate mode it keys the lane `ik:name` with the offset from the rest target, so moving the rest target later shifts every key with it. Nailing solves the frame as drawn, IK included, and nails the end there: the first version left the chain out and nailed a raised foot back on the floor. `pose_get` reads each bone's head and tail and each chain's end at a frame without committing, like `weights_get`, so an agent can check that a planted foot does not slide. `ik_target_set` and `ik_weight_set` are in `KEYED`.

## Weight edits · 0.22.0 (src/toonity_weights.rs, src/toonity_bones.rs, src/character.rs)

Weights are edited in the rest pose, on the vertex positions the baseline puppet gives (`EvaluatedGeometry` over the base), so painting is the same whatever frame is showing. `weights_auto` starts from the binding's own region or flexible weights at those positions, so painting refines what the part already did instead of starting from nothing. Every edit works on floats and packs back with largest-remainder rounding, so each row is stored summing to exactly 65,535. Changing one bone's weight scales the part's other bones to fill the rest in proportion (or shares it evenly when they were all zero): a brush stroke never leaves a vertex half-weighted. The brush falls off smoothly (smoothstep) to nothing at its radius and takes the strongest touch along the stroke, so a slow drag does not pile up. Smooth averages a vertex toward its mesh neighbours, read from the triangles. Mirroring takes, for each target vertex, the nearest source vertex mirrored across `x = axis`, and swaps bone names by their `-l`/`-r`, `_l`/`_r`, `.l`/`.r` or left/right part; a bone with no side (a chest) maps to itself, and a source bone with no counterpart in the target's binding is refused rather than dropped. `weights_get` returns without writing or committing, so reading weights is not an undo step. The edits sit after bones in the chain because they need the model and the baseline puppet, which the later modules do not take.

## Vitruvian Bones and shape edits, and edits that change the model · 0.21.0 (src/toonity_sets.rs, src/toonity_shapes.rs, src/character.rs, src/toonity_actions.rs)

The edit chain continues `toonity_edit`, `toonity_bones`, `toonity_actions`, `toonity_sets`, `toonity_shapes`; each module answers its own operations and passes others on, ending in `unknown_op`. `shape_add` and `shape_style_set` are the first Toonity edits that change the model as well as the document (a new part and its texture, or a new texture), so `toonity_edit` clones the model first, lets them edit the clone, writes the document into it and commits both as one undo step. A recolour adds a new texture rather than replacing one, because the model has no texture removal; the serial in the id keeps them distinct. Shape angles are given in degrees and stored in radians, like every other angle at this boundary. `key_shape` keys a shape's lane and is in `KEYED`, so it goes into an action being edited.

## After an edit, undo or redo the timeline is solved again, not replayed · 0.18.0 (src/toonity.rs)

`again` used to lay the last solver output back on the rebuilt puppet. That is right for an agent's one-off pose, but wrong for the timeline: an undo of a Toonity edit changes the document, and replaying the old output would show the pose the undo just took back. The held record now remembers the frame when it came from `toonity_show` (with no agent pose over it), and `again` solves the document at that frame from the model as it now is. A pose from `toonity_apply` or with an agent override is still replayed as it was.

## toonity_doc, toonity_edit and toonity_show: the puppet's rig and timeline live in the model, edited as undo steps · 0.18.0 (src/toonity.rs, src/toonity_edit.rs, src/character.rs, src/lib.rs)

The rig and the timeline ride in the `nodemode.toonity` extension, so every Toonity edit is a model edit: `toonity_edit(op, args)` reads the document from the model, applies one operation, writes the document into a clone and commits it, which makes each edit one undo step through the same history as every other edit, saved with the `.clm` and so with the `.fav` and the `.ftoon`. The operations are `node_add` (a character node, its kind guessed from the model, or a peg; a switch takes its drawings from the arguments or the node's children), `node_parent`, `node_set`, `node_remove`, `pivot_set` (a point on the screen at a frame, mapped into the parent's frame, as the node's pivot or a drawing's), `z_nudge`, `transform_set` (in Rig mode it changes the rest transform and keys nothing; in Animate mode it keys exactly the channels it changes at the frame; it takes absolute values, a screen-space `move`, and a `turn` about the pivot or about any point, the temporary pivot), `key_transform`, `key_remove`, `exposure_set`, `key_exposure`, `swap_drawing`, `timeline_set` and `rig_from_tree` (the character's tree as a starting rig). Angles cross this boundary in degrees and are stored in radians. A default pivot is the middle of the node's mesh at rest, or its origin when it has no mesh, read from a baseline puppet with Toonity's scratch cleared so a pose does not move it.

`toonity_show(frame, pose)` solves the timeline at a frame (fractional frames interpolate), with an agent's `Pose` over it, and lays it on the puppet in place of the last one; like `toonity_apply` it is held across edits, undo and redo. `toonity_doc()` gives the document as JSON for the engine and the window. `METHODS` has 53.

## Toonity rides on the Character: apply, clear, mark, state and a point in a node's frame · 0.17.0 (src/toonity.rs, src/character.rs, src/lib.rs, Cargo.toml)

The module links `favatar-catchlight` by path, and through it `toonity-core`, so the engine poses a character with the same adapter the web player uses. Five methods join `METHODS` (50 in all) and `capabilities()` gains `toonity`, the solver's data version:

- `toonity_apply(rig, pose, time)` solves the rig and pose (both JSON) at `time` seconds and lays the result on the puppet, clearing exactly what the last call laid there. It gives back the nodes it posed and those the character lacks. It is not an undo step: like a slider drag it is the puppet, not the model.
- `toonity_clear()` ends it and says how many nodes it released.
- `toonity_mark()` adds the `nodemode.toonity` extension as one undo step, and is a no-op returning false when it is already there.
- `toonity_state()` gives the extension's version (or none) and the nodes posed now.
- `toonity_local(node, x, y)` maps a world point into the node's own frame, so a pivot can be picked on the Stage or from the mesh readout.

The puppet is rebuilt by every model edit, undo and redo (`commit`, `step`), which would drop the scratch, so the last solver output is held beside it (`toonity::Held`) and laid on again after each; a node an edit removed drops out of the held list. `reset` returns to rest and so lets go of it. A still render clones the live puppet, scratch included, so a PNG shows the Toonity pose with no change to `render.rs`; a clip render starts from a fresh puppet and does not, until Phase 1 drives the solver per frame. The extension is registered with `register`, as a third-party key, so a model check knows it.

## carry_clips: a fresh rig takes the open character's clips, renamed through the aliases · 0.17.0 (src/clips.rs, src/humanoid.rs, src/character.rs, src/lib.rs)

`carry_clips(other)` copies every clip of `other` into this character as its starting state, not as an undo step, so Rig Again opens with the clips and an empty history, and the 45th method joins `METHODS`. Control, expression and viseme lanes are named by string and play on any rig that has them, so they go across as they are. A param lane is kept when this rig has the param; when it does not, `humanoid::other_name` tries the other side of the alias table (a clip made on a pre-0.9.0 rig names `face_blush` where a fresh rig has `blush`, and the reverse), and the pair is reported in `renamed`. A lane neither name fits is left out and reported in `dropped` as clip and target, so the window can say what was lost instead of the clip refusing whole. A carried clip replaces a same-named one on the new rig, since it is the person's work. The call is refused as `edited` once this character has an undo or redo step, so it cannot quietly overwrite work done after the rig.

## catchlight 0.11.0, and the old auto-rig names stay as aliases · 0.17.0 (Cargo.toml, src/humanoid.rs)

The seven catchlight crates move from `=0.8.0` to `=0.11.0` in one change, still pinned exactly, for Toonity: 0.11.0 is the version its plan was read against, and the owner ruled on 10 December 2026 to pin it until a mirror exists. No call this crate makes changed shape across 0.9.0, 0.10.0 and 0.11.0, so the bump is the version lines and the lock alone; the lock drops `wgpu-profiler`, which only the GPU profiler feature (off here) used. The self-check after the bump matched the one before it field for field.

catchlight 0.9.0 renamed the params `rig` makes: `mouth_expression`, `face_blush`, `eyebrow_*`, `cheek_raise_*`, `teeth_upper_height` and `lip_lower_height` became `mouth_smile`, `blush`, `brow_*`, `cheek_*_raise`, `teeth_upper_raise` and `lip_lower_drop`, the standard control names. Characters rigged before 0.9.0, ours included, keep the old names, so `ALIASES` in `humanoid.rs` stays: `map_standard` tries the standard name first and the old one second, which serves both. The window's track sorter (`frontend/src/ui/tl-track.ts`) already files `blush` and `face_blush` together, and `brow_*` and `cheek_*` fall where the old names did.

0.11.0 also rigs the rest pose exactly on the art; a character rigged on 0.10.0 can differ from a fresh one by a few colour levels at rest. Nothing in this crate stores a render, so no golden file moves.

## A group swapped in from another character is rebuilt, not cloned · 0.15.0 (src/swap.rs, src/character.rs)

`swap_group(other, source, target)` copies `source`'s subtree out of another open Character into this one in place of `target`, as one undo step. A node cloned out of another model would carry that model's texture ids, which `add_node_with_id` refuses (`check_node_refs`), and its masks and slots point at nodes that are not here, so each node is rebuilt: a part from `ModelPart::new(shared_mesh)` with its opacity, blend, tints and mask threshold copied, then its albedo added afresh with `add_texture`; a composite from `ModelComposite::new()` with its public fields; groups and mesh groups as they are. Masks and slots are left behind, and motion responses (physics) with everything under them, since their inputs name params and nodes of the other model. The source's node ids are kept where they are free here, so a swap of `topwear` for `topwear` leaves the id the window and any mapping know; a taken id gets a generated one from a `SeededHex` seeded by both ids and the node count. The first node goes back to the target's place among its siblings with `reorder`. Bindings follow a node only when every param they are driven by exists here: positions are normalised, so they copy as they are, then every cell (`set_deform_vertices` or `set_binding_key`) and the interpolation; a binding that the model refuses is deleted and counted as left out. The Python side refuses a swap from the tab being changed, since PyO3 cannot borrow one Character as both `&mut self` and the other.

## A part's picture, decoded once and small · 0.15.0 (src/picture.rs, src/character.rs, src/meshedit.rs)

`part_png(model, id, max)` decodes a part's albedo (PNG or TGA, as catchlight stores them) with `image` 0.25.10, features PNG and TGA only, shrinks it to a side clamped to 16 to 2048, takes premultiplied alpha back to straight so the browser draws it without dark fringes, and encodes it with `render::encode_png`. `part_image` serves Layers' thumbnails. `mesh_texture` serves the texture view under a mesh draft: the draft keeps, from `begin`, where the texture's three corners (0,0), (1,0) and (0,1) lie in world units, worked out by `UvMap::fit(verts, uvs)` and `local`, so the window can lay the picture under the draft with one affine transform; a part whose uvs do not fit an affine map is refused with `custom_mapping`.

## The vertex ceiling is refused at the edit · 0.14.0 (src/character.rs)

`mesh_op` checks the draft after an `add`, `contour` or `grid`: past `mesh::MAX_VERTICES` (65,536) the step is undone and refused with `mesh_too_large` and a sentence. Before, the step stayed in the draft and `meshedit::view` refused every later read, so the draft could not be drawn or undone from the window.

## Motion params, tints and mesh drafts · 0.13.0 (src/character.rs, src/parts.rs, src/meshedit.rs, src/lib.rs)

- `add_motion_param(param, node, min, max, pivot, keys, reuse)` adds a param (unless it exists and `reuse` is set) and binds it to a mesh group as keyed deforms: for each key position, every vertex of the group is rotated about `pivot`, scaled and moved, and the offsets from rest are stored with `set_deform_vertices` at normalized positions. One commit, one undo step. `rest_bounds(node)` gives the pivot's source.
- `set_tints(nodes, tint, screen)` sets `tint` and `screen_tint` on each part in one commit and returns how many were parts; `tint(node)` reads them back.
- `meshedit.rs` keeps a draft of one part's mesh on catchlight-editor-core's `MeshDraft`, with the part's alpha mask decoded from its albedo texture so contour automesh follows the picture. The draft works in texture space; the window works in world units, so an affine map is fitted by least squares from the rest-pose vertices to their evaluated world positions at rest, and moves are taken back through its inverse (`back_delta`). Apply calls `set_mesh_with_refit`, which refits the part's deforms and clip keys to the new vertices, and commits once. Groups are refused: only a part has a picture to mesh.

## The lip-sync reader is a choice · 0.11.0 (src/voice.rs)

Open question 5 asks whether FormAvatar should ship catchlight's fitted shapes (`shapes.bin`, trained on synthesized speech of unknown provenance) or read the vowels by rule. Rather than decide for the owner, `listen` takes `reader`: `fitted` (`ShapeReader::Fitted`, catchlight's default, unchanged behaviour) or `formants` (`ShapeReader::Formants`), through `LipSync::with_reader`. Anything else is refused as `bad_reader`. The engine passes the `lip_sync` preference. Dropping `shapes.bin` from the build entirely, if the owner chooses rules only, is a crate feature question for catchlight, not this module: the fitted data is compiled into `catchlight-extension-expressions` either way.

## Drawn expression art for the rigger · 0.10.0 (src/rig.rs)

`rig_layers` and `rig_psd` take `mouth_sheet` and `closed_eyes` (PNG bytes) and pass them as catchlight-auto-rig's `ExpressionArt`, which the rigger reads offline: the sheet's nine mouths become the rig's mouth shapes and its 21 standard visemes, the closed-eyes drawing its blink. Before, the art was always empty. The rigger's own refusal sentences ("A cell of the mouth sheet has no skin patch") come back unchanged. Tried with a nine-mouth sheet drawn by script on Han Chuan's FormVis document: 21 visemes, against none without it.

## Headless rendering and the posed mesh · 0.9.0 (src/render.rs, src/mesh.rs, src/character.rs, src/lib.rs, Cargo.toml)

`Render` draws with catchlight-wgpu's `RenderContext` (default features off, so no GPU profiler), the renderer catchlight's own command line exports with, following its frame loop: one `RenderCache` prepared once, one deform set held for the render and released on drop, the clip played by an `AnimationPlayer` from frame 0 with its param lanes seeded first, `advance_with` then `tick` per frame at the clip's step, and the readback unpremultiplied in linear so frames are straight alpha. A still starts from the open character's puppet, so it shows the pose as it is; a clip starts from rest. The camera is fixed for the whole render: a CPU pass first plays the clip (at most 600 sampled frames) and takes the world box every enabled part covers, so swaying hair never leaves the frame and the framing does not breathe. The adapter is wgpu's PRIMARY backends (Vulkan, Metal, DX12) with high performance preferred; on Linux without a GPU, Mesa's lavapipe answers, which is what CI and the sandbox use. `gpu()` asks for the adapter without opening a device, for doctor and the Export dialog. PNG is encoded with the png crate already in the tree, at the fast setting. The GIL is released while drawing. `mesh(node)` evaluates a clone of the puppet and returns a part's world vertices and triangles, for the Stage's overlay and agents.

## Lip sync from a file, the same as live · 0.8.0 (src/voice.rs, src/clips.rs, src/character.rs, src/lib.rs)

`listen` runs catchlight-extension-expressions' `LipSync` (the fitted reader the player's live lip sync uses) over a whole take in clip-frame chunks and returns one row per frame: the four lip-sync visemes' weights (ae, iy, uw, ss) and the level. Each row's time is moved earlier by `LipSync::latency`, as the crate advises a host that has the voice ahead of time, so baked keys open the mouth with the sound rather than after it; on a synthetic 0.3 s on and off take the best alignment of the baked mouth was within one frame at 60 fps. The GIL is released. `add_standard_visemes` uses the crate's own defaults and keeps any viseme of the same name, one undo step. `sample_lane` reads one lane at many frames for the graph editor (at most 20000 at once).

## Clips as JSON, looks, moving parts and order · 0.7.0 (src/clips.rs, src/parts.rs, src/character.rs)

catchlight-extension-animations' `Clip`, `Lane` and `Keyframe` are serde types, so the module hands clips to the engine as JSON (serde_json, already in the tree through catchlight-core) and takes a whole edited clip back: one `set_clip` per change, one undo step, and the engine keeps the editing logic in Python where it is easier to read. A clip is checked before it is stored: a name of 1 to 64 characters, 1 to 240 frames a second, 1 to 36000 frames, every key inside the clip and a number, every param lane on a param the character has. `replace_clip` removes and inserts in one step so a rename is one undo. `sample_clip` reads each lane with catchlight's own `Lane::value_at`, the same sampler the player plays with, so scrubbing and playback agree (checked to two decimals on six lanes in the window). A part's opacity and blend mode go through `update_node_kind`, which refuses a kind swap; a moving part's period and damping are held to 0.02 to 10 seconds and 0 to 4; a node's order among its siblings is catchlight's `reorder`. The moving parts are listed sorted by id, since the model's node map is unordered.

## Standard controls, zones and expressions from a pose · 0.6.0 (src/humanoid.rs, src/character.rs, src/rig.rs, src/lib.rs)

A rigged model has the standard param names but no humanoid mappings, so nothing could pose it by control. `map_standard` maps every one of catchlight-extension-humanoid's 35 standard controls onto a param of the same name, else onto its usual alias (the ten pairs the demo characters use, such as `mouth_smile` onto `mouth_expression`), with the crate's default stops, leaves any mapping already there, and marks `head` and `full_body` on the rigger's `mg-head` and `mg-body` groups when they exist. The rigger's output goes through it before it becomes a Character, so a rigged character arrives with 23 controls and two zones and no undo step; on an opened file it is an ordinary undoable edit. `pose_control` uses the crate's own `value_at`; `control_values` inverts the stops (piecewise, held to -1..1) so the window shows a control where the pose put it. `add_expression` keeps the current pose as an expression: a mapped param as its control value, an unmapped one as its raw value, so an expression made here plays on any model that maps the same controls. Each edit records one history entry like the others.

## Rigging: one source shape, panics caught, the GIL released · 0.5.0 (src/rig.rs, src/lib.rs, src/character.rs)

catchlight-auto-rig reads a `SeeThrough` source in memory: either `Export::Psd(bytes)` or `Export::Optimized { info, images }` (an `info.json` of parts with `xyxy` and `depth_median`, and one cropped PNG per part). FormAvatar feeds a FormVis document through the second shape, built by the engine from the `.fvd`'s layers, so FormVis needs no export step and nothing is written to disk; a layered PSD goes through the first, using catchlight's own PSD reader, so no PSD library joins. The rigger has hundreds of `assert!` and `unwrap` sites, so `run` wraps it in `catch_unwind` and turns a panic into a coded refusal with a sentence the person can act on; its own errors pass through as `rig_failed`. Rigging takes seconds (Han Chuan's PSD: 2.7 s on the sandbox), so the GIL is released (`py.detach`) and the engine keeps answering. The default features stay off: the `gpt` feature is the crate's only network path. A rigged model has no standard-control mappings yet (0 for Han Chuan's PSD, where the shipped file has 30); controls are Phase 6.

## Edits are few, named and recorded only when they change something · 0.3.0 (src/character.rs)

Phase 3 edits five things: a node's name, whether it shows and its drawing depth, and a param's display name and rest value. Each validates first (unknown ids, empty or over-long names, non-finite numbers are refused with a code), works on a shallow clone, lets catchlight's own setter check the result, and records the clone only when the value differs, so a repeated command leaves no empty undo step. Param ids and node ids never change: bindings, controls and agents refer to them. A rest value outside the range is held to it, as a pose is. catchlight's editor server is not used: its native build brings wgpu, a websocket listener and the auto-rigger's network client, none of which an edit needs.

## Undo is catchlight-editor-core's history, held beside the model · 0.3.0 (src/edit.rs, src/character.rs)

`ModelHistory` keeps whole model snapshots (shallow clones, textures shared by allocation) in a branching tree bounded to 64 entries and 256 MB, so undo restores exactly the model an edit replaced, whatever the edit was. Each publication needs a revision above the last, so `Edits` owns one counter for records and navigations alike; numbers may skip. "Nothing to undo" and "nothing to redo" are answers (`false`), not errors. After a step the puppet is rebuilt for the restored model and every param it still has keeps its posed value, so undoing a rename does not drop the pose.

## catchlight's notices are carried whole, as text files · 0.2.0 (../../NOTICE.md, ../../LICENSES/)

Every catchlight crate ships the same `THIRD-PARTY-NOTICES.md`, holding the licence texts of inochi2d, nijilive, inox2d and inmath, whose work parts of catchlight-core and catchlight-extension-animations derive from. `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt` is that file byte for byte, and `LICENSES/catchlight-LICENSE-MIT.txt` keeps catchlight's copyright line (its Apache text has none, and FormAvatar's own `LICENSE` is the same Apache text). They are `.txt`, not `.md`, because the notices use the em dash, which no markdown file in this tree may hold (contract 9.8), and editing a licence notice to remove one is not ours to do. The rows reached `NOTICE.md` here, after the crates landed earlier in this version's series: from now on a dependency's row lands in the same commit as the dependency.

## The three official extensions are registered when the module loads · 0.2.0 (src/lib.rs)

Reading an extension needs no registry, but catchlight's model check does: without one it reports every extension a character carries as "not checked: this program has not registered" it, which the first run of `character.check` showed on Lan, han-chuan and tang-yue. The module now registers the humanoid, expressions and animations extensions with `register_official` before it adds anything else. catchlight's registry is process-wide and registration is idempotent for the same type, so loading the module twice is harmless; a failure stops the import with an `extension:` refusal rather than leaving a module that checks half of a character.

## CI holds the crate to rustfmt's defaults and clippy with warnings as errors · 0.2.0 (../../.github/workflows/ci.yml)

The `native` job installs the Rust this crate pins, then runs `cargo fmt --check` and `cargo clippy --locked --all-targets -- -D warnings`. rustfmt's defaults are the family's (no `rustfmt.toml` in FormVFX's crate or here), and `--locked` fails when `Cargo.lock` was not updated with `Cargo.toml`. A format fix is made by hand like any edit (CLAUDE.md law 1), never by running `cargo fmt` over the tree.

## Several params are posed all or none · 0.2.0 (src/character.rs, src/lib.rs)

`pose_many([(param, value), ...])` checks every pair (a known id, a finite number) before it sets any, so a pose an agent sends in one call either lands whole or changes nothing. A head turn is several params moving together, and half of one is a broken face.

## The module says what it can do, and sniffs a file before reading it · 0.2.0 (src/lib.rs)

`capabilities()` gives the module's version, the character file format it writes (6, and that it reads the one before), the file's first eight bytes and the list of `Character` methods. The engine's self-check and doctor print it, so a frozen engine that carries an old module shows it. `METHODS` is kept by hand beside the methods; add a name there in the same commit as the method. `is_character(data)` only compares the first eight bytes, so the engine can tell a character file from anything else before it hands over a large file for a full read.

## Clips are listed with their length in frames and in seconds · 0.2.0 (Cargo.toml, src/character.rs)

catchlight's animations extension keeps named clips of keyframes, timed in frames at a fixed seconds-per-frame step. `clips()` gives each clip's name, its length in frames, its step and its length in seconds, so neither the engine nor an agent has to know which unit a clip counts in. Playing a clip comes with the timeline in 0.7.0.

## Expressions and visemes are listed apart · 0.2.0 (Cargo.toml, src/character.rs)

catchlight's expressions extension keeps two groups: expressions (a face such as happy, made of control and param settings) and visemes (a mouth shape for lip sync, up to 21 from the rigger). `expressions()` lists both by name, in their blending order, because a person picks a face and a voice drives the mouth, and the two never share a list in FormAvatar's window. A character without the extension has two empty lists. This crate brings catchlight's lip-sync code into the build too; FormAvatar does not call it before 0.8.0, and its `shapes.bin` weights stay an open question in the plan.

## Controls come from the character's humanoid extension, and none is not an error · 0.2.0 (Cargo.toml, src/character.rs)

catchlight's humanoid extension maps standard controls (head turn, gaze, blink and the rest) onto each character's own params, with three stops per control. `controls()` lists those mappings so an agent can pose any character by the same names. A character made by hand may carry no humanoid extension at all, or one this version cannot read; both give an empty list rather than a refusal, since nothing about the character is wrong. The extension is read straight off the model, which needs no registry.

## Save writes the model, never the pose · 0.2.0 (src/character.rs)

`save()` gives the character's `.clm` bytes as catchlight's writer makes them: deterministic, and byte for byte the file that was opened when nothing was edited (checked on Lan, han-chuan and tang-yue). A pose is the puppet's and is not part of the character, so posing and saving leaves the file unchanged; the engine writes the bytes, so this crate never writes a file.

## A tick is 0 to 1 second and says whether anything still moves · 0.2.0 (src/character.rs)

`tick(seconds)` advances the puppet: springs, bindings, mesh groups, welds. It gives back catchlight's motion flag, true while a spring is still settling, so a caller knows whether another frame is needed. A negative step is refused (the catchlight review found its animation player mis-handles a negative time), and so is a step over a second, which can only be a caller's mistake and would let the springs jump.

## Reset makes a new puppet · 0.2.0 (src/character.rs)

`reset()` returns the character to its rest pose by making a fresh puppet from the model, which also zeroes the springs, rather than walking every param back to its default and leaving hair still swinging.

## A pose is clamped to the param's range, and a value that is not a number is refused · 0.2.0 (src/character.rs)

`pose(param, value)` sets the puppet's value and gives back the value it set. It clamps to the param's own min and max, as catchlight's sliders do, so an agent asking for 2 on a -1 to 1 param gets 1 and sees it. NaN and infinities are refused as `not_a_number` before they reach the puppet: the catchlight review found that its own patch path lets NaN through and could not say whether the core rejects it everywhere. An id the model does not have is `unknown_param`, checked against the model rather than left to the puppet, which ignores an unknown id without a word.

## The tree is a flat list in pre-order, each row naming its parent · 0.2.0 (src/character.rs)

`tree()` lists every node once, in the order catchlight's `.clm` writer and renderer walk them (roots first, children after their parent, siblings in order), with its id, name, kind, parent, enabled flag and z order. A flat list with parents is what the window's Layers panel patches row by row in a later version, and it crosses into Python as plain dicts without a recursive structure to rebuild.

## A Character holds the model and its own puppet · 0.2.0 (src/character.rs, src/lib.rs)

`Character(data)` reads `.clm` bytes with catchlight's reader, which checks every section's bounds and its load budget before it allocates, and a file it cannot read is refused as `unreadable` with the reader's own sentence. The model is the character as authored and is never changed by posing; the puppet beside it holds every posed value and the springs' state, as catchlight keeps them apart. The engine passes bytes, never a path, so this crate reads no file and the engine stays the one place that decides what may be opened.

## Every refusal is a ValueError that starts with a code · 0.2.0 (src/error.rs)

The engine turns a refusal into a sentence for the person and a code for an agent. A Rust error crossing into Python as one exception type, `ValueError`, whose text begins with a short code and a colon (`unreadable: ...`, `unknown_param: ...`), lets the engine's character service split the two without a class per error, and keeps catchlight's own error types inside this crate.

## Rust 1.100.1 is pinned for this crate alone, and its lock file is kept · 0.2.0 (rust-toolchain.toml, Cargo.lock)

catchlight's crates need Rust 1.98 or newer (`rust-version = "1.98"`, edition 2024) and are built by their authors with 1.100.1. formcompiler installs Rust `stable` and then honours a `rust-toolchain.toml` where cargo runs, so the file sits in this crate's folder, not at the root: the Tauri shell in `src-tauri/` keeps building with whatever stable the machine has. `Cargo.lock` is committed, as the shell's is, so a release builds the exact tree that was checked.

## The native module is a Python extension built on catchlight's published crates · 0.2.0 (Cargo.toml, pyproject.toml, src/lib.rs)

The engine owns the character (contract 4.12), and the character's runtime is catchlight's: its model, pose and save are Rust, published on crates.io at 0.8.0 under MIT OR Apache-2.0 and taken under Apache-2.0 by the owner's ruling of 6 December 2026. A Rust crate compiled as a CPython extension with PyO3 and built by maturin puts that runtime inside the engine's own process, the shape FormVFX's `native/fvx-core` already ships through formcompiler. It is built for the stable ABI from Python 3.10 (`abi3-py310`), so one build serves every Python the engine runs on. catchlight's crates and PyO3 are pinned to exact versions, since catchlight renamed things between minor versions seven times in two weeks; each bump is its own change. The crate forbids `unsafe` and denies `unwrap`, `expect` and `panic`, as catchlight's own workspace does, so a character file never takes the engine down. The crate's name and module name are FormAvatar's own (`favatar-core`, `favatar_core`); catchlight's name appears only in the dependency lines (CLAUDE.md law 10).
