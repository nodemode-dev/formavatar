import { api } from '../io/api';
import { catalogue, type CatalogueCommand } from '../io/catalogue';
import { showAnswer } from './answer';
import { noticeError } from './notice';
import { ParamForm } from './param-form';

export async function runCommand(name: string, params: Record<string, unknown> = {}): Promise<boolean> {
  try {
    const reply = await api.run(name, params);
    const cmd = catalogue.find(name);
    if (cmd?.readOnly) showAnswer(cmd, reply);
    return true;
  } catch (err) {
    noticeError(err);
    return false;
  }
}

let form: ParamForm | null = null;

export function invoke(cmd: CatalogueCommand, preset: Record<string, string> = {}): void {
  if (!cmd.params.length) { void runCommand(cmd.name); return; }
  form ??= new ParamForm(runCommand);
  form.show(cmd, preset);
}
