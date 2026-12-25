# Posing and Animation

## Posing

A rigged character arrives with its standard controls mapped onto its params: head turn and tilt, eyes, brows, mouth open and form, body turn and lean. The Pose panel moves them on the Stage as you drag and keeps one undo step when you let go. Faces shows each expression with a cross-fade and keeps the current pose as a new expression. The tool rail turns on eyes that follow the pointer (L), blinking (B), swaying hair and cloth (M), the hit zones (Z) and the selected part's mesh (W).

## Clips and the timeline

Clips are catchlight's, kept in the `.clm`. Each has a length, a rate and a loop range, and lanes over controls, params, expressions and visemes, with an ease per lane (linear, cubic, stepped or nearest).

- **Keys:** K keys the whole pose at the playhead. Click, Shift-click or box-select keys; drag them (they snap to the playhead and other keys while Snap is on; Alt drags freely); Delete removes them; Mod+C and Mod+V copy and paste. A clip of 24 frames plays and exports frames 0 to 23, so a key at the clip's end goes on its last drawn frame, 23.
- **Ease per key:** with keys selected, Character, Ease Keys In, Out, In and Out, with Overshoot, or Clear Key Ease (E and Shift+E for In and Out and Clear). The span after each selected key, to its lane's next key or between two selected keys on a lane, takes that shape whatever the lane's ease. Since catchlight eases per lane, `clip.ease_keys` writes the span as a key a frame; selecting its first key and easing again replaces it.
- **Playback:** Space plays from the playhead and pauses where it is. The window plays the engine's frame table (`clip.table`, at most 60 rows a second) by its own clock, because the web player cannot start mid-clip; the speed button and Shift+[ and Shift+] go from 0.25x to 2x. Home and End go to the start and end, comma and full stop step a frame, and Shift with them steps to the previous or next key.
- **Loop range:** drag the grips at either end of the ruler's loop strip; play loops over it while Loop is on (Shift+L).
- **Zoom:** Mod+wheel or Alt+wheel over the track zooms about the pointer; the wheel over the ruler scrolls a zoomed clip.
- **Recording:** R arms recording, and a take recorded while you drag the Pose sliders is kept as a handful of keys.
- **Graph:** a lane's curve, with its keys to drag.

## Motions

`motion.add` writes a motion's keys into a clip: idle, nod, shake, look around, wave, arms up, shrug, talk and jump. The arm motions need Add Arms first.

## Physics

Motion tunes how hair and cloth sway: catchlight's motion responses, played on the Stage and in exports.
