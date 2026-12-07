---
name: voice-and-lipsync
description: "Changing FormAvatar's voice and lip sync: takes in the data folder and the project, the Speak client, Bake over the native listen, the window's Voice tab, voice rows, live lip sync, the graph editor and the mouth chart, the licence line around Kokoro, and the checks."
---

# Voice and lip sync

Read the 0.8.0 and 0.12.0 entries of the three HASHOUT logs first.

## Where things are

| Layer | Files |
| --- | --- |
| Native: listen to a take, standard visemes, lane curves | `native/favatar-core/src/voice.rs`, `sample_lane` in `src/clips.rs` |
| Engine: the local voice, its pins, runtime and install | `backend/app/voice/local.py`; `setup/setup_local_voice` and its twin; the exclusions in `setup/freeze_backend` |
| Engine: takes, Speak, Bake, commands | `backend/app/voice/takes.py`, `speak.py`, `bake.py`; `backend/app/cmd/commands/take.py`; voice preferences in `backend/app/prefs/service.py`; takes packed by `backend/app/project/service.py`; audio at `GET /api/takes/[id]` |
| Window | `ui/voice-panel.ts`, `ui/tl-audio.ts`, `ui/tl-graph.ts`, `ui/mouth-chart.ts`, `ui/bake.ts`, `io/takes.ts` |

## Rules

- Lip sync is catchlight's, both ways: the Stage's live preview is the player's `startLipSync`; Bake is the same reader in the native module. Never write a second analyser. The reader (`fitted`, catchlight's default, or `formants`) is the `lip_sync` preference; both paths read it (`listen(..., reader)` in the native module, the player's `reader` option on the Stage).
- Speak holds the open character before its request and refuses the line if another tab became the open one meanwhile.
- Nothing leaves the computer while speaking. The local voice speaks on this computer; the server engine talks only to a loopback server, without a proxy. Do not add a cloud voice without the owner's word and a change to the network sentence in preferences and the README.
- The local voice is FormCut's (B18). Its one download is Kokoro's two files, pinned by SHA-256 in `FILES`, started only by the person (Install in the window, or `install`/`install-voice` at the terminal, `--lite` skipping it). `voice.install_local` stays `window_only`. A new pin needs the file fetched and hashed here, never copied from a page.
- eSpeak NG (GPL-3.0, through phonemizer and espeakng-loader) never enters the engine's venv or the frozen app: kokoro-onnx lives in `voice-runtime/` in the data folder and speaks through `WORKER`. Keep the three `--exclude-module` lines in both freeze twins. The in-process path is for a source checkout only (`_in_engine` is false when frozen).
- `local.status()` and the self-check never fail for a missing voice; the app works without one.
- WAV only, read with the standard library; FormMorpheus saves WAV. A new format needs a permissively licensed decoder and a NOTICE row.
- Bake writes in one `set_clip`; take edits live in the project manifest and mark the character unsaved.

## Prove it

- `./formavatar install-voice`, then `voice.local` reports `ready: true` and `voice.speak` with the local engine returns a take of about the line's length; `--selfcheck` and `doctor` show the state.
- A fake OpenAI-compatible server on 127.0.0.1:8880 answering `/v1/audio/speech` with a WAV is enough to exercise Speak end to end.
- Bake a take of 0.3 s voiced and 0.3 s silent bursts in mouth mode at 60 fps: mouth_open is higher while voiced, and the best alignment of the curve with the bursts is within one frame.
- `project.save` then `project.open` keeps the takes (`takes/[id].wav` in the zip).
