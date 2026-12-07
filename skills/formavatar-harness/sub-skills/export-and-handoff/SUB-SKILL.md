---
name: export-and-handoff
description: "Changing FormAvatar's export: the native headless renderer, the engine's export jobs, FFmpeg and the mixed voice, the web page with catchlight's player, the FormVFX and FormCut hand-offs, the Export dialog, its progress, the mesh overlay, and how to prove a change."
---

# Export and the family hand-offs

Read the 0.9.0 entries of the native, engine, window and setup HASHOUT logs first.

## Where things are

| Layer | Files |
| --- | --- |
| Native: `Render` (headless frames), `gpu()`, `mesh(node)` | `native/favatar-core/src/render.rs`, `src/mesh.rs` |
| Engine: jobs, FFmpeg, formats, voice mix, files, hand-offs, commands | `backend/app/export/` (`jobs.py`, `ffmpeg.py`, `render.py`, `audio.py`, `files.py`, `handoff.py`), `backend/app/cmd/commands/export.py`, `character.renderer` in `backend/app/character/service.py`, the page template `backend/app/data/embed/index.html` |
| Window | `ui/export-dialog.ts`, `ui/export-progress.ts`, the overlay and still button in `ui/stage.ts`, `styles/export.css`; the player copied into `dist/embed-player` by `vite.config.ts` |

## Rules

- One renderer: frames come from catchlight-wgpu through `Render`, never from the window's canvas. The framing is fixed per export from the clip's bounds.
- The Form apps come first: in the dialog FormVFX is preselected and the family cards sit above the files; texts describe the family path first.
- Hand-offs use only each app's published door (FormVFX's `/api/rpc` `file.import` behind its consent; FormCut's agent-access pass and `media.import`), on loopback, no proxy, no redirects. Never write another app's project file, and never skip its person's consent.
- FFmpeg is found, never bundled or downloaded; video formats refuse in a sentence when it or an encoder is missing. Frames, stills, `.clm` and web pages work without it.
- Exports write into `.part` names and move into place whole; an existing path is never replaced.
- One export at a time; progress events at most four a second; the status chip has its own grid column so the bar never moves.
- Several characters may be open in tabs: an export takes `character.held()` when its command runs and its job makes the renderer from that, so switching tabs mid-export never changes what is drawn.

## Prove it

- `favatar_core.gpu()` names an adapter (on Linux without a GPU, install `mesa-vulkan-drivers`); `Render(character, clip, 128, 192).next_png()` starts with the PNG signature.
- Export each format of a 60-frame range at a small size; `ffprobe` shows h264, vp9 with `alpha_mode` 1, and prores `yuva444p` for MP4, WebM and MOV.
- Speak a line placed at 0.5 s and export MP4: `silencedetect` reports silence ending at 0.5 s.
- A stand-in server on 127.0.0.1:8250 answering `/api/health` with `{"status": "ok"}` and `/api/rpc` stands for FormVFX; one with a `FORMCUT_DATA_DIR` `engine.json` stands for FormCut. Check the request bodies and headers they receive.
- Cancel a running export: no `.part` file is left.
