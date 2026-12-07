import { api } from './api';
import { live } from './live';

export interface ClipLane { kind: string; target: string; ease: string; keys: [number, number][] }
export interface ClipView { name: string; rate: number; frames: number; seconds: number; loop: [number, number]; lanes: ClipLane[] }
export interface ClipsState { open: boolean; names: string[]; current: ClipView | null }

const KEY = 'formavatar.clip';
const REFRESH = new Set(['opened', 'closed', 'clip_set', 'clip_removed', 'undone', 'redone']);

class ClipStore {
  private state: ClipsState = { open: false, names: [], current: null };
  private readonly listeners = new Set<(s: ClipsState) => void>();
  private chosen: string | null = null;
  private ticket = 0;
  private started = false;

  view(): ClipsState { return this.state; }

  onChange(fn: (s: ClipsState) => void): void { this.listeners.add(fn); }

  start(): void {
    if (this.started) return;
    this.started = true;
    try { this.chosen = localStorage.getItem(KEY); } catch { this.chosen = null; }
    live.on('character', (msg) => {
      const change = String(msg.change ?? '');
      if (!REFRESH.has(change)) return;
      if (change === 'clip_set' && typeof msg.clip === 'string') this.chosen = msg.clip;
      void this.reload();
    });
    live.onState((s) => { if (s === 'open') void this.reload(); });
    void this.reload();
  }

  choose(name: string | null): void {
    this.chosen = name;
    try { if (name) localStorage.setItem(KEY, name); } catch { this.chosen = name; }
    void this.reload();
  }

  async reload(): Promise<void> {
    const ticket = ++this.ticket;
    const status = (await api.run('character.status')) as { result?: { open?: boolean } };
    if (!status.result?.open) {
      if (ticket === this.ticket) this.emit({ open: false, names: [], current: null });
      return;
    }
    const list = (await api.run('clip.list')) as { result?: { clips?: { name: string }[] } };
    const names = (list.result?.clips ?? []).map((c) => c.name);
    const name = this.chosen && names.includes(this.chosen) ? this.chosen : (names[0] ?? null);
    let current: ClipView | null = null;
    if (name) current = ((await api.run('clip.get', { clip: name })) as { result?: ClipView }).result ?? null;
    if (ticket !== this.ticket) return;
    this.emit({ open: true, names, current });
  }

  private emit(s: ClipsState): void {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }
}

export const clipStore = new ClipStore();
