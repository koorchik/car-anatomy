// The engine and a wheel side by side in the picture of the gearbox's step, which asks to compare how fast the two turn
// and has neither in sight: the engine's crank as the second step's handle draws it, and a wheel, each on a line from
// the end of the shaft that leads to it. They turn by the angles the 3D is drawn with, so in real time the engine is a
// blur beside a wheel that goes round, and in «Readable» both are followed by eye. Light, without Three.js: the scene
// says where the shafts end on the screen (HowScene.shaftEnds).

import type { Degrees } from '../../shared/units.ts';
import { t } from '../../i18n/t.ts';

/** Where a shaft's end is on the page, px. */
export interface PagePoint {
  x: number;
  y: number;
}

/** What the dials keep clear of: the part of the page the 3D has to itself, px. */
export interface DialRoom {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

type DialId = 'engine' | 'wheel';

/**
 * Radius on the screen, a share of the room's height within limits, px; how far over the shaft the middle stands and how
 * far out along it, in radii; the room round a dial, px [our choice: the dials clear the gearbox at every width].
 */
const PLACE = { share: 0.115, least: 24, most: 62, over: 2.7, out: 0.6, margin: 8, name: 20 } as const;

export function dialRadius(room: DialRoom): number {
  return Math.min(PLACE.most, Math.max(PLACE.least, PLACE.share * (room.bottom - room.top)));
}

/** The middle of a dial over the end of its shaft, inside the room; `side`: −1 out to the left, 1 to the right. */
export function dialPlace(end: PagePoint, side: -1 | 1, r: number, room: DialRoom): PagePoint {
  const keep = (v: number, from: number, to: number): number => Math.max(from, Math.min(to, v));
  return {
    x: keep(end.x + side * PLACE.out * r, room.left + r + PLACE.margin, room.right - r - PLACE.margin),
    y: keep(end.y - PLACE.over * r, room.top + r + PLACE.margin, room.bottom - r - PLACE.name),
  };
}

/** A mark's length at rest, degrees, the time it is drawn out over as it turns, as on a photograph, s, and its longest [our choice]. */
const MARK = { rest: 26, exposureS: 1 / 24, most: 300 } as const;
/** The arm and the spokes go into the blur between these speeds, degrees a second: past the second a frame no longer shows them where they are. */
const BLUR = { from: 1000, to: 3600, left: 0.12 } as const;

/** How long the mark of something turning this fast is, degrees. */
export const markArc = (speed: number): number => Math.min(MARK.most, MARK.rest + Math.abs(speed) * MARK.exposureS);
/** How much of its arm or spokes is seen, 0…1. */
export const armSeen = (speed: number): number => Math.min(1, Math.max(BLUR.left, 1 - (Math.abs(speed) - BLUR.from) / (BLUR.to - BLUR.from)));

/** The mark's tail: arcs over one another from the same leading edge, each shorter one brighter. */
const TAIL = [1, 0.7, 0.45, 0.2] as const;

const tail = (r: number): string => TAIL.map(() => `<circle class="how-dial-mark" r="${r}" pathLength="360"/>`).join('');
const spokes = Array.from({ length: 5 }, (_, i) => `<path d="M-4 -8L-6 -33H6L4 -8z" transform="rotate(${i * 72})"/>`).join('');

const DRAWN: Readonly<Record<DialId, () => string>> = {
  engine: () => `<circle class="how-dial-rim" r="46"/>${tail(32)}<g data-arm><rect class="how-dial-arm" x="-8" y="-36" width="16" height="46" rx="8"/><circle class="how-dial-knob" cy="-32" r="9"/></g><circle class="how-dial-hub" r="5"/>`,
  wheel: () => `<circle class="how-dial-tyre" r="42"/>${tail(42)}<g class="how-dial-spokes" data-arm>${spokes}</g><circle class="how-dial-felly" r="34"/><circle class="how-dial-hub" r="9"/>`,
};

const dialHtml = (id: DialId, name: string): string => `<i class="how-dial-line" data-line="${id}"></i><p class="how-dial" data-dial="${id}"><svg viewBox="-50 -50 100 100">${DRAWN[id]()}</svg><span>${name}</span></p>`;

export const dialsHtml = (): string => dialHtml('engine', t('двигун')) + dialHtml('wheel', t('колесо'));

export class TurnDials {
  private readonly box: HTMLElement;
  /** The angle a dial had a frame ago, and how fast it turns, degrees a second. */
  private readonly turning = { engine: { at: 0, speed: 0 }, wheel: { at: 0, speed: 0 } };

  constructor(box: HTMLElement) {
    this.box = box;
    box.innerHTML = dialsHtml();
  }

  hide(): void {
    this.box.hidden = true;
  }

  frame(dt: number, angles: Readonly<Record<DialId, Degrees>>, ends: Readonly<Record<DialId, PagePoint>>, room: DialRoom): void {
    this.box.hidden = false;
    const r = dialRadius(room);
    // The engine is where its shaft comes from, whichever side the visitor has turned the picture to.
    const side = ends.engine.x >= ends.wheel.x ? 1 : -1;
    this.place('engine', ends.engine, side, r, room);
    this.place('wheel', ends.wheel, side === 1 ? -1 : 1, r, room);
    this.turn('engine', angles.engine, dt);
    this.turn('wheel', angles.wheel, dt);
  }

  private place(id: DialId, end: PagePoint, side: -1 | 1, r: number, room: DialRoom): void {
    const at = dialPlace(end, side, r, room);
    const dial = this.box.querySelector<HTMLElement>(`[data-dial="${id}"]`)!;
    dial.style.width = `${(2 * r).toFixed(1)}px`;
    dial.style.transform = `translate(${(at.x - r).toFixed(1)}px, ${(at.y - r).toFixed(1)}px)`;
    // From under the name to the shaft.
    const from = { x: at.x, y: at.y + r + PLACE.name };
    const line = this.box.querySelector<HTMLElement>(`[data-line="${id}"]`)!;
    line.style.width = `${Math.max(0, end.y > from.y ? Math.hypot(end.x - from.x, end.y - from.y) : 0).toFixed(1)}px`;
    line.style.transform = `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px) rotate(${Math.atan2(end.y - from.y, end.x - from.x).toFixed(3)}rad)`;
  }

  /** A dial at its angle: its mark as long as the turn it makes in the exposure, ending where the arm points. */
  private turn(id: DialId, angle: Degrees, dt: number): void {
    const d = this.turning[id];
    if (dt > 0) d.speed += (Math.abs(angle - d.at) / dt - d.speed) * Math.min(1, 6 * dt);
    d.at = angle;
    const dial = this.box.querySelector(`[data-dial="${id}"]`)!;
    const arc = markArc(d.speed);
    const at = angle % 360;
    dial.querySelectorAll('.how-dial-mark').forEach((mark, i) => {
      const length = arc * TAIL[i]!;
      mark.setAttribute('stroke-dasharray', `${length.toFixed(0)} 360`);
      mark.setAttribute('transform', `rotate(${(at - 90 - length).toFixed(1)})`);
    });
    const arm = dial.querySelector<SVGElement>('[data-arm]')!;
    arm.setAttribute('transform', `rotate(${at.toFixed(1)})`);
    arm.style.opacity = armSeen(d.speed).toFixed(2);
  }
}
