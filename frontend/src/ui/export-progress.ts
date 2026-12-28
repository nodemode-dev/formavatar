import { onShellMounted } from '../app';
import { api } from '../io/api';
import { live } from '../io/live';
import { q, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { runCommand } from './run';
import { mimeOf, onAndroid, saveToDevice } from './android';

interface Job { id: string; title: string; state: string; phase: string; frame: number; frames: number; path: string | null; message: string | null; sent?: boolean; app_message?: string; took?: number }

const CHIP = `<span class="ui-status-export-text"></span><span class="ui-status-export-bar"><span class="ui-status-export-fill"></span></span><button class="ui-icon-btn ui-status-export-stop" type="button" title="Stop the export" aria-label="Stop the export">${icon('stop')}</button><button class="ui-icon-btn ui-status-export-show" type="button" title="Show it in its folder" aria-label="Show the export in its folder" hidden>${icon('folder')}</button>`;
const SHOW_FOR_MS = 12000;

onShellMounted(({ hosts }) => {
  const chip = q(hosts.status, '.ui-status-export');
  chip.innerHTML = CHIP;
  const text = q(chip, '.ui-status-export-text');
  const fill = q(chip, '.ui-status-export-fill');
  let current: string | null = null;
  let finished: string | null = null;
  let timer = 0;
  const bar = q(chip, '.ui-status-export-bar');
  const stop = q(chip, '.ui-status-export-stop');
  const show = q(chip, '.ui-status-export-show');

  stop.addEventListener('click', () => {
    if (current) void runCommand('export.cancel', { job: current });
  });
  let finishedPath = '';
  show.addEventListener('click', () => {
    if (!finished) return;
    if (!onAndroid()) { void runCommand('export.show', { job: finished }); return; }
    if (!mimeOf(finishedPath)) { notice(`It is in FormAvatar's data folder on this device: ${finishedPath}`, 'info'); return; }
    void saveToDevice(finishedPath).then((name) => { if (name) notice(`Saved ${name}.`, 'ok'); });
  });
  if (onAndroid()) {
    show.title = 'Save it to this device';
    show.setAttribute('aria-label', 'Save the export to this device');
  }

  const running = (on: boolean): void => {
    setHidden(bar, !on);
    setHidden(stop, !on);
    setHidden(show, on);
  };

  const paint = (job: Job): void => {
    if (job.state === 'running') {
      window.clearTimeout(timer);
      current = job.id;
      running(true);
      setHidden(chip, false);
      const count = job.frames ? ` ${job.frame} of ${job.frames}` : '';
      setText(text, `${job.phase}: ${job.title}${count}`);
      setTitle(chip, job.path ?? job.title);
      fill.style.setProperty('--done', job.frames ? String(job.frame / job.frames) : '0');
      return;
    }
    if (current !== job.id) return;
    current = null;
    setHidden(chip, true);
    if (job.state === 'done' && job.path) {
      finished = job.id;
      finishedPath = job.path;
      running(false);
      setText(text, `Exported: ${job.path.replace(/^.*[\\/]/, '')}`);
      setTitle(chip, job.path);
      setHidden(chip, false);
      timer = window.setTimeout(() => setHidden(chip, true), SHOW_FOR_MS);
    }
    if (job.state === 'done') {
      const where = job.app_message ?? `Exported to ${job.path ?? 'the exports folder'}`;
      const short = job.message ? `${job.message} ` : '';
      notice(`${job.title} done${typeof job.took === 'number' ? ` in ${job.took} s` : ''}. ${short}${where}`, short || job.sent === false ? 'info' : 'ok');
    } else if (job.state === 'failed') {
      notice(job.message ?? `${job.title} stopped.`, 'error');
    } else {
      notice(job.message ?? 'The export was stopped.', 'info');
    }
  };

  live.on('export', (msg) => { if (msg.job && typeof msg.job === 'object') paint(msg.job as Job); });
  live.onState((s) => {
    if (s !== 'open') return;
    void api.run('export.jobs').then((r) => {
      const running = (r as { result?: { running?: Job | null } }).result?.running;
      if (running) paint(running);
    }, () => undefined);
  });
});
