import { api } from '../io/api';
import { catalogue, type CatalogueCommand } from '../io/catalogue';
import { showAnswer } from './answer';
import { notice, noticeError } from './notice';
import { pickFile, type PickOptions } from './file-dialog';
import { ParamForm } from './param-form';

export async function runCommand(name: string, params: Record<string, unknown> = {}): Promise<boolean> {
  try {
    const reply = await api.run(name, params);
    const cmd = catalogue.find(name);
    if (cmd?.readOnly) showAnswer(cmd, reply);
    const left = (reply as { result?: { left_out?: string[] } }).result?.left_out;
    if (left) notice(`Saved without ${left.join(', ')}: the audio is no longer in the data folder.`, 'error');
    return true;
  } catch (err) {
    noticeError(err);
    return false;
  }
}

let form: ParamForm | null = null;

/** What each command's `path` is, so the picker opens the right kind of dialog with the right files. */
export const PICKS: Record<string, PickOptions> = {
  'project.open': { title: 'Open a FormAvatar Project', mode: 'open', extensions: ['fav'], kind: 'FormAvatar project' },
  'project.save': { title: 'Save the Project', mode: 'save', extensions: ['fav'], kind: 'FormAvatar project', defaultName: 'character.fav' },
  'toonity.ftoon_open': { title: 'Open a Toonity Project', mode: 'open', extensions: ['ftoon'], kind: 'Toonity project' },
  'toonity.ftoon_save': { title: 'Save as a Toonity Project', mode: 'save', extensions: ['ftoon'], kind: 'Toonity project', defaultName: 'character.ftoon' },
  'character.open': { title: 'Open a Character', mode: 'open', extensions: ['clm'], kind: 'Character' },
  'character.save': { title: 'Save the Character File', mode: 'save', extensions: ['clm'], kind: 'Character', defaultName: 'character.clm' },
  'rig.formvis': { title: 'Rig a FormVis Document', mode: 'open', extensions: ['fvd', 'fmv'], kind: 'FormVis document' },
  'rig.preview_formvis': { title: 'Preview a FormVis Document', mode: 'open', extensions: ['fvd', 'fmv'], kind: 'FormVis document' },
  'rig.psd': { title: 'Rig a Layered PSD', mode: 'open', extensions: ['psd'], kind: 'Photoshop document' },
  'rig.folder': { title: 'Rig a Folder of Layers', mode: 'folder' },
  'take.import': { title: 'Import a Voice Take', mode: 'open', extensions: ['wav'], kind: 'WAV audio' },
  'export.clm': { title: 'Export the Character File', mode: 'save', extensions: ['clm'], defaultName: 'character.clm' },
  'export.still': { title: 'Save a Still', mode: 'save', extensions: ['png'], defaultName: 'pose.png' },
  'export.web': { title: 'Export a Web Page Into', mode: 'folder' },
  'export.frames': { title: 'Export Frames Into', mode: 'folder' },
};

/** A command that asks for a path asks with the file picker first; the form follows only for what is still missing. */
export function invoke(cmd: CatalogueCommand, preset: Record<string, string> = {}): void {
  if (!cmd.params.length) { void runCommand(cmd.name); return; }
  const pick = PICKS[cmd.name];
  if (pick && !preset.path && cmd.params.some((p) => p.name === 'path')) {
    void pickFile(pick).then((path) => {
      if (!path) return;
      const rest = cmd.params.filter((p) => p.required && p.name !== 'path');
      if (!rest.length) void runCommand(cmd.name, { path });
      else invoke(cmd, { ...preset, path });
    });
    return;
  }
  form ??= new ParamForm(runCommand);
  form.show(cmd, preset);
}
