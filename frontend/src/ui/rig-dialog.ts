import { api } from '../io/api';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { pickFile, type PickOptions } from './file-dialog';
import { el, escapeHtml, q, setDisabled, setHidden, setText, store, stored } from './dom';
import { icon } from './icons';
import { noticeError } from './notice';

interface Row { layer?: string; name?: string; why?: string }
interface Preview { name: string; width: number; height: number; parts: Row[]; skipped: Row[]; problems: Row[]; notes: Row[] }

const BODY = `<section class="ui-rig-way is-primary"><h3 class="ui-rig-head">${icon('layers')}<span>From FormVis</span></h3>
<p class="ui-note">The default way in: a FormVis document (.fvd) with one layer for each part that moves, named as the rigger reads them (face, front hair, eyewhite-l and so on).</p>
<div class="ui-rig-row"><input class="ui-input ui-rig-fvd" type="text" placeholder="/Users/you/art/character.fvd" aria-label="FormVis document path" spellcheck="false"><button class="ui-btn" type="button" data-rig="preview">Preview</button><button class="ui-btn ui-btn-primary" type="button" data-rig="formvis">Rig</button></div>
<label class="ui-field"><span>Whole drawing (optional)</span><input class="ui-input ui-rig-drawing" type="text" placeholder="/Users/you/art/character-flat.png" aria-label="Whole drawing PNG path" spellcheck="false"><span class="ui-field-note">The character as one flat PNG, exported from FormVis; it helps the rigger fill parts hidden behind others.</span></label>
<details class="ui-rig-art ui-disclosure"><summary>Drawn expressions (optional)</summary>
<label class="ui-field"><span>Mouth sheet</span><input class="ui-input ui-rig-mouths" type="text" placeholder="/Users/you/art/character-mouths.png" aria-label="Mouth sheet PNG path" spellcheck="false"><span class="ui-field-note">Nine mouths drawn in FormVis on white, three by three at one scale: closed neutral, happy, sad; half open neutral, happy, sad; then ee, oh and a wide ah. The rig takes its mouths and visemes from them.</span></label>
<label class="ui-field"><span>Closed eyes</span><input class="ui-input ui-rig-eyes" type="text" placeholder="/Users/you/art/character-eyes-closed.png" aria-label="Closed eyes PNG path" spellcheck="false"><span class="ui-field-note">The whole drawing again with both eyes shut, exported at the same size and place; the rig blinks with it.</span></label>
</details>
<div class="ui-rig-report" hidden></div></section>
<details class="ui-rig-other ui-disclosure"><summary>Other ways in</summary>
<div class="ui-rig-way"><h3 class="ui-rig-head">A layered PSD</h3><div class="ui-rig-row"><input class="ui-input ui-rig-psd" type="text" placeholder="/Users/you/art/character.psd" aria-label="PSD path" spellcheck="false"><button class="ui-btn" type="button" data-rig="psd">Rig</button></div></div>
<div class="ui-rig-way"><h3 class="ui-rig-head">A layer folder</h3><p class="ui-note">A folder of part pictures with an info.json, as some layer-separation tools write.</p><div class="ui-rig-row"><input class="ui-input ui-rig-folder" type="text" placeholder="/Users/you/art/character-layers" aria-label="Layer folder path" spellcheck="false"><button class="ui-btn" type="button" data-rig="folder">Rig</button></div></div>
</details>
<p class="ui-note ui-rig-status" role="status"></p>`;

function list(title: string, rows: Row[]): string {
  if (!rows.length) return '';
  return `<p class="ui-rig-list-title">${escapeHtml(title)}</p><ul class="ui-rig-list">${rows.map((r) => `<li><b>${escapeHtml(r.layer ?? r.name ?? '')}</b>${r.why ? `: ${escapeHtml(r.why)}` : ''}</li>`).join('')}</ul>`;
}

class RigDialog extends Dialog {
  private readonly status: HTMLElement;
  private readonly report: HTMLElement;
  private busy = false;

  constructor() {
    super('Rig a character', 'rig');
    this.body.append(...Array.from(el(`<div>${BODY}</div>`).children));
    this.status = q(this.body, '.ui-rig-status');
    this.report = q(this.body, '.ui-rig-report');
    this.body.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-rig]')?.dataset.rig;
      if (act) void this.act(act);
    });
    q(this.body, '.ui-rig-fvd').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.act('preview'); } });
    const picks: Array<[string, PickOptions]> = [
      ['.ui-rig-fvd', { title: 'Choose a FormVis Document', mode: 'open', extensions: ['fvd', 'fmv'], kind: 'FormVis document' }],
      ['.ui-rig-drawing', { title: 'Choose the Whole Drawing', mode: 'open', extensions: ['png'], kind: 'PNG' }],
      ['.ui-rig-mouths', { title: 'Choose the Mouth Sheet', mode: 'open', extensions: ['png'], kind: 'PNG' }],
      ['.ui-rig-eyes', { title: 'Choose the Closed Eyes Drawing', mode: 'open', extensions: ['png'], kind: 'PNG' }],
      ['.ui-rig-psd', { title: 'Choose a Layered PSD', mode: 'open', extensions: ['psd'], kind: 'Photoshop document' }],
      ['.ui-rig-folder', { title: 'Choose a Folder of Layers', mode: 'folder' }],
    ];
    for (const [cls, opts] of picks) {
      const input = q<HTMLInputElement>(this.body, cls);
      const choose = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon('folderOpen')}<span>Choose</span></button>`);
      input.after(choose);
      choose.addEventListener('click', () => { void pickFile(opts).then((p) => { if (p) { input.value = p; input.dispatchEvent(new Event('input', { bubbles: true })); } }); });
    }
  }

  private field(cls: string): string {
    return q<HTMLInputElement>(this.body, cls).value.trim();
  }

  private lock(on: boolean): void {
    this.busy = on;
    for (const b of Array.from(this.body.querySelectorAll<HTMLButtonElement>('[data-rig]'))) setDisabled(b, on);
  }

  private async act(act: string): Promise<void> {
    if (this.busy) return;
    const cls = act === 'psd' ? '.ui-rig-psd' : act === 'folder' ? '.ui-rig-folder' : '.ui-rig-fvd';
    const path = this.field(cls);
    if (!path) { setText(this.status, 'Give the full path first.'); return; }
    store(`formavatar.rig${cls.slice(7)}`, path);
    this.lock(true);
    setText(this.status, act === 'preview' ? 'Reading the document...' : 'Rigging; this takes a few seconds...');
    try {
      if (act === 'preview') {
        const reply = (await api.run('rig.preview_formvis', { path })) as { result?: Preview };
        const p = reply.result;
        if (p) {
          this.report.innerHTML = `<p class="ui-rig-list-title">${p.parts.length} part layer(s) on a ${p.width} by ${p.height} canvas</p>${list('Problems to fix in FormVis first', p.problems)}${list('Left out', p.skipped)}${list('Not used', p.notes)}`;
          setHidden(this.report, false);
          setText(this.status, p.problems.length ? 'Fix the problems in FormVis, save, and preview again.' : 'Ready to rig.');
        }
      } else {
        const drawing = q<HTMLInputElement>(this.body, '.ui-rig-drawing').value.trim();
        const mouths = this.field('.ui-rig-mouths');
        const eyes = this.field('.ui-rig-eyes');
        const art = { ...(mouths ? { mouth_sheet: mouths } : {}), ...(eyes ? { closed_eyes: eyes } : {}) };
        await api.run(act === 'formvis' ? 'rig.formvis' : act === 'psd' ? 'rig.psd' : 'rig.folder', { path, ...(act === 'formvis' && drawing ? { drawing } : {}), ...art });
        setText(this.status, '');
        this.close();
      }
    } catch (err) {
      setText(this.status, '');
      noticeError(err);
    } finally {
      this.lock(false);
    }
  }

  show(): void {
    setText(this.status, '');
    for (const cls of ['.ui-rig-fvd', '.ui-rig-psd', '.ui-rig-folder']) {
      const input = q<HTMLInputElement>(this.body, cls);
      if (!input.value) input.value = stored(`formavatar.rig${cls.slice(7)}`) ?? '';
    }
    this.open(q(this.body, '.ui-rig-fvd'));
  }
}

let dialog: RigDialog | null = null;

export function openRig(): void {
  dialog ??= new RigDialog();
  dialog.show();
}

commands.add({
  id: 'rig.open',
  title: 'Rig a Character...',
  summary: 'Rig a character from a FormVis document (the default), or from a layered PSD or a layer folder.',
  icon: 'layers',
  group: 'Window',
  run: openRig,
});
