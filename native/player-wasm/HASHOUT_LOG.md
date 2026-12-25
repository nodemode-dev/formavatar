# HASHOUT_LOG · web player (native/player-wasm/)

Why FormAvatar's web player is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## Rebuilt for the spring steps · 0.28.2 (npm/dist/wasm/player_bg.wasm)

The Stage and exported web pages solve a puppet with the solver compiled into this module, not with the engine's, so a change in `../toonity-core` reaches them only when the player is built again. Only the WebAssembly changed; its exports and imports, and the JavaScript beside it, are the same.

## The Stage camera view · 0.26.0 (src/stage.rs, npm/src/player.ts, npm/src/wasm.ts, npm/dist/)

The Stage starts with the camera off and keeps the setting across `setDoc`, since a new document arrives after every edit and turning the camera back on each time would jump the view. `Worlds` has private caches, so `filming` builds one and sets the flag rather than using struct update syntax. `hasCamera` lets a page offer the view only when there is a camera to look through.

## Bones say whether their set is live · 0.21.0 (src/stage.rs, npm/src/player.ts, npm/dist/)

`bones()` returns five numbers a bone, the fifth 1 or 0 for whether its Vitruvian Bones set is live, so the window can hide bones of other sets without asking the engine every frame. A flat array stays, rather than objects, to keep the call cheap across the WebAssembly boundary.

## Pivots on screen, for the Stage's handles · 0.18.0 (src/stage.rs, npm/src/player.ts, npm/src/wasm.ts, npm/dist/)

The Stage draws each node's pivot where it is now, which depends on every parent's motion. The stage already holds the world maps from the last `showFrame`, so `pivots()` maps each node's pivot through its own (a turn about a pivot leaves it fixed, a move carries it), giving world points in rig order with no second solve; `Player.toonityPivots` pairs them up. The handles are drawn by the window, never by the renderer.

## The Player keeps a document and shows it at any frame · 0.18.0 (npm/src/player.ts, npm/src/wasm.ts, npm/dist/)

`Player` gains `toonitySetDoc`, `toonityShow(frame, pose)` and `toonityLength`, over the stage's `setDoc`, `showFrame` and `docLength`, each marked in `wasm.ts` as FormAvatar's. `toonityShow` asks for a redraw as every pose call does. The built `dist/` is rebuilt with `./formavatar build-player` in the same change, so the committed player always matches its source; the module grew to 3.7 MB with the hierarchy and timeline.

## The stage plays a Toonity document frame by frame · 0.18.0 (src/stage.rs)

Scrubbing and playback happen in the page at the display's rate, so the page cannot ask the engine for each frame. `setDoc` parses the document once (the rig and timeline the engine publishes) and resets the world cache; `showFrame(frame, pose)` solves it at a frame, with an optional agent pose over it, and lays the result on the puppet, keeping `Worlds` between frames so a frame that moves one hand recomputes only that hand. `docLength` gives the length and the frame rate for the page's transport. `apply` and `showFrame` share one `lay`, which clears exactly the nodes posed last.

## @formavatar/player: catchlight's TypeScript, three files changed, Toonity on the Player · 0.17.0 (npm/)

The JavaScript half is catchlight's `packages/player/src` at 0.11.0, copied in one commit unchanged and changed in the next, so the diff shows exactly what FormAvatar altered. Tests and fakes are left out. `wasm.ts` declares an optional `ToonityStage` on the module and its `WasmToonityStage` handle; `player.ts` builds the puppet through `ToonityStage` when the module has one (and through `Player` otherwise, so catchlight's own module still works), keeps the stage beside the player, frees it on `dispose`, and adds `toonity`, `toonityApply`, `toonityClear`, `toonityPosed` and `toonityExtension`, each of which asks for a redraw with `invalidate` as every other pose call does; `index.ts` exports the new type. Each changed file says at its top that FormAvatar modified it, as Apache-2.0 section 4(b) asks, and catchlight's licence texts and third-party notices sit beside them unchanged. The compiler settings are catchlight's base ones, with no test runner types.

The package is private and versioned with FormAvatar. The module is emitted as `dist/wasm/player.js` and `player_bg.wasm`, not catchlight's names, so nothing that looks for `@catchlight/player` finds ours by accident.

## Our own web player: catchlight's, with a ToonityStage beside it · 0.17.0 (Cargo.toml, src/lib.rs, src/stage.rs, rust-toolchain.toml)

`@catchlight/player` hides the puppet's scratch hooks in every version up to 0.11.0, so the Stage and an exported web page could never show a Toonity pose through it. Its Rust half, `catchlight-player-wasm`, is not on crates.io (`publish = false`), so this crate takes it, and `catchlight-player`, from git at the 0.11.0 commit, `d6aab4a4d6c6b1488ed8b59954f2b5dd59b3efd2`, until nodemode-dev's mirror exists (owner, 10 December 2026). Because those crates reach `catchlight-core` by git while `favatar-catchlight` names it on crates.io, `[patch.crates-io]` points `catchlight-core` at the same commit, so the lock holds one `catchlight-core` and a `Puppet` from the player is the `Puppet` the adapter writes to. The 0.11.0 tag and the crates.io 0.11.0 release are the same source.

No catchlight file is changed. The player's public pieces make this possible from outside: `Scene` (implemented by `Playback`), `Drawn::new`, `SharedScene` (`Rc<RefCell<Drawn<dyn Scene>>>`) and `Player::of`. `ToonityStage::new` builds the `Drawn<Playback>` itself and keeps the typed `Rc`; `player()` coerces a clone to `SharedScene` and hands JavaScript an ordinary `Player` over the same puppet, so every existing call (viewports, hit testing, lip sync, clips) works unchanged, and `apply` reaches the puppet through `Playback::puppet_mut`, which catchlight made public for scratch edits. `apply` solves with `toonity-core` and writes with `favatar-catchlight`, the same two crates the engine links, so a pose looks the same on the Stage, in a PNG and in a page. It clears exactly the nodes it posed last time before laying the new pose, and gives back the nodes the character lacks. The model is cloned for the adapter's read while the puppet is borrowed mutably; a catchlight model shares its meshes and textures behind `Arc`, so the clone is shallow.

All of `catchlight-player-wasm`'s exports are re-exported, so the one module serves both catchlight's classes and ours. The toolchain is 1.100.1 with the `wasm32-unknown-unknown` target, and `wasm-release` is catchlight's own profile (size first, with the model reader, CBOR and PNG inflater kept fast). Every crate in the wasm tree is permissive (111, read from `cargo metadata --filter-platform wasm32-unknown-unknown`): MIT, Apache-2.0, Zlib, BSD, Unlicense OR MIT, CC0 alternatives, none GPL or MPL.
