import type { LipSync } from '@catchlight/player';
import { api } from '../io/api';
import { catalogue } from '../io/catalogue';
import { clipStore } from '../io/clips';
import { live } from '../io/live';
import { takeStore, type Take } from '../io/takes';
import { bakeTake } from './bake';
import { commands } from './commands';
import { onCharacterView } from './character-view';
import { el, patchList, q, setAttr, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { invoke, runCommand } from './run';
import { time } from './tl-clock';

const VIEW = `<div class="ui-voice-script"><textarea class="ui-input ui-voice-text" rows="3" maxlength="2000" placeholder="Type a line for the character to say" aria-label="Line to say"></textarea>
<div class="ui-group-bar"><select class="ui-input ui-voice-pick" aria-label="Voice"></select><input class="ui-num ui-voice-speed" type="number" min="0.5" max="2" step="0.1" value="1" aria-label="Speed" title="Speed, 0.5 to 2"><span class="ui-grow"></span><button class="ui-btn ui-btn-primary ui-voice-speak" type="button">${icon('voice')}<span class="ui-voice-speak-label">Speak</span></button></div>
<p class="ui-note ui-voice-where"></p><button class="ui-btn ui-voice-install" type="button" hidden>${icon('voice')}<span>Install the local voice</span></button></div>
<div class="ui-group-bar"><button class="ui-btn ui-btn-ghost" type="button" data-act="import">${icon('folder')}<span>Import a take...</span></button><span class="ui-grow"></span><button class="ui-icon-btn ui-voice-mic" type="button" title="Mouth follows the microphone" aria-label="Mouth follows the microphone">${icon('voice')}</button></div>
<h4 class="ui-group-sub">Takes</h4>
<ol class="ui-voice-list" aria-label="Voice takes"></ol>
<div class="ui-group-empty" data-empty="none" hidden>No takes yet. Speak a line, or import a WAV from FormMorpheus.</div>
<div class="ui-group-empty" data-empty="closed">Open a character to give it a voice.</div>`;

const ROW = `<li class="ui-voice-row"><button class="ui-faces-play ui-voice-play" type="button">${icon('play')}<span class="ui-voice-name"></span></button><span class="ui-voice-meta"></span>
<button class="ui-icon-btn" type="button" data-take="place" title="Place on the clip at the playhead" aria-label="Place on the clip at the playhead">${icon('key')}</button>
<button class="ui-btn ui-btn-ghost ui-voice-bake" type="button" data-take="bake">Bake</button>
<button class="ui-icon-btn" type="button" data-take="remove" title="Remove the take" aria-label="Remove the take">${icon('delete')}</button></li>`;

const SPOKEN: Record<string, string> = { a: 'American English', b: 'British English', e: 'Spanish', f: 'French', i: 'Italian', p: 'Brazilian Portuguese', j: 'Japanese', z: 'Mandarin', h: 'Hindi' };

/** The local voice's names start with their language's letter and then f or m (af_heart, jm_kumo), as Kokoro names
 *  them, so the list is grouped by language in that order, with the rest last under Other. */
function byLanguage(voices: string[]): HTMLOptGroupElement[] {
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const v of voices) {
    const label = SPOKEN[v[0]] ?? 'Other';
    let g = groups.get(label);
    if (!g) { g = document.createElement('optgroup'); g.label = label; groups.set(label, g); }
    g.append(new Option(v, v));
  }
  const order = [...Object.values(SPOKEN), 'Other'];
  return [...groups.values()].sort((x, y) => order.indexOf(x.label) - order.indexOf(y.label));
}

onCharacterView(({ voice, stage }) => {
  voice.innerHTML = VIEW;
  const text = q<HTMLTextAreaElement>(voice, '.ui-voice-text');
  const pick = q<HTMLSelectElement>(voice, '.ui-voice-pick');
  const speak = q<HTMLButtonElement>(voice, '.ui-voice-speak');
  const where = q(voice, '.ui-voice-where');
  const list = q<HTMLOListElement>(voice, '.ui-voice-list');
  const none = q(voice, '[data-empty="none"]');
  const closed = q(voice, '[data-empty="closed"]');
  const mic = q<HTMLButtonElement>(voice, '.ui-voice-mic');
  const installHere = q<HTMLButtonElement>(voice, '.ui-voice-install');
  installHere.addEventListener('click', () => { installHere.disabled = true; void runCommand('voice.install_local'); });
  live.on('voice_install', (m) => {
    installHere.disabled = m.running === true;
    if (m.running === true) holdSpeak('The local voice is being installed.');
    if (m.running === true) setText(where, `${typeof m.phase === 'string' ? m.phase : 'Installing'}... ${Math.round(Number(m.done ?? 0) * 100)}%`);
    else void loadVoices();
  });
  live.on('preferences', () => { void loadVoices(); });
  let open = false;
  let held = '';
  let speaking = false;
  const holdSpeak = (why: string): void => {
    held = why;
    speak.disabled = speaking || Boolean(why);
    setAttr(speak, 'title', why || 'Say the line and keep it as a take (Mod+Enter)');
  };
  let sync: LipSync | null = null;
  let playing: { id: string; audio: HTMLAudioElement; url: string } | null = null;

  const loadVoices = async (): Promise<void> => {
    try {
      const r = ((await api.run('voice.voices')) as { result?: { voices: string[]; voice: string; server?: string; listed: boolean; engine?: string; local?: { ready: boolean } } }).result;
      if (!r) return;
      const local = r.engine === 'local';
      const names = `${local ? 'local' : 'server'}:${r.voices.join('|')}`;
      if (pick.dataset.names !== names) { pick.dataset.names = names; pick.replaceChildren(...(local ? byLanguage(r.voices) : r.voices.map((v) => new Option(v, v)))); }
      pick.value = r.voice;
      setHidden(installHere, !local || r.local?.ready === true);
      holdSpeak(local && r.local?.ready !== true ? 'Install the local voice first, or choose a voice server in Preferences, Voice.' : '');
      if (local) setText(where, r.local?.ready ? 'The local voice, on this computer.' : 'The local voice is not installed yet. Install it once (about 350 MB), or choose a voice server in Preferences, Voice.');
      else setText(where, r.listed ? `Voice server: ${r.server}` : `No voice server answered at ${r.server}. Start one on this computer, or set it in Preferences, Voice.`);
    } catch { setText(where, 'The voices could not be read.'); }
  };

  const stopPreview = (): void => {
    sync?.stop();
    sync = null;
    if (playing) { playing.audio.pause(); URL.revokeObjectURL(playing.url); }
    playing = null;
    setClass(mic, 'is-on', false);
    for (const row of Array.from(list.children)) setClass(row, 'is-active', false);
  };

  const paint = (takes: Take[]): void => {
    setHidden(closed, open);
    setHidden(none, !(open && !takes.length));
    patchList(list, open ? takes : [], {
      key: (t) => t.id,
      create: () => el(ROW),
      update: (row, t) => {
        setText(q(row, '.ui-voice-name'), t.name);
        const used = t.seconds - t.trim_in - t.trim_out;
        setText(q(row, '.ui-voice-meta'), `${used.toFixed(1)} s`);
        row.title = `${t.text ?? t.source}${t.clip ? `\nOn ${t.clip} at ${t.start.toFixed(2)} s` : '\nNot on a clip yet'}`;
        setClass(row, 'is-placed', Boolean(t.clip));
        setAttr(q(row, '.ui-voice-bake'), 'title', t.clip ? `Bake its lip sync into ${t.clip}` : 'Place it on a clip first');
      },
    });
  };

  speak.addEventListener('click', () => {
    const line = text.value.trim();
    if (!line) { text.focus(); return; }
    if (held) return;
    const clip = clipStore.view().current;
    speaking = true;
    speak.disabled = true;
    setText(q(speak, '.ui-voice-speak-label'), 'Speaking...');
    const speed = Math.min(2, Math.max(0.5, Number(q<HTMLInputElement>(voice, '.ui-voice-speed').value) || 1));
    void api.run('voice.speak', { text: line, voice: pick.value, speed, ...(clip ? { clip: clip.name, start: time() } : {}) })
      .then((r) => {
        const take = (r as { result?: { seconds: number; took?: number } }).result;
        text.value = '';
        const said = take ? ` ${take.seconds.toFixed(1)} s of voice in ${take.took ?? 0} s.` : '';
        notice(clip ? `Spoken onto ${clip.name} at ${time().toFixed(2)} s:${said}` : `Spoken:${said} Place the take on a clip to bake its lip sync.`, 'ok');
      })
      .catch(noticeError)
      .finally(() => { speaking = false; holdSpeak(held); setText(q(speak, '.ui-voice-speak-label'), 'Speak'); });
  });

  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); speak.click(); } });

  list.addEventListener('dblclick', (e) => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('.ui-voice-name');
    const id = name?.closest<HTMLElement>('.ui-voice-row')?.dataset.key;
    if (!name || !id) return;
    stopPreview();
    const was = name.textContent ?? '';
    name.contentEditable = 'plaintext-only';
    name.focus();
    getSelection()?.selectAllChildren(name);
    const done = (keep: boolean): void => {
      name.contentEditable = 'false';
      const next = (name.textContent ?? '').trim();
      if (!keep || !next || next === was) { setText(name, was); return; }
      void runCommand('take.rename', { take: id, name: next });
    };
    name.addEventListener('keydown', function key(k) {
      if (k.key !== 'Enter' && k.key !== 'Escape') return;
      k.preventDefault();
      name.removeEventListener('keydown', key);
      done(k.key === 'Enter');
      name.blur();
    });
    name.addEventListener('blur', () => { if (name.isContentEditable) done(true); }, { once: true });
  });

  voice.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.isContentEditable) return;
    if (t.closest('[data-act="import"]')) { const cmd = catalogue.find('take.import'); if (cmd) invoke(cmd); return; }
    const row = t.closest<HTMLElement>('.ui-voice-row');
    const id = row?.dataset.key;
    if (!id) return;
    const act = t.closest<HTMLElement>('[data-take]')?.dataset.take;
    const clip = clipStore.view().current;
    if (act === 'remove') { void runCommand('take.remove', { take: id }); return; }
    if (act === 'place') {
      if (!clip) { notice('Make or choose a clip in the timeline first.', 'info'); return; }
      void runCommand('take.place', { take: id, clip: clip.name, start: time() });
      return;
    }
    if (act === 'bake') { void bakeTake(id); return; }
    if (t.closest('.ui-voice-play')) {
      const same = playing?.id === id;
      stopPreview();
      if (same) return;
      void takeStore.bytes(id).then(async (buf) => {
        if (!buf) return;
        const url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
        const audio = new Audio(url);
        playing = { id, audio, url };
        sync = await stage.listen(audio);
        setClass(row, 'is-active', true);
        audio.addEventListener('ended', stopPreview, { once: true });
        await audio.play();
      }).catch(() => stopPreview());
    }
  });

  mic.addEventListener('click', () => {
    if (sync && !playing) { stopPreview(); return; }
    stopPreview();
    void stage.listen().then((s) => { sync = s; setClass(mic, 'is-on', Boolean(s)); }).catch(() => notice('The microphone could not be opened.', 'error'));
  });

  stage.root.addEventListener('stage-loaded', stopPreview);

  commands.add({
    id: 'voice.line',
    title: 'Say a Line',
    summary: 'Open Voice and put the cursor in the script box, to type a line and Speak it.',
    icon: 'voice',
    group: 'Voice',
    keys: 'S',
    run: () => {
      voice.closest('.ui-group')?.querySelector<HTMLElement>('[data-tab="voice"]')?.click();
      text.focus();
    },
  });

  takeStore.onChange((t) => { void api.run('character.status').then((r) => { open = Boolean((r as { result?: { open?: boolean } }).result?.open); paint(t); }); });
  takeStore.start();
  void loadVoices();
  live.on('preferences', () => { void loadVoices(); });
});
