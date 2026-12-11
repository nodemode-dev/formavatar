import { notice } from './notice';

export interface EntryStatus { outcome: string; appimage: boolean; enabled: boolean; path: string }

let known: EntryStatus | null = null;
const listeners = new Set<(s: EntryStatus) => void>();

const inDesktop = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function ask(cmd: string, args?: Record<string, unknown>): Promise<EntryStatus | null> {
  if (!inDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    known = await invoke<EntryStatus>(cmd, args);
  } catch {
    return known;
  }
  for (const fn of listeners) fn(known);
  return known;
}

export const entryKnown = (): EntryStatus | null => known;

export function onEntry(fn: (s: EntryStatus) => void): void {
  listeners.add(fn);
  if (known) fn(known);
}

export async function setEntry(on: boolean): Promise<EntryStatus | null> {
  const before = known?.enabled;
  const after = await ask('desktop_entry_set', { on });
  if (after && after.enabled !== on && before !== undefined) notice('The applications menu entry could not be changed.', 'error');
  return after;
}

export async function announceEntry(): Promise<void> {
  const status = await ask('desktop_entry_status');
  if (status?.outcome !== 'added') return;
  notice('FormAvatar was added to your applications menu. You can remove it now or turn this off at any time in Preferences.', 'info', { label: 'Remove', run: () => void setEntry(false) });
}
