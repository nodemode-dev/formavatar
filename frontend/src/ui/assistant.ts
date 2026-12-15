import { activeProvider, askAssistant, loadProviders, watchProviders, type ProvidersView } from '../io/providers';
import { ApiError } from '../io/api';
import { escapeHtml, q, setAttr, setHidden, setText } from './dom';
import { icon } from './icons';
import { itemsOf, MENUS, type Item } from './menu';

export const ASSISTANT = { id: 'assistant', label: 'Assistant' } as const;

const STEPS = 12;
const KEEP = 80;
const LEFT_OUT = new Set(['window:dock.toggle', 'window:assistant.show', 'window:palette.open', 'window:preferences.open']);
const T = {
  off: "The Assistant is off. Turn it on in Preferences, Providers, then ask it here in words: it runs FormAvatar's own commands, the ones in the menus, and you see each change.",
  open: 'Open Preferences, Providers',
  noModel: (name: string) => `${name} has no model chosen yet. Choose one in Preferences, Providers.`,
  ask: 'Ask the Assistant to do something in FormAvatar',
  send: 'Send',
  working: 'Working...',
  ran: (label: string) => `Ran ${label}.`,
  blocked: (label: string) => `${label} is not possible now.`,
  unknown: (name: string) => `There is no command called ${name}.`,
  done: 'Done.',
  tooLong: 'Stopped after the most steps one question may take; ask again to go on.',
};

const toolName = (key: string): string => key.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);

function commandTools(): { items: Map<string, Item>; specs: Array<{ name: string; description: string }> } {
  const items = new Map<string, Item>();
  const specs: Array<{ name: string; description: string }> = [];
  for (const menu of Object.keys(MENUS)) {
    if (menu === 'Commands') continue;
    for (const item of itemsOf(menu)) {
      if (item.key.startsWith('sep:') || LEFT_OUT.has(item.key)) continue;
      const name = toolName(item.key);
      if (items.has(name)) continue;
      items.set(name, item);
      specs.push({ name, description: `${menu}, ${item.label}: ${item.why}`.slice(0, 1000) });
    }
  }
  return { items, specs };
}

const say = (err: unknown): string => (err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong');

export function mountAssistant(host: HTMLElement, openSettings: () => void): () => void {
  host.innerHTML = `<div class="ui-assist">
<p class="ui-assist-using ui-note" aria-live="polite">&nbsp;</p>
<div class="ui-assist-off" hidden><p class="ui-note">${escapeHtml(T.off)}</p><button class="ui-btn" type="button" data-act="prefs">${escapeHtml(T.open)}</button></div>
<ol class="ui-assist-log" aria-live="polite"></ol>
<form class="ui-assist-ask"><textarea class="ui-input" rows="2" spellcheck="true" aria-label="${escapeHtml(T.ask)}" placeholder="${escapeHtml(T.ask)}"></textarea><button class="ui-btn ui-btn-primary" type="submit">${icon('send')}<span>${escapeHtml(T.send)}</span></button></form>
</div>`;
  const using = q(host, '.ui-assist-using');
  const off = q(host, '.ui-assist-off');
  const log = q(host, '.ui-assist-log');
  const form = q<HTMLFormElement>(host, '.ui-assist-ask');
  const input = q<HTMLTextAreaElement>(form, 'textarea');
  const send = q<HTMLButtonElement>(form, 'button');
  let ready = false;
  let busy = false;

  const line = (who: 'you' | 'it' | 'step' | 'error', text: string): HTMLElement => {
    const li = document.createElement('li');
    li.className = `ui-assist-line is-${who}`;
    li.textContent = text;
    log.append(li);
    while (log.children.length > KEEP) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
    return li;
  };

  const paintReady = (): void => {
    input.disabled = !ready;
    send.disabled = !ready || busy;
    setAttr(form, 'aria-busy', String(busy));
  };

  const paint = (v: ProvidersView): void => {
    const p = activeProvider(v);
    setHidden(off, v.assistant.enabled);
    setText(using, !p ? ' ' : p.model ? `${p.name} · ${p.model}` : T.noModel(p.name));
    ready = v.assistant.enabled && !!p?.model;
    paintReady();
  };

  const ask = async (question: string): Promise<void> => {
    busy = true;
    paintReady();
    line('you', question);
    const wait = line('it', T.working);
    const { items, specs } = commandTools();
    try {
      let step = await askAssistant({ question, tools: specs });
      for (let i = 0; step.calls.length && i < STEPS; i += 1) {
        if (step.text) line('it', step.text);
        const results = step.calls.map((c) => {
          const item = items.get(c.name);
          const text = !item ? T.unknown(c.name) : !item.enabled ? T.blocked(item.label) : (item.run(), T.ran(item.label));
          line('step', text);
          return { id: c.id, text };
        });
        await new Promise((done) => requestAnimationFrame(done));
        step = await askAssistant({ session: step.session, results });
      }
      setText(wait, step.text || (step.calls.length ? T.tooLong : T.done));
      wait.title = `${step.provider} · ${step.model}`;
      log.append(wait);
    } catch (err) {
      setText(wait, say(err));
      wait.className = 'ui-assist-line is-error';
    } finally {
      busy = false;
      paintReady();
    }
  };

  q(off, '[data-act="prefs"]').addEventListener('click', openSettings);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const question = input.value.trim();
    if (!question || busy || !ready) return;
    input.value = '';
    void ask(question);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  paintReady();
  void loadProviders().catch(() => undefined);
  return watchProviders(paint);
}
