// From a wheel elsewhere on the site to the same wheel on a glass road, `#/tyres/<type>?s=patch`: its type is the page,
// its size and pressure go in the settings' code. The pages of the types stand on the site's cars, so a wheel of no car
// there goes to the nearest size any of them can wear, and a pressure past their slider to its end; the link says which.

import { tyrePage } from '../../data/tyres.ts';
import { formatRoute } from '../../shell/routes.ts';
import { BarDifference, Millimetres, type BarGauge } from '../../shared/units.ts';
import { nominalPressure, type Axle } from '../../tyres/shod.ts';
import { profileSteps, WIDTH_CHANGE, widthRange } from '../../tyres/widths.ts';
import { FILE_SIZE, type TyreDims } from '../../vehicle/tyre-rating.ts';
import { tyreVertical, type TyreChoice } from '../../vehicle/tyre-data.ts';
import { outerDiameterM } from '../../vehicle/tyre-size.ts';
import { sizeWith } from './lanes.ts';
import { COMPARE_CARS, DEFAULT_STATE, factorySizes, queryOf } from './state.ts';
import { DEFAULT_SETTINGS, onStep, PRESSURE, type TyreSettings } from './state-code.ts';
import type { BodyCarId } from '../../data/ids.ts';

export interface Wheel {
  readonly type: TyreChoice;
  /** None for a wheel that is the one its tyre file was measured on. */
  readonly size: TyreDims | null | undefined;
  /** The car whose wheel it is, and its axle. */
  readonly car: string | null;
  readonly axle: Axle;
  readonly pressure: BarGauge;
}

type Fitted = Pick<TyreSettings, 'axle' | 'front' | 'rear' | 'profile'> & { readonly car: BodyCarId; readonly size: TyreDims };

const widthOn = (axle: Axle, change: Millimetres): Pick<TyreSettings, 'front' | 'rear'> =>
  axle === 0 ? { front: change, rear: DEFAULT_SETTINGS.rear } : { front: DEFAULT_SETTINGS.front, rear: change };

/** How far two tyres are apart, mm: the width and the diameter shape the print, and the rim only the sidewall over it. */
const apart = (a: TyreDims, b: TyreDims): Millimetres =>
  Millimetres(Math.abs(a.widthMm - b.widthMm) + 1000 * Math.abs(outerDiameterM({ ...a, speed: '' }) - outerDiameterM({ ...b, speed: '' })) + (25.4 * Math.abs(a.rimIn - b.rimIn)) / 4);

/** The changes of width the panel offers, the smallest first: of two sizes as near, the one nearer to the factory's wins. */
const CHANGES = Array.from({ length: (WIDTH_CHANGE.max - WIDTH_CHANGE.min) / WIDTH_CHANGE.step + 1 }, (_, i) => (WIDTH_CHANGE.min + i * WIDTH_CHANGE.step) as Millimetres).sort((a, b) => Math.abs(a) - Math.abs(b));

const found = new Map<string, Fitted>();

/** The nearest size the cars of the tyres' pages can wear: a car's own first, then a change of its width and profile. */
export function nearestWheel(size: TyreDims): Fitted {
  const key = [size.widthMm, size.aspect, size.rimIn].join();
  let best = found.get(key);
  if (best) return best;
  let least = Infinity;
  for (const change of CHANGES) {
    for (const { id: car } of COMPARE_CARS) {
      for (const axle of [0, 1] as const) {
        const factory = factorySizes(car)[axle];
        const { min, max } = widthRange(factory);
        if (change < min || change > max) continue;
        for (const profile of profileSteps(factory, change)) {
          const worn = sizeWith(factory, change, profile);
          const off = apart(worn, size) + Math.abs(profile) * 1e-3;
          if (off < least - 1e-9) {
            least = off;
            best = { car, axle, ...widthOn(axle, change), profile, size: worn };
          }
        }
      }
    }
  }
  found.set(key, best!);
  return best!;
}

const ownWheel = ({ car, axle }: Wheel): Fitted | null => {
  const own = COMPARE_CARS.find(({ id }) => id === car)?.id;
  if (!own) return null;
  const { front, rear, profile } = DEFAULT_SETTINGS;
  return { car: own, axle, front, rear, profile, size: factorySizes(own)[axle] };
};

const same = (a: TyreDims, b: TyreDims): boolean => a.widthMm === b.widthMm && a.aspect === b.aspect && a.rimIn === b.rimIn;

export interface WheelLink {
  readonly href: string;
  /** The size it opens with, where that is not the wheel's own. */
  readonly instead: TyreDims | null;
  /** The pressure it opens with, where the tyres' slider does not reach the wheel's own. */
  readonly pressedTo: BarGauge | null;
}

export function wheelLink(wheel: Wheel): WheelLink {
  const { type } = wheel;
  const size = wheel.size ?? FILE_SIZE[tyreVertical(type).file];
  const own = ownWheel(wheel);
  const { car, size: shown, ...set } = own && same(own.size, size) ? own : nearestWheel(size);
  const nominal = nominalPressure(type);
  const pressure = BarDifference(onStep(wheel.pressure - nominal, PRESSURE) ?? DEFAULT_SETTINGS.pressure);
  const opened = (nominal + pressure) as BarGauge;
  const { y } = queryOf({ ...DEFAULT_STATE, ...set, car, pressure });
  return {
    // The car by name, also the first: the visitor's own (`car=`) would take the place of one left out.
    href: formatRoute({ section: 'tyres', page: 'catalogue', path: [tyrePage(type) ? type : 'street'], query: { s: 'patch', c: car, ...(y === undefined ? {} : { y }) } }),
    instead: same(shown, size) ? null : shown,
    pressedTo: Math.abs(opened - wheel.pressure) > PRESSURE.step / 2 ? opened : null,
  };
}
