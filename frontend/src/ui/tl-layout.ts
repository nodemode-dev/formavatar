import { clipStore } from '../io/clips';
import { el, q, setClass } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { onTimeline } from './timeline';

const TIMING = `<label title="Length in seconds"><span class="ui-tl-word">Length</span><input class="ui-num" type="number" min="0.1" max="600" step="0.5" data-field="seconds" aria-label="Length in seconds"><span class="ui-tl-unit">s</span></label>
<label title="Frames a second"><span class="ui-tl-word">Rate</span><input class="ui-num" type="number" min="1" max="240" step="1" data-field="rate" aria-label="Frames a second"><span class="ui-tl-unit">fps</span></label>
<label title="Loop range in seconds"><span class="ui-tl-word">Loop</span><input class="ui-num" type="number" min="0" step="0.1" data-field="loop_start" aria-label="Loop start in seconds"><span>to</span><input class="ui-num" type="number" min="0" step="0.1" data-field="loop_end" aria-label="Loop end in seconds"></label>`;


onTimeline(({ head, root }) => {
  const timing = q(head, '.ui-tl-timing');
  timing.replaceChildren(...Array.from(el(`<div>${TIMING}</div>`).children));
  const field = (name: string): HTMLInputElement => q<HTMLInputElement>(timing, `[data-field="${name}"]`);

  const paint = (): void => {
    const c = clipStore.view().current;
    setClass(timing, 'is-off', !c);
    if (!c) return;
    const values: Record<string, number> = { seconds: c.seconds, rate: c.rate, loop_start: c.loop[0] / c.rate, loop_end: c.loop[1] / c.rate };
    for (const [name, v] of Object.entries(values)) {
      const input = field(name);
      const text = String(Math.round(v * 100) / 100);
      if (document.activeElement !== input && input.value !== text) input.value = text;
    }
  };

  timing.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const c = clipStore.view().current;
    const v = Number(input.value);
    if (!c || !Number.isFinite(v) || !input.dataset.field) return;
    void runCommand('clip.set_timing', { clip: c.name, [input.dataset.field]: v }).then((ok) => { if (!ok) paint(); });
  });

  const body = root.querySelector<HTMLElement>('.ui-tl-body');
  const track = root.querySelector<HTMLElement>('.ui-tl-track');
  let zoom = 1;
  const setZoom = (z: number, anchor?: number): void => {
    if (!body || !track) return;
    const before = track.offsetWidth;
    const at = anchor ?? body.clientWidth / 2;
    const left = body.scrollLeft;
    zoom = Math.min(16, Math.max(1, z));
    track.style.width = `${zoom * 100}%`;
    const ratio = track.offsetWidth / Math.max(1, before);
    body.scrollLeft = (left + at) * ratio - at;
    track.dispatchEvent(new Event('tl-zoom'));
  };
  const zoomBox = el(`<span class="ui-tl-zoom"><button class="ui-icon-btn" type="button" data-z="-1" title="Show more of the clip" aria-label="Zoom the timeline out">${icon('zoomOut')}</button><button class="ui-icon-btn" type="button" data-z="1" title="Show the clip in more detail" aria-label="Zoom the timeline in">${icon('zoomIn')}</button></span>`);
  timing.before(zoomBox);
  zoomBox.addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]')?.dataset.z;
    if (z) setZoom(zoom * (z === '1' ? 1.5 : 1 / 1.5));
  });
  track?.addEventListener('wheel', (e) => {
    if (!body) return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - body.getBoundingClientRect().left);
      return;
    }
    if (zoom > 1 && !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && (e.target as HTMLElement).closest('.ui-tl-ruler')) {
      e.preventDefault();
      body.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  clipStore.onChange((s) => { if (!s.current) setZoom(1); });

  clipStore.onChange(paint);
  paint();
});
