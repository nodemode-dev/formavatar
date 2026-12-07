---
name: exporting
description: "Getting a FormAvatar character out through the cmd_export tools: sending a clip to FormVFX or FormCut first, then video (MP4, WebM or MOV with alpha, GIF), PNG frames, a still of the pose, a .clm copy or a web page, following the job and reading a part's mesh."
---

# Exporting

The Form apps come first. To put a character into a composition or an edit, send it to the app; export a file only when the person wants a file.

## Send to a Form app

1. `cmd_export_family` (read) says whether FormVFX and FormCut are running now.
2. `cmd_export_send` with `{app, clip}` and the shared options below:
   - `formvfx`: an alpha PNG sequence and `voice.wav`, imported into FormVFX's open composition as one sequence at the clip's rate.
   - `formcut`: a ProRes 4444 movie with alpha and its sound, imported into FormCut's media library.
   The app asks its person to allow FormAvatar. When it is not running, or the person says no, the files still finish in the exports folder and the job's `app_message` says how to bring them in by hand.

## Files

- `cmd_export_video` with `{clip, format}`: `mp4` (H.264, on a background colour), `webm` (VP9 with alpha), `mov` (ProRes 4444 with alpha), `gif`. Needs an FFmpeg on this computer.
- `cmd_export_frames` with `{clip}`: a folder of numbered PNG frames with alpha, and `voice.wav` when takes are placed. Frames need no FFmpeg.
- `cmd_export_still` with `{}`: one PNG of the pose as it is now. Returns at once.
- `cmd_export_clm` with `{}`: a copy of the character as `.clm`; the open file and project do not change.
- `cmd_export_web` with `{clip?}`: a folder with the character, catchlight's player, its licences and `index.html`. Tell the person to serve it over http to view it.

Shared options: `first` and `last` (frames; the whole clip when left out), `width` and `height` or `preset` (`portrait` 1080 by 1920, `square`, `landscape`), `background` (`transparent` or `#rrggbb`; MP4 needs a colour), `voice` (false leaves out the takes placed on the clip), `path` (a full path; the exports folder when left out; an existing file is never replaced).

## Following a job

Video, frames and hand-offs return a job at once. `cmd_export_status` with `{job, wait: 120}` waits for it and returns `state` (running, done, failed, cancelled), `path`, `files`, `seconds`, `voice` and, for a hand-off, `sent` and `app_message`. `cmd_export_jobs` lists recent ones; `cmd_export_cancel` stops the running one and removes what it wrote; `cmd_export_show` opens a finished one in the file manager. Only one export runs at a time.

## Before exporting

- `cmd_export_formats` (read) says which formats are ready here, which GPU renders and which FFmpeg encodes, with a sentence for anything missing.
- `cmd_character_mesh` with `{node}` (read) gives a part's posed vertices and triangles, to check a rig's density.

## Traps

- No GPU adapter means no frames: doctor and `cmd_export_formats` say why (on Linux, Mesa's lavapipe is enough).
- The framing holds every visible part over the whole clip, so a wide swing makes the character smaller; narrow the range with `first` and `last` for a closer frame.
- A take must be placed on the clip (`cmd_take_place`) to be heard in an export.
