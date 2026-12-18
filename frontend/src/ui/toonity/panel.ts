import { api } from '../../io/api';
import { catalogue } from '../../io/catalogue';
import { live } from '../../io/live';
import { onCharacterView } from '../character-view';
import { el, q, setDisabled, setText } from '../dom';
import { invoke, runCommand } from '../run';
import { DOCK_WORKSPACE, TOONITY_WORKSPACE, ToonityOverlay } from './overlay';
import { ToonityTools, shareTools } from './tools';

interface ToonityState { extension?: number | null; posed?: string[]; rig?: object | null }

const VIEW = `<div class="tn-panel">
<p class="tn-panel-status" role="status"></p>
<p class="tn-panel-posed"></p>
<div class="tn-panel-actions">
<button class="ui-btn" type="button" data-act="mark">Make Toonity Character</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="clear">Clear the Pose</button>
</div>
<div class="tn-panel-actions">
<button class="ui-btn ui-btn-ghost" type="button" data-act="open">Open .ftoon</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="save">Save as .ftoon</button>
</div>
<p class="tn-panel-note">Toonity rigs this character as a cut-out puppet: build it in the Puppet panel, add bones, bindings, limits and colliders in the Bones panel, and key it in Animate mode. A pose set by an agent or by toonity.apply also shows here, on the Stage and in exports.</p>
</div>`;

onCharacterView(({ dock, stage }) => {
  const root = el(VIEW);
  const status = q(root, '.tn-panel-status');
  const posed = q(root, '.tn-panel-posed');
  const mark = q<HTMLButtonElement>(root, '[data-act="mark"]');
  const clear = q<HTMLButtonElement>(root, '[data-act="clear"]');
  const overlay = new ToonityOverlay(stage.root);
  let ticket = 0;

  const paint = (s: ToonityState | null): void => {
    const version = s?.extension ?? null;
    const nodes = s?.posed ?? [];
    setText(status, s === null ? 'No character is open.' : version ? `A Toonity character (rig format ${version}).` : 'Not a Toonity character yet.');
    setText(posed, nodes.length ? `Posing ${nodes.length} node${nodes.length === 1 ? '' : 's'}: ${nodes.slice(0, 3).join(', ')}${nodes.length > 3 ? ', ...' : ''}` : 'No Toonity pose.');
    setDisabled(mark, s === null || Boolean(version));
    setDisabled(clear, nodes.length === 0);
  };

  const load = async (): Promise<void> => {
    const t = ++ticket;
    try {
      const reply = (await api.run('toonity.state')) as { result?: ToonityState };
      if (t === ticket) paint(reply.result ?? null);
    } catch {
      if (t === ticket) paint(null);
    }
  };

  root.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'mark') void runCommand('toonity.mark');
    if (act === 'clear') void runCommand('toonity.clear');
    const picked = act === 'open' ? catalogue.find('toonity.ftoon_open') : act === 'save' ? catalogue.find('toonity.ftoon_save') : undefined;
    if (picked) invoke(picked);
  });

  live.on('toonity', (msg) => paint(msg as ToonityState));
  live.on('character', (msg) => { if (msg.change === 'opened' || msg.change === 'closed' || msg.change === 'undone' || msg.change === 'redone') void load(); });
  const tools = new ToonityTools(overlay, stage);
  shareTools(tools);
  dock.el.addEventListener(DOCK_WORKSPACE, (e) => tools.show((e as CustomEvent<string>).detail === TOONITY_WORKSPACE));
  tools.show(dock.workspace === TOONITY_WORKSPACE);
  dock.register('toonity', 'Toonity', () => ({ id: 'toonity', title: 'Toonity', el: root, shown: () => void load() }));
});
