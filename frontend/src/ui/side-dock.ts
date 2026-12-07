import { onCharacterView } from './character-view';
import { el, setAttr, setClass, store, stored } from './dom';
import { icon } from './icons';
import { PANELS_RESET } from './preferences';

const ORDER_KEY = 'formavatar.sideOrder';
const TABS_KEY = 'formavatar.sideTabs';
const START_PX = 6;

/** Moving the side column's panels, after FormVis's dock: a grip on each group's head moves the group above or below
 *  the other; a tab dragged along its row moves among its neighbours. A ghost follows the pointer and a labelled marker
 *  says where a release lands. The groups trade places by CSS order, so no node is rebuilt and the splitter keeps
 *  sizing whichever group is on top; a tab is one node moved. Both orders are kept for the next start. */
onCharacterView(({ layers }) => {
  const side = layers.parentElement as HTMLElement;
  const pose = side.querySelector<HTMLElement>('.ui-group-pose') as HTMLElement;
  const tabsRow = pose.querySelector<HTMLElement>('.ui-group-tabs') as HTMLElement;
  const marker = el('<div class="ui-dock-marker" aria-hidden="true" hidden></div>');
  side.append(marker);
  let justDragged = false;
  side.addEventListener('click', (c) => { if (justDragged) { c.stopPropagation(); c.preventDefault(); justDragged = false; } }, true);

  const layersFirst = (on: boolean): void => {
    setClass(side, 'is-layers-first', on);
    store(ORDER_KEY, on ? 'layers' : 'pose');
  };
  layersFirst(stored(ORDER_KEY) === 'layers');
  const first = Array.from(tabsRow.querySelectorAll<HTMLElement>('.ui-group-tab[data-tab]')).map((t) => t.dataset.tab ?? '');
  const arrange = (ids: string[]): void => {
    for (const id of ids) {
      const tab = tabsRow.querySelector<HTMLElement>(`.ui-group-tab[data-tab="${CSS.escape(id)}"]`);
      if (tab && tabsRow.lastElementChild !== tab) tabsRow.append(tab);
    }
  };
  arrange((stored(TABS_KEY) ?? '').split(',').filter(Boolean));
  window.addEventListener(PANELS_RESET, () => {
    layersFirst(false);
    arrange(first);
    store(TABS_KEY, first.join(','));
  });

  for (const group of [pose, layers]) {
    const head = group.querySelector<HTMLElement>('.ui-group-head') as HTMLElement;
    const grip = el(`<span class="ui-group-grip" title="Drag to move the panel" aria-hidden="true">${icon('grip')}</span>`);
    head.prepend(grip);
    grip.addEventListener('pointerdown', (e) => drag(e, grip, group === pose ? 'Pose' : 'Layers', (x, y) => {
      const box = side.getBoundingClientRect();
      const top = y < box.top + box.height / 2;
      place(box, top ? box.top : box.bottom - 3, x, 'Move here');
      return () => layersFirst(group === layers ? top : !top);
    }));
  }

  tabsRow.addEventListener('pointerdown', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('.ui-group-tab[data-tab]');
    if (!tab) return;
    drag(e, tab, tab.textContent ?? '', (x) => {
      const others = Array.from(tabsRow.querySelectorAll<HTMLElement>('.ui-group-tab[data-tab]')).filter((t) => t !== tab);
      const after = others.filter((t) => { const r = t.getBoundingClientRect(); return x > r.left + r.width / 2; }).pop() ?? null;
      const ref = after ? (after.nextElementSibling as HTMLElement | null) : others[0] ?? null;
      const at = after ? after.getBoundingClientRect().right + 2 : (others[0]?.getBoundingClientRect().left ?? 0) - 3;
      const row = tabsRow.getBoundingClientRect();
      setClass(marker, 'is-vertical', true);
      marker.style.left = `${Math.round(at - side.getBoundingClientRect().left)}px`;
      marker.style.top = `${Math.round(row.top - side.getBoundingClientRect().top)}px`;
      marker.style.height = `${Math.round(row.height)}px`;
      marker.style.width = '';
      setAttr(marker, 'data-label', 'Move here');
      marker.hidden = false;
      return () => {
        if (ref !== tab) tabsRow.insertBefore(tab, ref);
        store(TABS_KEY, Array.from(tabsRow.querySelectorAll<HTMLElement>('.ui-group-tab[data-tab]')).map((t) => t.dataset.tab).join(','));
      };
    });
  });

  function place(box: DOMRect, y: number, _x: number, label: string): void {
    setClass(marker, 'is-vertical', false);
    marker.style.left = '';
    marker.style.height = '';
    marker.style.top = `${Math.round(y - box.top)}px`;
    setAttr(marker, 'data-label', label);
    marker.hidden = false;
  }

  function drag(e: PointerEvent, from: HTMLElement, label: string, aim: (x: number, y: number) => () => void): void {
    if (e.button !== 0) return;
    if (from.classList.contains('ui-group-grip')) e.preventDefault();
    from.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    let ghost: HTMLElement | null = null;
    let land: (() => void) | null = null;
    const move = (m: PointerEvent): void => {
      if (!ghost && Math.hypot(m.clientX - x0, m.clientY - y0) < START_PX) return;
      if (!ghost) {
        window.getSelection()?.removeAllRanges();
        ghost = el('<div class="ui-drag-ghost" aria-hidden="true"></div>');
        ghost.textContent = label.trim();
        document.body.append(ghost);
        setClass(side, 'is-dragging', true);
      }
      ghost.style.left = `${m.clientX + 10}px`;
      ghost.style.top = `${m.clientY + 10}px`;
      land = aim(m.clientX, m.clientY);
    };
    const end = (u: PointerEvent): void => {
      from.removeEventListener('pointermove', move);
      from.removeEventListener('pointerup', end);
      from.removeEventListener('pointercancel', end);
      marker.hidden = true;
      setClass(side, 'is-dragging', false);
      if (!ghost) return;
      ghost.remove();
      if (u.type === 'pointerup' && land) land();
      justDragged = true;
      window.setTimeout(() => { justDragged = false; }, 0);
    };
    from.addEventListener('pointermove', move);
    from.addEventListener('pointerup', end);
    from.addEventListener('pointercancel', end);
  }
});
