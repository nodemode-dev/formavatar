import { onShellMounted } from '../app';
import { api } from '../io/api';
import { characterStore } from '../io/character';
import { live, type LinkState } from '../io/live';
import { VERSION } from '../version';
import { docStore } from './doc-store';
import { q, setAttr, setText } from './dom';
import { onNotice, type Tone } from './notice';

const LINK: Record<LinkState, string> = { idle: 'Starting', connecting: 'Connecting to the engine', open: 'Engine connected', closed: 'Engine not reachable' };
const CLEAR_AFTER_MS = 6000;
const HEALTH_EVERY_MS = 15000;
const RESTART = 'The engine is running older code than is on disk: restart the app to use the new code.';

onShellMounted(({ hosts }) => {
  const bar = hosts.status;
  bar.innerHTML = '<span class="ui-status-link" data-state="idle"><span class="ui-status-dot"></span><span class="ui-status-link-text"></span></span><span class="ui-status-message" role="status" aria-live="polite"></span><span class="ui-status-export" hidden></span><span class="ui-status-rev"></span><span class="ui-status-version"></span>';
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
  onNotice(({ text, tone }) => say(text, tone));
  live.on('rig', (m) => {
    const name = typeof m.name === 'string' ? m.name : 'the character';
    if (m.change === 'started') { window.clearTimeout(timer); setAttr(message, 'data-tone', 'info'); setText(message, `Rigging ${name}...`); }
    if (m.change === 'finished') say(`Rigged ${name}${typeof m.seconds === 'number' ? ` in ${m.seconds} s` : ''}. It is open, unsaved; keep it with Save Project.`, 'info');
    if (m.change === 'failed') say(`Rigging ${name} stopped: ${typeof m.why === 'string' ? m.why : 'see the message'}`, 'error');
  });
  docStore.onFailure(() => say('The notes could not be read from the engine.', 'error'));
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
