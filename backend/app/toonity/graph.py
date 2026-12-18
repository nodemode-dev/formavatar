COLUMNS = ("part", "bone", "constraint", "action", "control")


def build(doc: dict) -> dict:
    nodes: list[dict] = []
    edges: list[dict] = []
    seen: set[str] = set()

    def node(id_: str, kind: str, label: str, column: str, **extra) -> None:
        if id_ in seen:
            return
        seen.add(id_)
        nodes.append({"id": id_, "kind": kind, "label": label, "column": column, **extra})

    def edge(src: str, dst: str, kind: str) -> None:
        if src in seen and dst in seen:
            edges.append({"from": src, "to": dst, "kind": kind})

    rig = doc.get("rig", {}).get("nodes", [])
    for n in rig:
        node(n["node"], n.get("kind", "part"), n["node"], "part")
    for n in rig:
        if n.get("parent"):
            edge(n["parent"], n["node"], "parent")
    bones = doc.get("skeleton", {}).get("bones", [])
    for b in bones:
        node(b["bone"], "bone", b["bone"], "bone")
    for b in bones:
        edge(b.get("up") or b["layer"], b["bone"], "up" if b.get("up") else "layer")
    for b in doc.get("bindings", []):
        for bone in b.get("bones", []):
            edge(bone, b["node"], "binds")
    for ik in doc.get("iks", []):
        id_ = "ik:" + ik["name"]
        node(id_, "ik", ik["name"], "constraint", nailed=bool(ik.get("nailed")), stretch=bool(ik.get("stretch")))
        for bone in ik.get("bones", []):
            edge(id_, bone, "ik")
    for s in doc.get("springs", []):
        id_ = "spring:" + s["bone"]
        node(id_, "spring", "spring " + s["bone"], "constraint")
        edge(id_, s["bone"], "spring")
    for bone in doc.get("levels", []):
        id_ = "level:" + bone
        node(id_, "level", "independent " + bone, "constraint")
        edge(id_, bone, "level")
    for a in doc.get("actions", []):
        if "@" in a["name"]:
            continue
        node("action:" + a["name"], "action", a["name"], "action", relative=bool(a.get("relative")))
    for d in doc.get("drivers", []):
        edge(d["bone"], "action:" + d["action"], "drives")
    for c in doc.get("controllers", []):
        id_ = "ctl:" + c["name"]
        node(id_, "controller", c["name"], "control", poses=len(c.get("cells", [])))
        moved: set[str] = set()
        names = {cell["action"] for cell in c.get("cells", [])}
        for a in doc.get("actions", []):
            if a["name"] in names:
                moved.update(lane["node"] for lane in a.get("timeline", {}).get("lanes", []))
        for target in sorted(moved):
            edge(id_, target, "poses")
    for d in doc.get("deformers", []):
        id_ = "def:" + d["name"]
        node(id_, "deformer", d["name"], "control", points=len(d.get("points", [])))
        edge(id_, d["node"], "bends")
    for s in doc.get("shapes", []):
        for n in nodes:
            if n["id"] == s["node"]:
                n["kind"] = "shape"
    return {"columns": list(COLUMNS), "nodes": nodes, "edges": edges}
