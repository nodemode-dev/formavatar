import { Dialog } from './dialogs';
import { el } from './dom';
import { takeOpen } from './take';

type Action = 'ready' | 'ask' | 'close' | 'stay';

const mayClose = (): Promise<boolean> => new Promise((done) => {
  const dialog = new Dialog('Close while recording?', 'confirm');
  const keep = el<HTMLButtonElement>('<button class="ui-btn ui-btn-ghost" type="button">Keep recording</button>');
  const close = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button">Close</button>');
  dialog.body.append(el('<p class="ui-note">The take so far is not saved. Closing now loses it.</p>'));
  dialog.foot.append(keep, close);
  keep.addEventListener('click', () => dialog.close());
  close.addEventListener('click', () => { done(true); dialog.close(); });
  dialog.onClose = () => { dialog.scrim.remove(); done(false); };
  dialog.open(keep);
});

async function guardClose(): Promise<void> {
  const [{ listen }, { invoke }] = await Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/core')]);
  const tell = (action: Action): Promise<void> => invoke('close_guard', { action });
  let asking = false;
  await listen('formavatar-close-requested', () => {
    if (asking) return;
    asking = true;
    const asked = takeOpen() ? tell('ask').catch(() => undefined).then(mayClose) : Promise.resolve(true);
    void asked.then((ok) => tell(ok ? 'close' : 'stay')).catch(() => undefined).finally(() => { asking = false; });
  });
  await tell('ready');
}

if ('__TAURI_INTERNALS__' in window) void guardClose().catch(() => undefined);
