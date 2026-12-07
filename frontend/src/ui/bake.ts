import { api, ApiError } from '../io/api';
import { notice, noticeError } from './notice';

interface Baked { clip: string; mode: string; frames: number; keys: Record<string, number> }

export async function bakeTake(id: string): Promise<void> {
  let reply: { result?: Baked };
  try {
    reply = (await api.run('take.bake', { take: id, mode: 'visemes' })) as { result?: Baked };
  } catch (first) {
    if (!(first instanceof ApiError) || !/visemes/.test(first.message)) { noticeError(first); return; }
    try {
      reply = (await api.run('take.bake', { take: id, mode: 'mouth' })) as { result?: Baked };
    } catch (second) {
      noticeError(second);
      return;
    }
  }
  const r = reply.result;
  if (!r) return;
  const keys = Object.entries(r.keys).map(([lane, n]) => `${lane} ${n}`).join(', ');
  notice(`Baked into ${r.clip} over ${r.frames} frames: ${keys} keys.`, 'ok');
}
