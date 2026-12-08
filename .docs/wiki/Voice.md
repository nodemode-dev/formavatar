# Voice

## Speaking

Type a line in the Voice workspace and Speak (S) makes it a take. The local voice is Kokoro-82M, run on this computer as FormCut runs it, with 54 voices each reading in its own language. It is installed once, on the person's choice, from Preferences, Voice, from the Voice panel, or with `./formavatar install-voice`: Kokoro's two model files (about 350 MB, Apache-2.0) come from the kokoro-onnx releases on GitHub and are kept only if they match their pinned SHA-256, and kokoro-onnx (MIT) goes into a voice runtime in the data folder. When the computer has no Python from 3.10 to 3.13, FormAvatar fetches CPython 3.12 from python-build-standalone, pinned by SHA-256 per platform. After that, Speak needs no network.

A voice server on 127.0.0.1 that speaks the OpenAI speech API (FormMorpheus's, for one) can be used instead. A WAV can be imported as a take, and the mouth can follow the microphone.

kokoro-onnx and the eSpeak NG (GPL-3.0) it loads stay in that separate runtime: they are never bundled, and the frozen engine excludes them.

## Takes and lip sync

Takes are WAV files kept in the data folder and in the project. A take placed on the timeline shows its waveform under the ruler and moves and trims there. The Stage lip syncs a take live as it plays, with catchlight's reader; Bake writes the same reading as viseme keys, or mouth-open keys for a character without visemes, so what you hear is what gets keyed. Add Standard Visemes gives a character catchlight's mouth chart when it has none.

## Commands

`voice.*` and `take.*` in `./formavatar cli list`.
