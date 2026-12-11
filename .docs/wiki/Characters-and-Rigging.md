# Characters and Rigging

A FormAvatar character is a catchlight `.clm` model: parts drawn from textures over triangle meshes, nested in groups, moved by params, with standard controls, expressions, visemes and clips on top. The engine keeps up to eight open at once, one per tab, each with its own undo.

## Rigging

Rig a Character (Mod+Shift+N) takes a FormVis document (the default), a layered PSD or a folder of layers. `backend/app/rig/` reads the layers in memory and hands them to catchlight's auto-rigger in the native module, which builds a mesh for each part, head and body turns, blinks, gaze, hair sway and a mouth. The part names it looks for follow the layer naming of See-through (`face`, `front_hair`, `neck`, `topwear`, `handwear-l` and the rest); `skills/formavatar-rigging` tells an artist or an agent how to draw for it.

Two extra drawings make a better rig, both kept in the project for Rig Again:

- **A mouth sheet:** a 3 by 3 grid of mouth shapes, which become the character's visemes.
- **A closed-eyes drawing:** the blink.

Open in FormVis sends the source document, or one part, back to FormVis to be redrawn; Rig Again rebuilds the character from the changed document in the same tab and keeps the clips. Lanes on controls, expressions and visemes go across as they are; a lane on a raw param goes across when the new rig has that param, or the same control under its older or newer name (a character rigged before catchlight 0.9.0 names `face_blush` where a new rig has `blush`). A lane the new rig cannot play is left out, and the notice after Rig Again names it. Other edits made since the last rig are not kept, and the rebuilt character is unsaved until you save it.

## Parts

The Layers workspace lists the parts in drawing order. Rename, show, hide, lock, set opacity and blend mode, and drag a part among its siblings; every change is one undo step. Properties shows the selected part's name, kind, draw order, visibility, tint, blend and opacity.

## Meshes

Layers and Mesh edits a part's mesh on the Stage as a draft: drag vertices, pick with a box or an Alt-drag lasso, double-click to add (on an edge when within 6 px of one), Delete to remove, E to join two picked vertices with an edge, and Automesh by contour or grid. Apply gives the part its new mesh as one undo step with every deform refitted; Cancel drops the draft. A mesh holds at most 65,536 vertices.

## Body and looks

Add Arms rigs arm raise and swing as keyed deforms about the shoulder. The Character workspace recolours ten colour groups (hair, eyes, skin, clothes and more) through part tint and screen tint, changes four head and body proportions, and applies or saves looks (`looks.json` in the data folder).

Swap, in Properties, replaces the picked group or part with a copy of one from another open character, in the same place: its parts, meshes, pictures and looks, and the bindings whose params this character has too (`character.swap_group`). Physics on the copied group is left out. Use it for a second hand pose, another outfit or a hairstyle drawn for a sibling character. Undo takes it back.

## Commands

`character.*`, `rig.*` (Add Arms is `rig.add_arms`), `mesh.*` and `look.*` in `./formavatar cli list`.
