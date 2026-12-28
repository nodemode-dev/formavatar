# Changelog

Every release of FormAvatar, newest first. Each section is the release notes formcompiler publishes: what changed for the person using the app, then what changed for developers.

## 0.28.2

A reliability release, 25 December 2026: rigging from FormVis works again, Toonity projects keep their voice takes and locks, and exports give the frames you asked for.

For the person using it:

- Rigging from a FormVis document works again. Every layer was listed as having no pixels. A document that FormVis packaged in a folder is read too.
- Layers inside a hidden FormVis folder are left out of the rig and listed as left out. They came in as parts before.
- A Toonity project keeps its voice takes and its locked parts. Saving one dropped them. A project saved by an older FormAvatar still opens.
- After Save as a Toonity Project, Save Project works again for the project you came from. A project that is open in another tab is never replaced.
- A FormAvatar project made from a Toonity project keeps the character's place in its scene for the next Toonity save.
- A project still saves when the audio of a voice take is gone from the data folder, and FormAvatar tells you which take was left out. One missing take stopped every save before.
- An export of part of a clip starts on the frame you asked for. It started one frame late.
- An export that stops early says how many frames were drawn. It was reported as finished at full length.
- An export of PNG frames with a voice counts only the frames, not the voice file.
- A key at the end of a clip goes on its last drawn frame, so the pose you end on is played and exported. It landed one frame past what is drawn.
- A stiff or heavily damped Toonity spring settles. It could make the parts on its bone disappear.
- Importing a long voice take uses far less memory.
- Rigging, speaking, importing or baking a long take, and waiting for an export no longer end with a message that the engine did not answer while it is still working.
- Opening several projects at once opens each in its own tab. Only the last one opened before.
- A Toonity project opens with a double-click in your file manager or when you drop it on the window, and a file FormAvatar cannot open says so.
- A clip or character name is always plain text in an exported web page, whatever it holds.
- The voice server is always one on this computer, also when the address comes from the preferences file.

For developers:

- `.ftoon` gains optional `locks`, `takes` and `takes/<id>.wav`; `.fav` gains an optional `toonity`. Both formats stay at version 1.
- `project.save` and `toonity.ftoon_save` answer `left_out` when a take's audio is missing. An export job answers `short` (written, asked) when fewer frames were drawn, and its `seconds` counts the frames written.
- `clip.table` ends at the last drawn frame; its `frames` is the clip's length as before. A time at a clip's end is its last drawn frame in every `clip.*` command.
- The web player is rebuilt with the Toonity solver's spring steps.
- `apps/formavatar.json` and `apps/products-row.json` list `.ftoon` as a project extension.

## 0.28.1

A small fix release: no browser menu on a right-click, and a take you are recording is not lost by accident.

For the person using it:

- Right-clicking the window no longer opens the browser's menu (Back, Refresh, Save as, Print). Text fields and the terminal keep Cut, Copy and Paste, and the right-click menu on a project in Home works as before.
- While you record a take, the keys for Refresh and Back (F5, Ctrl+R and Alt+Left, or Cmd+R and Cmd+[ on a Mac) and a mouse's Back button no longer reload or leave the window and lose it, and closing the window asks first, as does Quit on a Mac.

For developers:

- The shell holds the main window's close while the page decides (`src-tauri/src/close_guard.rs`, after FormWav's). A page that cannot answer never keeps the window open.

## 0.28.0

FormAvatar looks and works like the rest of the Form family: the same menus, Preferences, looks, Home and splash, and one command that starts its MCP server.

For the person using it:

- All 26 of the family's appearances are in Preferences, with Graphite, Dusk, Fjord, Aurora and Cocoa added. FormAvatar's own follow under More looks, and the one you chose stays chosen.
- The menu bar opens when you press a menu, and takes the keyboard on Linux and Windows: Alt goes to it, F10 opens the first menu, Alt with a menu's first letter opens that menu, and typing in an open menu jumps to a row.
- The agent dock's tour shows once. To see it again, choose Show agent dock tour again in Preferences, Agents.
- Preferences can be moved by its heading and stays where you put it. The arrow keys move between its sections.
- Home's side panel has an arrow on its edge that hides and shows it. Drag the edge to resize it, or double-click it for the usual width.
- Opening Preferences no longer makes your system ask for a password for each saved provider key. The first time after this update it may ask once more. A key your keychain refuses is now kept encrypted on this computer.
- Your appearance, panel sizes and other window settings are kept even when FormAvatar has to start on another port.
- On Windows, two ways a start could hang are closed. The engine no longer asks a system service (WMI) that may never answer, and nothing it loads or starts can wait on the pipe to its window, which stopped FormWav on one PC. Neither was reported for FormAvatar. A slow start writes what it was waiting for to the log.

For developers:

- `./formavatar run mcp` starts the MCP server, as in every Form app; `mcp` and `--mcp` still work. `./formavatar run mcp --check` starts it, counts its tools, prints one line and ends. `./formavatar agents install` moves an older registration to the new command.
- The checks take Linux packages from the fastest mirror and cache pip and cargo.

## 0.27.0

Toonity, FormAvatar's cut-out puppet workspace, in one release with FormAvatar for Android, and working on Android too. This release carries the Toonity sections below, 0.17.0 to 0.26.0, which were never published on their own.

For the person using it:

- Toonity on Android: with a Toonity tool on, a finger drags pivots, bones, IK rings and curve points on the Stage instead of scrolling the page, picks within a fingertip, and two fingers still pinch and pan the Stage.
- Deform and Intelligent buttons in the Controllers and Bones panels, so every Toonity tool can be chosen without a keyboard.
- Toonity's panel buttons are touch-sized on an Android tablet.
- Everything from 0.16.1, 0.17.0 and 0.17.1 is in the Toonity line: FormAvatar for Android, Providers and the Assistant, OpenCode and Ollama in the agent dock, FormAvatar's own titlebar on Linux and Windows, and the Windows engine that ends with its window. The Window menu lists Toonity after Voice.

For developers:

- `setup/android_wheels.py` builds `favatar-core` again whenever a SHA-256 of its sources, and of every crate it reaches by path (`favatar-catchlight`, `toonity-core`), differs from `staged/wheels/favatar_core.source`. Before, a wheel of version `0.1.0` already there was reused, so an APK built on a machine that had built 0.17.1 carried no Toonity native code.
- `android/app/build.gradle.kts` makes `staged/wheels` an input of Chaquopy's `install<Variant>PythonRequirements`, which otherwise tracks only `requirements_android.txt`.
- `Stage.zoomNow()` reads the Stage's zoom for the overlay's pinch.
- The Toonity line was merged with live `main` (0.17.1) with one merge commit; the Toonity section first numbered 0.17.0 is headed Toonity 0.17.0 below, beside the Android 0.17.0.

## 0.26.0

Toonity timing and the scene camera.

For the person using it:

- New key modes: ease in, ease out, bounce and elastic, beside linear, step and ease.
- Animate on twos, threes or fours: a part holds each pose for that many frames without its keys changing. Mute turns a part's keys off without losing them.
- A scene camera you key for pan, zoom and roll, with multiplane parallax: plates set further back move less, props set forward move more.
- The Scene and Camera panel keys the camera, sets timing and mute, and turns Camera View on to look through the camera. The rig handles hide while you do, and come back when you turn it off to edit.

For developers:

- `toonity.camera_set`, `toonity.camera_view` and `toonity.lane_set` are new; every keying command's `interp` takes `ease_in`, `ease_out`, `bounce` and `elastic`.
- The camera is applied after the whole rig solve, so IK, colliders and pose reads stay in rig space. Documents using any of this are format 9.
- `favatar_core.Render` takes an optional fixed `area`, so a camera move is not refit away. The player's `toonityCamera(on)` turns the camera on in pages.
- 3 new commands.

## 0.25.0

Toonity's node view: the rig as a graph you can wire, with IK stretch and independent angles.

For the person using it:

- The Rig Graph, beside the Timeline: every part, bone, IK chain, spring, action, controller and deformer as nodes in columns, with the wires between them. Selection is shared with the panels. Wire a bone to an action for an Intelligent Bone, or to its child bone for an IK chain; pick a wire and press Delete to remove it. Each is one undo step.
- IK chains can stretch to reach past their length.
- Independent Angle keeps a bone upright whatever it hangs from.

For developers:

- `toonity.graph_get` builds the graph in the engine from the document. `level_set` and `stretch` on IK commands are new; documents with either are format 8.
- 2 new commands.

## 0.24.0

Toonity's pose controllers and curve deformers: one handle drives a grid of poses, and parts bend along curves.

For the person using it:

- Pose controllers: a 3 by 3 grid for a head turn, a slider, or scattered poses. Drag the handle on the Controllers panel's pad to key it; poses in between mix smoothly. Save Pose Here sets a pose from how a part is keyed; Bake turns the controller into ordinary keys with the same result, frame for frame.
- Curve deformers (D): a tail, scarf or ribbon bends along a curve through points you drag or key. Works on drawn parts and Liquid Shapes.

For developers:

- `toonity-core` gains `controllers.rs` (poses are relative actions mixed by the handle on the lane `ctl:name`) and `deformers.rs` (Catmull-Rom curves, points keyed on `def:name:i`). The adapter fits shapes, then lays parts along curves, then skins. Documents with controllers or deformers are format 7.
- `pose_get` also reports curve points. 8 new commands.
- Not yet: envelope deformers, Bezier handles, a fuller Setup mode, Controllers lanes, and the constraints moved from 0.23.0.

## 0.23.0

Toonity's IK and springs: pose a limb by where its end goes, keep feet planted while the body moves, and let hair swing after the head.

For the person using it:

- IK chains: two bones bend exactly toward a target, longer chains reach by FABRIK, one bone points at its target. The IK tool (I) drags a chain's end ring to key its target; Flip Bend chooses the knee's side; joint limits still hold.
- Planted feet: key a foot's target in one place while it stands and it does not slide; a foot bone can be kept level while the knee bends.
- Nail (N): hold a chain's end where it is until freed. A keyable IK weight blends between keyed and IK posing.
- Springs: a bone swings after whatever it hangs from, with stiffness and damping, the same whether played or scrubbed.
- An IK and Springs panel, and Posed Bones (`toonity.pose_get`) to read where every bone and IK end is.

For developers:

- `toonity-core` gains `ik.rs`: chains, targets on the lane `ik:name` (opacity is the IK weight), nails, level-keeping bones and springs simulated over the 48 frames before the one shown. Bones are posed from keys, then springs, then IK, then colliders. Documents with IK or springs are format 6.
- 9 new commands.
- Not yet: independent angle, squash and stretch, control bones, two-point stretch, gates, follow path, animated parenting, the hold tool.

## 0.22.0

Toonity's painted weights: paint how much each bone moves each point of a part, then smooth, mirror and normalize.

For the person using it:

- A Weights panel: start painted weights from a part's regions, choose the bone to paint, the brush mode (add, subtract, smooth), radius and strength, normalize, mirror from another part, and a table of each bone's mean weight.
- The Weight brush (Shift+W): in Rig mode, drag over the selected part; Shift subtracts. Each drag is one undo step, and the chosen bone's weight shows on the Stage as dots.
- Painted weights are saved with the puppet and come back identical when the project is reopened.

For developers:

- `Binding.weights`: one `u16` per vertex per bone for the new `painted` mode, divided by the row's sum when used; a missing or empty row falls back to region weights. Documents with painted weights are format 5.
- Native `weights_*` edits work on the baseline puppet's rest positions and pack rows to sum exactly; `weights_get` writes nothing.
- 6 new commands.

## 0.21.0

Toonity's Vitruvian Bones and Liquid Shapes: the whole character swaps to another view at once, and filled shapes are built from simple ones, animated and bent with bones.

For the person using it:

- A Vitruvian Bones panel: groups of alternative sets, such as front and back, one live at a time. Bones and bindings can belong to a set, and a set chooses which drawing each switch shows, so the back set shows the back of the head and the back of the body together. Key the live set, also inside an action, so a dial can turn the whole character.
- Switches can be made and keyed directly, and a voice take can be baked into a mouth switch, open and closed.
- Liquid Shapes (a Liquid Shapes panel and the Shape tool, S): a layer filled from ellipses, rectangles and polygons combined by union, subtract, intersect or a soft blend. Key each shape's move, turn and scale; holes and separate pieces such as a splash's droplets work; bind the layer to bones and it bends with them.
- The cut-out samples carry the back of each body and start with their head and body as switches. A layer folder can list its switches in `info.json`.

Fixed:

- The 0.20.0 notes called its turnaround dial a working head turn. It turned only the head to the back drawing while the body stayed facing front, which looks like a broken neck. A turnaround now uses Vitruvian Bones to show the back of the head and body together, and the head keeps a neck limit.
- A new or recoloured part is drawn on the Stage straight away, without the view moving.
- The samples' spare heads (focus, shock, back) showed as a second outline whenever the head moved without a switch; they now start inside a head switch.

For developers:

- `toonity-core` gains `vitruvian.rs` (groups, sets and the live set per frame) and `shapes.rs` (signed distance fields per layer, keyed per shape on lanes named `node:prim`). Documents with either are format 4.
- The adapter fits a shape layer's cell grid to its field each frame, before skins; `cutout::soup` builds the grid with cells that own their corners.
- Native edits `shape_add` and `shape_style_set` change the model as well as the document, as one undo step; the engine publishes them as the character change `shaped`.
- The web player's `bones()` gives five numbers a bone, the fifth whether its set is live.
- 15 new commands.

## 0.20.0

Toonity's Intelligent Bones and actions: short animations kept with the puppet, inserted by reference or copied, and played by bones, dials and levers.

For the person using it:

- An Actions panel (All, Regular, Intelligent Bones): make an action, edit it alone (the Stage outlined in amber), insert it linked or copied, make it relative or absolute, export and import `.ftaction` files.
- Intelligent Bones (Shift+D, or the Actions panel): a bone plays an action as it turns or stretches, both directions, or round a full turn for a 360-degree dial. Point offsets in an action add corrective shapes, such as an elbow at half bend.
- Make Dial and Make Lever: a control bone, its action and the Intelligent Bone in one step.
- Colliders are drawn on the Stage in Rig mode.
- The cut-out samples carry their focus, shock and back heads for switches.

Fixed:

- A switch's shown drawing kept its own draw order, so a drawing stored behind the body was covered by it; it now draws at the switch's place.

For developers:

- `toonity-core` gains `actions.rs`: actions, point-offset lanes, linked insertions and drivers, and `sample`, which builds each frame before the solver poses it. Documents with actions are format 3.
- `NodeTransform.z_like` asks the adapter to draw a node at another node's depth.
- Native `toonity_show` takes an action to preview; 12 new commands.

## 0.19.0

Toonity's bones: bones bend drawings, parts bind to them, and joints keep to what a body can do, with limits and colliders. Cut-out art now comes in without the avatar auto-rigger, with two CC0 sample characters.

For the person using it:

- New Cut-Out Puppet from a Layer Folder: part pictures and an `info.json` make a Toonity character of plain parts, no auto-rig. Samples toon-male and toon-female (Kenney's Toon Characters, CC0).
- A Bones panel with the Bone (B), Sketch (Shift+B), Bind (J) and Strength (Shift+S) tools, the skeleton as a tree, and binding the picked part to ticked bones.
- Binding by layer, points, flexible, region, follow and joint patch. A one-drawing arm bends at the elbow, with a fold fix at the joint; a hand follows the wrist without bending.
- Joint limits for puppet nodes and bones, and colliders on parts such as the head and torso: a raised arm stops beside the head instead of passing behind it. Keyed turns are clamped to the limit.
- Bones turn and move with the Transform tool: Rig mode changes the rest skeleton, Animate keys it.

For developers:

- `toonity-core` gains `skeleton.rs` (bones posed about their heads along their own axis), `skin.rs` (bindings and the per-vertex skin with the smooth-joint fold fix) and `restrain.rs` (limits, colliders and back-off by bisection). Documents with any of them are format 2.
- The adapter writes skins as vertex offsets against where each part was actually placed; `favatar-catchlight` gains `cutout.rs`, which builds a model from part pictures.
- Native `rig_cutout`; 18 new commands, from `toonity.cutout_folder` and `bone_add` to `bind`, `limit_set` and `collider_set`.
- `Player.toonityBones` gives each bone's posed ends.

## 0.18.0

Toonity's puppet: build a cut-out puppet from a character's parts and pegs, put its pivots on the joints, and animate it on a timeline that saves and plays back the same everywhere.

For the person using it:

- A Puppet panel in the Toonity workspace: the puppet as a tree, with Add Layer, Add Peg, Start From the Character's Tree and Remove. Parenting never makes the character jump.
- Rig and Animate modes (Tab). Rig changes the rest pose; Animate keys what you change at the current frame.
- The Transform tool (T): drag to move, Shift to turn about the pivot, Ctrl or Cmd to turn about where you pressed. The Pivot tool (P) puts a pivot on its joint.
- Switches swap drawings such as mouth shapes, keyed per frame, each drawing with its own pivot if needed.
- A transport (play, step, scrub), key lanes for the selected node, Key and Remove Key, and draw-order nudges.
- New Toonity Project, and a Toonity project from a `.fav`. Exported web pages loop the timeline.

For developers:

- `toonity-core` gains an affine type, a hierarchy with dirty-flag world solving, a frame timeline with linear, step and ease keys and switch exposures, the `Doc` stored in the character's Toonity extension, and edit helpers that keep world placement across reparenting.
- The Catchlight adapter places each node from a full world matrix; shear reaches parts and mesh groups as vertex offsets.
- 14 new native edit operations behind `toonity_edit`, `toonity_doc` and `toonity_show`; 18 new commands, including `toonity.ftoon_new` and `toonity.ftoon_from_fav`.
- The player and `@formavatar/player` gain `toonitySetDoc`, `toonityShow`, `toonityLength` and `toonityPivots`.
- `solve.rs` and most of `adapter.rs` were rewritten for the matrix model, recorded in the HASHOUT logs.

## Toonity 0.17.0

Toonity's first section was numbered 0.17.0 on its own branch, beside the Android release of the same number below; neither Toonity section was published before 0.27.0.

The foundation of Toonity, a fifth workspace for cut-out puppet rigging and animation, and Rig Again now keeps your clips.

For the person using it:

- A Toonity workspace (Alt+5) with a Toonity panel and a green Stage outline. Make Toonity Character adds the Toonity rig to a character as one undo step; it rides inside the `.clm`, so the character still opens everywhere else.
- Toonity projects: Save as .ftoon and Open .ftoon. A `.ftoon` holds the character with its rig and the scene it stands in.
- A Toonity pose set by an agent shows on the Stage, in a PNG still and in an exported web page, the same in all three. Clear the Pose lets go of it.
- Rig Again rebuilds the character in the same tab and keeps its clips, as the wiki always said. A notice names how many clips were kept and any lane the new rig could not play.

For developers:

- catchlight 0.11.0, pinned exactly, for the seven crates and the player. The three sample characters are unchanged; fresh rigs use the standard control names, which FormAvatar already maps.
- `native/toonity-core`, Toonity's solver, with no character runtime in it: `Rig`, `Pose` and `solve(rig, pose, time)`.
- `native/favatar-catchlight`, the one crate that calls into catchlight: it turns the solver's answer into scratch transforms and deforms, turning nodes about their pivots, and carries the `nodemode.toonity` extension (version 1).
- `native/player-wasm`, built as `@formavatar/player`: catchlight's web player (git, commit d6aab4a) with a `ToonityStage` over the same puppet. The window, the exported web pages and the offline demos use it, and its built output is committed, so building FormAvatar needs no wasm toolchain. `./formavatar build-player` rebuilds it.
- The character module has 50 methods, with `carry_clips` and `toonity_apply`, `toonity_clear`, `toonity_mark`, `toonity_state` and `toonity_local`; `capabilities()` gains `toonity`.
- Seven commands: `toonity.state`, `apply`, `clear`, `mark`, `debug_turn`, `ftoon_open` and `ftoon_save`, with the `.ftoon` paths held to an agent's granted folders.
- `AGENTS.md` and `CLAUDE.md` record the owner's ruling that Vitruvian Bones and Liquid Shapes keep their names.
## 0.17.1

A small fix release.

### Fixed
- Android: FormAvatar for Android now carries FFmpeg, so video export works on the device. Before, there was no Android FFmpeg to carry and the Android build stopped.

## 0.17.0

FormAvatar for Android, your own language model provider with the Assistant, OpenCode and Ollama in the agent dock, and FormAvatar's own titlebar on Linux and Windows.

For the person using it:

- Added: FormAvatar for Android (Android 14 or newer, arm64). The same engine and window run inside the app. A wide window with a mouse gets the desktop layout, a tablet a touch-sized one, a phone one column, and the full menu row is on each, scrolling sideways when it does not fit. A `.fav` opened or shared from another app opens in FormAvatar, and a finished export can be saved to the device.
- Added: Preferences, Providers. Choose a language model provider: OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or any OpenAI-compatible provider of your own with its address, key and model. Keys are kept in your system's keychain (where there is none, encrypted in a file only you can read, with its key kept apart from it) and go only to their own provider.
- Added: the Assistant, a tab of the agent dock (Window, Assistant). Ask it in words and it runs FormAvatar's own menu commands in the window, where you see each change and can undo it. It is off until you turn it on in Preferences, Providers.
- Added: OpenCode and Ollama in the agent dock, its More agents menu and the Install commands. OpenCode tabs are connected to the open character like the others; an Ollama tab runs the model chosen in Preferences, Providers.
- Added: on Linux and Windows, FormAvatar's own titlebar with the menus in it, the title in the middle, minimise, maximise or restore and close on the right, and resize edges on every side. A double-click on the empty bar maximises or restores. Window has Minimise and Maximise or Restore.
- Added: on Linux, "Use the desktop's titlebar" in Preferences, Appearance, for your desktop's own titlebar with the menus in a row under it.
- Added: on Android, the agent dock has Termux agents: Claude Code, Codex, OpenCode and Grok Build started in Termux, listed when Termux has them, or the two setup steps when Termux is not ready, and whether an Ollama server answers at its address.
- Changed: Grok is shown as Grok Build everywhere.
- Changed: the Commands menu sits before Window, so the menus read File, Edit, View, Character, Commands, Window, Help.
- Changed: Open in FormVis starts the FormVis that FormPortal installed, also when FormPortal keeps its apps in a folder of your choice.
- Fixed: on macOS, no menu bar is drawn in the window even when the system menu bar cannot be built; Search Commands reaches every command.
- Known limits on Android: the local voice (Kokoro) is not there, because its phonemizer is a separate GPL program; Speak uses a voice server, such as one in Termux, and takes import as WAV. Video export needs the FFmpeg the app carries, and a build made before formai-binaries publishes its Android FFmpeg says video export is not in that build; PNG frames, stills, `.clm` files and web pages work. Open in FormVis is not available there.

For developers:

- Android: `android/` is FormPDF's Kotlin and Chaquopy shell with FormAvatar's names (`ai.nodemode.formavatar`, minSdk 34, arm64-v8a); `setup/build_android [VERSION]` writes `release-dist/formavatar-VERSION-android-arm64.apk`. `setup/android_wheels.py` builds `native/favatar-core` and pydantic-core for `aarch64-linux-android`; `setup/android_binaries.py` packs FFmpeg from formai-binaries as `jniLibs/arm64-v8a/libffmpeg.so`, `libffprobe.so` and its libraries, checked against `setup/android_ffmpeg_record.py`, and stops the build while no Android release exists unless `FORMAI_ANDROID_ALLOW_MISSING_BINARIES=1`. `backend/formavatar_android.py` is the engine's Android entry.
- The family's shared `Termux.kt` and `EngineProvider.kt` are copied unchanged but for the package line; the engine provider answers only apps signed with the same key and is cleared when the engine stops, fails to start or ends.
- Providers: `GET/PUT /api/providers`, `POST /api/providers/key`, `/models`, `/answers` and `POST /api/assistant`, all behind the window key; stored under `providers` and `assistant` in `preferences.json`; keys in the OS keychain through `keyring`, or, only where none answers, in `provider-keys.sealed` (AES-GCM, 0600) with its key in the system's config folder (on Android unwrapped by the Android Keystore; a failed unwrap stops the start). Android intents accept only `content:` URIs of the imported types, with a 1 GiB cap. New dependencies: keyring 25.7.0, and cryptography 50.0.2 (48.0.1 on Intel Macs; 42.0.8 from Chaquopy's index on Android).
- `backend/app/services/formportal_paths.py` resolves FormPortal's data root, apps folder and installs as FormPortal does (`portal_root`, `apps_folder`, `install_path`); `export.family` also reports where FormVFX and FormCut are installed.
- Agents: `backend/app/services/agent_extra.py` registers OpenCode and Ollama with the shared finder at run time and names Grok Build, so the finder and the dock module stay unchanged and hash-checked. `./formavatar agents install opencode` writes OpenCode's user config; `agents status` lists all seven programs.
- Desktop shell: `src-tauri/src/titlebar.rs` builds the main window undecorated on Linux and Windows (or decorated on Linux when `titlebar.json` asks for the desktop's titlebar) and tells the page with `window.__FORMAVATAR_TITLEBAR`; new commands `titlebar_get` and `titlebar_set`.
- Skills: the harness pack gains `android-providers-menus`; tag-shaped placeholders are written `[id]`.

## 0.16.1

For the person using it:

- Fixed: on Windows, FormAvatar could refuse to start after it was closed, saying it was "already running" with an engine process number, because the first window's engine had not ended with it. The engine now ends when its window closes, and a start that finds an engine left behind by a closed window ends it and opens normally. A FormAvatar that is really still open is still refused, as before.

## 0.16.0

The FormAI suite release: Grok as the fifth agent, Install buttons, safer agent starts on Windows, the interface size, the family's 26 themes, and the AppImage on Wayland and in the applications menu.

For the person using it:

- Added: Grok (Grok Build) is the fifth agent program, beside Claude Code, Codex, Cursor and Antigravity: in the agent dock, its More agents row, Home and Preferences, connected to the open character like the others.
- Added: Install buttons. A program that is not on this computer gets an Install button in the dock; one click runs its maker's own installer in a new terminal tab, with the command shown, and opens the program when it is done. The palette has Install Claude Code, Codex, Cursor, Antigravity and Grok.
- Added: the dock opens on Claude Code when it is installed and nothing else is open.
- Added: Interface size in Preferences, Appearance, with 75, 90, 100, 110, 125 and 150% and any size from 50 to 200%, and Interface Zoom In, Zoom Out and Actual Size in the View menu. Ctrl or Cmd with = - 0 still zoom the Stage.
- Added: the Form family's 26 themes, with FORM-DARK, Paper, Mist, Sage and Blossom new, and FORM-DARK and the FormAvatar pink accent as the start for new users. If you already chose a theme or an accent, you keep it, and you can switch at any time in Preferences, Appearance. Ember, Violet Haze, Slate, Mono Ink, Deep Ocean, Rose Noir, Terminal Green and High Contrast leave the picker but stay applied for anyone who has one.
- Added: on Linux, the AppImage adds itself to your applications menu with its icon, says so once with a Remove button, and Preferences, Appearance can turn it off at any time.
- Added: the Home side panel opens with FormAvatar by nodemode.ai.
- Changed: the engine now listens on 8420, was 8320, so FormAvatar and FormRef can run at the same time. The window stays on 6320. The desktop app is not affected; nothing you saved holds the old port.
- Changed: AMOLED Black is true black on every surface; text drawn on the accent turns black or white, whichever reads.
- Fixed: Linux AppImage no longer crashes at start on Wayland desktops; it uses the system's Wayland libraries when present; FORMAVATAR_BUNDLED_WAYLAND=1 keeps the AppImage's own copies; deb, rpm and Flatpak are not affected.
- Fixed: the Windows installer ends a running FormAvatar engine before it replaces or removes its files, instead of stopping with a file in use.
- Fixed: on Windows, Claude Code, Codex and Chat start when the command interpreter would refuse their words: the connection settings and the note go in private files, spaced paths are given by their short names, and a first prompt it would refuse is typed into the tab when Claude Code is ready.
- Fixed: on Windows, the terminal tab starts your shell when COMSPEC is quoted or names a missing file.
- Fixed: a prompt sent to a Claude Code tab that is already running arrives whole, even over several lines; an Install tab no longer counts toward the next terminal's number.

For developers:

- Security: the shared agent finder is 1.2.0. 1.0.1 started any `.cmd` or `.bat` through cmd.exe with no check of its words; 1.2.0 starts npm, pnpm and bun shims without the interpreter and lets another batch file through only with words cmd.exe passes unchanged. `agents check` holds it to the hash of its version, and the engine's own `batch_words.py` guard is retired in its favour.
- The shared dock is module 2.3.0, recorded and checked; `grok` is in the recorded tab list and the engine reports contract 2.3.0. `POST /api/agents/install` opens an install tab (window key only).
- A Grok tab gets the `formavatar_tab` entry in a `.mcp.json` of its own folder, mode 0600, taken out when it closes. `./formavatar grok` starts Grok with the stdio server in the caller's `.mcp.json`.
- The MCP connection of a Claude Code tab, Chat and `./formavatar claude` is a private 0600 file, never inline JSON on the command line. Chat already sent every message on standard input as stream-json.
- The shell's `system_wayland.rs`, `desktop_entry.rs` and `ui_scale.rs` are the family's modules; `windows/hooks.nsh` stops `formavatar-engine.exe`.
- The README has the family's Live status badge, a version site from now on.

## 0.15.3

The README's badge row. Nothing in the app changed.

For developers:

- The README no longer has a Rust badge at the top.

## 0.15.2

The README for a released app. Nothing in the app changed.

For developers:

- The README shows the icon for dark and light, the release badge instead of pre-release and a released status note, and its hero and feature pictures are new captures of Lan, catchlight's CC0 sample character, each in dark and light.

## 0.15.1

FormAvatar's first public release, with the owners' final icon.

For the person using it:

- FormAvatar has its final icon: a head and shoulders drawn as one pink to violet ribbon. It shows in the Dock or taskbar, on the splash, on Home, in About and as the window's mark.

For developers:

- `docs/brand` holds the six final originals under the same names; `src-tauri/icons`, the favicon, `frontend/public/brand` and `assets/` are made again from them (see `src-tauri/HASHOUT_LOG.md`).
- `apps/formavatar.json` is in state `live` and `apps/products-row.json` in status `available`, as formcompiler's and the site's copies are for the launch.

## 0.15.0

The Form family's repository setup and README, the items 0.14.0 left open, part swaps between characters, an ease per key, and three offline demos.

For the person using it:

- Layers shows a thumbnail of each part's own picture, loaded as rows come into view.
- A part's blend mode, opacity and Edit in FormVis are in Properties, under Layer, beside its name and colour, instead of a bar above Layers.
- While a part's mesh is edited, its picture lies under the triangles at its true place and the rest of the character fades, so the mesh can follow the drawing's edge. The Picture button in the Mesh panel turns it off and on.
- The status bar has a zoom group (out, a percent to type, in, fit) and the Stage's five view toggles, and says the character's parts, clip, rate and length.
- Every side panel's title bar has minimize and close. A minimized panel folds to its title (or double-click the title) and gives its room to the rest; the layout keeps it.
- Swap: in Properties, pick another open character and one of its groups or parts, and Swap in replaces the picked layer with a copy, in the same place, with its pictures, looks and the bindings whose params this character has too. Undo takes it back.
- Ease per key: select keys on the Timeline and choose Ease Keys In, Out, In and Out, with Overshoot, or Clear Key Ease from the Character menu. E eases in and out, Shift+E clears. The span after each key runs to its lane's next key, or between two selected keys on a lane, whatever the lane's own ease.
- Space plays and pauses when it is let go, and not at all when it was held to pan or zoom the Stage.
- Home's header carries the FormAvatar icon.
- Three offline demos that open from `file://` with no install: Perform (`demo/`), Animate with an ease per key (`demos/animate/`) and Voice with lip sync (`demos/voice/`), all on the real catchlight player.

For developers:

- New commands: `character.swap_group` (another tab's group or part in place of one here; physics on it is left out), `character.part_image` (a part's own picture as a small PNG), `mesh.texture` (the draft part's picture with where its corners lie) and `clip.ease_keys` (in, out, in_out, back, none). `character.tree` takes a `tab` to list another open character's nodes.
- catchlight's lanes interpolate per lane, so `clip.ease_keys` writes an eased span as a key a frame; a run of keys one frame apart is found again as one span, so easing again replaces it and none clears it.
- A clip edit no longer reloads the Stage's character; the window plays clips from `clip.table` and samples the pose at the playhead in place.
- `native/favatar-core/src/swap.rs` copies a subtree between models: parts are rebuilt from their shared mesh with their look, textures added afresh, the source's ids kept where free, and deform and scalar bindings copied cell by cell.
- `image` 0.25.10 (PNG and TGA, already in the tree through catchlight) is a direct dependency for `part_image` and `mesh_texture`.
- The repository has the family's setup: `.github/CODEOWNERS`, the wiki workflow and `.docs/wiki`, `.docs/BRANCHING.md`, `assets/app-icon`, and a README in the family's structure with screenshots in `docs/images`.
- `scripts/demo_packs.py` writes the demos' data packs; `node demo/build.mjs` builds the three pages with the window's own Vite.
- Studied from the family (spec/PROVENANCE.md B22): FormVis's README structure and wiki workflow, FormVFX's demo build.

## 0.14.0

Export that opens every time, playback that resumes where it paused, a key for every command you can change, and FormAvatar's own icon.

For the person using it:

- Export opens every time. After a file format such as MP4 or a .clm copy had been chosen once, Export did not open again, even after a restart. Export Again (Ctrl or Cmd with Shift and E) repeats the last export without the dialog.
- Pause, then Play, goes on from where it paused instead of starting over. Play from the end starts at the loop's start. A speed button (0.25x to 2x) sits beside the time, and the loop range has grips on the ruler to drag.
- Keys for everything: Ctrl or Cmd with S saves, O opens, Shift and O opens a character, Shift and N rigs, Alt and N makes a clip, D duplicates it, E exports; Space plays and pauses; Home and End go to the start and end; comma and full stop step a frame, with Shift a key; Alt with 1 to 4 switches workspace. Every menu, the macOS menu bar and Search Commands show them.
- Change any key: Help, Keyboard Shortcuts (Ctrl or Cmd with /) or Preferences, Keyboard. Find a command, click its key, press the new one; a key another command had is moved and said; put one key or every key back.
- FormAvatar's own icon in the Dock and task bar, the title bar, the starting window and About.
- Mesh: Alt-drag draws a lasso round vertices; a double-click on an edge adds the vertex on it; Delete and the other draft keys act only on the Stage and the Mesh panel; vertex marks size to the mesh; more than 65,536 vertices is refused with a sentence.
- Timeline: dragged keys snap to the playhead and to other keys (Alt drags freely); Alt with the wheel zooms; the wheel over the ruler scrolls a zoomed clip.
- Fixed: moving a colour's strength in Character, before choosing a colour, painted that part black; layer names are read whole in a narrow column; on a short window the timeline leaves the panels above it their rows; Play pressed while a character is still being drawn starts when it is.

For developers:

- New command: `clip.table`, every frame of a clip as the Stage plays it (at most 60 rows a second), which the window plays from by its own clock, because the web player's `play()` cannot start mid-clip.
- `ui/keymap.ts` holds default keys for window (`w:`) and engine (`e:`) commands under the person's own; read keys with `commands.keysOf` or `keysFor`. `ui/shortcut-editor.ts` edits them.
- `character.gpu()` keeps its first good answer. The native `mesh_op` refuses a step past 65,536 vertices and takes it back.
- Studied from the family (spec/PROVENANCE.md B21): FormVFX's keys and shortcut editor.

## 0.13.0

The Form family's dock, look and menus, file pickers, a Layers and Mesh workspace with mesh editing, real arm and head movement, character looks, a stronger timeline, and a voice that installs on any computer.

For the person using it:

- The local voice installs on every Mac, Linux and Windows computer: FormAvatar looks for a Python 3.10 to 3.13 by version and, when there is none (a Mac often has only 3.9 or 3.14), downloads a checked standalone Python 3.12 as part of Install. A failed install from 0.12.0 heals on the next press.
- Panels live in FormVFX's dock: tab groups you can drag, split, maximize and put back. Four workspaces switch from the top right: Animate, Layers and Mesh, Character and Voice.
- Layers and Mesh: pick a part and Edit the mesh. Drag vertices on the Stage, drag a box to pick, Shift to add, double-click to add a vertex, Delete to remove, E to join two with an edge, Contour or Grid automesh, undo and redo inside the draft, then Apply (one undo step; the part's faces and clips follow the new mesh) or Cancel. Properties shows the picked layer and colours one part.
- Movement: Add arm movement gives a character rigged without it a raise and a swing on each arm. Nine motions (idle, nod, shake, look around, wave, arms up, shrug, talk, jump) write keys into the clip at the playhead with a strength.
- Character: eight built-in looks and your own saved ones; recolour hair, eyes, skin, brows and each garment keeping their shading; head size and width, eye size and body width.
- The timeline colours lanes by group, draws runs of keys as bars, and selects keys by click, Shift and box; drag moves them, Delete removes them, Ctrl or Cmd with C and V copies and pastes them.
- Every path is chosen: the system's Open and Save dialogs in the app, a file browser in a browser, Choose buttons in every form; drop a file on the window to open or import it.
- On a Mac the menus are in the global menu bar; on Linux and Windows the in-window bar keeps under the title bar, to three quarters of the window, with a more-below hint. A Help menu has Keyboard Shortcuts (Ctrl or Cmd with /) and About.
- The family's look: FormVis's thirty appearances including AMOLED Black, FormDeck's icons, the document's name centred in the title bar.

For developers:

- New commands: `rig.add_arms`, `motion.list`, `motion.add`, `look.read`, `look.color`, `look.shape`, `look.apply`, `look.save`, `character.set_tint`, `character.tint`, `mesh.begin`, `mesh.state`, `mesh.move`, `mesh.add`, `mesh.delete`, `mesh.edge`, `mesh.auto`, `mesh.undo`, `mesh.redo`, `mesh.apply`, `mesh.cancel`, `clip.move_keys`, `clip.remove_keys`, `clip.paste_keys`. Routes `/api/fs/roots` and `/api/fs/list`, window key only.
- Native module: `add_motion_param`, `rest_bounds`, `set_tints`, `tint`, and mesh drafts (`meshedit.rs`) on catchlight-editor-core's `MeshDraft` with `set_mesh_with_refit` on Apply.
- Taken from the family with credit (spec/PROVENANCE.md B19): FormVFX's dock, file dialog and native menu, FormVis's theme table, FormDeck's icons. `side-dock.ts` is gone.
- Skills: the driving pack gains movement-and-looks and meshes; the harness pack covers the dock, pickers, the global menu and mesh drafts.

## 0.12.0

A voice built in, the family's title bar, Back to the Stage, and FormVis's navigation on the Stage.

For the person using it:

- Speak works with no voice server: the local voice (Kokoro-82M, the same voice FormCut uses, 54 voices in nine languages) runs on this computer. Install it once from Preferences, Voice, or the Voice panel (about 350 MB from GitHub, each file checked against its pinned checksum), or with `./formavatar install`. Remove gives the disk back. A voice server on this computer is still a choice in Preferences.
- Each voice reads in its own language, and the Voice panel lists them by language. Speak says why it waits while the voice is missing or installing.
- The title bar is the family's: the brand opens Home; File, Edit, View, Character, Window and Commands menus; undo, redo, the palette, Export, the agent dock and Preferences as title tools.
- Back to the character stands above every Home page, and Alt+Left goes back to the Stage.
- The Stage moves as FormVis's canvas does: the wheel and two fingers pan; Ctrl or Cmd with the wheel and a trackpad pinch zoom at the pointer; two fingers on a touch screen zoom and pan; Space or the middle button pans; Ctrl or Cmd with Space, dragged, zooms. Mod+= and Mod+- zoom, Mod+0 fits, Mod+1 is 100%, Mod+Backslash folds the side panels. The zoom readout is a button, and a double click with Pan fits.
- Preferences, Navigation: the mouse wheel pans or zooms.

For developers:

- `backend/app/voice/local.py` (from FormCut, B18): pinned download, the voice runtime in the data folder, in-process speech in a checkout that has kokoro-onnx. eSpeak NG (GPL-3.0) never enters the engine or the frozen app; `freeze_backend` excludes its modules.
- `voice.local`, `voice.install_local` and `voice.remove_local` (the last two from the window only); `voice.speak` takes `language`; `voice.voices` gives each local voice's language; `prefs.voice` takes `engine`; `prefs.wheel`.
- `./formavatar install` installs the local voice unless `--lite`; `install-voice` installs it alone; doctor and the self-check report it.
- `ui/menu.ts` is a menu bar built from `MENUS`; the Stage's `zoomAt`, `zoomStep`, `fitView` and `panBy` serve every input.

## 0.11.0

The Form family's last controls and panels, several characters open at once, and the template's example notes gone.

For the person using it:

- Open several characters at once, one per tab in the character's head, each with its own undo. Opening a character adds a tab, or goes back to the tab that already has it. A dot marks unsaved edits, and closing such a tab asks first. Next and Previous Character are Mod+Alt+Right and Left; Home lists the other open characters beside Back.
- Every list is the family's dropdown: a button and a rounded list with a tick on the chosen item, the same in the desktop app as in a browser. Typing letters jumps to the option.
- Notices show as toasts over the Stage instead of in the status bar.
- Menus show shortcuts as key caps, and the Stage tools show their name and key beside the rail.
- The side column folds to a strip of icons to give the Stage room; an icon opens its panel. Its panels move: drag a group's grip to put Layers above Pose, or a tab along its row. Preferences, Appearance, Put the panels back undoes it.
- Preferences, Voice, Lip sync: read voices with catchlight's fitted shapes (the default) or by rule from the vowels' formants, for Bake and the Stage.

For developers:

- The template's notes document and the `note.*` commands are removed. `formavatar_get_doc` returns the open character's state, summary and clips; `formavatar_undo` and `formavatar_redo` step the character's edits; `formavatar_status` names the open character; the CLI's `doc`, `undo` and `redo` follow.
- `character.tabs` and `character.switch`; `character.close` takes a `tab`. The service rebinds `_open` and `_steps` to the active tab; exports and Speak hold the character they were asked for.
- `prefs.lip_sync`; the native `listen` takes `reader`.
- `mcp_smoke.py` opens Lan, renames and undoes, then opens a second character and switches back.
- The design inventory reads 31 of 32: the dialog recipe is in place through `--scrim-filter`, which the probe does not follow.

## 0.10.0

Desktop readiness: the Linux desktop app is built and run with the network off, projects open from the file manager, the window is checked in the desktop's WebKit, and a character can get its mouths and blink from your own drawings.

For the person using it:

- Open a `.fav` project from the file manager, or give it to FormAvatar on the command line: it opens in the window, and in the window already open when FormAvatar is running. The app is listed under Graphics and Design.
- Rig takes two drawings beside the layers, under Drawn expressions: a mouth sheet (nine mouths on white, three by three) and the eyes closed. The character gets its mouth shapes for lip sync and its blink from them, and Rig Again uses them again. The mouth chart says how to draw the sheet.
- Edit in FormVis: select a part of a character rigged from FormVis and the button in Layers' bar opens the document and names the layer to change. A part the rigger made itself is refused with a sentence that says so.
- The window fits narrow and short windows: the timeline's head gives way word by word and then folds its clip buttons into one Clip menu, the Export dialog lays its formats out beside the options, and the Stage still draws at the smallest window.
- Selects, number fields and the folding sections look the same in the desktop app as in a browser.
- The app carries a plain stand-in icon until the owners' icon arrives.

For developers:

- `src-tauri`: `open_files.rs` hands `.fav` paths from the launch, a second launch and the Mac's Open event to the window; `fileAssociations`, the GraphicsAndDesign category, and the Vulkan loader as a `.deb` and `.rpm` dependency; `rustfmt.toml` at the shell's width. Built as deb, rpm and AppImage on Linux and run with no network; macOS and Windows not run.
- `native/favatar-core`: `rig_layers` and `rig_psd` take `mouth_sheet` and `closed_eyes` (the auto-rigger's `ExpressionArt`).
- Engine: `rig.formvis`, `rig.psd` and `rig.folder` take `mouth_sheet` and `closed_eyes`, kept in the project's source; `rig.open_in_formvis` takes a `node`. An unmade thumbnail answers 204. The self-check passes from source without a built window and still fails a frozen engine that lacks the web player (CI's engine job failed on it).
- CI: a `shell` job runs `cargo fmt --check` and `clippy -D warnings` over the desktop shell.
- A third skill pack, `formavatar-rigging`; the harness pack's `desktop-build` sub-skill; `EVALS.json` in each pack.
- `docs/REVIEW.md` answers the clauses `formapp validate` leaves to the owners.

## 0.9.0

Export: FormAvatar now sends a character to FormVFX and FormCut, and exports it as video, frames, a still, a .clm file or a web page.

For the person using it:

- Export (Mod+E, or the Export button in the character's head) leads with the Form apps. FormVFX gets an alpha PNG sequence with its voice, imported into the open composition as one sequence. FormCut gets a ProRes 4444 movie with alpha and sound, imported into its media library. Each app asks you to allow FormAvatar first. When it is not running, the files wait in the exports folder and the message says how to bring them in. The cards show which app is running.
- Files, after the family: MP4 (H.264, on a background colour), WebM (VP9 with alpha), MOV (ProRes 4444 with alpha), an animated GIF, a folder of PNG frames with alpha and voice.wav, a PNG still of the pose, a copy of the character as .clm, and a web page that plays the character with catchlight's player.
- Choose the clip, the whole clip or its loop range, a size (portrait, square, landscape or your own), a transparent or coloured background, and whether the voice placed on the clip comes along; the choices are kept.
- A running export shows in the status bar with its frame count, a bar and a stop button; when it finishes, a button shows it in its folder.
- The Stage has a still button that saves the pose as a PNG with alpha, and a Mesh toggle on the rail (W) that draws the selected part's triangles over the drawing.
- Preferences, Export: the GPU that renders, the FFmpeg that encodes, and the exports folder.
- Frames are drawn by the GPU on your computer and framed once for the whole clip, so the character stays in frame. Video uses an FFmpeg you already have; FormAvatar never downloads one.
- Not yet: editing one part in FormVis, the mouth sheet, a managed voice install and one GPU device for the whole page; they move to 0.10.0.

For developers:

- `native/favatar-core`: `src/render.rs` (`Render` over catchlight-wgpu's headless `RenderContext`, following catchlight's command-line frame loop; `gpu()`) and `src/mesh.rs` (`mesh(node)`); 44 methods; capabilities name `renders`. catchlight-wgpu 0.8.0 without its profiler and wgpu 30.0.2 join the tree, all permissive.
- `backend/app/export/`: `jobs.py` (one export at a time, `export` events, cancel), `ffmpeg.py` (found, never bundled), `render.py` (formats, framing options, `.part` files moved into place), `audio.py` (the placed takes mixed to the picture's length), `files.py` (`.clm`, web page, reveal) and `handoff.py` (FormVFX's `file.import` and FormCut's `media.import`, loopback only, no proxy, no redirects). Commands `export.formats`, `family`, `send`, `video`, `frames`, `still`, `clm`, `web`, `status` (with `wait`), `jobs`, `show`, `cancel` and `character.mesh`; 100 commands, 106 MCP tools.
- Commands take null for an optional parameter as left out, and say "an integer".
- Fixed: Bake left the mouth as the take's last moment had it, open, until the clip's next key; it now closes the mouth a frame before and after the take (since 0.8.0, found by checking the export of a 10-second clip).
- The window: `ui/export-dialog.ts`, `ui/export-progress.ts`, the overlay and still button in `ui/stage.ts`, `styles/export.css`; the build copies `@catchlight/player` into `dist/embed-player`.
- doctor names the GPU and FFmpeg; CI renders a frame on Mesa's lavapipe.
- The skill packs reach 0.9.0 with the driving pack's `exporting` and the harness pack's `export-and-handoff` sub-skills.

## 0.8.0

Voice and lip sync: FormAvatar now gives a character a voice, lip syncs it live on the Stage and bakes the lip sync into keys.

For the person using it:

- A Voice tab beside Pose, Faces and Motion. Type a line, pick a voice and a speed, and Speak (Ctrl or Cmd and Enter, or S to jump there): a voice server on this computer, FormMorpheus's or Kokoro run beside FormAvatar, says it as a take, placed at the playhead when a clip is open. Import a WAV from FormMorpheus or any recorder, or let the mouth follow the microphone.
- Play a take and the Stage lip syncs it live. Double-click a take's name to rename it.
- A placed take shows as a voice row with its waveform under the timeline's ruler: drag it to move it, drag its edges to trim it, and it plays with the clip.
- Bake turns a take into keys on the four standard visemes (or on mouth open, when the character has no visemes), only within the take's span, so the rest of the clip is kept.
- A graph editor: click a lane's name to see its curve and drag its keys up and down.
- The mouth chart shows the eight mouths to draw, the visemes each covers and which the character has, and adds catchlight's standard visemes in one undoable step.
- Preferences, Voice: the server (on this computer only), model and voice, and a button that tests the server. Rigging from FormVis takes an optional flat drawing of the whole character, which helps place parts hidden behind others.
- Takes are kept in the project, and a project with unsaved take edits says so.
- Not yet: the mesh overlay, editing one part in FormVis, the mouth sheet, and a managed voice install; they move to 0.9.0.

For developers:

- `native/favatar-core`: `src/voice.rs` (catchlight's lip sync reader over a take, the GIL released; standard visemes kept where present) and `sample_lane` in `src/clips.rs`; 43 methods; the capabilities name `lip_sync_visemes`.
- `backend/app/voice/`: `takes.py` (WAV read with the standard library, peaks, trim, the project's `takes` key), `speak.py` (an OpenAI-compatible `/audio/speech` client, loopback only, no proxy) and `bake.py` (keys reduced to a 0.03 tolerance, written in one `set_clip`). Commands `take.list`, `import`, `rename`, `remove`, `place`, `trim`, `peaks`, `bake`, `voice.voices`, `voice.speak`, `character.add_standard_visemes`, `clip.curve` and `prefs.voice`; 87 commands, 93 MCP tools. `GET /api/takes/[id]` serves a take's audio.
- The `.fav` file carries `takes/[id].wav`; its format version stays 1.
- The window: `ui/voice-panel.ts`, `ui/tl-audio.ts`, `ui/tl-graph.ts`, `ui/mouth-chart.ts`, `ui/bake.ts` and `io/takes.ts`; the Stage's `listen` uses the player's `startLipSync`.
- The skill packs reach 0.8.0 with the driving pack's `voice` and the harness pack's `voice-and-lipsync` sub-skills.

## 0.7.0

The timeline: FormAvatar now animates a character in clips, plays and scrubs them on the Stage, and records a take.

For the person using it:

- A timeline under the Stage, after FormVFX: choose a clip, make, duplicate, rename or remove one, and set its length, rate and loop range. Each lane (a control, a param or an expression) shows its keys and its ease (Cubic, Linear, Stepped, Nearest).
- Play (P) runs the clip on the Stage at its own rate and loops it if you want; drag on the track to scrub to any frame, snapping to keys if you want; the arrow keys step a frame (ten with Shift); zoom in with the buttons or Ctrl and the wheel.
- Key the pose (K) keys every control you moved at the playhead. Double-click a lane to add a key there; click a key to go to it and Delete to remove it. Faces keys an expression at the playhead, fading in.
- Record (R): arm it, play, and drag the Pose sliders; on pause the take is kept as a handful of keys and the status bar says how many.
- Layers: the selected part's blend mode and opacity above the list; a lock on each row; drag a row among its siblings to change its order.
- Motion: every moving part (hair, cloth) with its period and damping to tune, and a button to pause them.
- Not yet: the graph editor, the mesh overlay, editing one part in FormVis, and the optional drawing, head and mouth sheet; they move to 0.8.0.

For developers:

- `native/favatar-core`: `src/clips.rs` (clips as JSON through serde_json, checked before they are stored, sampled with catchlight's own sampler) and `src/parts.rs` (opacity, blend, moving parts, sibling order); 41 methods.
- `backend/app/clip/`: every clip edit, `key_pose`, and a take reduced to fewer than one key in three frames; commands `clip.list`, `get`, `new`, `duplicate`, `rename`, `remove`, `set_timing`, `set_key`, `key_pose`, `remove_key`, `remove_lane`, `set_ease`, `sample`, `record`; and `character.set_opacity`, `blend_modes`, `set_blend`, `move_node`, `lock_node`, `locks`, `motion`, `set_motion`. Locks are kept in the project. Commands may take an array. 74 commands, 80 MCP tools.
- Fixed: a bad `character.pose_controls` crashed instead of refusing (a missing import, since 0.6.0).
- The window: `ui/timeline.ts` with `ui/tl-track.ts`, `tl-transport.ts`, `tl-keys.ts`, `tl-layout.ts`, `tl-clock.ts`; `io/clips.ts`, `ui/take.ts`, `ui/layer-tools.ts`, `ui/motion-panel.ts`, `styles/timeline.css`.
- The skill packs reach 0.7.0 with animating, layers-and-motion and timeline sub-skills.

## 0.6.0

Posing and the Form family's look: FormAvatar now poses a character by its standard controls, keeps expressions, and looks like the rest of the Form apps.

For the person using it:

- The window wears FormVis's Studio Dark: the orange accent, black panel heads with raised tabs, hairline cards, glass menus, a white primary button, no scrollbars. Preferences, Appearance offers the family's fourteen appearances, eight accent colours and the accent strength; the choice is on screen before the first frame of the next start.
- The character view is laid out like FormVis: a tool rail on the left, the Stage on a dotted pasteboard with a glass tool pill (Whole or Head, zoom, fit), and Pose and Faces over Layers on the right, with a splitter between them.
- A rigged character arrives with its standard controls mapped (head, body, eyes, brows, mouth) and its head and body zones marked, so its head turns from the Head Yaw slider.
- Pose: drag a control and the Stage follows as you drag; letting go keeps one step, which Undo takes back and Redo puts again. Params shows every param for what no control reaches. Reset returns to rest. Map standard controls appears for a character that maps none.
- Faces: play an expression and it fades in over the time you set; Neutral fades back. Keep pose saves the current pose as a new expression; remove one from its row.
- The rail: Pick or Pan (or hold Space, or drag with the middle button), eyes that follow the pointer, blinking, swaying hair and cloth, and the hit zones drawn over the Stage. Each has a key.
- Not yet: Layers' opacity, blend modes, locks and reordering, editing the moving parts' period and damping, per-part edit in FormVis, and the optional drawing, head and mouth sheet; they move to 0.7.0.

For developers:

- `native/favatar-core` adds `src/humanoid.rs`: `map_standard` (the 35 standard controls by name or alias, the head and full_body zones), `map_control`, `unmap_control`, `pose_control`, `control_values`, `add_expression`, `remove_expression`, `zones`; the rigger's output is mapped before it opens.
- The engine keeps a pose as an undo step beside the native edits; new commands `character.control_values`, `pose_controls`, `pose_params`, `map_standard`, `map_control`, `unmap_control`, `add_expression`, `remove_expression`, `zones`. Commands may take an object. 52 commands, 58 MCP tools.
- The window: `ui/profiles.ts` (FormVis's appearances), the theme boot in `index.html`, the Studio Dark tokens, `styles/groups.css`, `styles/rail.css`, `styles/pose.css`; `ui/tool-rail.ts` replaces the commands list (every command stays in the palette); `io/pose.ts`, `ui/pose-panel.ts`, `ui/faces-panel.ts`. The suite's design audit reads 0 FAIL (3 before) and its recipe inventory 25 of 32 (7 before).
- PROVENANCE B14; the skill packs reach 0.6.0 with a posing sub-skill and a family-look sub-skill.

## 0.5.0

Rigging and the Stage: FormAvatar now rigs a character from a FormVis document and draws it.

For the person using it:

- Rig a character from a FormVis document, one layer for each part that moves: Home's Rig a FormVis document, or Rig a Character in the menu. Preview first to see the parts it will use, what it leaves out, and anything to fix in FormVis (a rotated layer, two layers with one name). Rigging takes a few seconds; the status line says when it is done and how long it took.
- After FormVis, under Other ways in: a layered PSD, or a folder of part pictures with an info.json.
- The Stage draws the open character beside its Layers. Whole and Head framing, zoom in and out; a pose shows at once; a change redraws without a flash. Click a part on the Stage to find it in Layers.
- Open in FormVis opens the document the character came from, to change a part there; Rig Again rebuilds from it.
- Home's cards show each character: the demo characters, and every project when it is saved.
- A rigged character does not have its standard controls mapped yet; those come with 0.6.0. Preferences says the renderer choice is kept but not yet applied: the Stage picks WebGPU, else WebGL2.

For developers:

- `native/favatar-core` adds catchlight-auto-rig 0.8.0 (default features off, so no network client) with `rig_layers` and `rig_psd`, which catch the rigger's panics and release the GIL.
- `backend/app/rig/` reads a FormVis document into the rigger's part list in memory and refuses problems by layer; `rig.preview_formvis`, `rig.formvis`, `rig.psd`, `rig.folder`, `rig.again`, `rig.open_in_formvis`. 43 commands, 49 MCP tools.
- Routes for the window: `GET /api/character/clm`, `GET /api/character/sample/[name]`, `GET` and `PUT /api/thumbnails/[key]`.
- The window adds `@catchlight/player` 0.8.0; `ui/stage.ts`, `io/runtime.ts`, `io/thumbnails.ts`, `ui/rig-dialog.ts`. Fixed on the way: a canvas hidden with display none framed nothing; reusing a disposed player's canvas panicked the runtime on WebGL2; thumbnails drawn at once lost one.
- The desktop policy allows compiling WebAssembly and blob pictures.
- PROVENANCE B12 and B13; the skill packs reach 0.5.0 with a rigging sub-skill and a stage-and-rig sub-skill.

## 0.4.0

Home and Preferences: FormAvatar opens on Home, keeps your recent projects, and its menus and Preferences take the Form family's shape.

For the person using it:

- Home, with a side panel: Start, Recent avatars, Characters, Trash, the agents and Preferences, and Local only to say your work stays on this computer. Start offers Open project, the way in from FormVis (rigging arrives in 0.5.0, from FormVis first and from a layered PSD or a folder of layers too), your recent projects and the demo characters. The side panel can be resized or hidden, and stays that way.
- Recent avatars lists the projects you opened or saved, pinned ones first, and says when a file is no longer where it was. A card's menu, from its corner button or a right-click, opens it, pins it or removes it from Recent.
- Trash holds what you removed from Recent; restore it, or empty Trash to forget it. No file is ever deleted.
- Opening a character shows it; Home (in the top bar, or Mod+Shift+H) goes back with the character still open, and Home offers a way back to it. The window opens on the right one from the start, without a flash, and the page title names the open character.
- Preferences (Mod+, or Home's side panel), in the Form family's shape: a rail of sections beside the panel, joined to it by a wire. Sections: Appearance, Rendering, Voice (from 0.8.0), Agents, Data folder and Network.
- Menus stay under the top bar, take at most three quarters of the window, scroll the rest and show a small hint while more is below. Home and End reach the first and last rows.
- FormAvatar's texts now say what it does: the Form apps (FormVis, FormMorpheus, FormVFX, FormCut) are the default way in and out, and other formats are welcome after them.

For developers:

- `backend/app/library/` keeps Recent and Trash in `library.json`, with `library.recent`, `remove`, `restore`, `empty_trash` and `pin`; opening or saving a project puts it on Recent. `backend/app/prefs/` keeps `preferences.json`, with `prefs.read` and `prefs.rendering`. 37 commands and 43 MCP tools in all.
- `frontend/src/ui/home.ts`, `views.ts`, `point-menu.ts`, `menu-fit.ts` and the rebuilt `preferences.ts`; `holdReveal` lets a view hold the first paint until its data is in.
- FORM-MENU-OVERLAP-FIX 1.2.0 ported from FormDeck 0.49.0 and Preferences from FormVis 2.10.0, both Apache-2.0, with NOTICE rows and PROVENANCE B10 and B11. Fixed: the menu covered the top bar by two pixels.
- `CLAUDE.md`, `AGENTS.md` and the skill packs say the Form family is the default and other formats are secondary, replacing 0.2.1's rule that only a FormVis document may come in.
- The skill packs reach 0.4.0: the driving pack gains home-and-preferences, the harness pack window-views.

## 0.3.0

Editing and the project file: the window lists the open character's parts, you rename them and show or hide them in place, every edit undoes, and a character is kept as a FormAvatar project, a `.fav` file.

For the person using it:

- The window's main area is now the character: its name, where it came from (a project, a file or a demo) and whether it has unsaved edits, then its parts in drawing order, indented under the groups that hold them. With no character open it offers the three demo characters.
- Double-click a part's name, or press F2 on its row, to rename it in place: Enter keeps the name, Escape puts the old one back. The eye beside it shows or hides the part.
- Every edit undoes with Mod+Z and redoes with Mod+Shift+Z, or with the buttons at the top of the list, and undoing back to the last save reads as saved again. The status bar counts the edits there are to undo.
- Projects: save the open character as a `.fav` file and open it again later, with its edits. A `.fav` holds the character and the project's name and dates, and later the FormVis document the character was made from. FormAvatar never replaces another file when it saves.
- An agent's changes still wait for you: the question names the edit, and the part changes in the list as soon as you allow it.

For developers:

- The native module gains catchlight-editor-core 0.8.0 (and six permissive crates) for a branching edit history; `Character` gains `rename_node`, `show_node`, `set_depth`, `rename_param`, `set_default`, `undo`, `redo`, `history` and `node`. An edit is recorded only when it changes something; ids never change.
- Nine more `character.*` commands and three `project.*` commands (open, save, status): 30 commands and 36 MCP tools in all; every changing one asks the person when an outside agent calls it.
- `backend/app/project/` reads and writes `.fav`: format `ai.nodemode.formavatar.project` version 1, refusing other formats and versions; `.fav` is in the registry entry and the portal row. The self-check names the project format.
- The window's `character-view.ts` and `io/character.ts` replace the notes view: rows keyed by node id, patched in place; checked in Chrome under 4x CPU and network throttling.
- Fixed: `./formavatar mcp` trusted a port file left by an engine that had exited and refused every change as if the app were closed; it now checks that the engine is alive (not on Windows).
- The skill packs reach 0.3.0: the driving pack covers edits and gains a projects sub-skill; the harness pack says how to add an undoable edit and gains a project-file sub-skill.

## 0.2.1

A correction to how FormAvatar describes itself: characters are made layer by layer in FormVis, the Form family's image editor, and FormAvatar rigs them from the FormVis document. It never takes a PSD or another program's layer export. Nothing the app does changed.

For the person using it:

- The help line, the desktop app's descriptions, the README and the registry entry say characters are made in FormVis.
- The README gains a Part of the Form family section: FormVis makes the character, FormMorpheus will give it a voice, FormVFX will place it on a timeline and FormCut will edit its takes. None of these connections exist yet.

For developers:

- `CLAUDE.md` and `AGENTS.md` record that FormAvatar's input is the FormVis document (`.fvd`) and that it connects to the family, not to outside tools.
- `spec/PROVENANCE.md` adds source S5, FormVis's project format, and narrows S2 (See-through) to the part names a rig is read from.

## 0.2.0

The character core: FormAvatar now opens, reads, poses, checks and saves 2.5D characters. Agents and the command line reach all of it; the window does not draw a character yet, which arrives with editing.

For the person using it:

- Three demo characters come with the app (Han Chuan, Lan and Tang Yue), free to use and change (CC0).
- Open a `.clm` character file, or a demo character, and read what it is made of: its parts in drawing order, its params with their ranges, the standard controls it answers to (head turn, gaze, blink and others), its expressions, its mouth shapes and its animation clips.
- Pose it one param at a time; a value outside a param's range is moved to its nearest end, and you are told the value set. Reset returns every param to its default.
- Check a character for problems, and save it back. A character opened and saved unchanged is written back byte for byte. Saving never replaces another existing file.
- An agent's changes to the open character (opening, posing, resetting, saving, closing) wait for you to allow them, like every other change.
- Installing now needs Rust (through rustup), because the character module is built on your computer.

For developers:

- `native/favatar-core`, a Rust module built with maturin 1.15.0 and PyO3 0.29.3 on its own pinned toolchain (Rust 1.100.1), exporting `favatar_core`. It wraps catchlight-core and its humanoid, expressions and animations extensions at `=0.8.0`, registers them when it loads, and offers a `Character` with summary, tree, params, pose, pose_many, value, reset, tick, save, check, controls, expressions and clips, plus `capabilities()` and `is_character()`. Unsafe code is forbidden and clippy denies unwrap, expect and panic.
- `./formavatar install-native [--dev]` builds it (`setup/build_native`, adapted from FormVFX); `install` runs it after the engine's install; `doctor` reports it; `freeze` refuses to run without it and collects it; `clean` removes its build output.
- The engine's `backend/app/character/` keeps one open character and imports the module lazily, so the engine starts without it; `--selfcheck` reports the module and file format and fails when it is missing.
- Fifteen `character.*` commands, so fifteen `cmd_character_*` MCP tools. Commands can now be `own_state`: they keep their own state and leave the document and its undo alone.
- Each change publishes a `character` event with the new state.
- CI installs Rust, builds the module for the engine's checks, and adds a `native` job running `cargo fmt --check` and `cargo clippy -D warnings`.
- `NOTICE.md` credits catchlight and every crate the module pulls in (all permissive), the three CC0 characters and maturin; catchlight's third-party notices and MIT licence are carried in `LICENSES/` and bundled with the desktop app. `spec/PROVENANCE.md` adds the borrowed parts B1 to B8.
- The skill packs reach 0.2.0: the harness pack gains a native-module sub-skill, the driving pack a characters sub-skill, and both pass the skill validator.

## 0.1.0

The first version: FormAvatar's foundation, made from the Form family's app template. It has no character work yet; that arrives from 0.2.0.

For the person using it:

- A desktop window that keeps a list of notes, the template's example document: add a note, remove one, clear the list. The engine on your computer holds the notes; the window shows them.
- An agent dock in the window, and an MCP server, so an agent program can read and change the same list.
- Nothing is sent over the network.

For developers:

- Made with the Form App Contract kit's maker from the kit's app template (kit of FormAnything 0.10.0): id `formavatar`, identifier `ai.nodemode.formavatar`, kind `avatar`, Apache-2.0, ports 6320, 6321 and 8320.
- `CLAUDE.md` records the owner's ruling that catchlight's permissive code may be used with its notices, and fixes the commit identity; `spec/PROVENANCE.md` lists the sources the character work will stand on.
- `./formavatar` boots the engine on 127.0.0.1:8320 and the window on http://localhost:6320; `install`, `install-desktop`, `desktop dev`, `desktop build`, `doctor`, `mcp`, `cli`, `agents`, `build`, `serve`, `freeze`, `clean` and `version` work on macOS, Linux and Windows (`formavatar.bat`).
- One command catalogue in the engine feeds the MCP tools, the command line and the driving skill pack's reference; `./formavatar agents sync` writes `agents/manifest.json` and the mirrors, and `agents check` fails on drift.
- `ci.yml` type-checks and builds the window, compiles, self-checks and probes the engine, checks the scripts and runs `agents check`.
- `apps/formavatar.json` and `apps/products-row.json` propose the registry entry and the portal row.
