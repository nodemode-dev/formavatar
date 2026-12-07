"""Character looks: recolour hair, eyes, skin and each garment, and change the head, eyes and body's proportions.

Colours are the parts' own multiply and screen tints (catchlight's), laid on every part a group names; shadows and
other blended parts are left so the shading stays. Proportions are params added once (look_head_size, look_head_width,
look_eye_size, look_body_width) as keyed deforms of the Head, Eye and Torso mesh groups, set through the params'
defaults so they hold in every clip and are saved in the character. A hairstyle or a garment of another shape needs
drawn parts; that is the one thing a look cannot change, and the panel says so.
"""

import json
import re

from app.character import service as character
from app.cmd.registry import CommandError
from app.core import config

GROUPS = {
    "hair": ("Hair", r"hair|temple lock|ponytail|bang|braid"),
    "eyes": ("Eyes", r"^iris|irides"),
    "skin": ("Skin", r"^(face|face-out|neck|ears?-[lr]|nose|headback)$|forearm and hand|^(left|right) hand$|ankle"),
    "brows": ("Brows", r"eyebrow"),
    "topwear": ("Top", r"topwear$|^topwear|shirt|jacket|sleeve|tank|hoodie|cardigan|blouse|coat"),
    "bottomwear": ("Bottom", r"bottomwear|skirt|pants|trousers|shorts"),
    "legwear": ("Legwear", r"legwear|stocking|sock"),
    "footwear": ("Shoes", r"footwear|sneaker|shoe|boot"),
    "headwear": ("Headwear", r"headwear|hat|cap|ribbon"),
    "handwear": ("Gloves", r"handwear|glove|watch"),
}
SHAPES = {
    "head_size": ("Head size", r"^head$", (1.18, 1.18), "bottom"),
    "head_width": ("Head width", r"^head$", (1.16, 1.0), "bottom"),
    "eye_size": ("Eye size", r"^eye [lr]$", (1.3, 1.3), "centre"),
    "body_width": ("Body width", r"^torso roll pitch$", (1.22, 1.0), "bottom"),
}
BUILT_IN = {
    "Natural": {},
    "Crimson": {"hair": ["#b3242e", 0.85], "eyes": ["#e0393e", 0.9]},
    "Ocean": {"hair": ["#2f6fd6", 0.8], "eyes": ["#3fc2f2", 0.9], "topwear": ["#1f4f8f", 0.7]},
    "Forest": {"hair": ["#4f8a3a", 0.75], "eyes": ["#93c742", 0.9], "topwear": ["#3f6a2e", 0.65]},
    "Platinum": {"hair": ["#f2eee6", 0.9], "eyes": ["#a89cf5", 0.85]},
    "Sunset": {"hair": ["#e0782f", 0.85], "eyes": ["#f0b23c", 0.9], "topwear": ["#c04a5a", 0.6]},
    "Chibi": {"shape": {"head_size": 1.0, "eye_size": 0.8, "body_width": -0.3}},
    "Heroic": {"shape": {"head_size": -0.6, "body_width": 0.7, "head_width": -0.2}},
}
SAVED_FILE = "looks.json"
_chosen: dict = {}


def _tab() -> str:
    return str(character.state().get("tab") or "")


def _nodes() -> list[dict]:
    return [dict(n) for n in character.native_call(character.current().tree)]


def parts_of(group: str) -> list[str]:
    _, pattern = GROUPS[group]
    rx = re.compile(pattern, re.I)
    return [n["id"] for n in _nodes() if n.get("kind") == "part" and n.get("blend", "Normal") == "Normal" and rx.search(n["name"]) and not re.search(r"shadow|cast", n["name"], re.I)]


def _hex(color: str) -> tuple[float, float, float]:
    text = color.strip().lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", text):
        raise CommandError("A colour is written #rrggbb, not %s." % color)
    return tuple(int(text[i : i + 2], 16) / 255 for i in (0, 2, 4))


def _tints(color: str, strength: float) -> tuple[tuple, tuple]:
    r, g, b = _hex(color)
    s = max(0.0, min(1.0, float(strength)))
    tint = tuple(1 - s * (1 - c) for c in (r, g, b))
    screen = tuple(c * s * 0.42 for c in (r, g, b))
    return tint, screen


def set_part_tint(node: str, color: str | None, strength: float = 0.8) -> dict:
    tint, screen = _tints(color, strength) if color else ((1.0, 1.0, 1.0), (0.0, 0.0, 0.0))
    character.unlocked(node)
    done = character.edit("look", "set_tints", [node], tint, screen, node=node)
    if not done:
        raise CommandError("Only a part takes a colour; groups colour through their parts.")
    return {"node": node, "color": color, "strength": float(strength) if color else 0}


def part_tint(node: str) -> dict:
    got = character.native_call(character.current().tint, node)
    if not got:
        return {"node": node, "part": False}
    tint, screen = got
    return {"node": node, "part": True, "tint": [round(c, 4) for c in tint], "screen": [round(c, 4) for c in screen]}


def set_color(group: str, color: str | None, strength: float = 0.8) -> dict:
    if group not in GROUPS:
        raise CommandError("The groups a look colours are %s." % ", ".join(GROUPS))
    ids = parts_of(group)
    if not ids:
        raise CommandError("This character has no %s parts to colour." % GROUPS[group][0].lower())
    if color:
        tint, screen = _tints(color, strength)
    else:
        tint, screen = (1.0, 1.0, 1.0), (0.0, 0.0, 0.0)
    character.edit("look", "set_tints", ids, tint, screen)
    looks = _chosen.setdefault(_tab(), {})
    if color:
        looks[group] = [color, float(strength)]
    else:
        looks.pop(group, None)
    return {"group": group, "parts": len(ids), "color": color, "strength": strength if color else 0}


def _ensure_shape(name: str) -> str:
    label, pattern, (sx, sy), anchor = SHAPES[name]
    param = "look_" + name
    have = {p["id"] for p in character.native_call(character.current().params)}
    if param in have:
        return param
    rx = re.compile(pattern, re.I)
    groups = [n for n in _nodes() if n.get("kind") == "mesh_group" and rx.search(n["name"])]
    if not groups:
        raise CommandError("This character has no mesh group for %s." % label.lower())
    head = next((n for n in _nodes() if n.get("kind") == "mesh_group" and n["name"].lower() == "head"), None)
    feet = next((n for n in _nodes() if n.get("kind") == "mesh_group" and n["name"].lower() == "planted feet"), None)
    y_down = True
    if head and feet:
        hb = character.native_call(character.current().rest_bounds, head["id"])
        fb = character.native_call(character.current().rest_bounds, feet["id"])
        y_down = (hb[1] + hb[3]) < (fb[1] + fb[3])
    for i, g in enumerate(groups):
        x0, y0, x1, y1 = character.native_call(character.current().rest_bounds, g["id"])
        cy = (y0 + y1) / 2 if anchor == "centre" else (y1 if y_down else y0)
        pivot = ((x0 + x1) / 2, cy)
        keys = [(0.0, 0.0, 2 - sx, 2 - sy, 0.0, 0.0), (0.5, 0.0, 1.0, 1.0, 0.0, 0.0), (1.0, 0.0, sx, sy, 0.0, 0.0)]
        character.edit("mapped", "add_motion_param", param, g["id"], -1.0, 1.0, pivot, keys, i > 0)
    return param


def set_shape(name: str, value: float) -> dict:
    if name not in SHAPES:
        raise CommandError("The proportions a look sets are %s." % ", ".join(SHAPES))
    v = max(-1.0, min(1.0, float(value)))
    param = _ensure_shape(name)
    character.edit("param_default", "set_default", param, v)
    character.native_call(character.current().pose, param, v)
    return {"shape": name, "param": param, "value": v}


def read() -> dict:
    looks = _chosen.get(_tab(), {})
    params = {p["id"]: p for p in character.native_call(character.current().params)}
    groups = []
    for key, (label, _) in GROUPS.items():
        ids = parts_of(key)
        if not ids:
            continue
        chosen = looks.get(key)
        groups.append({"group": key, "label": label, "parts": len(ids), "color": chosen[0] if chosen else None, "strength": chosen[1] if chosen else 0})
    shapes = [{"shape": k, "label": label, "value": params.get("look_" + k, {}).get("default", 0.0)} for k, (label, *_rest) in SHAPES.items()]
    return {"groups": groups, "shapes": shapes, "presets": list(BUILT_IN) + sorted(_saved()), "note": "Colours and proportions change here. A different hairstyle or garment needs drawn parts: draw it in FormVis and Rig Again."}


def _saved() -> dict:
    try:
        data = json.loads((config.data_dir() / SAVED_FILE).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def apply(preset: str) -> dict:
    look = BUILT_IN.get(preset) if preset in BUILT_IN else _saved().get(preset)
    if look is None:
        raise CommandError("There is no look %s. The looks are %s." % (preset, ", ".join(list(BUILT_IN) + sorted(_saved()))))
    present = {g["group"] for g in read()["groups"]}
    for group in present:
        chosen = look.get(group)
        set_color(group, chosen[0] if chosen else None, chosen[1] if chosen else 0.8)
    for shape in SHAPES:
        value = look.get("shape", {}).get(shape, 0.0)
        have = {p["id"] for p in character.native_call(character.current().params)}
        if value or "look_" + shape in have:
            set_shape(shape, value)
    return read()


def save(name: str) -> dict:
    text = name.strip()
    if not text or len(text) > 40 or text in BUILT_IN:
        raise CommandError("A look needs a name of 1 to 40 characters that is not a built-in look's.")
    now = read()
    look = {g["group"]: [g["color"], g["strength"]] for g in now["groups"] if g["color"]}
    look["shape"] = {s["shape"]: s["value"] for s in now["shapes"] if s["value"]}
    saved = _saved()
    saved[text] = look
    path = config.data_dir() / SAVED_FILE
    path.write_text(json.dumps(saved, indent=1) + "\n", encoding="utf-8")
    return {"saved": text, "looks": sorted(saved)}
