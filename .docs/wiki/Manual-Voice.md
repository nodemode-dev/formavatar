# Manual: Voice and lip sync

Give the character a voice in the **Voice** workspace (Alt+4). [[Voice]] is the developer page.

## Install the local voice once

The local voice is Kokoro-82M, run on your computer with no server and no account, with 54 voices, each reading in its own language (American English, British English, Spanish, French, Hindi, Italian, Japanese, Brazilian Portuguese, Mandarin and others). Press **Install the local voice** in the Voice panel, or use Preferences, Voice. It downloads two model files once (about 350 MB) and keeps them only if they match their published checksum. After that, Speak needs no network.

Instead of the local voice you can use **A voice server on this computer** that speaks the OpenAI speech API (FormMorpheus's voice, for one): Preferences, Voice, Speak with.

## Speak a line

1. Open a character and pick a clip in the timeline.
2. In the Voice panel, choose a voice, type the line and press **Speak** (S, or Character > Say a Line). The result is a **take**.
3. Drag the take onto the clip. It shows its waveform under the ruler; move and trim it there.

**Import a take...** (Mod+Shift+I) brings in a WAV. The mouth can also follow the microphone live.

## Lip sync and Bake

The Stage lip-syncs a placed take as it plays. **Bake** writes the same reading into the clip as viseme keys (or mouth-open keys for a character without visemes), so what you hear is what gets keyed. Character > **Add Standard Visemes** gives a character a standard mouth chart when it has none. Preferences, Voice, Read the voice with, chooses how a voice becomes mouth shapes: Fitted (the default) or Formants (by rule).

## On Android

The local voice is not in the Android app (its phonemizer is a separate GPL program). Speak uses a voice server instead, for example one running in Termux, and takes import as WAV.

## Related

[[User-Manual]] · [[Manual-Posing-and-Animation]] · [[Voice]]
