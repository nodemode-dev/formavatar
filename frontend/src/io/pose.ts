import { api } from './api';
import { live } from './live';

export interface ControlRow { control: string; param: string; stops: [number, number, number] }
export interface ParamRow { id: string; name: string; min: number; max: number; default: number; value: number }
export interface PoseView { open: boolean; controls: ControlRow[]; values: Record<string, number>; params: ParamRow[]; expressions: string[]; whole: boolean }

const SHAPE = new Set(['opened', 'closed', 'mapped', 'unmapped', 'undone', 'redone', 'expression_set', 'expression_removed', 'param_default', 'param_renamed']);

class PoseStore {
  private view: PoseView = { open: false, controls: [], values: {}, params: [], expressions: [], whole: true };
  private readonly listeners = new Set<(v: PoseView) => void>();
  private ticket = 0;
  private started = false;

  current(): PoseView { return this.view; }

  onChange(fn: (v: PoseView) => void): void {
    this.listeners.add(fn);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    live.on('character', (msg) => { this.receive(msg).catch(() => undefined); });
    live.onState((s) => { if (s === 'open') this.reload().catch(() => undefined); });
    this.reload().catch(() => undefined);
  }

  private emit(whole: boolean): void {
    this.view = { ...this.view, whole };
    for (const fn of this.listeners) fn(this.view);
  }

  private async reload(): Promise<void> {
    const ticket = ++this.ticket;
    const status = (await api.run('character.status')) as { result?: { open?: boolean } };
    if (!status.result?.open) {
      if (ticket !== this.ticket) return;
      this.view = { open: false, controls: [], values: {}, params: [], expressions: [], whole: true };
      this.emit(true);
      return;
    }
    const [controls, values, params, faces] = await Promise.all([
      api.run('character.controls') as Promise<{ result?: { controls?: ControlRow[] } }>,
      api.run('character.control_values') as Promise<{ result?: { values?: Record<string, number> } }>,
      api.run('character.params') as Promise<{ result?: { params?: ParamRow[] } }>,
      api.run('character.expressions') as Promise<{ result?: { expressions?: string[] } }>,
    ]);
    if (ticket !== this.ticket) return;
    this.view = {
      open: true,
      controls: controls.result?.controls ?? [],
      values: values.result?.values ?? {},
      params: params.result?.params ?? [],
      expressions: faces.result?.expressions ?? [],
      whole: true,
    };
    this.emit(true);
  }

  private async receive(msg: Record<string, unknown>): Promise<void> {
    const change = typeof msg.change === 'string' ? msg.change : '';
    if (SHAPE.has(change)) { await this.reload(); return; }
    if (change !== 'posed_many' && change !== 'posed' && change !== 'reset') return;
    const ticket = ++this.ticket;
    const [values, params] = await Promise.all([
      api.run('character.control_values') as Promise<{ result?: { values?: Record<string, number> } }>,
      api.run('character.params') as Promise<{ result?: { params?: ParamRow[] } }>,
    ]);
    if (ticket !== this.ticket) return;
    this.view = { ...this.view, values: values.result?.values ?? {}, params: params.result?.params ?? this.view.params };
    this.emit(false);
  }
}

export const poseStore = new PoseStore();
