// The model beside the tests of tyre-tests.ts: what friction a published figure means, and what the model gives for the
// same conditions. The table (scripts/tyre-table.ts) and tests/tyre-types.test.ts ask here, so both hold a row the same
// way.

import { surfaceGrip, treadTemperature, warmStiffness } from '../tyres/grip.ts';
import { fitTyre, sizeFactors } from '../tyres/size.ts';
import { REFERENCE, TYRE_TYPES } from '../tyres/types.ts';
import { dryShare, spinUpSpeed } from '../tyres/water.ts';
import { rubberOf } from '../tyres/rubber.ts';
import { treadLost, wornDryPeak, wornOnSnow, wornStiffness } from '../tyres/wear.ts';
import {
  BarGauge, Celsius, FrictionCoefficient, G, Inches, kmhToMps, KmPerH, Millimetres, mpsToKmh, Newtons, type Metres, type MetresPerS,
} from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { lateralPeakN, longitudinalPeakN, tyreAt } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { Change, ChangedFigure, Span, TyreTest } from './tyre-tests.ts';

export interface TyreCheck {
  /** What the two numbers are: friction itself, a figure over another type's or another condition's, per cent of a lap, or km/h. */
  readonly as: 'friction' | 'ratio' | 'lap' | 'speed';
  readonly measured: number;
  readonly model: number;
  /** Half-width of the band around the model's figure, in the figure's own numbers. */
  readonly band: number;
  readonly inside: boolean;
}

/** Who will answer a row this model cannot: the core's later stage, its laps; or nobody, as the site tells no tyre's life in kilometres. */
export type LaterStage = 'T1d' | 'nobody';

/** A lap of one car on a type, s: only whoever asks for the laps pays for them. */
export type LapTime = (type: TyreId) => number;

/** How much longer a car stops with an anti-lock than with locked wheels (antiLockLonger, src/suspension/brake-turn.ts), the mean of the catalogue's cars on their own tyres. */
export type AntiLockLonger = (surface: SurfaceId) => number;

/** How a lap's time answers friction: t ∝ μ^-0.4 (research §8, the lap of three cars). It turns a band of friction into one of lap time. */
const LAP_PER_GRIP = 0.4;

/** The tread of the Flat-Trac's hot tyre: the paper gives no degrees, and the road tyre's window was solved for this [estimate]. */
const COLD_TO_HOT: Span<Celsius> = [Celsius(50), Celsius(90)];

/** Mean friction of a stop: v²/(2·g·d), the whole car with its anti-lock. */
export const stopFriction = (fromKmh: KmPerH, metres: Metres): FrictionCoefficient => FrictionCoefficient(kmhToMps(fromKmh) ** 2 / (2 * G * metres));

// What the tests of size and water leave out, so that every row meets the model in the same conditions [estimate].
/** Water where the source names none: the depth the tests that name one take. */
const DEEP_WATER = Millimetres(8);
/** The film of a wet stop. */
const WET_FILM = Millimetres(1);
const WET_STOP_FROM = kmhToMps(KmPerH(80));
const USUAL_SIZE: TyreDims = { widthMm: Millimetres(225), aspect: 40, rimIn: Inches(18) };
const USUAL_BAR = BarGauge(2.3);
const WHEEL_LOAD_N = 4000;
/** How far brands of one size stand from each other in the speed they float at: 80–86 km/h over the TCS's tyres, rounded up. */
const FLOATING_BAND = 0.05;
/** One tyre in two sizes has no brands to differ by: what the law may miss the change of that speed by, in points. */
const FLOATING_CHANGE_BAND = 0.02;

/** The nine cars of the gravel test differ by about this much from their mean, in points [estimate]. */
const GRAVEL_STOP_BAND = 0.05;

/** A size and a pressure. */
type Shod = readonly [TyreDims, BarGauge];

/** The tyre before and after a change of size or pressure; null for any other change. */
function sizeChange(by: Change): readonly [Shod, Shod] | null {
  if ('widthMm' in by) return [[{ ...USUAL_SIZE, widthMm: by.widthMm[0] }, USUAL_BAR], [{ ...USUAL_SIZE, widthMm: by.widthMm[1] }, USUAL_BAR]];
  if ('bar' in by) return [[USUAL_SIZE, by.bar[0]], [USUAL_SIZE, by.bar[1]]];
  if ('pressureShare' in by) return [[USUAL_SIZE, USUAL_BAR], [USUAL_SIZE, BarGauge(USUAL_BAR * by.pressureShare)]];
  return null;
}

/** The speed a type floats up at; a new tread where the test names none. */
const floatsAt = (type: TyreId, [size, pressure]: Shod, water: Millimetres, tread: Millimetres = TYRE_TYPES[type].tread.value): MetresPerS =>
  spinUpSpeed({ width: size.widthMm, pressure, tread, grooves: TYRE_TYPES[type].grooves.value }, water);

/** Mean friction of a stop from `v` on a film, over what the tyre would hold if none of its patch were lifted: the
 *  distance is the integral of v·dv over the dry share. */
function filmShare(v: MetresPerS, spinUp: MetresPerS): number {
  const dry = dryShare(v, spinUp);
  return (1 - dry) / -Math.log(dry);
}

/** What a change of size or pressure does to a figure of the tyre, as a ratio; null where the model has no such figure. */
function changedBySize(type: TyreId, surface: SurfaceId, of: ChangedFigure, [before, after]: readonly [Shod, Shod]): number | null {
  const factors = sizeFactors(after[0], before[0], after[1], before[1]);
  const tyre = tyreAt(type, Newtons(WHEEL_LOAD_N));
  const peak = (peakN: typeof lateralPeakN): number => peakN(fitTyre(tyre, factors).set, Newtons(WHEEL_LOAD_N)) / peakN(tyre.set, Newtons(WHEEL_LOAD_N));
  const water = (what: (shod: Shod) => number): number => what(after) / what(before);
  switch (of) {
    case 'peak': return peak(lateralPeakN);
    case 'cornering-stiffness': return factors.corneringStiffness;
    case 'aquaplaning-speed': return water((shod) => floatsAt(type, shod, DEEP_WATER));
    // The stop is as much shorter as the friction is greater.
    case 'stop': return 1 / (peak(longitudinalPeakN) * (surface === 'wet' ? water((shod) => filmShare(WET_STOP_FROM, floatsAt(type, shod, WET_FILM))) : 1));
    case 'traction': return null;
  }
}

const mean = ([a, b]: readonly [number, number]): number => (a + b) / 2;
/** The middle of a test's tyres, taken in friction and not in metres. */
const middleStop = (fromKmh: KmPerH, metres: Span<Metres>): number => mean([stopFriction(fromKmh, metres[0]), stopFriction(fromKmh, metres[1])]);

/** The model's friction in a test's conditions; where the test gives no temperature, at the one the type's figure belongs to. */
function modelGrip(type: TyreId, surface: SurfaceId, road: TyreTest['road']): number {
  if (road) return mean([surfaceGrip(type, surface, treadTemperature(surface, road[0])), surfaceGrip(type, surface, treadTemperature(surface, road[1]))]);
  return surfaceGrip(type, surface, surface === 'dry' ? TYRE_TYPES[type].dry.reference : REFERENCE[surface]);
}

/** Which stage brings the model of a figure this one cannot give; null for one it can. */
export function laterStage({ figure }: TyreTest): LaterStage | null {
  if (figure.kind === 'warmUp') return 'T1d';
  return figure.kind === 'life' ? 'nobody' : null;
}

/** What a tread worn to this share of a new one's leaves of a figure; null where the model has no such figure. */
function changedByWear(type: TyreId, surface: SurfaceId, of: ChangedFigure, tread: Millimetres): number | null {
  const lost = treadLost(rubberOf(type), tread);
  switch (of) {
    case 'peak': return surface === 'snow' ? wornOnSnow(lost) : surface === 'dry' ? wornDryPeak(lost) : 1;
    case 'cornering-stiffness': return wornStiffness(lost);
    case 'traction': return surface === 'snow' ? wornOnSnow(lost) : null;
    case 'stop': return 1 / wornStop(type, surface, tread, WET_STOP_FROM);
    case 'aquaplaning-speed': return floatsAt(type, [USUAL_SIZE, USUAL_BAR], DEEP_WATER, tread) / floatsAt(type, [USUAL_SIZE, USUAL_BAR], DEEP_WATER);
  }
}

/** Mean friction of a stop on a worn tread over that on a new one. */
function wornStop(type: TyreId, surface: SurfaceId, tread: Millimetres, from: MetresPerS): number {
  const lost = treadLost(rubberOf(type), tread);
  if (surface === 'dry') return wornDryPeak(lost);
  if (surface === 'snow') return wornOnSnow(lost);
  if (surface !== 'wet') return 1;
  const film = (depth?: Millimetres): number => filmShare(from, floatsAt(type, [USUAL_SIZE, USUAL_BAR], WET_FILM, depth));
  return film(tread) / film();
}

/** The tread a change left, or null for any other change. */
function wornTread(type: TyreId, by: Change): Millimetres | null {
  if ('wornTo' in by) return by.wornTo;
  return 'treadDepthShare' in by ? ((TYRE_TYPES[type].tread.value * by.treadDepthShare) as Millimetres) : null;
}

/** The two temperatures of the tread that were compared; null for any other change. */
function coldToHot(by: Change): Span<Celsius> | null {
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

/** The model against a test; null where nobody has the model yet, or nobody gave `lapTime` for a lap or `antiLock` for its stops. */
export function checkTest(test: TyreTest, lapTime?: LapTime, antiLock?: AntiLockLonger): TyreCheck | null {
  const { type, surface, figure, road } = test;
  if (laterStage(test)) return null;
  const spread = TYRE_TYPES[type][surface].band.value;
  const made = (as: TyreCheck['as'], measured: number, model: number, band = spread * model): TyreCheck => ({
    as, measured, model, band, inside: Math.abs(measured - model) <= band,
  });
  const from = 'fromKmh' in figure ? kmhToMps(figure.fromKmh) : WET_STOP_FROM;
  const grip = modelGrip(type, surface, road) * (test.tread === undefined ? 1 : wornStop(type, surface, test.tread, from));
  const over = (other: TyreId): number => grip / modelGrip(other, surface, road);
  switch (figure.kind) {
    case 'stop':
      return made('friction', middleStop(figure.fromKmh, figure.metres), grip);
    case 'friction':
      return made('friction', mean(figure.mu), grip);
    case 'skidpad':
      return made('friction', mean(figure.g), grip);
    case 'stopBeside':
      return made('ratio', mean([figure.otherMetres / figure.metres[0], figure.otherMetres / figure.metres[1]]), over(figure.other));
    case 'stopLonger': {
      // The test told only the difference, so the other stop is the model's.
      const other = kmhToMps(figure.fromKmh) ** 2 / (2 * G * modelGrip(figure.than, surface, road));
      return made('ratio', other / (other + figure.byMetres), over(figure.than));
    }
    case 'stillAt':
      return made('ratio', 1 - (figure.kmh / figure.fromKmh) ** 2, over(figure.when));
    case 'aquaplaning': {
      const size = test.size ? parseTyreSize(test.size) : USUAL_SIZE;
      const model = mpsToKmh(floatsAt(type, [size, USUAL_BAR], test.water ?? DEEP_WATER, test.tread));
      return made('speed', mean(figure.kmh), model, FLOATING_BAND * model);
    }
    case 'change': {
      const shod = sizeChange(figure.by);
      if (shod) {
        const ratio = changedBySize(type, surface, figure.of, shod);
        return ratio === null ? null : made('ratio', 1 + mean(figure.percent) / 100, ratio, figure.of === 'aquaplaning-speed' ? FLOATING_CHANGE_BAND : spread * ratio);
      }
      const measured = 1 + mean(figure.percent) / 100;
      const tread = wornTread(type, figure.by);
      if (tread !== null) {
        const ratio = changedByWear(type, surface, figure.of, tread);
        return ratio === null ? null : made('ratio', measured, ratio, spread * ratio);
      }
      if ('antiLock' in figure.by) return antiLock ? made('ratio', measured, 1 + antiLock(surface), GRAVEL_STOP_BAND) : null;
      const [cold, hot] = coldToHot(figure.by)!;
      if (figure.of === 'cornering-stiffness') return made('ratio', measured, warmStiffness(type, hot) / warmStiffness(type, cold));
      return made('ratio', measured, surfaceGrip(type, surface, hot) / surfaceGrip(type, surface, cold));
    }
    case 'lapGain': {
      if (!lapTime) return null;
      return made('lap', mean(figure.percent), 100 * (1 - lapTime(type) / lapTime(figure.than)), 100 * LAP_PER_GRIP * spread);
    }
    // laterStage has already turned these away.
    case 'life':
    case 'warmUp':
      return null;
  }
}
