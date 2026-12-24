// The valve timing as engineers draw it: one turn of the crank with TDC at the top, the intake and the exhaust as two arcs
// from opening to closing. A pull on an end of an arc moves that event. Under it stand the four events in words, each a
// native slider for the keyboard and the screen reader; the ring is their picture and a pointer's way to them.

import { VALVE_SIDES } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { CONTROLS, type ControlSpec } from './controls.ts';
import type { ControlKey } from './kind.ts';
import type { CylinderRun } from './run.ts';
import { fmt } from './words.ts';

const R = { exhaust: 62, intake: 80 } as const;
/** How far from an end of an arc, in the dial's units, a pointer still takes it. */
const REACH = 24;
const NS = 'http://www.w3.org/2000/svg';

export const DIAL_CONTROLS: readonly ControlSpec[] = CONTROLS.filter((c) => c.onDial);

/** A point on the ring at a crank angle: clockwise from the top, as the crank turns seen from the front. */
export function onRing(angle: number, r: number): { x: number; y: number } {
  const a = (angle * Math.PI) / 180;
  return { x: r * Math.sin(a), y: -r * Math.cos(a) };
}

/** The angle of the cycle inside a range that a point around the dial stands for; past an end of the range that end. */
export function angleFor(x: number, y: number, now: number, from: number, to: number): number {
  const turn = (Math.atan2(x, -y) * 180) / Math.PI;
  // Of the turns of the cycle, the one nearest to where the event is.
  const angle = turn + 360 * Math.round((now - turn) / 360);
  return Math.min(to, Math.max(from, Math.round(angle)));
}

/** An opening longer than a turn is a whole ring: between two points of a circle SVG draws less than one. */
export function arc(from: number, closes: number, r: number): string {
  const to = Math.min(closes, from + 359.9);
  const a = onRing(from, r);
  const b = onRing(to, r);
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

interface Handle {
  spec: ControlSpec;
  input: HTMLInputElement;
  output: HTMLElement;
  knob: SVGCircleElement;
  value: number;
}

export class ValveDial {
  readonly element = document.createElement('div');
  private readonly svg: SVGSVGElement;
  private readonly arcs: Record<'intake' | 'exhaust', SVGPathElement>;
  private readonly factory: Record<'intake' | 'exhaust', SVGPathElement>;
  private readonly hand: SVGElement;
  private readonly overlap: ArrayLike<SVGTSpanElement>;
  private readonly note: HTMLElement;
  private readonly handles = new Map<ControlKey, Handle>();
  private readonly onPick: (spec: ControlSpec, value: number) => void;
  private run: CylinderRun | null = null;
  private held: Handle | null = null;

  constructor(id: string, onPick: (spec: ControlSpec, value: number) => void) {
    this.onPick = onPick;
    this.element.className = 'cyl-dial';
    const mark = (a: number): string => {
      const p = onRing(a, 92);
      const q = onRing(a, 52);
      return `M${p.x} ${p.y}L${q.x} ${q.y}`;
    };
    this.element.innerHTML = `
      <svg viewBox="-112 -112 224 224" role="presentation">
        <path class="cyl-dial-cross" d="${mark(0)}${mark(90)}${mark(180)}${mark(270)}"/>
        <circle class="cyl-dial-ring" r="${R.exhaust}"/><circle class="cyl-dial-ring" r="${R.intake}"/>
        <path class="cyl-dial-factory" stroke="${VALVE_SIDES.exhaust}"/><path class="cyl-dial-factory" stroke="${VALVE_SIDES.intake}"/>
        <path class="cyl-dial-arc" stroke="${VALVE_SIDES.exhaust}"/><path class="cyl-dial-arc" stroke="${VALVE_SIDES.intake}"/>
        <g class="cyl-dial-hand"><path d="M0 -38V-55"/></g>
        <text y="-98">${t('ВМТ')}</text><text y="109">${t('НМТ')}</text>
        <text class="cyl-dial-overlap"><tspan x="0" y="-3"></tspan><tspan x="0" y="13"></tspan></text>
      </svg>
      <div class="cyl-dial-events"></div>
      <p class="cyl-control-note" hidden></p>`;
    this.svg = this.element.querySelector('svg')!;
    const [exhaustFactory, intakeFactory] = this.element.querySelectorAll<SVGPathElement>('.cyl-dial-factory');
    const [exhaustArc, intakeArc] = this.element.querySelectorAll<SVGPathElement>('.cyl-dial-arc');
    this.factory = { exhaust: exhaustFactory!, intake: intakeFactory! };
    this.arcs = { exhaust: exhaustArc!, intake: intakeArc! };
    this.hand = this.element.querySelector('.cyl-dial-hand')!;
    this.overlap = this.element.querySelectorAll('tspan');
    this.note = this.element.querySelector('.cyl-control-note')!;
    const list = this.element.querySelector('.cyl-dial-events')!;
    for (const spec of DIAL_CONTROLS) {
      const row = document.createElement('label');
      row.className = 'cyl-dial-event';
      row.innerHTML = `<i style="background:${VALVE_SIDES[spec.onDial!]}"></i><span>${spec.label}</span><output></output><input class="sr-only" type="range" id="${id}-${spec.key}" step="1"/>`;
      list.append(row);
      const input = row.querySelector('input')!;
      const knob = document.createElementNS(NS, 'circle');
      knob.setAttribute('r', '8');
      knob.setAttribute('class', 'cyl-dial-knob');
      knob.setAttribute('fill', VALVE_SIDES[spec.onDial!]);
      this.svg.append(knob);
      const handle: Handle = { spec, input, output: row.querySelector('output')!, knob, value: 0 };
      this.handles.set(spec.key, handle);
      input.addEventListener('input', () => this.onPick(spec, Number(input.value)));
      input.addEventListener('focus', () => knob.classList.add('focus'));
      input.addEventListener('blur', () => knob.classList.remove('focus'));
    }
    this.svg.addEventListener('pointerdown', (event) => this.take(event));
    this.svg.addEventListener('pointermove', (event) => this.pull(event));
    // A finger with an event in hand does not scroll the page, or the browser takes the pull away for it. The pointer
    // comes down before the touch, so by now it is known; a finger anywhere else on the dial scrolls as usual.
    this.svg.addEventListener('touchstart', (event) => this.held && event.preventDefault(), { passive: false });
    for (const over of ['pointerup', 'pointercancel'] as const) {
      this.svg.addEventListener(over, () => {
        this.held?.knob.classList.remove('held');
        this.held = null;
      });
    }
  }

  /** A pointer in the dial's own units, from its middle. */
  private at(event: PointerEvent): { x: number; y: number } {
    const box = this.svg.getBoundingClientRect();
    const unit = 224 / Math.min(box.width, box.height);
    return { x: (event.clientX - box.left - box.width / 2) * unit, y: (event.clientY - box.top - box.height / 2) * unit };
  }

  private take(event: PointerEvent): void {
    if (event.button !== 0 || !this.run) return;
    const p = this.at(event);
    let near = REACH;
    for (const handle of this.handles.values()) {
      const q = onRing(handle.value, R[handle.spec.onDial!]);
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < near) {
        near = d;
        this.held = handle;
      }
    }
    if (!this.held) return;
    // The keyboard goes on with the event in hand; the browser's own answer to the press would take the focus back.
    event.preventDefault();
    this.held.knob.classList.add('held');
    this.svg.setPointerCapture(event.pointerId);
    this.held.input.focus({ preventScroll: true });
  }

  private pull(event: PointerEvent): void {
    const { held, run } = this;
    if (!held || !run) return;
    const { x, y } = this.at(event);
    const { from, to } = held.spec.range(run);
    const value = angleFor(x, y, held.value, from, to);
    if (value !== held.value) this.onPick(held.spec, value);
  }

  /** `picked` is a value the visitor has set and the run has not taken up yet. */
  set(run: CylinderRun, picked: { key: ControlKey | null; value: number } | null): void {
    this.run = run;
    for (const handle of this.handles.values()) {
      const { spec, input } = handle;
      const { from, to } = spec.range(run);
      const value = picked?.key === spec.key ? picked.value : spec.value(run);
      handle.value = value;
      input.min = String(from);
      input.max = String(to);
      input.value = String(value);
      const text = spec.text(value, run);
      input.setAttribute('aria-valuetext', text);
      handle.output.textContent = text;
      const p = onRing(value, R[spec.onDial!]);
      handle.knob.setAttribute('cx', p.x.toFixed(2));
      handle.knob.setAttribute('cy', p.y.toFixed(2));
    }
    const value = (key: ControlKey): number => this.handles.get(key)!.value;
    const { valves } = run.gearAt(run.setup);
    for (const [side, opens, closes] of [['exhaust', 'exhaustOpens', 'exhaustCloses'], ['intake', 'intakeOpens', 'intakeCloses']] as const) {
      this.arcs[side].setAttribute('d', arc(value(opens), value(closes), R[side]));
      this.factory[side].setAttribute('d', arc(valves[opens], valves[closes], R[side]));
    }
    const both = Math.round(value('exhaustCloses') - value('intakeOpens'));
    // In two rows, to stay inside the hand's circle.
    const words = (both > 0 ? t('перекриття {n}°', { n: fmt(both) }) : t('без перекриття')).split(' ');
    for (const i of [0, 1]) this.overlap[i]!.textContent = words[i] ?? '';
    const hit = run.valveHit(run.setup);
    this.note.hidden = hit < 0.05;
    this.note.textContent = hit < 0.05 ? '' : t('У справжньому двигуні клапан тут ударився б об поршень: бракує {n} мм. Розрахунок цього не враховує й іде далі.', { n: fmt(hit, 1) });
  }

  /** The crank as it stands now. */
  turn(angle: number): void {
    this.hand.setAttribute('transform', `rotate(${(angle % 360).toFixed(1)})`);
  }
}
