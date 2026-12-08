# FormAvatar demo 2: animate with per-key ease

A working, offline demo of keying a character in a browser tab. Nothing is uploaded and nothing is fetched. The character is drawn by the real catchlight runtime, the player FormAvatar's Stage uses; the interface is FormAvatar's own tokens, controls and icons. Demo 1 is at `../../demo/index.html`; the link row in the top bar moves between the demos.

## Open it

- Double-click `demos/animate/index.html` (it runs from `file://`), or serve the repo with any static server and open `demos/animate/`.
- The page reads the runtime and the character from `../../demo/assets/media/`, so keep the `demo` folder beside `demos`.

## What it opens on

**Greeting**, a 4 s clip keyed in this page on han-chuan: the head turns away with an overshoot, comes back across, nods three times, the smile rises and holds, the brows lift and hold. It loops.

## What works

- **Key the pose** (or K): pose with the sliders, move the playhead, key. Every lane with keys, or off rest, gets a key at the playhead.
- **Per-key ease.** Click a key (Shift-click for more) and pick its ease: Linear, Ease in, Ease out, Ease in and out, Overshoot or Hold. The ease shapes the move from that key to the next one on its lane, whatever the others do. The key's mark changes shape with it.
- **Retime.** Drag a key along its lane. Delete or Backspace removes the selected keys; Clear the clip empties it.
- **Transport.** Space plays and pauses, Home goes back to the start, click or drag the ruler and lanes to scrub, Loop on or off.
- **Your character.** Open your character, or drop a `.clm`, and the lanes it has are keyed on it.

## What it does not do

The clip lives in the page and is not saved into the character. In FormAvatar the same eases are `clip.ease_keys` (E and Shift+E on the Timeline), written into the character's clip as a key a frame so that any catchlight player plays them. No graph editor, no expression or mouth-shape lanes, no recording from the sliders. See `../../demo/HASHOUT_LOG.md`.

## Rebuild it

```sh
node demo/build.mjs        # from the repo root; builds all three pages
```
