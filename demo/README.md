# FormAvatar browser demo

A working, offline demo of FormAvatar in a browser tab. Nothing is uploaded and nothing is fetched: every script, style, font, the character runtime and the sample character are in this folder.

## Open it

- Double-click `demo/index.html` (it runs from `file://`), or
- serve the repo with any static server, for example `python3 -m http.server 8000`, and open `/demo/`.

The link row in the top bar moves between the three demos: **Perform** (this page), **Animate** (`demos/animate`) and **Voice** (`demos/voice`).

## What it shows

The character is drawn by the real catchlight runtime, 0.11.0, inside `@formavatar/player`, the same WebGPU or WebGL2 player that draws FormAvatar's Stage. The interface uses FormAvatar's own tokens, controls, pose rows and inline icons from `frontend/src`.

It opens on **han-chuan**, a catchlight sample character (CC0, see `CREDITS.md`), playing its `idle` clip.

1. **Pose.** A slider for every standard control the character maps (head, body, eyes, brows, mouth and the rest), with Reset the pose.
2. **Faces.** The character's expressions ease in over one another; its mouth shapes light one at a time.
3. **Clips.** Play any clip the character carries, or stop.
4. **Stage.** Whole or Head framing, eyes that follow the pointer, blinking, and the hair and cloth that sway, each switchable.
5. **Your character.** Open your character, or drop a `.clm` anywhere on the page, and every panel fills from it.

## What it does not do

It has no engine: no rigging from layers, no mesh editing, no saving, no export, no agents. Those need FormAvatar's Rust core behind its Python engine, which cannot run in a page. The demos show what a finished character does; the app is where one is made.

## Rebuild it

The built pages are committed (`index.html` and `assets/` here and in each of `demos/*`). The build uses the interface's own Vite and TypeScript from `frontend/`; nothing is installed here.

```sh
cd frontend && npm ci && cd ..
python3 scripts/demo_packs.py          # writes demo/assets/media/runtime.js and han-chuan.js
node demo/build.mjs                    # builds demo, demos/animate and demos/voice
frontend/node_modules/.bin/tsc -p demo/tsconfig.json
```

`demo/vite.shared.mjs` builds one classic script (IIFE) and one stylesheet per page with the fonts and the mark inlined, so `file://` works. The runtime's WASM and the character travel as base64 data packs in `assets/media/*.js`, loaded with script elements, because a page opened from `file://` cannot fetch. Each page sets `server.host: false` on its own port (5320, 5321, 5322) for `vite --config <page>/vite.config.mjs`.
