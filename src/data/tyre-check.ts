// The model beside the tests of tyre-tests.ts: what friction a published figure means, and what the model gives for the
// same conditions. The table (scripts/tyre-table.ts) and tests/tyre-types.test.ts ask here, so both hold a row the same
// way.

import { surfaceGrip, treadTemperature } from '../tyres/grip.ts';
import { REFERENCE, TYRE_TYPES } from '../tyres/types.ts';
import { Celsius, FrictionCoefficient, G, kmhToMps, type KmPerH, type Metres } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { ChangedFigure, Span, TyreTest } from './tyre-tests.ts';

export interface TyreCheck {
  /** What the two numbers are: friction itself, friction over another type's or another condition's, or per cent of a lap. */
  readonly as: 'friction' | 'ratio' | 'lap';
  readonly measured: number;
  readonly model: number;
  /** Half-width of the band around the model's figure, in the figure's own numbers. */
  readonly band: number;
  readonly inside: boolean;
}

/** The later stage of the core that will answer a row: its size and water, its heat and wear, or its laps. */
export type LaterStage = 'T1b' | 'T1c' | 'T1d';

/** A lap of one car on a type, s: only whoever asks for the laps pays for them. */
export type LapTime = (type: TyreId) => number;

/** How a lap's time answers friction: t ∝ μ^-0.4 (research §8, the lap of three cars). It turns a band of friction into one of lap time. */
const LAP_PER_GRIP = 0.4;

/** The tread of the Flat-Trac's hot tyre: the paper gives no degrees, and the road tyre's window was solved for this [estimate]. */
const COLD_TO_HOT: Span<Celsius> = [Celsius(50), Celsius(90)];

/** Mean friction of a stop: v²/(2·g·d), the whole car with its anti-lock. */
export const stopFriction = (fromKmh: KmPerH, metres: Metres): FrictionCoefficient => FrictionCoefficient(kmhToMps(fromKmh) ** 2 / (2 * G * metres));

const mean = ([a, b]: readonly [number, number]): number => (a + b) / 2;
/** The middle of a test's tyres, taken in friction and not in metres. */
const middleStop = (fromKmh: KmPerH, metres: Span<Metres>): number => mean([stopFriction(fromKmh, metres[0]), stopFriction(fromKmh, metres[1])]);

/** The model's friction in a test's conditions; where the test gives no temperature, at the one the type's figure belongs to. */
function modelGrip(type: TyreId, surface: SurfaceId, road: TyreTest['road']): number {
  if (road) return mean([surfaceGrip(type, surface, treadTemperature(surface, road[0])), surfaceGrip(type, surface, treadTemperature(surface, road[1]))]);
  return surfaceGrip(type, surface, surface === 'dry' ? TYRE_TYPES[type].dry.reference : REFERENCE[surface]);
}

/** Which stage brings the model of a figure this one cannot give; null for one it can. */
export function laterStage({ figure, surface, tread }: TyreTest): LaterStage | null {
  if (figure.kind === 'warmUp') return 'T1d';
  if (surface === 'gravel' || figure.kind === 'life') return 'T1c';
  if (figure.kind === 'aquaplaning') return 'T1b';
  if (tread !== undefined) return 'T1c';
  if (figure.kind !== 'change') return null;
  if ('pressureShare' in figure.by || 'bar' in figure.by || 'widthMm' in figure.by) return 'T1b';
  return peakAt(figure.of, figure.by) ? null : 'T1c';
}

/** The two treads between which the peak was compared; null for any other change. */
function peakAt(of: ChangedFigure, by: Extract<TyreTest['figure'], { kind: 'change' }>['by']): Span<Celsius> | null {
  if (of !== 'peak') return null;
  if ('tread' in by) return by.tread;
  return 'fromColdToHot' in by ? COLD_TO_HOT : null;
}

/** A test's friction where it tells it by itself, for a point on the chart; null for a comparison. */
export function testFriction({ figure }: TyreTest): Span<FrictionCoefficient> | null {
  if (figure.kind === 'friction') return figure.mu;
  if (figure.kind === 'skidpad') return [FrictionCoefficient(+figure.g[0]), FrictionCoefficient(+figure.g[1])];
  if (figure.kind === 'stop') return [stopFriction(figure.fromKmh, figure.metres[1]), stopFriction(figure.fromKmh, figure.metres[0])];
  return null;
}

/** The model against a test; null where a later stage has the model, or nobody gave `lapTime` for a lap. */
export function checkTest(test: TyreTest, lapTime?: LapTime): TyreCheck | null {
  const { type, surface, figure, road } = test;
  if (laterStage(test) || surface === 'gravel') return null;
  const spread = TYRE_TYPES[type][surface].band.value;
  const made = (as: TyreCheck['as'], measured: number, model: number, band = spread * model): TyreCheck => ({
    as, measured, model, band, inside: Math.abs(measured - model) <= band,
  });
  const over = (other: TyreId): number => modelGrip(type, surface, road) / modelGrip(other, surface, road);
  switch (figure.kind) {
    case 'stop':
      return made('friction', middleStop(figure.fromKmh, figure.metres), modelGrip(type, surface, road));
    case 'friction':
      return made('friction', mean(figure.mu), modelGrip(type, surface, road));
    case 'skidpad':
      return made('friction', mean(figure.g), modelGrip(type, surface, road));
    case 'stopBeside':
      return made('ratio', mean([figure.otherMetres / figure.metres[0], figure.otherMetres / figure.metres[1]]), over(figure.other));
    case 'stopLonger': {
      // The test told only the difference, so the other stop is the model's.
      const other = kmhToMps(figure.fromKmh) ** 2 / (2 * G * modelGrip(figure.than, surface, road));
      return made('ratio', other / (other + figure.byMetres), over(figure.than));
    }
    case 'stillAt':
      return made('ratio', 1 - (figure.kmh / figure.fromKmh) ** 2, over(figure.when));
    case 'change': {
      const [cold, hot] = peakAt(figure.of, figure.by)!;
      return made('ratio', 1 + mean(figure.percent) / 100, surfaceGrip(type, surface, hot) / surfaceGrip(type, surface, cold));
    }
    case 'lapGain': {
      if (!lapTime) return null;
      return made('lap', mean(figure.percent), 100 * (1 - lapTime(type) / lapTime(figure.than)), 100 * LAP_PER_GRIP * spread);
    }
    // laterStage has already turned these away.
    case 'aquaplaning':
    case 'life':
    case 'warmUp':
      return null;
  }
}
