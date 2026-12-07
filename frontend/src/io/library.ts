import { api } from './api';
import { live } from './live';

export interface LibraryEntry { path: string; name: string; opened: number; pinned: boolean; exists: boolean; thumb: string }
export interface Library { recent: LibraryEntry[]; trash: LibraryEntry[]; loaded: boolean }

class LibraryStore {
  private current: Library = { recent: [], trash: [], loaded: false };
  private readonly listeners = new Set<(l: Library) => void>();
  private ticket = 0;
  private settle: () => void = () => undefined;
  readonly ready: Promise<void> = new Promise((resolve) => { this.settle = resolve; });

  get value(): Library { return this.current; }

  onChange(fn: (l: Library) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  start(): void {
    live.on('library', () => { this.reload().catch(() => undefined); });
    live.onState((s) => { if (s === 'open') this.reload().catch(() => undefined); });
  }

  async reload(): Promise<void> {
    const ticket = ++this.ticket;
    const reply = (await api.run('library.recent')) as { result?: { recent?: LibraryEntry[]; trash?: LibraryEntry[] } };
    if (ticket !== this.ticket) return;
    this.current = { recent: reply.result?.recent ?? [], trash: reply.result?.trash ?? [], loaded: true };
    for (const fn of this.listeners) fn(this.current);
    this.settle();
  }
}

export const libraryStore = new LibraryStore();
