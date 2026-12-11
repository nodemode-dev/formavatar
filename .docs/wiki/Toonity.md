# Toonity

Toonity is FormAvatar's fifth workspace: cut-out puppet rigging and animation. A layered character is rigged as a puppet (hierarchy, pivots, bones, Intelligent Bones, Vitruvian Bones, Liquid Shapes, IK, deformers and controllers), animated in scenes with a camera, and saved as a Toonity project (`.ftoon`). It arrives over several versions; this page says what each one adds.

## 0.16.0 · the foundation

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

A rig is `{"nodes": [{"node": id, "pivot": [x, y]}]}`, the pivot in the node's own frame. A pose is `{"tracks": [{"node": id, "channel": "angle", "keys": [{"time": 0, "value": 0.6}]}], "offsets": [{"node": id, "offsets": [[dx, dy]]}]}`. The channels are `angle` (radians), `move_x`, `move_y`, `scale_x` and `scale_y`. Keys are in seconds and play linearly between them.

## The .ftoon file

A zip, saved atomically:

| Member | Holds |
| --- | --- |
| `project.json` | `format` `ai.nodemode.formavatar.toonity`, `version` 1, the app version, the name, the characters (id, name, member, rig source), created and saved times |
| `characters/<id>.clm` | Each character, with its `nodemode.toonity` extension |
| `scene.json` | Where each character stands, and the shapes, plates and camera later versions fill |

0.16.0 writes and reads projects of one character. Scenes of several come with the Scene phase.

## What comes next

Puppet (hierarchy, pivots, Rig and Animate modes, transform and exposure lanes), then bones and binding, Intelligent Bones and actions, Vitruvian Bones and Liquid Shapes, painted weights, IK and constraints, deformers and pose controllers, the rig graph, scenes and the camera, standard skeletons, and finally bake, glTF export and Toonity 1.0.
