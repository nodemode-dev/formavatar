# Manual: Characters and rigging

A FormAvatar character is a catchlight `.clm` model: parts drawn from your layers over meshes, moved by controls. Up to eight characters can be open, one per tab. [[Characters-and-Rigging]] is the developer page.

## Rig a character

1. File > **Rig a Character...** (Mod+Shift+N), or Home > Rig a FormVis document.
2. **From FormVis** is the default: Choose a FormVis Document. **Other ways in**: A layered PSD (Choose a Layered PSD) or A layer folder (Choose a Folder of Layers).
3. Optional: **Drawn expressions**, a **Mouth sheet** (a 3 by 3 grid of mouth shapes, which become the visemes) and **Closed eyes** (the blink), and a **Whole drawing**.
4. Press **Preview**. FormAvatar reads the document and says Ready to rig, or lists Problems to fix in FormVis first, and which layers it Left out or did Not use. Fix them in FormVis, save, and preview again.
5. Press **Rig**. The auto-rigger builds a mesh for each part, head and body turns, blinks, gaze, hair sway and a mouth.

Name your layers the way the rigger expects (`face`, `front_hair`, `neck`, `topwear`, `handwear-l` and the rest). The rigging skill (`skills/formavatar-rigging/`) explains how to draw for it.

**Redraw a part:** Character > **Open in FormVis** sends the source document back to FormVis; after you save there, Character > **Rig Again from the Source** rebuilds the character and keeps the clips.

## Parts and layers

The **Layers** panel (Layers and Mesh workspace) lists the parts in drawing order. Rename, show, hide, lock, set opacity and blend mode, and drag a part among its siblings. **Properties** shows the picked part's name, kind, draw order, visibility, tint, blend and opacity. Pick a part on the Stage with the Pick tool (V).

## Meshes

Select a part and open **Mesh**, or Edit the Part Mesh. The mesh is a draft until you Apply it:

| Do this | How |
| --- | --- |
| Add a vertex | Double-click (on an edge when within 6 px of one) |
| Pick vertices | Drag a box on empty Stage; Alt-drag for a lasso; Shift adds |
| Remove picked vertices | Delete |
| Join two picked vertices with an edge | E |
| Pick all, pick none | Mod+A, Escape |
| Rebuild the mesh | Automesh: Contour (Spacing, Margin) or Grid (Columns, Rows) |
| Keep or drop the draft | Apply (one undo step), Cancel |

A mesh holds at most 65,536 vertices.

## Arms, looks and proportions

- **Movement** panel, **Add Arm Movement**: rigs arm raise and swing about the shoulder. The arm motions need it.
- **Looks** panel (Character workspace): recolour ten colour groups (hair, eyes, skin, clothes and more), change four head and body proportions, and Apply a Look (Mod+Shift+L) or save your own.
- **Swap** (Properties): replace the picked group or part with a copy from another open character, in the same place. Use it for a second hand pose, another outfit or a hairstyle. Physics on the copied group is left out. Undo takes it back.

## Check the character

Edit > **Check Character** (Mod+Shift+K), or Help > Check the Character, lists problems the engine can name. Edit > **Reset Pose** puts every control back.

## Related

[[User-Manual]] · [[Manual-Posing-and-Animation]] · [[Characters-and-Rigging]]
