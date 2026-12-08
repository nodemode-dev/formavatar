import { onShellMounted } from '../app';
import { api } from '../io/api';
import { characterStore } from '../io/character';
import { live, type LinkState } from '../io/live';
import { clipStore } from '../io/clips';
import { VERSION } from '../version';
import { q, setAttr, setClass, setText } from './dom';
import { icon } from './icons';
import { type Tone } from './notice';
import { STAGE_ZOOM, STAGE_ZOOM_TO } from './stage';
import { onTools, tools, type Toggle } from './stage-tools';

const LINK: Record<LinkState, string> = { idle: 'Starting', connecting: 'Connecting to the engine', open: 'Engine connected', closed: 'Engine not reachable' };
const CLEAR_AFTER_MS = 6000;
const HEALTH_EVERY_MS = 15000;
const RESTART = 'The engine is running older code than is on disk: restart the app to use the new code.';
const TOGGLES: Array<[Toggle, string, string]> = [['look', 'eye', 'Eyes follow the pointer'], ['blink', 'blink', 'Blinking'], ['motion', 'wind', 'Hair and cloth sway'], ['zones', 'layers', 'Hit zones'], ['mesh', 'mesh', 'The selected part\'s mesh']];
const VIEW_TOOLS = `<span class="ui-status-tools" role="group" aria-label="Zoom and view"><button class="ui-icon-btn ui-status-btn" type="button" data-cmd="view.zoom_out" title="Zoom out" aria-label="Zoom out">${icon('zoomOut')}</button><input class="ui-status-zoom" type="text" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="Zoom percent" title="Zoom: type a percent and press Enter" value="100%"><button class="ui-icon-btn ui-status-btn" type="button" data-cmd="view.zoom_in" title="Zoom in" aria-label="Zoom in">${icon('zoomIn')}</button><button class="ui-icon-btn ui-status-btn" type="button" data-cmd="view.fit" title="Fit on screen" aria-label="Fit on screen">${icon('fit')}</button><span class="ui-status-sep" aria-hidden="true"></span>${TOGGLES.map(([id, glyph, title]) => `<button class="ui-icon-btn ui-status-btn" type="button" data-toggle="${id}" data-cmd="stage.${id}" title="${title}" aria-label="${title}" aria-pressed="false">${icon(glyph)}</button>`).join('')}</span>`;

/** The status bar's zoom field and view toggles: FormVis's zoom group, and the Stage rail's view toggles. */
function bindViewTools(bar: HTMLElement): void {
  const box = q(bar, '.ui-status-tools');
  const zoom = q<HTMLInputElement>(box, '.ui-status-zoom');
  let shown = 1;
  const paintZoom = (): void => { const text = `${Math.round(shown * 100)}%`; if (document.activeElement !== zoom && zoom.value !== text) zoom.value = text; };
  window.addEventListener(STAGE_ZOOM, (e) => { shown = Number((e as CustomEvent<number>).detail) || 1; paintZoom(); });
  zoom.addEventListener('focus', () => zoom.select());
  zoom.addEventListener('blur', paintZoom);
  zoom.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const n = parseFloat(zoom.value.replace(',', '.'));
      if (Number.isFinite(n) && n > 0) window.dispatchEvent(new CustomEvent(STAGE_ZOOM_TO, { detail: n / 100 }));
      zoom.blur();
    } else if (e.key === 'Escape') { zoom.blur(); }
  });
  const paintToggles = (): void => {
    const s = tools();
    for (const [id] of TOGGLES) {
      const b = q<HTMLButtonElement>(box, `[data-toggle="${id}"]`);
      setAttr(b, 'aria-pressed', String(s[id]));
      setClass(b, 'is-active', s[id]);
    }
  };
  onTools(paintToggles);
  paintToggles();
  const paintEnabled = (): void => {
    const open = characterStore.view().state.open;
    for (const b of Array.from(box.querySelectorAll<HTMLButtonElement>('button'))) if (b.disabled === open) b.disabled = !open;
    if (zoom.disabled === open) zoom.disabled = !open;
  };
  characterStore.onChange(paintEnabled);
  paintEnabled();
}

onShellMounted(({ hosts }) => {
  const bar = hosts.status;
  bar.innerHTML = `<span class="ui-status-link" data-state="idle"><span class="ui-status-dot"></span><span class="ui-status-link-text"></span></span><span class="ui-status-message" role="status" aria-live="polite"></span><span class="ui-status-export" hidden></span><span class="ui-status-doc"></span>${VIEW_TOOLS}<span class="ui-status-rev"></span><span class="ui-status-version"></span>`;
  bindViewTools(bar);
  const doc = q(bar, '.ui-status-doc');
  const paintDoc = (): void => {
    const c = characterStore.view();
    const clip = clipStore.view().current;
    const parts = c.nodes.filter((n) => n.kind === 'part').length;
    const text = c.state.open ? [`${parts} parts`, clip ? `${clip.name} · ${clip.rate} fps · ${clip.seconds.toFixed(2)} s` : 'no clip'].join(' · ') : '';
    setText(doc, text);
    doc.title = text;
  };
  characterStore.onChange(paintDoc);
  clipStore.onChange(paintDoc);
  const link = q(bar, '.ui-status-link');
  const linkText = q(bar, '.ui-status-link-text');
  const message = q(bar, '.ui-status-message');
  const rev = q(bar, '.ui-status-rev');
  setText(q(bar, '.ui-status-version'), `FormAvatar ${VERSION}`);

  const paintLink = (s: LinkState): void => {
    setAttr(link, 'data-state', s);
    setText(linkText, LINK[s]);
  };
  paintLink(live.state);
  live.onState(paintLink);

  characterStore.onChange(({ state }) => {
    const n = state.undo ?? 0;
    setText(rev, state.open ? `${n === 1 ? '1 edit' : `${n} edits`} to undo` : '');
  });

  let timer = 0;
  let stale = false;
  const rest = (): void => {
    setAttr(message, 'data-tone', stale ? 'warn' : 'info');
    setText(message, stale ? RESTART : '');
  };
  const say = (text: string, tone: Tone): void => {
    window.clearTimeout(timer);
    setAttr(message, 'data-tone', tone);
    setText(message, text);
    if (tone !== 'error') timer = window.setTimeout(rest, CLEAR_AFTER_MS);
  };
  live.on('rig', (m) => {
    const name = typeof m.name === 'string' ? m.name : 'the character';
    if (m.change === 'started') { window.clearTimeout(timer); setAttr(message, 'data-tone', 'info'); setText(message, `Rigging ${name}...`); }
    if (m.change === 'finished') say(`Rigged ${name}${typeof m.seconds === 'number' ? ` in ${m.seconds} s` : ''}. It is open, unsaved; keep it with Save Project.`, 'info');
    if (m.change === 'failed') say(`Rigging ${name} stopped: ${typeof m.why === 'string' ? m.why : 'see the message'}`, 'error');
  });
  live.onState((s) => { if (s === 'open' && message.dataset.tone === 'error') rest(); });

  const look = (): void => {
    if (live.state !== 'open') return;
    void api.health().then((h) => {
      const now = h.restart === true;
      if (now === stale) return;
      stale = now;
      if (message.dataset.tone === 'warn' || message.textContent === '') rest();
    }, () => undefined);
  };
  live.onState((s) => { if (s === 'open') look(); });
  window.setInterval(look, HEALTH_EVERY_MS);
});
