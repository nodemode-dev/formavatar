# demo · HASHOUT_LOG

Living context for the three offline demos (`demo/`, `demos/animate`, `demos/voice`). Code carries almost no comments; the reasoning lives here.

## Shape

- Each page's `index.html` is hand-written and committed. A critical style block hides `#app` and draws a starting line until the character is open (`html[data-demo=building]`), so the page never shows half-built panels; `startShell` reveals it once the player is up or has failed with a sentence in the status bar.
- `src/kit/` is shared by all three pages: `packs.ts` (data packs to bytes, the runtime, the player), `shell.ts` (top bar, Stage, side and bottom panels, status bar, open and drop) and `demo.css`. The demos under `demos/` import it by relative path; Vite's `server.fs.allow` is the repo root.
- `vite.shared.mjs` gives every page the same library build: one IIFE `assets/demo.js`, one `assets/demo.css`, fonts and the mark inlined under `assetsInlineLimit`, `server.host: false` and a pinned port. Module scripts and separate font files are blocked or flaky on `file://`, which is why nothing is emitted as a module or a separate file.
- `@formavatar/player` resolves through aliases to `native/player-wasm/npm`, so the demos use the exact player the window does and install nothing. Until 0.17.0 they used `@catchlight/player` 0.8.0 from `frontend/node_modules`; FormAvatar's player is catchlight's 0.11.0 with Toonity added, and the demos call none of the additions. `scripts/demo_packs.py` packs its `player_bg.wasm` as `runtime.js`, and the transform that drops the glue's own wasm address looks for `player_bg.wasm`.

## Packs

- A page opened from `file://` cannot fetch a sibling file, so the WASM runtime and the character travel as `assets/media/<name>.js`, each a script that puts `{bytes, sha256, data}` on `window.FORMAVATAR_PACKS`. `packs.ts` turns the base64 into bytes with `fetch` of a `data:` URL (allowed on `file://`, and faster than `atob` for 10 MB), checks the length, and hands the runtime to `init({ module_or_path: bytes })`.
- The wasm-bindgen glue builds `new URL('catchlight_bg.wasm', import.meta.url)` as its default; a small transform in `vite.shared.mjs` turns that into `undefined` so Vite does not copy a 5 MB `.wasm` next to every page. The default is never reached because the bytes are always passed.
- `scripts/demo_packs.py` writes both packs from `frontend/node_modules` and `backend/app/data/characters`; run it after a player upgrade.
- The demos under `demos/` load the packs from `../../demo/assets/media/`, so the three pages share one copy (about 17 MB).

## Perform (demo/src/main.ts)

- Pose rows are the window's `ui-pose-row` markup with a -1 to 1 range for every control the player lists; a value at rest is cleared (`setControl(name, undefined)`) so the idle clip and look-at keep driving it, as on the Stage.
- Faces: `express(name, {fade: 0.35})` and picking it again eases back to none; one mouth shape at a time through `setVisemeWeight`.
- Clips: `play(name)` from the start, `stop()`. The page starts `idle` when the character has it.

## Animate (demos/animate/src/main.ts)

- A clip made in the page, not one of the character's: eleven control lanes, 4 s at 30 fps, sampled every animation frame and pushed with `setControl`. It opens on Greeting, keyed in code.
- Each key carries its own ease for the span to the next key on its lane (Linear, Ease in, Ease out, Ease in and out, Overshoot, Hold), the same shapes as `clip.ease_keys` in the engine (`backend/app/clip/service.py`), which bakes them into the character's clip as a key a frame because catchlight's lanes interpolate per lane. Here the page evaluates the ease directly.
- Key the pose writes every lane that has keys or is off rest at the rounded playhead frame. The pose map follows what is shown, so a seek followed by Key the pose keys what is on the Stage.
- Dots are reconciled by frame in place; a drag moves the selected dot only, and refuses to land on another key of its lane.

## Voice (demos/voice/src/main.ts)

- `startLipSync(player, source, {reader})` drives the mouth from three sources: a formant synthesizer in the page (a sawtooth at about 140 Hz through three band-pass filters set to the F1, F2 and F3 of a, e, i, o and u, enveloped per syllable and rescheduled when a pass ends), the microphone, or an audio file through an `audio` element with `delaySound` so sound and mouth line up.
- The synthesizer's node is heard in its own `AudioContext`, which the page connects to the speakers and closes on Stop; the player taps it without touching its other connections.
- Meters read `lip.voice` (or `player.voice()`) each animation frame and move by `transform: scaleX`, so nothing lays out.
- Switching the reader restarts the source that is on, since the reader is fixed when lip sync starts.
