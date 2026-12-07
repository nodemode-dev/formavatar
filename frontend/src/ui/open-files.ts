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
