export type View = 'home' | 'character';

const listeners = new Set<(v: View) => void>();
let root: HTMLElement | null = null;

export function bindViews(app: HTMLElement): void {
  root = app;
}

export function currentView(): View {
  return root?.dataset.view === 'character' ? 'character' : 'home';
}

export function showView(v: View): void {
  if (!root || root.dataset.view === v) return;
  root.dataset.view = v;
  for (const fn of listeners) fn(v);
}

export function onView(fn: (v: View) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
