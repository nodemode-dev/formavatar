# Demo credits

| File in the demo | What it is | Source | Licence | What was changed |
| --- | --- | --- | --- | --- |
| `assets/media/han-chuan.js` | han-chuan, a catchlight sample character | hyperlogue/catchlight, `assets/characters/han-chuan.clm` at commit c6bb2f4, 7,459,710 bytes; the same file FormAvatar ships as `backend/app/data/characters/han-chuan.clm` | CC0-1.0 | None; base64-encoded into a script, sha256 checked by `scripts/demo_packs.py` |
| `assets/media/runtime.js` | FormAvatar's web player's WASM runtime: catchlight's player 0.11.0 with Toonity's solver | `native/player-wasm/npm/dist/wasm/player_bg.wasm`, built from catchlight at commit d6aab4a and this repository | MIT OR Apache-2.0, used under Apache-2.0 (catchlight); Apache-2.0 (FormAvatar) | None; base64-encoded into a script |
| `assets/demo.js` | The page, with `@formavatar/player`'s JavaScript bundled in | this repository, and catchlight's `packages/player` 0.11.0 as `native/player-wasm/npm` carries it | Apache-2.0; catchlight's part MIT OR Apache-2.0 | Bundled by Vite; `player.ts`, `wasm.ts` and `index.ts` modified by FormAvatar and marked |
| Inter and JetBrains Mono, inlined in `assets/demo.css` | Fonts | `@fontsource/inter` 5.3.0 and `@fontsource/jetbrains-mono` 5.3.0 | OFL-1.1 | Latin subsets only |

The interface, the icons and the FormAvatar mark are the application's own (see `NOTICE.md` at the repository root).
