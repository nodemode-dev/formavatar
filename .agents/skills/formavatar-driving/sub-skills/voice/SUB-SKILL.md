---
name: voice
description: "Giving a FormAvatar character a voice through the cmd_take and cmd_voice tools: importing a take (FormMorpheus first), speaking a line with a voice server on this computer, placing and trimming takes on a clip, and baking lip sync into the clip."
---

# Voice and lip sync

A take is a WAV the character keeps (in its project). It plays with a clip when it is placed on one, and Bake turns its voice into mouth keys in that clip.

## Getting a take

- From FormMorpheus first: it saves takes as WAV. `cmd_take_import` with `{path, name?}`. Any other WAV works the same way.
- Spoken here: `cmd_voice_speak` with `{text, voice?, speed?, clip?, start?}` says the line and keeps it as a take, placed on `clip` at `start` when given. By default the local voice speaks (Kokoro-82M, 54 voices such as `af_heart`, run on this computer); `cmd_voice_local` (read) says whether it is installed. When it is not, Speak says so: tell the person to press Install in Preferences, Voice (or in the Voice panel), or run `./formavatar install-voice`. Its install is a download the person starts; `cmd_voice_install_local` is refused to agents for that reason, so do not try to get around it. `cmd_voice_voices` (read) lists the voices of whichever engine is chosen; for the local voice it also gives each voice's language (a voice reads in its own language unless `language` is passed to Speak). `cmd_voice_remove_local` is the person's too. `cmd_prefs_voice` with `{engine: "local"}` or `{engine: "server", server, model, voice}` switches to an OpenAI-compatible speech server on this computer (FormMorpheus's voice, or Kokoro-FastAPI) and refuses any address not on this computer; if a server is chosen and Speak says no server answered, tell the person to start one, do not look elsewhere. Speak refuses the line if another tab became the open character while the voice was being made; switch back and speak again. Bake reads takes with the lip-sync reader in preferences (`cmd_prefs_lip_sync`).

## Placing and baking

1. `cmd_take_place` with `{take, clip, start}` (seconds); `clip: ""` takes it off. `cmd_take_trim` with `{take, trim_in?, trim_out?}` leaves out the start or end.
2. `cmd_take_bake` with `{take, mode}`:
   - `visemes` writes ae, iy, uw and ss viseme lanes; the character needs those visemes (`cmd_character_expressions`). `cmd_character_add_standard_visemes` gives it the 21 standard ones.
   - `mouth` writes one mouth_open control lane, for a character without visemes that maps mouth_open.
   Keys inside the take are replaced; Undo takes the bake back as one step.
3. Check: `cmd_clip_curve` with `{clip, kind: "viseme", target: "ae"}` shows the lane rising with the voice; `cmd_clip_sample` reads a moment.

## Traps

- Take edits (import, place, trim, remove) are kept in the project and are not undo steps; save the project to keep them.
- A character rigged without a mouth has neither visemes that do anything nor mouth_open; Bake says so.
- Speak never reaches the internet; a remote voice service is not offered. The local voice's one download happens only when the person installs it.
- A take spoken by the local voice records `local:[voice]` as its source, for example `local:af_heart`.
