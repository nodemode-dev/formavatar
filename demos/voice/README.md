# FormAvatar demo 3: voice and lip sync

A working, offline demo of a character speaking in a browser tab. Nothing is uploaded and nothing is fetched; the microphone, if you use it, is read in the page and goes nowhere. The character is drawn and lip-synced by the real catchlight runtime, the player FormAvatar's Stage uses. Demo 1 is at `../../demo/index.html`; the link row in the top bar moves between the demos.

## Open it

- Double-click `demos/voice/index.html` (it runs from `file://`), or serve the repo with any static server and open `demos/voice/`.
- The page reads the runtime and the character from `../../demo/assets/media/`, so keep the `demo` folder beside `demos`.

## What works

- **Sing the vowels.** A formant synthesizer in the page sings a, e, i, o and u on a loop. It needs no microphone and no file, so it is the quickest way to watch the mouth follow a voice.
- **Your microphone.** Talk and the mouth follows. The browser asks first.
- **An audio file.** Open any audio file the browser plays (WAV, MP3, OGG, M4A); the sound is delayed to meet the mouth.
- **Read the voice with** Fitted (catchlight's default, a small network fitted to synthesized speech) or Formants (vowels by rule), the same two readers FormAvatar bakes a line with.
- **Mouth shapes now.** The voice level and each mouth shape the reader lights, live.
- **Feeling.** Ease an expression in while the character talks.

## What it does not do

No text to speech: FormAvatar speaks a typed line with Kokoro on your computer or a voice server, which a page cannot run. No baking into a clip and no export. See `../../demo/HASHOUT_LOG.md`.

## Rebuild it

```sh
node demo/build.mjs        # from the repo root; builds all three pages
```
