import type { Player } from '@catchlight/player';
import { label, q, setClass, setText, startShell } from './kit/shell';

const SIDE = `<div class="demo-tabs" role="tablist"><button type="button" class="is-active" data-tab="pose">Pose</button><button type="button" data-tab="faces">Faces</button><button type="button" data-tab="clips">Clips</button></div>
<div class="demo-pane" data-pane="pose"><div class="demo-row"><button class="ui-btn ui-btn-ghost demo-reset" type="button"><span>Reset the pose</span></button></div><div class="demo-controls"></div></div>
<div class="demo-pane" data-pane="faces" hidden><p class="demo-head">Expressions</p><div class="demo-chips demo-expr"></div><p class="demo-head">Mouth shapes</p><div class="demo-chips demo-visemes"></div><p class="demo-note">An expression eases in over the one before; pick it again to ease back out. A mouth shape holds while it is lit.</p></div>
<div class="demo-pane" data-pane="clips" hidden><p class="demo-head">The character's clips</p><div class="demo-chips demo-clips"></div><p class="demo-note demo-playing">Nothing is playing.</p><button class="ui-btn ui-btn-ghost demo-stop" type="button"><span>Stop</span></button></div>`;

const shell = startShell({ page: 'perform', side: SIDE });
const side = shell.side;
const controls = q(side, '.demo-controls');

for (const tab of Array.from(side.querySelectorAll<HTMLButtonElement>('.demo-tabs button'))) {
  tab.addEventListener('click', () => {
    for (const t of Array.from(side.querySelectorAll('.demo-tabs button'))) setClass(t, 'is-active', t === tab);
    for (const p of Array.from(side.querySelectorAll<HTMLElement>('.demo-pane'))) p.hidden = p.dataset.pane !== tab.dataset.tab;
  });
}

const ROW = '<div class="ui-pose-row"><label class="ui-pose-name"></label><input class="ui-range" type="range" min="-1" max="1" step="0.01" value="0"><input class="ui-num" type="number" min="-1" max="1" step="0.01" value="0"></div>';

function paintRow(range: HTMLInputElement, num: HTMLInputElement, v: number): void {
  range.value = String(v);
  if (document.activeElement !== num) num.value = v.toFixed(2);
  range.style.setProperty('--fill', `${((v + 1) / 2) * 100}%`);
}

function chips(host: HTMLElement, names: string[], onPick: (name: string, button: HTMLButtonElement) => void): void {
  host.replaceChildren(...names.map((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ui-btn';
    b.textContent = label(n);
    b.addEventListener('click', () => onPick(n, b));
    return b;
  }));
}

shell.onPlayer((p: Player) => {
  const rows = p.controls().map((name) => {
    const row = document.createElement('template');
    row.innerHTML = ROW;
    const r = row.content.firstElementChild as HTMLElement;
    setText(q(r, '.ui-pose-name'), label(name));
    const range = q<HTMLInputElement>(r, '.ui-range');
    const num = q<HTMLInputElement>(r, '.ui-num');
    range.setAttribute('aria-label', label(name));
    num.setAttribute('aria-label', `${label(name)} value`);
    paintRow(range, num, 0);
    const set = (v: number): void => { const c = Math.max(-1, Math.min(1, v)); paintRow(range, num, c); p.setControl(name, Math.abs(c) < 1e-3 ? undefined : c); };
    range.addEventListener('input', () => set(Number(range.value)));
    num.addEventListener('change', () => set(Number(num.value)));
    return { r, reset: () => { paintRow(range, num, 0); p.setControl(name, undefined); } };
  });
  controls.replaceChildren(...rows.map((x) => x.r));
  q(side, '.demo-reset').onclick = () => { for (const x of rows) x.reset(); };

  let shown: string | undefined;
  const expr = q(side, '.demo-expr');
  chips(expr, p.expressions(), (name, b) => {
    shown = shown === name ? undefined : name;
    p.express(shown, { weight: 1, fade: 0.35 });
    for (const o of Array.from(expr.children)) setClass(o, 'is-active', o === b && shown !== undefined);
  });
  const vis = q(side, '.demo-visemes');
  chips(vis, p.visemes(), (name, b) => {
    const on = !b.classList.contains('is-active');
    for (const o of Array.from(vis.children)) setClass(o, 'is-active', false);
    for (const v of p.visemes()) p.setVisemeWeight(v, undefined);
    if (on) { p.setVisemeWeight(name, 1); setClass(b, 'is-active', true); }
  });

  const playing = q(side, '.demo-playing');
  const clipHost = q(side, '.demo-clips');
  chips(clipHost, p.clips(), (name, b) => {
    if (p.play(name)) {
      for (const o of Array.from(clipHost.children)) setClass(o, 'is-active', o === b);
      setText(playing, `Playing ${name}.`);
      shell.say(`Playing ${name}`);
    }
  });
  q(side, '.demo-stop').onclick = () => {
    p.stop();
    for (const o of Array.from(clipHost.children)) setClass(o, 'is-active', false);
    setText(playing, 'Nothing is playing.');
  };
  const idle = p.clips().find((c) => c === 'idle');
  if (idle) (clipHost.children[p.clips().indexOf(idle)] as HTMLButtonElement | undefined)?.click();
});
