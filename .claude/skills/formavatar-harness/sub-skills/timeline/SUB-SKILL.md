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
- Scrubbing and playback must agree. Playback is the player's (`play`, `playing`); scrubbing is the engine's `clip.sample`, which reads each lane with catchlight's own `Lane::value_at`. Never sample in TypeScript: a second sampler drifts.
- The playhead moves by `transform` only, once a frame; lanes and keys are keyed and patched with `patchList`.
- A clip change redraws the Stage (`clip_set` is in the Stage's reload set); the transport plays again after the redraw when it was playing.
- A take is reduced in the engine (fewer than one key in three frames) and replaces the lane only within its span.
- The head is one row and must fit: it is a size container, and its `@container` steps (1060, 860, 720 px) drop words, then the zoom, then fold the clip buttons into the Clip menu. A new head control needs its own step or a place in that menu; measure `scrollWidth` against `clientWidth` at a 1024 px window in WebKit.

## Prove it

- Engine: `clip.new`, six `clip.set_key` on control lanes, `clip.sample` at a time, `clip.record` with a dense take (check `take.keys * 3 < take.frames`), `clip.set_timing` with a new rate (keys keep their times), `character.undo` (one step back).
- Window: play a clip and read the player's param values and the engine's `clip.sample` at the same time; they must agree. In a software renderer the player's time runs slow (it caps the step per frame); judge the rate on a real GPU.
