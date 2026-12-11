# @formavatar/player

FormAvatar's web player. It is catchlight's `@catchlight/player` 0.11.0, with the same API, built from `native/player-wasm`, whose module adds `ToonityStage`: a player whose puppet Toonity can pose.

```ts
import { Player } from '@formavatar/player';
import init, * as wasm from '@formavatar/player/wasm';

await init();
const player = await Player.create(wasm, canvas, clmBytes);
player.toonityApply(
  { nodes: [{ node: 'mg-left-arm-roll-pitch', pivot: [157.7, 673.6] }] },
  { tracks: [{ node: 'mg-left-arm-roll-pitch', channel: 'angle', keys: [{ time: 0, value: 0.6 }] }] },
);
player.toonityClear();
```

`toonityApply` solves the rig and pose with the same solver and adapter the engine uses, so a pose looks the same on the Stage, in a rendered PNG and in an exported page. With catchlight's own module in place of FormAvatar's, `toonity` is false and the Toonity calls throw.

The package is private to FormAvatar and is not published. The frontend links it as `file:../native/player-wasm/npm`, and `dist/` is committed, so building FormAvatar needs no Rust WebAssembly toolchain. Rebuild `dist/` with `./setup/build_player` after changing `native/player-wasm`, `native/favatar-catchlight`, `native/toonity-core` or `src/`.

The TypeScript in `src/` is catchlight's (`packages/player/src` at 0.11.0, commit d6aab4a), Copyright (c) 2026 The catchlight authors, used under the Apache License 2.0; `player.ts`, `wasm.ts` and `index.ts` are modified and say so at the top. `LICENSE-APACHE`, `LICENSE-MIT` and `THIRD-PARTY-NOTICES.md` are catchlight's, carried unchanged.
