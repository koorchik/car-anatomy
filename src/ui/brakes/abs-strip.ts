// The strip over the scene 'ABS': the same stop twice, side by side, once with the anti-lock and once without, each car
// on its way from the line where the foot touched the pedal, with the mark its locked wheels leave and, once it stands,
// how far it went. The car of the close-up is the solid one, the other its ghost.

import { t } from '../../i18n/t.ts';
import { esc, num } from './words.ts';

export const LANES = ['with', 'without'] as const;
export type Lane = (typeof LANES)[number];

const laneName = (lane: Lane): string => (lane === 'with' ? t('З ABS') : t('Без ABS'));

/** A car's outline, its nose to the right and that at the picture's right edge: the distance is where the nose is. */
const CAR = '<svg viewBox="0 0 44 16" aria-hidden="true"><path d="M1 12V8.5L4 7l7-5h13l8 5 9 1.6 2 1.9V12z"/><circle cx="10" cy="12.4" r="3"/><circle cx="34" cy="12.4" r="3"/></svg>';

export const stripHtml = (): string => `<div class="brk-a-strip" id="brk-a-strip">
      ${LANES.map((lane) => `<div class="brk-a-lane" id="brk-a-lane-${lane}"><span class="brk-a-lane-name">${esc(laneName(lane))}</span><div class="brk-a-track"><i class="brk-a-skid"></i><span class="brk-a-car">${CAR}</span><b class="brk-a-stop"></b></div></div>`).join('')}
      <p class="brk-a-scale" id="brk-a-scale"></p>
    </div>`;

interface LaneEls {
  root: HTMLElement;
  car: HTMLElement;
  skid: HTMLElement;
  stop: HTMLElement;
}

/** The part of the track the longer stop takes: its figure stands after it. */
const FULL = 0.86;
const TICKS_M = [5, 10, 20, 50, 100, 200] as const;
/** The rule has about this many divisions at most. */
const TICKS = 9;

export class AbsStrip {
  private readonly root: HTMLElement;
  private readonly lanes: Record<Lane, LaneEls>;
  private longestM = 1;

  constructor(root: HTMLElement) {
    this.root = root;
    const lane = (id: Lane): LaneEls => {
      const el = root.querySelector<HTMLElement>(`#brk-a-lane-${id}`)!;
      const part = (name: string): HTMLElement => el.querySelector<HTMLElement>(`.brk-a-${name}`)!;
      return { root: el, car: part('car'), skid: part('skid'), stop: part('stop') };
    };
    this.lanes = { with: lane('with'), without: lane('without') };
  }

  /** The longest way of the two sets the scale; the solid lane is the close-up's car. */
  scale(longestM: number, solid: Lane): void {
    this.longestM = Math.max(1, longestM);
    const tick = TICKS_M.find((m) => this.longestM / FULL / m <= TICKS) ?? 500;
    this.root.style.setProperty('--tick', `${((100 * FULL * tick) / this.longestM).toFixed(2)}%`);
    this.root.querySelector('#brk-a-scale')!.textContent = t('поділка {n} м, від натискання педалі', { n: tick });
    for (const lane of LANES) this.lanes[lane].root.classList.toggle('ghost', lane !== solid);
  }

  /** Where the car is, m from the touch; since where it has slid on locked wheels, or null; its distance once it stands. */
  move(lane: Lane, atM: number | null, slidM: number, stoppedM: number | null): void {
    const { root, car, skid, stop } = this.lanes[lane];
    root.classList.toggle('waiting', atM === null);
    if (atM === null) return;
    const at = (m: number): string => `${((100 * FULL * Math.max(0, m)) / this.longestM).toFixed(2)}%`;
    car.style.left = stop.style.left = at(atM);
    skid.style.left = at(atM - slidM);
    skid.style.width = at(Math.min(atM, slidM));
    const text = stoppedM === null ? '' : t('{n} м', { n: num(stoppedM, stoppedM < 100 ? 1 : 0) });
    if (stop.textContent !== text) stop.textContent = text;
  }
}
