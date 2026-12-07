# Provenance

This is the one file of the specification where other products and companies are named, and only to say where a page or code came from. Product names are trademarks of their owners and are used here only to identify the sources.

## Clean-room statement

FormAvatar is specified clean room, with one exception the owner ruled on 6 December 2026: catchlight's code, which is open source under MIT OR Apache-2.0, may be used under Apache-2.0 as the Form App Contract allows for permissive sources (clause 8.7). Only its Rust, TypeScript and CSS is used, never its React or gpui front ends; each piece taken is listed under Borrowed parts with its version, and `NOTICE.md` carries its notice and the notices of the projects catchlight itself credits, in the same commit as the code. Every other behaviour of FormAvatar is learned from the public sources below and written in our own words; no other product's source code, binary, help text, artwork or data is opened, copied or used. The Form family's own Apache-2.0 apps lend code as Borrowed parts too.

## Sources

Each entry gives the source id used in `SPEC.md`, the title, the address, the kind of source, the date it was read, and what it established.

1. **[S1]** catchlight 0.8.0, commit c6bb2f4. https://github.com/hyperlogue/catchlight · open-source repository, MIT OR Apache-2.0. Read 6 December 2026. Established: the 2.5D model of layered parts deformed by triangle meshes and keyed parameters, the .clm character file, rigging from named layers, spring motion for hair, lip sync from sound, and the libraries FormAvatar takes from 0.2.0.
2. **[S2]** See-through. https://github.com/shitagaki-lab/see-through · open-source repository. Read 6 December 2026. Established: the layer names a rig is read from (hair, face, eyes, mouth and the rest), which FormAvatar looks for among a FormVis document's layers; and the layered PSD and layer folder (with its info file) that FormAvatar will also take as a secondary input, after FormVis (owner, 6 December 2026).
3. **[S3]** inochi2d. https://github.com/Inochi2D/inochi2d · open-source repository, BSD-2-Clause. Read 6 December 2026. Established: the upstream whose tick order, keyframe timing, mesh groups and interpolation catchlight credits; FormAvatar carries its notice through catchlight.
4. **[S4]** inox2d. https://github.com/Inochi2D/inox2d · open-source repository, BSD-2-Clause. Read 6 December 2026. Established: the upstream renderer catchlight began from; FormAvatar carries its notice through catchlight.
5. **[S5]** FormVis 2.10.0, Project Format, commit 5bf447b. https://github.com/nodemode-dev/formvis · Form family repository, Apache-2.0. Read 6 December 2026. Established: the FormVis document FormAvatar takes as a character's input: a `.fvd` zip holding `manifest.json` (format `com.nodemode.formvis`, version 1) and `images/`, bottom-to-top layer records with id, name, visibility, transform, parent folder, opacity, blend mode and mask, each layer's pixels a PNG.

## Borrowed parts

Each entry is code taken from a Form family repository or from a permissive source the owner allowed: the repository, the path, the tag and commit it was taken at, its licence, the day it was taken and what it is used for here. FormAvatar 0.1.0 is the template alone, which `NOTICE.md` credits; the first borrowed parts land in 0.2.0.

- **[B1]** FormVFX (`nodemode-dev/formvfx`) · `setup/build_native` · v0.62.1 at 85522db0569c · Apache-2.0. Taken 6 December 2026. Used for: setup/build_native and setup/build_native.bat, which build FormAvatar's native character module into the engine's venv with maturin.
- **[B2]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-core` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: the character model, its file format, posing and saving, as the crates.io package catchlight-core 0.8.0 linked unmodified into native/favatar-core.
- **[B3]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-extension-humanoid` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: standard controls, as the crates.io package linked unmodified.
- **[B4]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-extension-expressions` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: expressions and visemes, as the crates.io package linked unmodified.
- **[B5]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-extension-animations` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: animation clips, as the crates.io package linked unmodified.
- **[B6]** catchlight (`hyperlogue/catchlight`) · `tests/models/lan.clm` · v0.8.0 at c6bb2f40819977a9 · CC0-1.0. Taken 6 December 2026. Used for: the demo character Lan, backend/app/data/characters/lan.clm.
- **[B7]** catchlight (`hyperlogue/catchlight`) · `assets/characters/han-chuan.clm` · v0.8.0 at c6bb2f40819977a9 · CC0-1.0. Taken 6 December 2026. Used for: the demo character han-chuan, backend/app/data/characters/han-chuan.clm.
- **[B8]** catchlight (`hyperlogue/catchlight`) · `assets/characters/tang-yue.clm` · v0.8.0 at c6bb2f40819977a9 · CC0-1.0. Taken 6 December 2026. Used for: the demo character tang-yue, backend/app/data/characters/tang-yue.clm.
- **[B9]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-editor-core` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: the edit history behind undo and redo, as the crates.io package catchlight-editor-core linked unmodified.
- **[B10]** FormDeck (`nodemode-dev/formdeck`) · `frontend/src/ui/menu.ts` · v0.49.0 at c63af809f24a · Apache-2.0. Taken 6 December 2026. Used for: frontend/src/ui/menu-fit.ts, the menu cap, floor and more-below hint of FORM-MENU-OVERLAP-FIX 1.2.0, with the topbar as the floor.
- **[B11]** FormVis (`nodemode-dev/formvis`) · `frontend/src/ui/app-dialogs.ts` · v2.10.0 at 5bf447b · Apache-2.0. Taken 6 December 2026. Used for: frontend/src/ui/preferences.ts and frontend/src/styles/prefs.css, the Form family's Preferences: a floating rail of section tabs, foldable, wired to the panel's port, with one card per section and the scroll choosing the section.
- **[B12]** catchlight (`hyperlogue/catchlight`) · `crates/catchlight-auto-rig` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: rigging a character from named part layers (a FormVis document first, a layered PSD or a layer folder after it), as the crates.io package catchlight-auto-rig linked unmodified with default features off.
- **[B13]** catchlight (`hyperlogue/catchlight`) · `packages/player` · v0.8.0 at c6bb2f40819977a9 · Apache-2.0. Taken 6 December 2026. Used for: the Stage, picking on it and Home's thumbnails, as the npm package @catchlight/player used unmodified.
