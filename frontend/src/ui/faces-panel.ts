import { poseStore, type PoseView } from '../io/pose';
import { onCharacterView } from './character-view';
import { el, patchList, q, setAttr, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import type { Stage } from './stage';
import { clipStore } from '../io/clips';
import { notice } from './notice';
import { time } from './tl-clock';

const VIEW = `<div class="ui-group-bar"><span class="ui-faces-fade-label">Fade</span><input class="ui-num ui-faces-fade" type="number" min="0" max="5" step="0.1" value="0.4" aria-label="Fade in seconds"><span class="ui-faces-unit">s</span><span class="ui-grow"></span><button class="ui-btn ui-btn-ghost" type="button" data-act="clear">Neutral</button></div>
<ol class="ui-faces-list" aria-label="Expressions"></ol>
<div class="ui-group-empty" data-empty="none" hidden>No expressions yet. Pose the face, then keep it as one below.</div>
<div class="ui-group-empty" data-empty="closed">Open a character to see its expressions.</div>
<form class="ui-faces-new" hidden><input class="ui-input" type="text" maxlength="64" placeholder="Name, such as happy" aria-label="New expression name"><button class="ui-btn" type="submit">${icon('add')}<span>Keep pose</span></button></form>`;

const ROW = `<li class="ui-faces-row"><button class="ui-faces-play" type="button">${icon('play')}<span class="ui-faces-name"></span></button><button class="ui-icon-btn ui-faces-key" type="button">${icon('key')}</button><button class="ui-icon-btn ui-faces-remove" type="button">${icon('delete')}</button></li>`;

export function mountFaces(body: HTMLElement, stage: Stage): void {
  body.innerHTML = VIEW;
  const list = q<HTMLOListElement>(body, '.ui-faces-list');
  const none = q(body, '[data-empty="none"]');
  const closed = q(body, '[data-empty="closed"]');
  const form = q<HTMLFormElement>(body, '.ui-faces-new');
  const name = q<HTMLInputElement>(form, 'input');
  const fade = q<HTMLInputElement>(body, '.ui-faces-fade');
  let showing: string | null = null;

  const seconds = (): number => {
    const v = Number(fade.value);
    return Number.isFinite(v) ? Math.min(5, Math.max(0, v)) : 0.4;
  };

  const mark = (): void => {
    for (const row of Array.from(list.children) as HTMLElement[]) setClass(row, 'is-active', row.dataset.key === showing);
  };

  const paint = (v: PoseView): void => {
    setHidden(closed, v.open);
    setHidden(form, !v.open);
    setHidden(none, !(v.open && !v.expressions.length));
    setHidden(list, !v.open);
    if (showing && !v.expressions.includes(showing)) showing = null;
    patchList(list, v.open ? v.expressions : [], {
      key: (n) => n,
      create: () => el(ROW),
      update: (row, n) => {
        setText(q(row, '.ui-faces-name'), n);
        const remove = q<HTMLButtonElement>(row, '.ui-faces-remove');
        setAttr(remove, 'aria-label', `Remove ${n}`);
        remove.title = `Remove ${n}`;
        const keyBtn = q<HTMLButtonElement>(row, '.ui-faces-key');
        keyBtn.title = `Key ${n} into the clip at the playhead, fading in over the fade time`;
        setAttr(keyBtn, 'aria-label', `Key ${n} at the playhead`);
        q<HTMLButtonElement>(row, '.ui-faces-play').title = `Show ${n}, fading in`;
      },
    });
    mark();
  };

  body.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.ui-faces-row');
    const key = row?.dataset.key;
    if (key && t.closest('.ui-faces-remove')) { void runCommand('character.remove_expression', { name: key }); return; }
    if (key && t.closest('.ui-faces-key')) {
      const clip = clipStore.view().current;
      if (!clip) { notice('Make or choose a clip in the timeline first.', 'info'); return; }
      const at = time();
      void runCommand('clip.set_key', { clip: clip.name, kind: 'expression', target: key, time: at, value: 1 })
        .then((ok) => { if (ok && at > 0.2) void runCommand('clip.set_key', { clip: clip.name, kind: 'expression', target: key, time: Math.max(0, at - Math.max(0.1, seconds())), value: 0 }); });
      return;
    }
    if (key && t.closest('.ui-faces-play')) {
      showing = showing === key ? null : key;
      stage.express(showing ?? undefined, seconds());
      mark();
      return;
    }
    if (t.closest('[data-act="clear"]')) { showing = null; stage.express(undefined, seconds()); mark(); }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = name.value.trim();
    if (!text) { name.focus(); return; }
    void runCommand('character.add_expression', { name: text }).then((ok) => { if (ok) name.value = ''; });
  });

  poseStore.onChange(paint);
  paint(poseStore.current());
}

onCharacterView(({ faces, stage }) => mountFaces(faces, stage));
