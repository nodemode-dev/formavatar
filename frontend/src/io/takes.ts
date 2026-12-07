import { api, binary } from './api';
import { live } from './live';

export interface Take { id: string; name: string; seconds: number; rate: number; source: string; clip: string | null; start: number; trim_in: number; trim_out: number; text?: string }

const REFRESH = new Set(['opened', 'closed', 'take_added', 'take_changed', 'take_removed']);

class TakeStore {
  private list: Take[] = [];
  private readonly listeners = new Set<(t: Take[]) => void>();
  private readonly peaks = new Map<string, Promise<number[]>>();
  private readonly audio = new Map<string, Promise<ArrayBuffer | null>>();
  private ticket = 0;
  private started = false;

  takes(): Take[] { return this.list; }

  onChange(fn: (t: Take[]) => void): void { this.listeners.add(fn); }

  start(): void {
    if (this.started) return;
    this.started = true;
    live.on('character', (msg) => { if (REFRESH.has(String(msg.change ?? ''))) void this.reload(); });
    live.onState((s) => { if (s === 'open') void this.reload(); });
    void this.reload();
  }

  waveform(id: string): Promise<number[]> {
    let p = this.peaks.get(id);
    if (!p) {
      p = api.run('take.peaks', { take: id, buckets: 800 }).then((r) => (r as { result?: { peaks?: number[] } }).result?.peaks ?? []);
      this.peaks.set(id, p);
    }
    return p;
  }

  bytes(id: string): Promise<ArrayBuffer | null> {
    let p = this.audio.get(id);
    if (!p) { p = binary('GET', `/api/takes/${id}`); this.audio.set(id, p); }
    return p;
  }

  private async reload(): Promise<void> {
    const ticket = ++this.ticket;
    const status = (await api.run('character.status')) as { result?: { open?: boolean } };
    let list: Take[] = [];
    if (status.result?.open) list = ((await api.run('take.list')) as { result?: { takes?: Take[] } }).result?.takes ?? [];
    if (ticket !== this.ticket) return;
    this.list = list;
    for (const fn of this.listeners) fn(list);
  }
}

export const takeStore = new TakeStore();
