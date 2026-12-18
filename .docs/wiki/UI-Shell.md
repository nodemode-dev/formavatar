# UI Shell

The window is vanilla TypeScript and Vite with no framework (`frontend/src`). It renders engine state and dispatches commands; it never owns the logic.

## Layout

- **Title bar:** the FormAvatar mark (it opens Home), the File, Edit, View, Character, Commands, Window and Help menus (`MENUS` in `frontend/src/ui/menu.ts`, each a list of window and engine command ids; Commands lists every engine command), undo and redo, Search Commands (Mod+K), and on a Mac the global menu bar (`frontend/src/ui/native-menu.ts`) instead of the in-window one. On Linux and Windows the shell draws its own titlebar with the menus in it (`src-tauri/src/titlebar.rs`); Linux can keep the desktop's titlebar (Preferences, Appearance). On Android the full menu row scrolls sideways when it does not fit.
- **Tabs:** one per open character, with its own undo; Mod+Alt+Left and Right move between them.
- **Dock:** FormVFX's panel dock with five workspaces: Animate, Layers and Mesh, Character, Voice and [[Toonity]] (Alt+1 to Alt+5). Panels move between columns, fold to icons, and keep their layout under `formavatar.dock`; Window, Reset the Workspace puts them back. On a short window the timeline takes at most 36% of the height.
- **Stage:** catchlight's web player (WebAssembly, WebGPU or WebGL2). It pans and zooms as FormVis's canvas does: wheel, trackpad pinch, touch, Space or H to pan, Mod+0 to fit, Mod+1 for 100%.
- **Status bar:** the engine link, the undo count and the version.
- **Home:** recent projects with pins and a Trash that never deletes a file, the demo characters, the agents and Preferences.

## Look

The Form family's 26 appearances (FORM-DARK by default, a true-black AMOLED Black and thirteen light ones among them) and an accent you set (FormAvatar pink by default), from one tokens file: colours, spacing and every `z-index`. FormDeck's icons, inline `currentColor` SVG from the app's own icon module. The appearance is on the page before its first frame.

## Dialogs

Every dialog is the family's: a scrim, focus kept inside, Escape to close. Export, Rig a Character, Preferences, Keyboard Shortcuts, Check the Character and About.

## The zero-flash rules

Nothing blinks, shifts or rebuilds. A container is built once and patched in place; text and images load into space already reserved; a list adds or hides rows rather than rebuilding; the Stage redraws on a fresh canvas behind the current one and swaps when it is ready. Every UI change is checked under throttling ([[Verification]]).

## Related

[[Architecture]] · [[Keyboard-Shortcuts]] · [[User-Manual]]
