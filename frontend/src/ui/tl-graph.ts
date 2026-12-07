import { api } from '../io/api';
import { clipStore, type ClipLane } from '../io/clips';
import { el, q, setClass, setText } from './dom';
import { runCommand } from './run';
import { laneKey } from './tl-track';
import { onTimeline } from './timeline';

const SVG = 'http://www.w3.org/2000/svg';

function range(lane: ClipLane, values: number[]): [number, number] {
  if (lane.kind === 'control') return [-1, 1];
  if (lane.kind === 'expression' || lane.kind === 'viseme') return [0, 1];
  const all = values.concat(lane.keys.map((k) => k[1]));
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max(1e-3, (hi - lo) * 0.1);
  return [lo - pad, hi + pad];
}

onTimeline(({ body }) => {
  const names = q(body, '.ui-tl-name-list');
  const track = q(body, '.ui-tl-track');
  const graph = el(`<div class="ui-tl-graph" hidden><span class="ui-tl-graph-title"></span><svg class="ui-tl-graph-svg" preserveAspectRatio="none"><path class="ui-tl-graph-zero"></path><path class="ui-tl-graph-curve"></path><g class="ui-tl-graph-keys"></g></svg></div>`);
  track.append(graph);
  const svg = q<SVGSVGElement>(graph, 'svg');
  const curve = q<SVGPathElement>(graph, '.ui-tl-graph-curve');
  const zero = q<SVGPathElement>(graph, '.ui-tl-graph-zero');
  const keys = q<SVGGElement>(graph, '.ui-tl-graph-keys');
  let open: string | null = null;
  let ticket = 0;

  const close = (): void => {
    open = null;
    graph.hidden = true;
    for (const n of Array.from(names.children)) setClass(n, 'is-graphed', false);
  };

  const draw = async (): Promise<void> => {
    const c = clipStore.view().current;
    const lane = c?.lanes.find((l) => laneKey(l) === open);
    if (!c || !lane) { close(); return; }
    const t = ++ticket;
    const reply = (await api.run('clip.curve', { clip: c.name, kind: lane.kind, target: lane.target, points: 300 })) as { result?: { frames: number[]; values: number[] } };
    if (t !== ticket || !reply.result) return;
    const { frames, values } = reply.result;
    graph.style.top = `${24 + (track.querySelector<HTMLElement>('.ui-tl-audio-lanes')?.offsetHeight ?? 0)}px`;
    const [lo, hi] = range(lane, values);
    const w = Math.max(1, track.clientWidth);
    const h = Math.max(1, graph.clientHeight);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const x = (f: number): number => (f / c.frames) * w;
    const y = (v: number): number => h - 8 - ((v - lo) / (hi - lo || 1)) * (h - 16);
    curve.setAttribute('d', frames.map((f, i) => `${i ? 'L' : 'M'}${x(f).toFixed(1)},${y(values[i]).toFixed(1)}`).join(''));
    zero.setAttribute('d', lo < 0 && hi > 0 ? `M0,${y(0)}H${w}` : '');
    keys.replaceChildren(...lane.keys.map(([f, v]) => {
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('cx', String(x(f)));
      dot.setAttribute('cy', String(y(v)));
      dot.setAttribute('r', '5');
      dot.setAttribute('class', 'ui-tl-graph-key');
      dot.dataset.frame = String(f);
      dot.dataset.value = String(v);
      return dot;
    }));
    graph.dataset.lo = String(lo);
    graph.dataset.hi = String(hi);
    setText(q(graph, '.ui-tl-graph-title'), `${lane.target.replace(/_/g, ' ')}: drag a key up or down`);
  };

  names.addEventListener('click', (e) => {
    const label = (e.target as HTMLElement).closest('.ui-tl-name-label');
    const row = label?.closest<HTMLElement>('.ui-tl-name');
    if (!row?.dataset.key) return;
    if (open === row.dataset.key) { close(); return; }
    open = row.dataset.key;
    for (const n of Array.from(names.children)) setClass(n, 'is-graphed', n === row);
    graph.hidden = false;
    void draw();
  });

  keys.addEventListener('pointerdown', (e) => {
    const dot = e.target as SVGCircleElement;
    const c = clipStore.view().current;
    const lane = c?.lanes.find((l) => laneKey(l) === open);
    if (!dot.dataset.frame || !c || !lane) return;
    e.stopPropagation();
    dot.setPointerCapture(e.pointerId);
    const lo = Number(graph.dataset.lo);
    const hi = Number(graph.dataset.hi);
    const h = graph.clientHeight;
    const box = graph.getBoundingClientRect();
    let value = Number(dot.dataset.value);
    const move = (m: PointerEvent): void => {
      const py = Math.min(h - 8, Math.max(8, m.clientY - box.top));
      value = lo + ((h - 8 - py) / (h - 16)) * (hi - lo);
      dot.setAttribute('cy', String(py));
    };
    dot.addEventListener('pointermove', move);
    dot.addEventListener('pointerup', () => {
      dot.removeEventListener('pointermove', move);
      void runCommand('clip.set_key', { clip: c.name, kind: lane.kind, target: lane.target, time: Number(dot.dataset.frame) / c.rate, value: Math.round(value * 10000) / 10000 });
    }, { once: true });
  });

  clipStore.onChange(() => { if (open) void draw(); });
  new ResizeObserver(() => { if (open) void draw(); }).observe(track);
  graph.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
});
