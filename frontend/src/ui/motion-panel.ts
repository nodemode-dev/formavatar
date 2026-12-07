import { api } from '../io/api';
import { live } from '../io/live';
import { onCharacterView } from './character-view';
import { el, patchList, q, setHidden, setText } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { flip, onTools, tools } from './stage-tools';

interface MotionRow { id: string; name: string; period: number; damping: number; param: string | null }

const VIEW = `<div class="ui-group-bar"><input class="ui-input ui-motion-find" type="search" placeholder="Find a moving part" aria-label="Find a moving part"><button class="ui-icon-btn ui-motion-play" type="button"></button></div>
<div class="ui-motion-head" aria-hidden="true"><span>Part</span><span>Period s</span><span>Damping</span></div>
<ol class="ui-motion-list" aria-label="Moving parts"></ol>
<div class="ui-group-empty" data-empty="none" hidden>This character has no moving parts.</div>`;

const ROW = `<li class="ui-motion-row"><span class="ui-motion-name"></span><input class="ui-num" type="number" min="0.02" max="10" step="0.05" data-field="period"><input class="ui-num" type="number" min="0" max="4" step="0.05" data-field="damping"></li>`;

function label(name: string): string {
  return name.replace(/_/g, ' ');
}

onCharacterView(({ motion }) => {
  motion.innerHTML = VIEW;
  const list = q<HTMLOListElement>(motion, '.ui-motion-list');
  const find = q<HTMLInputElement>(motion, '.ui-motion-find');
  const none = q(motion, '[data-empty="none"]');
  const play = q<HTMLButtonElement>(motion, '.ui-motion-play');
  let rows: MotionRow[] = [];
  let ticket = 0;

  const paint = (): void => {
    const text = find.value.trim().toLowerCase();
    const shown = text ? rows.filter((r) => r.name.toLowerCase().includes(text)) : rows;
    setHidden(none, rows.length > 0);
    patchList(list, shown, {
      key: (r) => r.id,
      create: () => el(ROW),
      update: (row, r) => {
        setText(q(row, '.ui-motion-name'), label(r.name));
        row.title = r.param ? `${r.id} drives ${r.param}` : r.id;
        for (const [field, value] of [['period', r.period], ['damping', r.damping]] as const) {
          const input = q<HTMLInputElement>(row, `[data-field="${field}"]`);
          const text2 = String(Math.round(value * 100) / 100);
          if (document.activeElement !== input && input.value !== text2) input.value = text2;
          input.setAttribute('aria-label', `${label(r.name)} ${field}`);
        }
      },
    });
  };

  const load = async (): Promise<void> => {
    const t = ++ticket;
    const status = (await api.run('character.status')) as { result?: { open?: boolean } };
    if (!status.result?.open) { rows = []; if (t === ticket) paint(); return; }
    const reply = (await api.run('character.motion')) as { result?: { motion?: MotionRow[] } };
    if (t !== ticket) return;
    rows = reply.result?.motion ?? [];
    paint();
  };

  list.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const row = input.closest<HTMLElement>('.ui-motion-row');
    const r = rows.find((x) => x.id === row?.dataset.key);
    if (!r) return;
    const period = Number(q<HTMLInputElement>(row as HTMLElement, '[data-field="period"]').value);
    const damping = Number(q<HTMLInputElement>(row as HTMLElement, '[data-field="damping"]').value);
    if (!Number.isFinite(period) || !Number.isFinite(damping)) return;
    void runCommand('character.set_motion', { node: r.id, period, damping });
  });
  find.addEventListener('input', paint);

  const paintPlay = (): void => {
    const on = tools().motion;
    play.innerHTML = icon(on ? 'pause' : 'play');
    play.title = on ? 'Pause the moving parts' : 'Let the moving parts sway';
    play.setAttribute('aria-label', play.title);
  };
  play.addEventListener('click', () => flip('motion'));
  onTools(paintPlay);
  paintPlay();

  live.on('character', (msg) => {
    const change = String(msg.change ?? '');
    if (['opened', 'closed', 'motion', 'undone', 'redone'].includes(change)) void load();
  });
  live.onState((s) => { if (s === 'open') void load(); });
  void load();
});
