---
name: drawn-expressions
description: "Giving a FormAvatar rig the artist's own mouths and blink: drawing a mouth sheet of nine mouths and a closed-eyes picture in FormVis, the rules the rigger reads them by, passing them to rig.formvis, and what a rig gains from them."
---

# Drawn expressions: the mouth sheet and the blink

Without them, the rigger draws mouths and closes eyes itself. With them, the character speaks and blinks in its own artist's hand. Both are flat PNG exports from FormVis, passed when rigging; both are kept with the character's source, so Rig Again uses them again.

## The mouth sheet

One PNG of nine mouths of the same character, three across and three down, read left to right then top to bottom:

| Row | Left | Middle | Right |
| --- | --- | --- | --- |
| 1, closed | neutral | happy (corners up) | sad (corners down) |
| 2, half open | neutral | happy | sad |
| 3, vowels | ee (wide, shallow) | oh (small, round, dark inside) | ah (fully open, tall) |

- All nine at one scale and the same place in their cells; do not enlarge small mouths.
- On white, each mouth on a patch of the character's skin, seen from the front.
- Closed mouths are one line with no cavity; open ones are darker inside, with the upper lip line drawn clearly across the whole opening.
- No labels, grid lines or other features. 1536 by 1024 is the size the rigger's own prompt uses.

The rigger refuses a sheet it cannot read with a sentence (for example "A cell of the mouth sheet has no skin patch"); read it to the person and redraw that cell.

## The closed-eyes picture

The whole drawing again, flattened, with both eyes shut in a relaxed blink: same size, same place, pixel for pixel, nothing else changed, no hair across the closed eyes. Export it from the same FormVis document with the eye layers swapped.

## Rigging with them

`cmd_rig_formvis` with `{path, mouth_sheet, closed_eyes}` (and `drawing` when there is a flat picture of the whole character); `cmd_rig_psd` and `cmd_rig_folder` take the same two. Afterwards `cmd_character_expressions` lists the visemes (21 standard ones from a readable sheet), so Bake and live lip sync drive the drawn mouths.
