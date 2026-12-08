import { Player, type PlayerModule } from '@catchlight/player';
import init, * as wasm from '@catchlight/player/wasm';

interface Pack { bytes: number; sha256: string; data: string }
declare global { interface Window { FORMAVATAR_PACKS?: Record<string, Pack> } }

async function bytesOf(name: string): Promise<Uint8Array> {
  const pack = window.FORMAVATAR_PACKS?.[name];
  if (!pack) throw new Error(`The ${name} pack did not load; keep the demo folder beside this page.`);
  const reply = await fetch(`data:application/octet-stream;base64,${pack.data}`);
  const out = new Uint8Array(await reply.arrayBuffer());
  if (out.length !== pack.bytes) throw new Error(`The ${name} pack is ${out.length} bytes, not ${pack.bytes}.`);
  return out;
}

let runtime: Promise<PlayerModule> | null = null;

/** The catchlight runtime, from the runtime pack: the same WASM player FormAvatar's Stage draws with. */
export function playerRuntime(): Promise<PlayerModule> {
  runtime ??= bytesOf('runtime').then(async (code) => {
    await init({ module_or_path: code });
    return wasm as unknown as PlayerModule;
  });
  return runtime;
}

/** The sample character the demos open on. */
export function sampleCharacter(): Promise<Uint8Array> {
  return bytesOf('han-chuan');
}

export async function openPlayer(canvas: HTMLCanvasElement, clm: Uint8Array): Promise<Player> {
  const module = await playerRuntime();
  return Player.create(module, canvas, clm, { background: 'transparent' });
}
