# Toonity

Toonity is FormAvatar's fifth workspace: cut-out puppet rigging and animation. A layered character is rigged as a puppet (hierarchy, pivots, bones, Intelligent Bones, Vitruvian Bones, Liquid Shapes, IK, deformers and controllers), animated in scenes with a camera, and saved as a Toonity project (`.ftoon`). It arrives over several versions; this page says what each one adds.

## 0.27.0 · Toonity on Android

Toonity joins FormAvatar for Android: the same workspace, panels and commands, built into the APK's character module.

- **Touch on the Stage**: with a Toonity tool on, a finger drags a pivot, bone, ring or curve point instead of scrolling the page, picks within 28 px where a mouse picks within 14, and two fingers still pinch and pan the Stage (the second finger lets go of the tool's drag first).
- **Every tool has a button**: Deform (Controllers panel) and Intelligent (Bones panel) join the tool buttons, so D and Shift+D are no longer the only way to them. Rig and Animate, Transform and Pivot, Bone, Sketch, Bind, Strength, Shape, Weight and IK already had theirs.
- **Tablet sizes**: Toonity's panel buttons are touch-sized on an Android tablet. On a phone the panels are hidden as for every workspace, and the Stage still plays the puppet.
- **The build**: `setup/android_wheels.py` builds the character module again whenever its source or a crate it reaches by path (`favatar-catchlight`, `toonity-core`) changed, and Gradle reinstalls the Python requirements when the staged wheels change, so an APK always carries the Toonity code of its commit. See [[Android]].

## 0.26.0 · timing and the camera

Time the animation and film it.

- **Key modes**: besides linear, step and ease, a key can ease in, ease out, bounce or settle with an elastic wobble into the next. Every keying command takes them as `interp`.
- **On twos and threes**: a part's keyed channels can hold each pose for 2, 3 or 4 frames, the way hand-drawn animation is timed, without changing the keys (Animate on, in the Scene and Camera panel, or `toonity.lane_set` with `every`).
- **Mute**: turn a part's keyed channels off without losing their keys (`lane_set` with `muted`).
- **The scene camera**: key pan, zoom and roll at any frame (Key Camera, or `toonity.camera_set`). The camera turns about the middle of the rig, so a push-in stays on the character.
- **Multiplane parallax**: a top part's depth sets how much the camera moves it. Nudge a background plate back (`toonity.z_nudge` with a negative amount) and it slides less; nudge a foreground prop forward and it slides more.
- **Camera View** (Scene and Camera panel, or `toonity.camera_view`): look through the camera on the Stage and in renders. While it is on the rig handles hide, since they belong to the rig, not the shot; turn it off to edit.

Documents with the new key modes, timing, mute or a camera are format 9, which 0.25.0 declines. Not in this version, and still planned: scenes with several characters, linked characters that update everywhere, onion skin, breakdown keys, and layered export to FormVFX.

## 0.25.0 · the node view

See and wire the whole rig as a graph.

- **The Rig Graph** (beside the Timeline): parts, bones, IK and springs, actions, and controllers and deformers in five columns, with wires for what joins them. Click a node to select it everywhere; selecting elsewhere scrolls the graph to it. Show all wires, only the hierarchy and bindings, or only IK, springs and drivers.
- **Wiring**: drag from a bone's port onto an action to make an Intelligent Bone, or onto the bone that hangs from it to make an IK chain. Pick an IK, spring, independent-angle, driver or binding wire and press Delete to remove it. Every wire is one undo step, the same as doing it in the panels.
- **Stretch**: an IK chain can stretch to reach a target beyond its length (Stretch in the IK and Springs panel).
- **Independent Angle**: a bone keeps its rest angle whatever it hangs from, as a head that stays upright while the body leans; its own keys still turn it.
- `toonity.graph_get` returns the graph for agents.

Documents with stretching chains or independent bones are format 8, which 0.24.0 declines. Still to come from the plan's constraints: squash and stretch on bones without IK, control bones, two-point stretch, gates, follow path, animated parenting, holds.

## 0.24.0 · pose controllers and curve deformers

Drive many poses from one handle, and bend parts along curves.

- **Pose controllers** (Controllers panel): New Grid makes a 3 by 3 controller, for a head turn; New Slider one with poses at -1, 0 and 1; `toonity.controller_add` with `kind: points` scatters poses anywhere. Each pose is a relative action you can edit like any other. To set a pose up, drag the pad's handle to it, key the part or bone into that pose, select it and Save Pose Here. Dragging the handle keys where it sits at the current frame; in between poses, the nearest ones mix smoothly. Bake turns the controller into ordinary keys, frame for frame, and removes it.
- **Curve deformers** (`toonity.deformer_add`, D): lay a part along a smooth curve through 2 to 16 points, such as a tail or a scarf. With the Deformer tool, drag a point: in Rig mode it moves the curve's rest place, in Animate mode it keys it, and the part bends with the curve. Works on drawn parts and Liquid Shapes.

Not in 0.24.0 from the plan: envelope deformers, Bezier handles on curves, a Setup sub-mode beyond Save Pose Here, and separate Controllers lanes. The constraints moved here from 0.23.0 (independent angle, squash and stretch, control bones, two-point stretch, gates, follow path, animated parenting, holds) are still to come. Documents with controllers or deformers are format 7, which 0.23.0 declines.

## 0.23.0 · IK and springs

Pose a limb by where its end should be, keep feet planted, and let hair swing on its own.

- **IK chains** (IK and Springs panel, I): IK from Selected Bone makes a chain of a bone and the one it hangs from, such as a thigh and shin. Drag the ring at the chain's end with the IK tool: in Animate mode this keys the target, in Rig mode it moves the rest target. Two-bone chains bend the way Flip Bend says; longer chains (`toonity.ik_add` with more bones) are solved by FABRIK, and a one-bone chain points at its target. Joint limits still apply.
- **Planted feet**: key a foot's target at the same point where it lands and where it lifts, and it stays put however the hips move. `keep` on `toonity.ik_add` keeps a foot bone level while the knee bends.
- **Nail** (N, or the panel): hold a chain's end where it is now, whatever is keyed, until freed. The ring fills in when nailed.
- **IK weight**: `toonity.ik_weight_set` keys how much a chain follows its target, to blend between keyed and IK posing.
- **Springs**: Set Spring gives the selected bone a spring, so it swings after whatever it hangs from, as hair and ears do. Stiffness is how fast it catches up, damping how quickly the swing dies. A spring looks back two seconds, so scrubbing and playing show the same frame.
- **Posed Bones** (`toonity.pose_get`) reads where every bone and IK end is at a frame.

Not in 0.23.0 from the plan: independent angle, squash and stretch, control bones with factor and delay, two-point stretch, gates, follow path, animated parenting and the hold tool. Documents with IK or springs are format 6, which 0.22.0 declines.

## 0.22.0 · painted weights

Paint how much each bone moves each point of a part.

- **Start Painted Weights** (Weights panel): a part bound by region or flexible gets one weight per point per bone, taken from what its regions already gave, ready to refine.
- **The Weight brush** (Shift+W, in Rig mode): choose a bone in the Weights panel and drag over the selected part to add to its weight; Shift subtracts, and Smooth evens out neighbouring points. Radius and strength are in the panel. Each drag is one undo step. The chosen bone's weight shows on the Stage as dots, stronger where the weight is higher.
- **Normalize** makes every point's weights add up to one and drops weights under 0.01.
- **Mirror from** copies another part's painted weights across the middle (x = 0) onto the selected part, with left and right bones swapped by name (`-l` and `-r`, `_l` and `_r`, left and right). Bind the target to its own bones first.
- The table lists each bound bone's mean weight.

Painted weights belong to the part's mesh: if the drawing is re-rigged and its points change, the part falls back to its region weights until Start Painted Weights is run again. Documents with painted weights are format 5, which 0.21.0 declines.

## 0.21.0 · Vitruvian Bones and Liquid Shapes

Whole-character swaps, and filled shapes made from simple ones.

- **Vitruvian Bones** (Vitruvian Bones panel): a group holds alternative sets, such as front and back. One set is live at a time. Bones and bindings made with `set: group/set` count only while their set is live; untagged ones always count. A set also says which drawing each switch shows, so the back set can show the back of the head and the back of the body together. **Key Set** makes the picked set live from the current frame on; keys can go into an action, which is how a 360-degree dial turns the whole character.
- **Switches** gain `switch_make` and `switch_set`, and **Bake a Voice into a Switch** keys a mouth switch open and closed from a voice take's loudness.
- **Liquid Shapes** (Liquid Shapes panel, S): a layer filled from ellipses, rectangles and polygons, each combined with the ones before it by union, subtract, intersect or a soft blend. With the Shape tool, a click starts a layer with a circle; with a layer selected, a click adds a circle, Shift for a blend. Each shape's move, turn and scale can be keyed, so a flame flickers or a splash grows; holes and separate pieces work. A shape layer is a part with its own rig node, so it can be parented and bound to bones, and it bends with them.
- The Shape layer's outline is accurate to about 8 world units; very thin features can vanish. No outlines, gradients or soft edges yet.
- The samples carry the back of each body (`body-back`), and start with their head and body as switches. A layer folder's `info.json` can list `switches` (`{"head": ["head", "head-shock"]}`, the part first) so alternate drawings come in grouped.

Corrected from 0.20.0: its dial demo turned only the head to the back drawing while the body stayed facing front, which no real body can do. With Vitruvian Bones the back set shows the back of the head and body together, and the head keeps a neck limit.

Documents with Vitruvian Bones groups or shapes are format 4, which 0.20.0 declines. A dock layout saved before 0.21.0 does not list the two new panels; reset the Toonity workspace to bring them in.

## 0.20.0 · Intelligent Bones and actions

Actions are short animations kept with the puppet; Intelligent Bones play them from a bone.

- **Actions** (Actions panel): New Action makes one; Edit plays it alone on the Stage, outlined in amber, and every key goes into it until Done. A relative action adds to the pose; an absolute one takes over while it plays.
- **Insert Linked** puts an action on the timeline by reference: edit the action once and every insertion changes. **Insert Copy** copies its keys in to change on their own. Actions export to and import from `.ftaction` files.
- **Intelligent Bones**: a bone drives an action as it turns between two angles (or stretches). Two on one bone with opposite ranges correct an elbow both ways; point offsets in the action (`toonity.action_offsets`) add the in-between fix at half bend. With Ring, a full turn plays the action round: eight poses make a 360-degree head turn. Shift+D makes a clicked bone drive an action named after it.
- **Make Dial** and **Make Lever** build a control in one step: a bone that deforms nothing, its action and the Intelligent Bone between them. Key the action's poses, then key the control's angle on the timeline.
- A driven action changes a switch's drawing only when it moves off its own first drawing, so a resting blink lever does not hide a head-turn dial. A switch's shown drawing takes the switch's place in draw order.
- Colliders are drawn on the Stage in Rig mode.
- The samples toon-male and toon-female now carry Kenney's focus, shock and back heads for switches.

Documents with actions are format 3, which 0.19.0 declines.

## 0.19.0 · bones, binding and restraints

Bones bend drawings, and joints keep to what a body can do.

- **Cut-out puppets from a layer folder.** Give a folder of part pictures with an `info.json` (each part's `xyxy` box and `z` or `depth_median`, and `frame_size` as height and width), and `toonity.cutout_folder` makes a Toonity character of plain parts, with no auto-rig, its puppet started from the parts. Two samples come with the app: toon-male and toon-female, Kenney's CC0 Toon Characters.
- **Bones** (Bones panel, B): drag from head to tail; start on the selected bone's tail to chain. Sketch (Shift+B) lays a chain along a stroke. A pin bone is a point. Bones hang from a puppet node (their layer), so they move with it.
- **Binding** (J, or the Bones panel): layer (the whole part follows a bone), points (listed vertices), flexible (every vertex by distance and strength), region (each vertex by the bones whose region holds it, blended at joints with the smooth-joint fold fix), follow (moves with a point on a bone without turning) and joint patch (covers the seam between two pieces, turned half way). A one-drawing arm region-bound to an upper arm and a forearm bends at the elbow; a hand layer-bound to a hand bone follows the wrist without bending.
- **Strength and regions** (Shift+S): how far a bone reaches across; a region is an ellipse along the bone by default, or one you set.
- **Joint limits**: the lowest and highest angle from rest for a puppet node or a bone. Poses stay inside, and keyed turns are clamped.
- **Colliders and tips**: hang an ellipse on the head or torso, mark where a limb ends, and the limb stops where it first touches; a raised arm ends beside the head, never through or behind it. Overlap at rest (a shoulder on the torso) is allowed.
- Bones pose with the Transform tool: drag a bone to turn it about its head, Shift to move it. Rig mode moves the rest skeleton; Animate keys it.

Documents with bones, bindings, limits or colliders are written as format 2, which 0.18.0 declines; puppets without them stay format 1.

## 0.18.0 · the puppet

Build a cut-out puppet and animate it.

- **The Puppet panel** (left in the Toonity workspace) shows the puppet as a tree. Add the layer selected in Layers, add a peg (a transform-only node to hang parts from, such as a master peg), or start from the character's whole tree. Parenting in the puppet never makes the character jump: it changes what moves with what.
- **Rig and Animate** (Tab). In Rig mode, red, a transform changes the rest pose and nothing is keyed. In Animate mode, green, a transform keys the channels it changes at the current frame.
- **The Transform tool** (T): press near a pivot to pick that node, drag to move it, hold Shift to turn it about its pivot, or Ctrl or Cmd to turn it about where you pressed (a temporary pivot, which changes no stored pivot).
- **The Pivot tool** (P): click to put the selected node's pivot on its joint.
- **Switches** swap drawings, such as mouth shapes or hands: Previous Drawing and Next Drawing in the Puppet panel key the swap in Animate mode, or set the rest drawing in Rig mode. A switch can have a pivot per drawing.
- **The transport** plays the timeline in the window, and the Transforms and Exposures lanes mark the selected node's keys. Key holds every channel at the frame; Remove Key takes the frame's keys away.
- **Draw order**: nudge a node over or under its neighbours.
- **Projects**: New Toonity Project, and a Toonity project from a `.fav`. Exported web pages play the timeline on a loop.

Everything is undoable one step at a time, and the puppet and its timeline ride inside the character, so they are saved with `.clm`, `.fav` and `.ftoon` alike.

## 0.17.0 · the foundation

What you can do:

- **Switch to Toonity** with the Toonity tab in the character head, Window > Toonity Workspace, or Alt+5. The Stage gets a green outline (Animate mode; Rig mode, in red, arrives with pivots).
- **Make Toonity Character** in the Toonity panel adds the `nodemode.toonity` rig to the open character, as one undo step. The rig rides inside the `.clm` file, so the character still opens in the other workspaces, and catchlight keeps the rig's ids right when parts are renamed.
- **Save as .ftoon** and **Open .ftoon** keep a Toonity project. Saving makes the character a Toonity character first if it is not one.
- **A pose from an agent** (`toonity.apply`, or the check command `toonity.debug_turn`) shows on the Stage, in a PNG still and in an exported web page, the same in all three. **Clear the Pose** lets go of it.

Try it on Lan: open her from Home, press Alt+5, and ask an agent to run `toonity.debug_turn` with `node` `mg-left-arm-roll-pitch` and `degrees` 35. Her left arm turns about her shoulder.

## How it works

- **The solver** (`native/toonity-core`) does all of Toonity's maths and knows nothing about the character runtime. It takes a rig and a pose and gives each node a turn, a move and a scale about its pivot, and each bent part its vertex offsets.
- **The adapter** (`native/favatar-catchlight`) is the one crate that talks to catchlight. It turns the solver's answer into catchlight's scratch transforms and scratch deforms, working out where a node's origin must go so that it turns about its pivot, and it carries the `nodemode.toonity` extension.
- **The engine** links both into its native module, so renders and the `toonity.*` commands pose the character. It keeps each tab's rig, pose and time and tells the window when they change.
- **The web player** (`@formavatar/player`, built from `native/player-wasm`) is catchlight's player with the same solver and adapter compiled to WebAssembly. The Stage and exported pages use it, so what you see in the window is what a page shows.

## Commands

| Command | What it does |
| --- | --- |
| `toonity.state` | The extension's version (none before Make Toonity Character), the nodes posed now, and the rig, pose and time last asked for |
| `toonity.apply` | Solve a rig and pose at a time and lay the result on the character, in place of the last one. Not an undo step |
| `toonity.clear` | Let go of the pose |
| `toonity.mark` | Make Toonity Character: add the extension, one undo step |
| `toonity.debug_turn` | Turn one node by some degrees about a pivot in world units, or about the top of its mesh |
| `toonity.ftoon_open` | Open a `.ftoon` |
| `toonity.ftoon_save` | Save the open character as a `.ftoon` |
| `toonity.ftoon_new` | Start a `.ftoon` from the open character at a new path |
| `toonity.ftoon_from_fav` | Make a new `.ftoon` from a `.fav` |
| `toonity.node_add`, `node_parent`, `node_set`, `node_remove` | Build the puppet: character nodes, pegs and switches |
| `toonity.rig_from_tree` | Start the puppet from the character's tree |
| `toonity.pivot_set` | Put a pivot, or a switch drawing's pivot, at a point |
| `toonity.z_nudge` | Nudge draw order |
| `toonity.mode_set`, `frame_set`, `timeline_set` | Rig or Animate; the current frame; frame rate and length |
| `toonity.transform_set` | Move, turn (about the pivot or any point), scale, skew or fade a node: keyed in Animate, the rest pose in Rig |
| `toonity.key_transform`, `key_remove` | Key every channel at a frame; remove a frame's keys |
| `toonity.exposure_set`, `key_exposure`, `swap_drawing` | Choose, key or step a switch's drawing |
| `toonity.cutout_folder` | A cut-out puppet from a layer folder, with no auto-rig |
| `toonity.bone_add`, `bone_sketch`, `bone_set`, `bone_parent`, `bone_remove` | Build the skeleton |
| `toonity.bind`, `unbind`, `follow_set`, `joint_patch` | Bind parts to bones |
| `toonity.strength_set`, `region_set` | How far a bone reaches |
| `toonity.pose_bone`, `pose_reset` | Turn, move or stretch a bone; key bones back to rest |
| `toonity.limit_set`, `tip_set`, `collider_set`, `collider_remove` | Joint limits, limb tips and colliders |
| `toonity.action_new`, `action_set`, `action_remove`, `action_edit` | Make, change, remove and edit actions |
| `toonity.action_insert`, `action_uninsert` | Put an action on the timeline, linked or copied; take a linked one off |
| `toonity.action_export`, `action_import` | `.ftaction` files |
| `toonity.action_offsets` | Key point offsets in an action |
| `toonity.intelligent_bone_make`, `intelligent_bone_remove`, `control_make` | Intelligent Bones, dials and levers |
| `toonity.vitruvian_make`, `vitruvian_add`, `vitruvian_show`, `vitruvian_remove`, `key_vitruvian` | Vitruvian Bones groups and sets, what a switch shows in a set, and keying the live set |
| `toonity.switch_make`, `switch_set`, `key_switch`, `switch_bake_voice` | Switches, and a voice take baked into a mouth switch |
| `toonity.shape_add`, `shape_prim_add`, `shape_prim_set`, `shape_prim_remove`, `shape_style_set`, `key_shape` | Liquid Shapes layers, their shapes and fill, and shape keys |
| `toonity.weights_auto`, `weights_get`, `weights_set`, `weights_brush`, `weights_normalize`, `weights_mirror` | Painted weights: start, read, set, brush, normalize and mirror |
| `toonity.ik_add`, `ik_remove`, `ik_set`, `ik_target_set`, `ik_weight_set`, `nail`, `unnail` | IK chains, their targets, weight and nails |
| `toonity.spring_set`, `pose_get` | Springs on bones; where every bone, IK end and curve point is at a frame |
| `toonity.controller_add`, `controller_remove`, `controller_set`, `controller_pose_save`, `controller_bake` | Pose controllers |
| `toonity.deformer_add`, `deformer_remove`, `deformer_point_set` | Curve deformers |
| `toonity.graph_get`, `level_set` | The rig as a graph; independent angles |
| `toonity.camera_set`, `camera_view`, `lane_set` | Camera keys, looking through the camera, and a part's timing and mute |

Points are `[x, y]` in world units, Y up, as on the Stage. Angles in commands are degrees.

From 0.18.0 a pivot is a point in the rest pose's world, where the joint is drawn. A rig is `{"nodes": [{"node": id, "pivot": [x, y]}]}`. A pose is `{"tracks": [{"node": id, "channel": "angle", "keys": [{"time": 0, "value": 0.6}]}], "offsets": [{"node": id, "offsets": [[dx, dy]]}]}`. The channels are `angle` (radians), `move_x`, `move_y`, `scale_x` and `scale_y`. Keys are in seconds and play linearly between them.

## The .ftoon file

A zip, saved atomically:

| Member | Holds |
| --- | --- |
| `project.json` | `format` `ai.nodemode.formavatar.toonity`, `version` 1, the app version, the name, the characters (id, name, member, rig source), created and saved times, and when there are any, `locks` (the parts locked in Layers) and `takes` (the voice takes and where each sits), as in a [`.fav`](Project-Format) |
| `characters/<id>.clm` | Each character, with its `nodemode.toonity` extension |
| `scene.json` | Where each character stands, and the shapes, plates and camera later versions fill |
| `takes/<id>.wav` | Each voice take, deflated |

0.17.0 writes and reads projects of one character. Scenes of several come with the Scene phase.

## What comes next

The rest of the constraints, deformers and pose controllers, the rig graph, scenes and the camera, standard skeletons, and finally bake, glTF export and Toonity 1.0.
