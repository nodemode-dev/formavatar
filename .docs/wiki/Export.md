# Export

Export (Mod+E) sends a clip out; Export Again (Mod+Shift+E) repeats the last export with its destination and settings, without the dialog.

| Destination | What arrives |
| --- | --- |
| FormVFX | an alpha PNG sequence with the voice, into the open composition, after the person allows it in FormVFX |
| FormCut | a ProRes 4444 movie with alpha and sound, into its media library, after the person allows it in FormCut |
| MP4, WebM, MOV | video; WebM and MOV keep alpha |
| GIF | an animated GIF |
| PNG frames | one PNG per frame, with alpha |
| Still | the current pose as one image |
| `.clm` | a copy of the character file |
| Web page | a page that plays the character with catchlight's player |

Frames are drawn headless by catchlight's wgpu renderer in the native module (Metal, Vulkan or DX12; Mesa's lavapipe on Linux without a GPU), framed once for the whole clip. Video is encoded by the FFmpeg already on the computer, which is never bundled, and the takes placed on the clip are mixed in. One export runs at a time; its progress shows in the window and it can be cancelled. The family hand-offs reach FormVFX and FormCut only on 127.0.0.1, through their own import doors.

## Commands

`export.*` in `./formavatar cli list`: `export.formats` says what this computer can write and why a format is off.
