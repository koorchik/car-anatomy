// A car seen from above on a 2D canvas, as the tyres section draws it: the comparison's five in their bend
// (compare-view.ts) and the one of the scene «Water» (water-way-view.ts).

import type { ViewMode } from '../../scene/model-types.ts';
import { Metres } from '../../shared/units.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { outerDiameterM, parseTyreSize } from '../../vehicle/tyre-size.ts';

/** A car's outline, m. A record without its dimensions gets a body around its wheels [illustration]. */
export interface Outline {
  readonly lengthM: Metres;
  readonly widthM: Metres;
  readonly wheelbaseM: Metres;
  readonly trackM: readonly [Metres, Metres];
  /** Wheels: diameter and width, front and rear. */
  readonly tyres: ReadonlyArray<readonly [Metres, Metres]>;
}

export function outlineOf(car: CarBody): Outline {
  const { wheelbaseM, trackFrontM, trackRearM } = car.body;
  const size = (text: string): readonly [Metres, Metres] => {
    const tyre = parseTyreSize(text);
    return [Metres(outerDiameterM(tyre)), Metres(tyre.widthMm / 1000)];
  };
  return {
    lengthM: Metres(car.dimensions?.lengthM ?? wheelbaseM + 1.8),
    widthM: Metres(car.dimensions?.widthM ?? Math.max(trackFrontM, trackRearM) + 0.28),
    wheelbaseM: Metres(wheelbaseM),
    trackM: [Metres(trackFrontM), Metres(trackRearM)],
    tyres: [size(car.tyre.size), size(car.tyre.sizeRear ?? car.tyre.size)],
  };
}

export interface CarInks {
  readonly bone: string;
  readonly dark: string;
  readonly body: string;
}

export interface CarLook {
  /** Pixels in a metre of the car. */
  readonly scale: number;
  readonly view: ViewMode;
  /** The front wheels turned to the car's right, rad. */
  readonly steer: number;
  /** The line round its body. */
  readonly line: string;
  readonly inks: CarInks;
}

/** The four wheels about the car's middle, px, nose along +x: front before rear, the car's left before its right. */
export const wheelsOf = (o: Outline, scale: number): ReadonlyArray<{ x: number; y: number; size: readonly [Metres, Metres]; front: boolean }> =>
  [o.wheelbaseM / 2, -o.wheelbaseM / 2].flatMap((x, axle) =>
    [-1, 1].map((side) => ({ x: x * scale, y: (side * o.trackM[axle]! * scale) / 2, size: o.tyres[axle]!, front: axle === 0 })));

/** Draws the car about the canvas's origin, nose along +x. */
export function drawCarAbove(g: CanvasRenderingContext2D, o: Outline, { scale, view, steer, line, inks: { bone, dark, body } }: CarLook): void {
  const len = o.lengthM * scale;
  const half = (o.widthM * scale) / 2;
  if (view === 'mechanism') {
    const axles = [o.wheelbaseM / 2, -o.wheelbaseM / 2];
    g.strokeStyle = bone;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(axles[0]! * scale, 0);
    g.lineTo(axles[1]! * scale, 0);
    axles.forEach((x, axle) => {
      g.moveTo(x * scale, (-o.trackM[axle]! * scale) / 2);
      g.lineTo(x * scale, (o.trackM[axle]! * scale) / 2);
    });
    g.stroke();
  }
  for (const wheel of wheelsOf(o, scale)) {
    const [d, w] = wheel.size;
    g.save();
    g.translate(wheel.x, wheel.y);
    if (wheel.front) g.rotate(steer);
    g.fillStyle = dark;
    g.strokeStyle = bone;
    g.lineWidth = 0.75;
    g.beginPath();
    g.roundRect((-d * scale) / 2, (-w * scale) / 2, d * scale, w * scale, 1.5);
    g.fill();
    g.stroke();
    g.restore();
  }
  if (view === 'mechanism') return;
  g.beginPath();
  g.roundRect(-len / 2, -half, len, 2 * half, [half * 0.45, half * 0.75, half * 0.75, half * 0.45]);
  g.globalAlpha = view === 'solid' ? 0.92 : 0.45;
  g.fillStyle = body;
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.stroke();
  // The cabin, set back: which way the car faces.
  g.fillStyle = dark;
  g.globalAlpha = view === 'solid' ? 0.75 : 0.35;
  g.beginPath();
  g.roundRect(-len * 0.3, -half * 0.74, len * 0.46, half * 1.48, half * 0.35);
  g.fill();
  g.globalAlpha = 1;
}
