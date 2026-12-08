---
name: timeline
description: "Changing FormAvatar's timeline, clips and takes: the native clip methods, the engine's clip service, the window's timeline modules, how playback and scrubbing stay in step, recording, and the checks that prove it."
---

# The timeline

Read the 0.7.0 entries of `native/favatar-core/HASHOUT_LOG.md`, `backend/HASHOUT_LOG.md` and `frontend/HASHOUT_LOG.md` first.

## Where things are

| Layer | Files |
| --- | --- |
| Native: clips as JSON, checked, sampled | `native/favatar-core/src/clips.rs`; methods `clip`, `set_clip`, `replace_clip`, `remove_clip`, `sample_clip` in `src/character.rs` |
| Engine: every clip edit, keying the pose, reducing a take | `backend/app/clip/service.py`, `backend/app/cmd/commands/clip.py` |
| Window: mount and hook | `frontend/src/ui/timeline.ts` (`onTimeline`) |
| Window: track, transport, keys, layout, clock | `ui/tl-track.ts`, `ui/tl-transport.ts`, `ui/tl-keys.ts`, `ui/tl-layout.ts`, `ui/tl-clock.ts` |
| Window: clips store, take recorder | `io/clips.ts`, `ui/take.ts` |
| Look | `styles/timeline.css` (the family's recipes; tokens only) |

## Rules

- One edit, one undo step: the engine changes a whole clip and writes it with one `set_clip` (`replace_clip` for a rename). Never write a clip twice for one command.
- Scrubbing and playback must agree, so both come from the engine's sampler (catchlight's own `Lane::value_at`). Scrubbing is `clip.sample`; playback is `clip.table`, every frame of the clip read once (at most 60 rows a second and 20,000 rows, `step` frames apart), which the window plays by its own clock in `tl-transport.ts` and blends between rows. The player's `play()` is not used for clips: it has no seek and always starts at frame 0, which is why pause then play once restarted the clip (fixed in 0.14.0). Play starts at the playhead, at the loop range's start when the playhead is at the end; a loop wrap restarts the voice through `setPlaying(false)` then `setPlaying(true)`. Never write a second sampler in TypeScript: the table is the engine's numbers, only blended.
- The playhead moves by `transform` only, once a frame; lanes and keys are keyed and patched with `patchList`.
- A clip change redraws the Stage (`clip_set` is in the Stage's reload set); the transport plays again after the redraw when it was playing.
- A take is reduced in the engine (fewer than one key in three frames) and replaces the lane only within its span.
- The head is one row and must fit: it is a size container, and its `@container` steps (1060, 860, 720 px) drop words, then the zoom, then fold the clip buttons into the Clip menu. A new head control needs its own step or a place in that menu; measure `scrollWidth` against `clientWidth` at a 1024 px window in WebKit.

## Prove it

- Engine: `clip.new`, six `clip.set_key` on control lanes, `clip.sample` at a time, `clip.record` with a dense take (check `take.keys * 3 < take.frames`), `clip.set_timing` with a new rate (keys keep their times), `character.undo` (one step back).
- Window: play a clip, pause it, read the readout, play again: the readout goes on from where it paused, never from 00:00:00. Compare the Stage's params with `clip.sample` at the paused time; they must agree. Speed (the `1x` button, Shift+[ and Shift+]) and the loop grips on the ruler use the same clock.
