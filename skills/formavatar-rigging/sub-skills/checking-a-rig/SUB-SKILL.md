---
name: checking-a-rig
description: "Checking and fixing a FormAvatar rig: reading the rig's result, posing its standard controls, its visemes and expressions, the mesh overlay, the usual faults (no face, parts that do not move, holes when turning) and the fix loop through Open in FormVis and Rig Again."
---

# Checking and fixing a rig

## Right after rigging

- The result says how long it took and repeats the preview's `skipped` and `notes`. The character opens unsaved: save it as a project (`cmd_project_save`) once it is right.
- `cmd_character_controls` lists the standard controls that were mapped (head yaw, pitch and roll, eyes, brows, mouth, body). A control missing from the list has no part to move.
- `cmd_character_expressions` lists expressions and visemes; no visemes means no lip sync until a mouth sheet is rigged or `cmd_character_add_standard_visemes` adds the rigger's.
- `cmd_character_check` reports problems in the model itself.

## Looking at it

- Pose the head and eyes (`cmd_character_pose_controls` with `{values: {"head_yaw": 0.8}}`, or the Pose panel): turning the head should not open holes; if it does, the part behind was not drawn whole.
- The mesh overlay (rail, W, with a part selected in Layers; `cmd_character_mesh` with `{node}` for an agent) shows the part's triangles. A part that should bend needs enough of them; a tiny or very thin part gets few.
- Play a clip or Speak a line to see motion and the mouth together.

## Usual faults

| What you see | Usual cause | Fix in FormVis |
| --- | --- | --- |
| Rig refuses: the rig needs a face layer | No layer named `face` | Name the face skin layer `face` |
| A part never moves | Its name is not one the rigger reads | Rename it (`../../references/layer-names.md`) |
| Holes when the head turns | Hair, face or neck drawn only where visible | Draw the covered pixels |
| Eyes look odd when looking around | Iris cut off by the lids in its layer | Draw the iris round and whole |
| A mask or opacity is lost | FormAvatar does not use them | Bake the look into the pixels |

## The fix loop

1. Select the part in Layers and press Edit in FormVis (or `cmd_rig_open_in_formvis` with `{node}`): the document opens and the layer to change is named. A part the rigger made itself has no layer; change the layers around it.
2. Change and save in FormVis.
3. Rig Again (`cmd_rig_again`): the same document, drawing, mouth sheet and closed eyes are used. Posing, clips and edits made since the last rig are not kept, so settle the drawing first.
