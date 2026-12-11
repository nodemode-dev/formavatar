import type { PlayerModule } from '@formavatar/player';

let ready: Promise<PlayerModule> | null = null;

export function playerRuntime(): Promise<PlayerModule> {
  ready ??= import('@formavatar/player/wasm').then(async (wasm) => {
    await wasm.default();
    return wasm as unknown as PlayerModule;
  });
  ready.catch(() => { ready = null; });
  return ready;
}
