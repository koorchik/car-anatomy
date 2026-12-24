// What the scene «Rubber» draws of a type of tyre at a temperature: how deep the block settles between the stones, how
// late it comes back behind them, how much of it smears, what stands between it and ice, how its sipes open. The
// direction of every change follows the mechanism and hangs on how far the tread is from its type's optimum
// (src/tyres/types.ts); its size is drawn large, so that it is seen [estimate, for the drawing]. The page quotes no
// number of it: the friction it shows is surfaceGrip.
//
// Rubber is hard and gives little back late when it is cold, and soft but quick when it is hot; in between, where a tread
// is made to work, its hysteresis is at its largest [Michelin, The tyre: grip, pp. 14, 19].

import type { Celsius } from '../../shared/units.ts';
import { COLD_ICE } from '../../tyres/friction.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import { WORKING_LOSS } from '../../tyres/warmth.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { heldShare } from './rubber-press.ts';
import { TREAD_PATTERNS } from './tread-data.ts';

export type RubberRoad = 'dry' | 'snow' | 'ice';

export interface RubberLook {
  /** Millimetres of the block, which is drawn a hundred times larger: how far it sinks under the highest stone. */
  settle: number;
  /** The slide over which it comes back behind a stone. */
  lag: number;
  /** 0 a clean stone, 1 a stone the rubber smears itself over. */
  smear: number;
  /** Water between the block and the ice. */
  film: number;
  /** How far a stud goes into the ice. */
  bite: number;
  /** How wide the sipes stand open at the road. */
  open: number;
}

/** The peaks cold rubber stays on, and how much deeper a warm one goes. */
const PEAKS = 0.14;
const DEEPER = 1.16;
/** Even hard rubber comes back a little late; at its optimum it does the latest. */
const QUICK = 0.12;
const LATE = 2.6;
/** The change is drawn over this many half-widths of the type's window. */
const DRAWN_OVER = 0.3;
/** What fully smeared rubber loses of its hold on a stone: the dark film it leaves is what let go. */
export const SMEARED_AWAY = 0.8;
/** Fully smeared this far past the optimum, half-widths. */
const SMEARED = 0.42;
const FILM = 0.75;
/** A film thinner than this no longer parts the rubber from the ice. */
const PARTS = 0.12;
/** Gaps this wide, a share of a block's pitch, hold snow without any sipes. */
const WIDE_GAP = 0.3;

/** Cold negative, hot positive, in half-widths of the type's window on a dry road. */
export function offOptimum(type: TyreId, tread: Celsius): number {
  const { optimum, halfWidth } = TYRE_TYPES[type].dry.window.value!;
  return (tread - optimum) / halfWidth;
}

/** Into `out`, for a frame to ask without allocating. */
export function lookOf(type: TyreId, road: RubberRoad, tread: Celsius, out: RubberLook): RubberLook {
  out.settle = out.film = out.bite = out.smear = 0;
  out.lag = QUICK;
  out.open = 0.12;
  if (road === 'snow') {
    // Nobody has published snow friction at two temperatures, so the picture does not change with it either.
    out.settle = 0.5;
    out.open = 1.5;
    return out;
  }
  if (road === 'ice') {
    const cold = Math.min(1, Math.max(0, tread / COLD_ICE));
    out.film = FILM * (1 - cold);
    // Soft melting ice lets the stud in; hard cold ice hardly does.
    out.bite = 1.1 - 0.8 * cold;
    out.open = 0.6;
    return out;
  }
  const off = offOptimum(type, tread);
  const near = Math.exp(-((off / DRAWN_OVER) ** 2));
  out.settle = PEAKS + DEEPER * (off < 0 ? near : 1);
  out.lag = QUICK + LATE * near;
  const works = Math.sqrt(WORKING_LOSS);
  out.smear = Math.min(1, Math.max(0, (off - works) / (SMEARED - works)));
  return out;
}

/** Whether the block lies on the ice itself. The picture and the words both ask here. */
export const onBareIce = ({ film }: RubberLook): boolean => film < PARTS;

export const newLook = (): RubberLook => ({ settle: 0, lag: QUICK, smear: 0, film: 0, bite: 0, open: 0 });

/** The share of the block's foot that lies on stones and holds them. Of the drawing, as everything here: the page quotes no number of it. */
export const holdingShare = (look: RubberLook): number => heldShare({ settle: look.settle, lag: look.lag, travel: 0 }) * (1 - SMEARED_AWAY * look.smear);

/** What the rubber does on a dry road, in the words of the page. */
export type RubberMood = 'peaks' | 'flows' | 'smears';
export function moodOf(type: TyreId, tread: Celsius): RubberMood {
  const off = offOptimum(type, tread);
  const works = Math.sqrt(WORKING_LOSS);
  return off < -works ? 'peaks' : off > works ? 'smears' : 'flows';
}

/** Sipes across the block of the scene: a winter tread has some millimetres between them, a summer one hardly any. */
export function sipesOf(type: TyreId): number {
  const fine = Math.max(...TREAD_PATTERNS[type].ribs.map((rib) => rib.sipes ?? 0));
  return fine < 2 ? fine : 2 * fine - 2;
}

/** What of the type's tread holds snow: its sipes, the wide gaps of an off-road one, or nothing much. */
export type SnowHold = 'sipes' | 'gaps' | 'none';
export function snowHoldOf(type: TyreId): SnowHold {
  if (sipesOf(type) >= 2) return 'sipes';
  return TREAD_PATTERNS[type].ribs.every((rib) => rib.gap >= WIDE_GAP) ? 'gaps' : 'none';
}

export const hasStuds = (type: TyreId): boolean => TREAD_PATTERNS[type].studs !== undefined;
