---
name: layering
description: "Drawing and naming a character's layers in FormVis so FormAvatar rigs it: the parts to draw, how to split hair, eyes and mouth, the names the rigger reads, drawing hidden pixels, and the FormVis features FormAvatar does not use."
---

# Layering a character in FormVis

## What to draw

Start with a front-facing character on a transparent canvas, about 2000 pixels tall or more. Draw, at the least: `face`, `back hair`, `front hair`, `neck`, `topwear`, both eyes (`eyewhite-*`, `irides-*`, `eyelash-*`), both `eyebrow-*`, `mouth`, and the body below. `../../references/layer-names.md` lists every name.

## Splitting well

- **Hair.** Front, side and back hair apart. Back hair is drawn whole behind the face and neck, not only where it shows; side locks are their own layer so they can swing.
- **Eyes.** The white whole and round under everything; the iris round and complete (it slides to look around); the lash line apart. Pixels under the lids must exist: the eye opens and closes over them.
- **Mouth.** A neutral closed mouth on `mouth`. For speaking and smiling mouths in the artist's own hand, draw a mouth sheet (`../drawn-expressions/SUB-SKILL.md`); otherwise the rigger draws them.
- **Body.** Neck drawn up under the face; arms and hands as their own parts when they should move; clothes as the garment names.
- **Under everything.** The face under the hair, the neck under the face, the body under the arms: draw what is covered, as it moves apart when the character turns.

## What FormAvatar reads from a FormVis document

- Each visible raster layer with pixels becomes a part, bottom to top in the document's order, named by its layer name.
- Hidden layers, layers inside a hidden folder and empty layers are left out (the preview says so).
- Problems that stop the rig until fixed: an adjustment, shape or fill layer (rasterize or hide it), a layer with no name or with a slash, a rotated or flipped layer (apply the transform), a picture that does not match its size.
- Not used (noted, the rig goes on): masks, opacity, blend modes, layer styles. Put the look into the pixels.

## Asking the preview

`cmd_rig_preview_formvis` with `{path}` returns `parts` (name and box), `skipped`, `problems` and `notes`. Read `problems` to the person first: the rig refuses while any remain.
