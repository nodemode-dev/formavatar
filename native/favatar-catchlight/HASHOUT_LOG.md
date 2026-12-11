# HASHOUT_LOG · Toonity adapter (native/favatar-catchlight/)

Why the adapter between Toonity and catchlight is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## World matrices become scratch transforms through the character's own tree · 0.18.0 (src/adapter.rs, src/lib.rs)

From 0.18.0 the solver gives each node a world matrix in the rest pose's space, the motion Toonity wants it to make, and its own tree need not match the character's. The adapter places each node so that its world in catchlight is that motion applied to where the art sits now: `desired = D * B`, where `B` is the node's world on a clone of the puppet ticked with no Toonity scratch (the baseline, which still includes every param binding, so a Toonity pose rides on the character's own breathing and looks). The scratch transform is the node's local in its catchlight parent's actual frame, `parent^-1 * desired`, split by `Affine::parts` into translate, turn and scales; the parent's actual frame is its own placed matrix when Toonity placed it, or its baseline carried by the nearest placed ancestor. Nodes are placed shallowest first so a parent's frame is known before its children. This replaces 0.17.0's `scratch_for`, which composed a turn about a pivot with the rest transform and could not follow a parent.

A node Toonity leaves at rest is written only when a placed catchlight ancestor would otherwise drag it along, so a part reparented in Toonity stays where Toonity says. catchlight has no shear, so a sheared node's remainder `[[1, k/sx], [0, 1]]` goes on its mesh as vertex offsets (parts and mesh groups only). Opacity is the node's own opacity times Toonity's; catchlight keeps opacity only on parts and composites, so a group or a switch drawing that is a group fades by writing opacity to every part under it that Toonity does not place itself. A draw-order nudge is added to the node's own z. The rest x and y tilts are kept.

## World matrices become scratch transforms · removed 0.17.0 code
`scratch_for(rest, t)` and its private `turn` helper are gone with the pivot-and-turn output they served.

## local_point turns a point on the screen into a node's own frame · 0.17.0 (src/adapter.rs)

Pivots are kept in the node's own frame, but a person (or an agent reading the mesh, which comes back in world units) points at a joint in world units. `local_point` ticks a clone of the puppet, takes the node's world matrix from `Puppet::transforms`, and maps the point back through its inverse, refusing a matrix with no inverse (a node scaled to nothing). The clone keeps the live puppet's fold untouched, as `favatar-core`'s mesh readout does.

## The nodemode.toonity extension: version 1, a reference table and an empty object · 0.17.0 (src/extension.rs)

The rig rides in the character, so a Toonity-rigged character opens in the Avatar workspaces and keeps its rig through a rename. catchlight's typed extensions give exactly that: a vendor key (`nodemode.toonity`), a version, a table of every id the data names, which catchlight rewrites on every rename and marks on every removal without reading the payload, and a payload it carries as stored. Version 1's payload is an empty JSON object; later phases add fields to it and ids to the table, never ids inside the payload, so renames keep working without this crate's help. A payload that is not a JSON object is refused as unreadable rather than replaced, so a newer or damaged file is not overwritten with an empty one. Fields this build does not know are kept as read.

`mark` adds the extension when it is absent and reports whether it did, and leaves an existing one alone after checking it reads. `present` gives the version a model carries, 0 when the key is there but the data does not read, and nothing when it is absent.

## The adapter turns a node about its pivot by writing an absolute transform about its origin · 0.17.0 (src/adapter.rs)

catchlight turns a node about its origin, and a scratch transform replaces the folded translation, rotation and scale rather than adding to them. The solver speaks in pivots, so `scratch_for` works out the absolute transform that puts the node where a turn about its pivot would. catchlight builds a node's matrix as translate, then rotate (Euler XYZ), then scale (`Transform::to_matrix`, glam's `from_scale_rotation_translation`), so with the rest transform `t0, r0, s0` and the pivot `p` in the node's own frame: the pivot in the parent's frame is `P = t0 + R(r0)(s0 p)`; scaling by `k` about the pivot moves the origin to `t1 = t0 + R(r0)(s0 (p - k p))` and the scale to `s0 k`; turning by `a` about `P` moves it to `P + R(a)(t1 - P)` and the angle to `r0 + a`; the move is added last, in the parent's frame. Only the z rotation turns; x and y tilt and the z translation are kept from rest. Checked numerically against catchlight's own matrix: the pivot lands within 1e-6 of where it was under any turn and scale, another point turns by exactly the angle, and a rest transform comes back unchanged.

The base is the model's rest transform, not the folded one, because the puppet keeps no copy of what the bindings fold produced once a scratch is laid over it. A node that a param binding also moves (a turn param on an arm) is therefore posed from rest while Toonity holds it; Phase 1, where Toonity owns transforms for the nodes it rigs, keeps this honest.

`apply` writes every transform and every offset set in the output, and reports each node it found and each it did not (`missing`): an id the model lacks, or a deform on a node that is not a part or a mesh group. After deforms it calls `combine_deforms`, which a tick would do, so a render straight after sees them. `clear` ends the scratch on exactly the nodes named, so Toonity never clears an edit the Mesh workspace owns.

## Every call from Toonity into catchlight goes through this crate · 0.17.0 (Cargo.toml, src/lib.rs)

`toonity-core` does Toonity's maths and knows no runtime; catchlight keeps the model, the `.clm` file and the drawing. This crate is the seam: it reads catchlight's rest transforms and node indices, writes the solver's output through the puppet's scratch hooks, and implements the `nodemode.toonity` extension. The engine's native module (`favatar-core`) and the web player (`player-wasm`) both link it, so the Stage, a PNG render and an exported web page pose a character through the same code. It depends on `catchlight-core` alone, pinned exactly at the version `favatar-core` uses, plus `glam` at the version catchlight's types are built on, so a `Vec2` from one is a `Vec2` to the other. It re-exports `toonity_core` so its users name one dependency.
