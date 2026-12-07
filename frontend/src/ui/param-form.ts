import type { CatalogueCommand, CommandParam } from '../io/catalogue';
import { Dialog } from './dialogs';
import { el, q, setHidden, setText } from './dom';
import { pickFile } from './file-dialog';
import { icon } from './icons';

interface Row { box: HTMLElement; label: HTMLElement; input: HTMLInputElement; note: HTMLElement }

const NUMERIC = new Set(['number', 'integer', 'int', 'float']);
const PATHS = new Set(['path', 'drawing', 'mouth_sheet', 'closed_eyes']);

function value(p: CommandParam, raw: string): unknown {
  if (NUMERIC.has(p.type)) return raw.trim() === '' ? undefined : Number(raw);
  if (p.type === 'boolean' || p.type === 'bool') return /^(1|true|yes|on)$/i.test(raw.trim());
  if (p.type === 'object') { try { return JSON.parse(raw) as unknown; } catch { return raw; } }
  return raw;
}

export class ParamForm extends Dialog {
  private readonly rows: Row[] = [];
  private readonly summary = el<HTMLParagraphElement>('<p class="ui-note"></p>');
  private readonly form = el<HTMLFormElement>('<form class="ui-param-form"></form>');
  private readonly submit = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="submit">Run</button>');
  private current: CatalogueCommand | null = null;

  constructor(private readonly send: (name: string, params: Record<string, unknown>) => Promise<boolean>) {
    super('Command');
    this.form.id = 'ui-param-form';
    this.submit.setAttribute('form', this.form.id);
    const cancel = el<HTMLButtonElement>('<button class="ui-btn" type="button">Cancel</button>');
    cancel.addEventListener('click', () => this.close());
    this.body.append(this.summary, this.form);
    this.foot.append(cancel, this.submit);
    this.form.addEventListener('submit', (e) => { e.preventDefault(); void this.go(); });
  }

  show(cmd: CatalogueCommand, preset: Record<string, string> = {}): void {
    this.current = cmd;
    this.setTitle(cmd.title);
    setText(this.summary, cmd.summary);
    setHidden(this.summary, !cmd.summary);
    while (this.rows.length < cmd.params.length) this.rows.push(this.row());
    this.rows.forEach((r, i) => {
      const p = cmd.params[i];
      setHidden(r.box, !p);
      if (!p) return;
      setText(r.label, p.name);
      setText(r.note, p.summary);
      setHidden(r.note, !p.summary);
      r.input.type = NUMERIC.has(p.type) ? 'number' : 'text';
      r.input.required = p.required;
      if (p.maxLength) r.input.maxLength = p.maxLength;
      else r.input.removeAttribute('maxlength');
      r.input.name = p.name;
      r.input.value = preset[p.name] ?? '';
      setHidden(q(r.box, '.ui-field-pick button'), !PATHS.has(p.name));
    });
    const first = this.rows.find((_r, i) => cmd.params[i] && !preset[cmd.params[i].name]);
    this.open((first ?? this.rows[0])?.input);
  }

  private row(): Row {
    const box = el(`<label class="ui-field"><span></span><span class="ui-field-pick"><input class="ui-input" autocomplete="off" spellcheck="false"><button class="ui-btn" type="button" hidden>${icon('folderOpen')}<span>Choose</span></button></span><span class="ui-field-note"></span></label>`);
    const row = { box, label: q(box, 'span'), input: q<HTMLInputElement>(box, 'input'), note: q(box, '.ui-field-note') };
    const choose = q<HTMLButtonElement>(box, '.ui-field-pick button');
    choose.addEventListener('click', (e) => {
      e.preventDefault();
      const name = row.input.name;
      const folder = name === 'path' && /folder|frames|web/.test(this.current?.name ?? '');
      const save = /save|export/.test(this.current?.name ?? '') && name === 'path';
      const ext = name === 'path' ? undefined : ['png'];
      void pickFile({ title: `Choose ${name.replace(/_/g, ' ')}`, mode: folder ? 'folder' : save ? 'save' : 'open', extensions: ext }).then((p) => { if (p) { row.input.value = p; row.input.focus(); } });
    });
    this.form.append(box);
    return row;
  }

  private async go(): Promise<void> {
    const cmd = this.current;
    if (!cmd) return;
    const params: Record<string, unknown> = {};
    cmd.params.forEach((p, i) => {
      const row = this.rows[i];
      if (!row) return;
      const v = value(p, row.input.value);
      if (v !== undefined && !(v === '' && !p.required)) params[p.name] = v;
    });
    this.submit.disabled = true;
    const ok = await this.send(cmd.name, params);
    this.submit.disabled = false;
    if (ok) this.close();
  }
}
