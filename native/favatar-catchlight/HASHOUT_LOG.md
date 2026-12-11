# HASHOUT_LOG · Toonity adapter (native/favatar-catchlight/)

Why the adapter between Toonity and catchlight is the way it is, newest first. Read before editing, and add an entry in the same commit as the change.

## Every call from Toonity into catchlight goes through this crate · 0.16.0 (Cargo.toml, src/lib.rs)

`toonity-core` does Toonity's maths and knows no runtime; catchlight keeps the model, the `.clm` file and the drawing. This crate is the seam: it reads catchlight's rest transforms and node indices, writes the solver's output through the puppet's scratch hooks, and implements the `nodemode.toonity` extension. The engine's native module (`favatar-core`) and the web player (`player-wasm`) both link it, so the Stage, a PNG render and an exported web page pose a character through the same code. It depends on `catchlight-core` alone, pinned exactly at the version `favatar-core` uses, plus `glam` at the version catchlight's types are built on, so a `Vec2` from one is a `Vec2` to the other. It re-exports `toonity_core` so its users name one dependency.
