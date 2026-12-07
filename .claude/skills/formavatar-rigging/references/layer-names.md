# Layer names the rigger reads

The auto-rigger (catchlight-auto-rig 0.8.0, `src/tags.rs`) knows 47 part names. A layer whose name folds to one of them (case, `-`, `_` and spaces ignored) is that part; any other name is kept as a part with no special motion. `-l` and `-r` are the character's own left and right.

## Hair and head

| Name | What to draw |
| --- | --- |
| `front hair` | Bangs and the locks in front of the face; sways most |
| `side hair` | Locks beside the face |
| `back hair` | Hair behind the head and body, drawn complete behind the face |
| `hair` | All hair as one part, when it is not split |
| `head` | The skull behind the face, when drawn apart from it |
| `face` | The face skin, required; the head is placed from it |
| `nose`, `mouth` | The nose; the closed mouth line (open mouths come from a mouth sheet or the rigger) |
| `ears-l`, `ears-r` | Each ear |
| `headwear`, `eyewear`, `earwear` | Hats and hair pieces, glasses, earrings |

## Eyes

| Name | What to draw |
| --- | --- |
| `eyewhite-l`, `eyewhite-r` | The white of each eye, whole, under the iris and lids |
| `irides-l`, `irides-r` | Each iris and pupil, round and complete; it moves with the gaze |
| `eyelash-l`, `eyelash-r` | The upper lash line |
| `eyebrow-l`, `eyebrow-r` | Each brow |
| `eye-gloss-l`, `eye-gloss-r` | The highlight on each eye |
| `eye-close-l`, `eye-close-r` | A drawn closed eye, when there is no closed-eyes picture |
| `eyelid-top-l`, `eyelid-top-r`, `eyelid-bottom-l`, `eyelid-bottom-r`, `eyelid-bottom2-l`, `eyelid-bottom2-r` | Lid lines, when drawn apart from the lashes |

## Body and clothes

| Name | What to draw |
| --- | --- |
| `neck`, `neckwear` | The neck, drawn up under the face; a collar or scarf |
| `topwear` | Shirt, jacket or dress top |
| `handwear`, `handwear-l`, `handwear-r` | Gloves or hands with sleeves' ends |
| `bottomwear` | Skirt or trousers as one part |
| `legwear`, `legwear-l`, `legwear-r` | Legs or stockings |
| `footwear`, `footwear-l`, `footwear-r` | Shoes |
| `tail`, `wings`, `objects` | A tail, wings, a held object |

A garment's shadow on the body can be its own layer named after the garment with `cast shadow` (`topwear cast shadow`).

## Made by the rigger, not drawn

Trouser legs (`trouser-l`, `trouser-r`), shadows (`hair-shadow`, `face-shadow`, `bottomwear-shadow`, eyelash shadows), the inside of the eye and mouth (`eye-aperture-*`, `mouth-cavity`, `mouth-rim`, `mouth-teeth`, `mouth-tongue`, `mouth-upper`, `mouth-lower` and their shadow and stroke), lower lashes, lid creases, blush and hair gloss. Drawing a layer with one of these names replaces what the rigger would make.
