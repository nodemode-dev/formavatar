---
name: formavatar-rigging
description: "Use when someone wants to draw or prepare a 2.5D character in FormVis so FormAvatar rigs it well, asks how to name or split layers for rigging, why a rig failed or a part does not move, how to draw a mouth sheet or a closed-eyes picture, or how to check and fix a rig. Covers the layer names the auto-rigger reads (face, front hair, eyewhite-l, irides-r and the rest), what each part must be drawn as, what FormAvatar ignores in a FormVis document, the preview's problems and notes, the drawn mouth sheet and blink, checking a rig with its controls, visemes and the mesh overlay, and the fix loop through Open in FormVis and Rig Again. Not for driving the app's tools in general (formavatar-driving) or changing FormAvatar's code (formavatar-harness)."
license: Apache-2.0
metadata:
  product: FormAvatar
  pack-version: "0.10.0"
  audience: artist's agent
---

# Rigging a FormAvatar character

A FormAvatar character is drawn layer by layer in FormVis, one layer for each part that moves, and rigged from the FormVis document (`.fvd`) by catchlight's auto-rigger inside FormAvatar. The rig is only as good as the layers: their names tell the rigger what each part is, and their separation decides what can move. This pack is for the agent helping the person draw and fix those layers. It never edits FormAvatar's code.

## Routing

| If the request is about | Load |
| --- | --- |
| Which layers to draw, what to name them, how to split hair, eyes and mouth, what FormVis features are ignored | `sub-skills/layering/SUB-SKILL.md` |
| A mouth sheet, a closed-eyes picture, visemes from the artist's own mouths, a blink | `sub-skills/drawn-expressions/SUB-SKILL.md` |
| Previewing, rigging, a rig that failed, a part that does not move, checking controls, visemes and the mesh, the fix loop | `sub-skills/checking-a-rig/SUB-SKILL.md` |

`references/layer-names.md` lists every name the rigger reads, with what it is. `EVALS.json` holds three evaluations and a trigger set for this pack.

## The loop

1. Draw in FormVis, one named layer per moving part, and save the `.fvd`.
2. Preview (`cmd_rig_preview_formvis` with `{path}`, or Rig, Preview in the window): it lists the parts, the layers left out and why, problems that would stop the rig, and notes on what is not used.
3. Rig (`cmd_rig_formvis` with `{path}` and, when drawn, `drawing`, `mouth_sheet`, `closed_eyes`).
4. Check: pose the standard controls, look at the mesh overlay (rail, W), play a clip.
5. Fix in FormVis: Layers' Edit in FormVis button (or `cmd_rig_open_in_formvis` with `{node}`) names the layer; save, then Rig Again (`cmd_rig_again`). Edits made in FormAvatar since the rig are not kept, so fix the drawing before posing and animating.

## Rules that save time

- A `face` layer is required: the rig places the head from it.
- Names are read without case, and `-`, `_` and spaces count alike: `Front_Hair` is `front hair`. Left and right are the character's own (`eyewhite-l` is the character's left eye, on the viewer's right).
- One part per layer, its pixels complete under whatever covers it: the rig moves parts apart, so what lies under hair or an eyelid shows when it moves.
- FormVis masks, opacity, blend modes and layer styles are not used; adjustment, shape and fill layers must be rasterized or hidden; rotated or flipped layers must have their transform applied.
- The rigger works offline and makes extra parts itself (shadows, mouth inside, eyelid creases); they are not layers to draw.
