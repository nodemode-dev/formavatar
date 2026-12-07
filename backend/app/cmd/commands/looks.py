from app.character import looks
from app.cmd.registry import Param, command


@command("look.read", "Look", "Read the open character's look: each colour group it has (hair, eyes, skin, brows, top, bottom, legwear, shoes, headwear, gloves) with its colour, its proportions, and the looks that can be applied.", read_only=True, own_state=True)
def look_read(_doc) -> dict:
    return looks.read()


@command(
    "look.color",
    "Colour a Part Group",
    "Recolour every part of one group (hair, eyes, skin, brows, topwear, bottomwear, legwear, footwear, headwear or handwear) with a colour #rrggbb at a strength 0 to 1, keeping its shading; no colour puts the group back as drawn. Undo takes it back.",
    params=(Param("group", "string", "The group, as look.read lists it.", True, 16), Param("color", "string", "#rrggbb, or empty to put it back.", False, 7), Param("strength", "number", "0 to 1; 0.8 if not given.", False)),
    own_state=True,
)
def look_color(_doc, group: str, color: str | None = None, strength=0.8) -> dict:
    return looks.set_color(group, color or None, float(strength))


@command(
    "look.shape",
    "Set a Proportion",
    "Set head_size, head_width, eye_size or body_width from -1 to 1 (0 is as drawn); the first use adds the param as a keyed deform. It is the param's default, so it holds in every clip and is saved with the character. Undo takes it back.",
    params=(Param("shape", "string", "head_size, head_width, eye_size or body_width.", True, 16), Param("value", "number", "-1 to 1.", True)),
    own_state=True,
)
def look_shape(_doc, shape: str, value) -> dict:
    return looks.set_shape(shape, float(value))


@command("look.apply", "Apply a Look", "Apply a built-in look (Natural, Crimson, Ocean, Forest, Platinum, Sunset, Chibi, Heroic) or one saved with look.save: its colours and proportions at once.", params=(Param("look", "string", "The look's name, as look.read lists it.", True, 40),), own_state=True)
def look_apply(_doc, look: str) -> dict:
    return looks.apply(look)


@command("look.save", "Save the Look", "Keep the open character's colours and proportions as a named look in the data folder, to apply to any character.", params=(Param("name", "string", "The look's name.", True, 40),), own_state=True)
def look_save(_doc, name: str) -> dict:
    return looks.save(name)
