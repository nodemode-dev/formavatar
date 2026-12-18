# Manual: Preferences

File > **Preferences...** (Mod+,) opens Preferences with its sections in a rail on the left (the rail's button shows icons only or the section names). Changes apply at once and are kept for the next start.

| Section | What you set |
| --- | --- |
| Appearance | The Form family's 26 appearances (FORM-DARK by default, AMOLED Black, thirteen light ones), the Accent (FormAvatar pink by default, or Pink, Form orange, Amber, Green, Teal, Blue, Violet) and Accent strength; Interface size (presets or a Custom size, 50 to 200%); Panels (put the side column's order, folding and sizes back as they first were); on Linux, Use the desktop's titlebar; on a Linux AppImage, Add to the applications menu (AppImage) |
| Rendering | Draw the character with (WebGPU or WebGL2). Today the Stage chooses for itself (WebGPU where the computer has it, else WebGL2); your choice is kept for when the character runtime allows it |
| Navigation | The mouse wheel: Pans (Ctrl or Cmd with it zooms) or Zooms (Shift with it pans). On a trackpad two fingers always pan and a pinch always zooms |
| Keyboard | Change shortcuts: every command's keys, window and engine alike ([[Keyboard-Shortcuts]]) |
| Voice | Speak with: The local voice (Kokoro on this computer) or A voice server on this computer (its address, model and voice); Install, or Remove, the local voice; Read the voice with: Fitted (the default) or Formants (by rule) |
| Export | Renders on (the GPU found), Encodes video with (the FFmpeg found, or No FFmpeg found), the Exports folder |
| Agents | Outside agents...: whether agents outside this window (Claude Code, Codex, OpenCode, Grok Build, Cursor or Antigravity in a terminal) may change your character without asking ([[Manual-AI-and-Agents]]) |
| Providers | The language model provider for the Assistant, its address, key and model, and the switch that turns the Assistant on |
| Data folder | Where FormAvatar keeps its data (takes, looks, the voice runtime, the library), and what set it |
| Network | What FormAvatar sends, as the engine reports it ("FormAvatar sends nothing over the network" until something does, such as the local voice download you start or the provider you choose for the Assistant) |

The interface size is also in View: Interface Zoom In, Interface Zoom Out and Interface Actual Size.

## Where the data folder is

macOS: `~/Library/Application Support/FormAvatar`. Windows: %APPDATA%\FormAvatar. Linux: `$XDG_DATA_HOME/FormAvatar`, else `~/.local/share/FormAvatar`. `FORMAVATAR_DATA_DIR` moves it; a portable file beside the frozen engine keeps it in a FormAvatarData folder there.

## Related

[[User-Manual]] · [[Manual-AI-and-Agents]] · [[Keyboard-Shortcuts]]
