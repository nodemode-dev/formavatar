import { onShellMounted } from '../app';
import { api } from '../io/api';
import { live } from '../io/live';
import { q, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { runCommand } from './run';

interface Job { id: string; title: string; state: string; phase: string; frame: number; frames: number; path: string | null; message: string | null; sent?: boolean; app_message?: string; took?: number }

const CHIP = `<span class="ui-status-export-text"></span><span class="ui-status-export-bar"><span class="ui-status-export-fill"></span></span><button class="ui-icon-btn ui-status-export-stop" type="button" title="Stop the export" aria-label="Stop the export">${icon('stop')}</button>`;

onShellMounted(({ hosts }) => {
  const chip = q(hosts.status, '.ui-status-export');
  chip.innerHTML = CHIP;
  const text = q(chip, '.ui-status-export-text');
  const fill = q(chip, '.ui-status-export-fill');
  let current: string | null = null;

  q(chip, '.ui-status-export-stop').addEventListener('click', () => {
    if (current) void runCommand('export.cancel', { job: current });
  });

  const paint = (job: Job): void => {
    if (job.state === 'running') {
      current = job.id;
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
    if (job.state === 'done') {
      const where = job.app_message ?? `Exported to ${job.path ?? 'the exports folder'}`;
      notice(`${job.title} done${typeof job.took === 'number' ? ` in ${job.took} s` : ''}. ${where}`, job.sent === false ? 'info' : 'ok');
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
