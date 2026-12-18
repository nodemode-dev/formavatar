# Manual: Posing and animation

How to pose a character and animate it in clips. Work in the **Animate** workspace (Alt+1). [[Posing-and-Animation]] is the developer page.

## Posing

- **Pose** panel: the character's standard controls: head turn and tilt, eyes, brows, mouth open and form, body turn and lean. Drag a slider and the Stage follows; letting go is one undo step.
- **Faces** panel: each expression with a cross-fade; keep the current pose as a new expression.
- **Tool rail**: Eyes follow the pointer (L), Blinking (B), hair and cloth sway (M), Show the hit zones (Z), Show the selected part's mesh (W).
- Edit > **Reset Pose** puts every control back.

## Clips

A clip has a length, a rate and a loop range, and lanes over controls, params, expressions and visemes, each lane with an ease (linear, cubic, stepped or nearest). Character > **New Clip** (Mod+Alt+N) and **Duplicate Clip** (Mod+D).

## Keys

| Do this | How |
| --- | --- |
| Key the whole pose at the playhead | Character > Key the Pose (K) |
| Pick keys | Click, Shift-click, or drag a box |
| Move keys | Drag; they snap to the playhead and other keys while Snap is on; Alt drags freely |
| Remove, copy, paste keys | Delete, Mod+C, Mod+V |
| Shape the motion after a key | Character > Ease Keys In, Ease Keys Out, Ease Keys In and Out, Ease Keys with Overshoot (E eases the picked keys in and out); Clear Key Ease (Shift+E) |
| Edit a lane's curve | The Graph view: drag its keys |

## Playback

| Do this | Key |
| --- | --- |
| Play or pause | Space (on release; holding Space and dragging on the Stage pans instead) |
| Back to the start, to the end | Home, End |
| Previous or next frame | , and . |
| Previous or next key | Shift+, and Shift+. |
| Loop the Clip | Shift+L; drag the grips at either end of the ruler's loop strip to set the range |
| Play Slower, Play Faster (0.25x to 2x) | Shift+[ and Shift+] |
| Zoom the timeline | Mod+wheel or Alt+wheel over the track |

## Recording

Press **R** (Arm Recording), then drag the Pose sliders while the clip plays; the take is kept as a handful of keys.

## Motions

Character > **Add a Motion** (Mod+Shift+M) writes a ready motion into the clip: idle, nod, shake, look around, wave, arms up, shrug, talk or jump. The arm motions need Add Arm Movement first (Movement panel).

## Physics

The **Physics** panel tunes how hair and cloth sway. What you see on the Stage is what exports.

## Related

[[User-Manual]] · [[Manual-Voice]] · [[Keyboard-Shortcuts]] · [[Posing-and-Animation]]
