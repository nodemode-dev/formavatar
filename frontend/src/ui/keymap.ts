import { store, stored } from './dom';

export const DEFAULT_KEYS: Record<string, string> = {
  'e:project.save': 'Mod+S',
  'e:project.open': 'Mod+O',
  'e:character.open': 'Mod+Shift+O',
  'e:character.save': 'Mod+Alt+S',
  'e:character.close': 'Mod+Shift+W',
  'e:clip.new': 'Mod+Alt+N',
  'e:clip.duplicate': 'Mod+D',
  'e:motion.add': 'Mod+Shift+M',
  'e:look.apply': 'Mod+Shift+L',
  'e:take.import': 'Mod+Shift+I',
  'e:character.check': 'Mod+Shift+K',
  'w:rig.open': 'Mod+Shift+N',
  'w:timeline.play': 'Space',
  'w:timeline.start': 'Home',
  'w:timeline.end': 'End',
  'w:timeline.prev_frame': ',',
  'w:timeline.next_frame': '.',
  'w:timeline.prev_key': 'Shift+,',
  'w:timeline.next_key': 'Shift+.',
  'w:timeline.loop': 'Shift+L',
  'w:timeline.slower': 'Shift+[',
  'w:timeline.faster': 'Shift+]',
  'w:timeline.ease_in_out': 'E',
  'w:timeline.ease_clear': 'Shift+E',
  'w:workspace.animate': 'Alt+1',
  'w:workspace.layers_and_mesh': 'Alt+2',
  'w:workspace.character': 'Alt+3',
  'w:workspace.voice': 'Alt+4',
  'w:workspace.toonity': 'Alt+5',
  'w:dock.toggle': 'Mod+J',
  'w:theme.toggle': 'Mod+Shift+T',
  'w:help.check': 'F1',
};

const KEY = 'formavatar.keys';
const listeners = new Set<() => void>();

function load(): Record<string, string> {
  try {
    const raw = JSON.parse(stored(KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  } catch {
    return {};
  }
}

let custom = load();

export function keysFor(id: string, given?: string): string | undefined {
  if (id in custom) return custom[id] || undefined;
  return DEFAULT_KEYS[id] ?? given;
}

export function isCustom(id: string): boolean {
  return id in custom;
}

export function setKeys(id: string, combo: string, freed: string[] = []): void {
  for (const other of freed) if (other !== id) custom[other] = '';
  custom[id] = combo;
  save();
}

export function resetKeys(id?: string): void {
  if (id) delete custom[id];
  else custom = {};
  save();
}

export function onKeys(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function save(): void {
  store(KEY, JSON.stringify(custom));
  for (const fn of listeners) fn();
}
