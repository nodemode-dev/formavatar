import type { PlayerModule } from '@catchlight/player';

let ready: Promise<PlayerModule> | null = null;

export function playerRuntime(): Promise<PlayerModule> {
  ready ??= import('@catchlight/player/wasm').then(async (wasm) => {
    await wasm.default();
    return wasm as unknown as PlayerModule;
  });
  ready.catch(() => { ready = null; });
  return ready;
}
