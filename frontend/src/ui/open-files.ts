import { runCommand } from './run';

type Holder = { __formavatarOpen?: string[]; formavatarOpenProjects?: () => void };

const holder = window as unknown as Holder;
let busy: Promise<void> = Promise.resolve();

holder.formavatarOpenProjects = (): void => {
  const waiting = holder.__formavatarOpen ?? [];
  holder.__formavatarOpen = [];
  const last = waiting.filter((p) => typeof p === 'string' && p.toLowerCase().endsWith('.fav')).pop();
  if (!last) return;
  busy = busy.then(async () => { await runCommand('project.open', { path: last }); });
};

if (holder.__formavatarOpen?.length) holder.formavatarOpenProjects();

/** What a file dropped on the window does, by its kind: open a project or a character, rig a drawing, import a take. */
const DROPS: Array<[RegExp, string]> = [[/\.fav$/i, 'project.open'], [/\.clm$/i, 'character.open'], [/\.(fvd|fmv)$/i, 'rig.formvis'], [/\.psd$/i, 'rig.psd'], [/\.wav$/i, 'take.import']];

export function openDropped(paths: string[]): void {
  for (const path of paths) {
    const hit = DROPS.find(([rx]) => rx.test(path));
    if (hit) busy = busy.then(async () => { await runCommand(hit[1], { path }); });
  }
}

(window as unknown as { formavatarOpenFiles?: (paths: string[]) => void }).formavatarOpenFiles = openDropped;

if ('__TAURI_INTERNALS__' in window) {
  void import('@tauri-apps/api/webview').then(({ getCurrentWebview }) => getCurrentWebview().onDragDropEvent((e) => {
    if (e.payload.type === 'drop') openDropped(e.payload.paths);
  })).catch(() => undefined);
}
