# Manual: Projects, character files and export

## Projects and character files

| File | What it holds | Commands |
| --- | --- | --- |
| `.fav` project | The character, its source (for Rig Again), locked parts and its voice takes | File > Open Project (Mod+O), Save Project (Mod+S) |
| `.clm` character | The catchlight character itself: parts, meshes, controls, expressions, visemes and clips | File > Open Character (Mod+Shift+O), Save Character (Mod+Alt+S) |

Close Character (Mod+Shift+W) closes the tab. A save is written beside the file first and moved into place, so a failed save never leaves half a project, and an existing file is replaced only when this tab opened it or saved it as a project itself. A `.fav` or a Toonity `.ftoon` opened from the file manager opens in the desktop app, and one dropped on its window opens too. In a browser, Open and Save use FormAvatar's own file browser over this computer's folders; in the desktop app they use the system's dialogs. [[Project-Format]] has the format.

## Export

File > **Export...** (Mod+E) sends a clip out. **Export Again** (Mod+Shift+E) repeats the last export with the same destination and settings, without the dialog.

1. Choose the **Clip** and the **Range**: Whole clip or Loop range.
2. Choose the **Size** (Landscape, Portrait or Square) and the **Background**: Transparent or On a background colour.
3. Choose where it goes:

| Destination | What arrives |
| --- | --- |
| Send to FormVFX | An alpha PNG sequence with the voice, into the open composition, after you allow it in FormVFX |
| FormCut | A ProRes 4444 movie with alpha and sound, into FormCut's media library, after you allow it in FormCut |
| MP4, WebM, MOV | Video; WebM and MOV keep the alpha |
| GIF | An animated GIF |
| PNG frames | Numbered stills with alpha, and voice.wav |
| Still | The pose as it is now, with alpha |
| `.clm` | A copy of the character file |
| Web page | A page that plays the character with catchlight's player |

4. Press **Export** (or Ctrl or Cmd and Enter). Progress shows in the window and the export can be cancelled. The voice placed on the clip is mixed in.

Video needs FFmpeg on your computer; FormAvatar never downloads one on the desktop. A format that cannot be written here is marked **Not available here**. Frames are drawn by your computer's GPU (No GPU answered means none was found). Exports go to the **Exports folder** set in Preferences, Export.

## On Android

When an export finishes, Android's save sheet (ACTION_CREATE_DOCUMENT) opens so you choose where it goes and its name. Save Project and Save Character on Android keep the file inside the app (a known gap); Export, `.clm` is the way to save the character to the device. See [[Manual-Android]].

## Related

[[User-Manual]] · [[Manual-Settings]] · [[Export]] · [[Project-Format]]
