---
name: stage-and-rig
description: "Changing FormAvatar's Stage (catchlight's player in the window), thumbnails, and rigging (FormVis document reader, native rig functions, the rig service): the rules that keep them working."
---

# Stage and rigging

## The Stage (`frontend/src/ui/stage.ts`)

- The player is `@catchlight/player`, pinned exactly; its WebAssembly runtime loads once through `io/runtime.ts`, by dynamic import, never at start.
- The engine owns the character. A pose is one `setParam`; anything that changes the drawing reloads it from `GET /api/character/clm`. Add a new change name to `RELOAD` when an edit alters what is drawn.
- Every new player gets a fresh canvas: build it behind the current one with `is-back` (`visibility: hidden`, so it keeps its size), apply the pose, frame it, then on the next frame show it, dispose the old player and remove the old canvas. Never reuse a canvas whose player was disposed: on WebGL2 the runtime panics. Never hide the building canvas with `display: none`: it has no size and the player frames nothing.
- The hit tester is made once per player and dropped with it.
- Framing (`fit()`) carries the zone and the zoom; call it rather than `player.frame` directly.
- Navigation is FormVis's and lives in `bindNavigation()`: the wheel pans; Ctrl, Cmd or Alt with the wheel (a trackpad pinch arrives as Ctrl with fractional steps) zooms at the pointer; WebKit's gesture events zoom too; two touch fingers zoom and pan; Ctrl or Cmd with Space dragged zooms. Every zoom goes through `zoomAt(next, x, y)`, which keeps the point under the pointer still and clamps to `ZOOM_MIN`..`ZOOM_MAX`; buttons and View commands use `zoomStep`, `fitView` and `panBy`. Never write the zoom or offset from an input handler directly, and never add a second wheel listener.
- Mesh drafts draw on `.ui-stage-draft`, a second SVG over the canvas, from `editDraft(draft)`; the Stage turns pointer work into `draft-move`, `draft-add` and `draft-picked` events and never runs `mesh.*` itself (the Mesh panel, `ui/mesh-panel.ts`, does). While a draft is open the character is drawn at rest, because the draft is in rest-pose world units; closing reloads the pose. The native side is `native/favatar-core/src/meshedit.rs` on catchlight-editor-core's `MeshDraft`; Apply is the only step that enters the character's undo.
- The desktop policy in `src-tauri/tauri.conf.json` keeps `'wasm-unsafe-eval'` in `script-src` and `blob:` in `img-src`; the Stage and thumbnails need both.

## Thumbnails (`frontend/src/io/thumbnails.ts`)

Drawn with `Player.snapshot`, one at a time (the runtime is shared), kept by the engine under `data/thumbnails/[key].png`. A project's key comes from its library entry (`thumb`), a demo's is `sample-[name]`.

## Rigging

- Order: FormVis first. `backend/app/rig/formvis.py` turns a `.fvd` into the rigger's part list in memory (no files written, no image library: PNG sizes come from their headers). Other ways in (`rig.psd`, `rig.folder`) come after it in every list, dialog and text.
- A problem the rigger would trip on is refused by layer name before any native work; add a check there rather than letting the native side fail.
- The native functions are `rig_layers` and `rig_psd` in `native/favatar-core/src/rig.rs`; they catch panics and release the GIL. catchlight-auto-rig's default features stay off (its `gpt` feature is a network client).
- A rigged character opens unsaved with its source in the manifest: `source.formvis`, or `psd` or `folder` beside a null `formvis`. `rig.again` and `rig.open_in_formvis` read it.
- Test art: catchlight's CC0 `han-chuan.psd` and `tang-yue.psd` rig in about three seconds; a FormVis document of the same layers can be written for testing in FormVis's documented format, but say when one was not made by FormVis itself.
