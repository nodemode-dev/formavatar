import { api } from './api';
import { live } from './live';

export interface CharacterNode { id: string; name: string; kind: string; parent: string | null; enabled: boolean; z: number; opacity?: number; blend?: string }
export interface CharacterState {
  open: boolean;
  name?: string | null;
  path?: string | null;
  project?: string | null;
  source?: string | null;
  unsaved?: boolean;
  undo?: number;
  redo?: number;
  tab?: string | null;
  tabs?: CharacterTab[];
}
export interface CharacterTab { id: string; name: string; project: string | null; active: boolean; unsaved: boolean }
export interface CharacterSample { name: string; bytes: number }
export interface CharacterView { state: CharacterState; nodes: CharacterNode[]; changed: Set<string>; whole: boolean }

const WHOLE = new Set(['opened', 'closed', 'undone', 'redone', 'reordered', 'swapped']);

function sourceOf(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const path = [s.formvis, s.psd, s.folder].find((v) => typeof v === 'string');
  return typeof path === 'string' ? path : null;
}

function pickState(msg: Record<string, unknown>): CharacterState {
  return {
    open: msg.open === true,
    name: typeof msg.name === 'string' ? msg.name : null,
    path: typeof msg.path === 'string' ? msg.path : null,
    project: typeof msg.project === 'string' ? msg.project : null,
    source: sourceOf(msg.source),
    unsaved: msg.unsaved === true,
    undo: typeof msg.undo === 'number' ? msg.undo : 0,
    redo: typeof msg.redo === 'number' ? msg.redo : 0,
    tab: typeof msg.tab === 'string' ? msg.tab : null,
    tabs: Array.isArray(msg.tabs) ? (msg.tabs as CharacterTab[]).filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string') : [],
  };
}

class CharacterStore {
  private state: CharacterState = { open: false };
  private nodes: CharacterNode[] = [];
  private readonly listeners = new Set<(v: CharacterView) => void>();
  private loading = 0;
  private settle: () => void = () => undefined;
  readonly ready: Promise<void> = new Promise((resolve) => { this.settle = resolve; });

  view(): CharacterView { return { state: this.state, nodes: this.nodes, changed: new Set(), whole: true }; }

  onChange(fn: (v: CharacterView) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  start(): void {
    live.on('character', (msg) => { this.receive(msg).catch(() => undefined); });
    live.onState((s) => { if (s === 'open') this.reload().catch(() => undefined); });
  }

  async samples(): Promise<CharacterSample[]> {
    const reply = (await api.run('character.samples')) as { result?: { samples?: CharacterSample[] } };
    return reply.result?.samples ?? [];
  }

  private emit(changed: Set<string>, whole: boolean): void {
    const v: CharacterView = { state: this.state, nodes: this.nodes, changed, whole };
    for (const fn of this.listeners) fn(v);
  }

  private async reload(): Promise<void> {
    const ticket = ++this.loading;
    const status = (await api.run('character.status')) as { result?: Record<string, unknown> };
    const state = pickState(status.result ?? {});
    let nodes: CharacterNode[] = [];
    if (state.open) {
      const tree = (await api.run('character.tree')) as { result?: { nodes?: CharacterNode[] } };
      nodes = tree.result?.nodes ?? [];
    }
    if (ticket !== this.loading) return;
    this.state = state;
    this.nodes = nodes;
    this.emit(new Set(nodes.map((n) => n.id)), true);
    this.settle();
  }

  private async receive(msg: Record<string, unknown>): Promise<void> {
    const change = typeof msg.change === 'string' ? msg.change : '';
    if (WHOLE.has(change)) { await this.reload(); return; }
    this.state = pickState(msg);
    const id = typeof msg.node === 'string' ? msg.node : null;
    if (!id) { this.emit(new Set(), false); return; }
    const reply = (await api.run('character.node', { node: id })) as { result?: CharacterNode };
    const row = reply.result;
    const at = row ? this.nodes.findIndex((n) => n.id === row.id) : -1;
    if (row && at >= 0) this.nodes = this.nodes.map((n, i) => (i === at ? row : n));
    this.emit(new Set([id]), false);
  }
}

export const characterStore = new CharacterStore();
