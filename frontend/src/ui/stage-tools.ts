import { store, stored } from './dom';

export type Tool = 'pick' | 'pan';
export type Toggle = 'look' | 'blink' | 'motion' | 'zones' | 'mesh';

interface ToolState { tool: Tool; look: boolean; blink: boolean; motion: boolean; zones: boolean; mesh: boolean }

const KEY = 'formavatar.stageTools';
const listeners = new Set<(s: ToolState) => void>();

function read(): ToolState {
  const base: ToolState = { tool: 'pick', look: false, blink: true, motion: true, zones: false, mesh: false };
  try {
    const saved = JSON.parse(stored(KEY) ?? '{}') as Partial<ToolState>;
    return { ...base, ...saved, tool: saved.tool === 'pan' ? 'pan' : 'pick' };
  } catch {
    return base;
  }
}

let state = read();

export function tools(): ToolState {
  return state;
}

export function onTools(fn: (s: ToolState) => void): void {
  listeners.add(fn);
}

function set(next: ToolState): void {
  state = next;
  store(KEY, JSON.stringify(state));
  for (const fn of listeners) fn(state);
}

export function useTool(tool: Tool): void {
  if (state.tool !== tool) set({ ...state, tool });
}

export function flip(toggle: Toggle): void {
  set({ ...state, [toggle]: !state[toggle] });
}
