// The chain of effects a change of tyres has: what was changed → the patch → the friction → the car. Nobody writes these
// figures: chainOf runs the one model (shod.ts) on the car before and after and says what came out different, each
// difference signed and as a share of what was before.
//
// A cell holds the largest of its own effects, for the axle where it is the largest. The car keeps its two largest: what
// the bend shows first (its highest speed there, and the speed the tyres float up at), then what is felt elsewhere (the
// speed at the same revs, how sharply an axle answers). Where no water stands on asphalt, floating is asked of a puddle
// of 8 mm, the depth the tests take, and `puddle` says so; on snow and ice there is none to float in.

import { Millimetres, type BarGauge, type Celsius, type FrictionCoefficient, type Metres, type MetresPerS } from '../shared/units.ts';
import type { RoadSurfaceId } from '../vehicle/surface.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { axleFriction, bendSpeed, floatsAt, patchOf, pressureOf, response, rollsBy, type Axle, type PerAxle, type ShodCar, type TyreRoad } from './shod.ts';

/** One run of the chain's model: a shod car, its road, the bend and the speed it comes in at. */
export interface ChainRun {
  readonly car: ShodCar;
  readonly road: TyreRoad;
  readonly bend: Metres;
  readonly speed: MetresPerS;
}

interface Between<T> {
  readonly before: T;
  readonly after: T;
}

/** What differs between the two runs. */
export type TyreChange =
  | ({ readonly of: 'type' } & Between<TyreId>)
  | ({ readonly of: 'width' | 'profile'; readonly axle: Axle } & Between<TyreDims>)
  /** `axle`: the one it was changed on, where it was not on both alike. */
  | ({ readonly of: 'pressure'; readonly axle?: Axle } & Between<BarGauge>)
  | ({ readonly of: 'tread' | 'water' } & Between<Millimetres>)
  | ({ readonly of: 'temperature' } & Between<Celsius>)
  | ({ readonly of: 'surface' } & Between<RoadSurfaceId>)
  | ({ readonly of: 'speed' } & Between<MetresPerS>);

/** `change` is after over before less 1, and 1 where there was nothing before; an axle is null for the whole car. */
interface Told<T> extends Between<T> {
  readonly axle: Axle | null;
  readonly change: number;
}

export type PatchEffect =
  | ({ readonly of: 'length' | 'sag' } & Told<Millimetres>)
  /** The share of the patch on the road, at the speed of the run. */
  | ({ readonly of: 'dry' } & Told<number>);
export type FrictionEffect = { readonly of: 'friction' } & Told<FrictionCoefficient>;
export type CarEffect =
  | ({ readonly of: 'bend' } & Told<MetresPerS>)
  | ({ readonly of: 'floats'; readonly puddle: boolean } & Told<MetresPerS>)
  /** Over the factory tyre: the car's speed at the same revs, and how sharply an axle answers. */
  | ({ readonly of: 'sameRevs' | 'response' } & Told<number>);
export type Effect = PatchEffect | FrictionEffect | CarEffect;

/**
 * Why a change moves fewer than two cells: on a wet road it works in standing water alone; the tyres are afloat before it and after it,
 * so there is no friction to change; the model has no such law for this road; or it has one, and here it gives next to
 * nothing (two types alike on this road, water the grooves still take away, a worn slick).
 */
export type OnlyWhere = 'inWater' | 'afloat' | 'noLaw' | 'little';

export interface Chain {
  readonly changed: readonly TyreChange[];
  readonly patch: PatchEffect;
  readonly friction: FrictionEffect;
  readonly car: CarEffect;
  /** The car's largest effects that moved, two at the most, `car` first. */
  readonly outcomes: readonly CarEffect[];
  /** Null where at least two cells moved, or nothing was changed. */
  readonly only: OnlyWhere | null;
}

/** Water of the tests that name its depth. @source tyres/spin-up */
export const PUDDLE = Millimetres(8);
/** Less than a twentieth of a per cent is no change. @source tyres/numerics */
const MOVED = 0.0005;
export const moved = (effect: Effect): boolean => Math.abs(effect.change) >= MOVED;

const changeOf = (before: number, after: number): number => (before === after ? 0 : before === 0 ? Math.sign(after) : after / before - 1);
const told = <T extends number>(axle: Axle | null, before: T, after: T): Told<T> => ({ axle, before, after, change: changeOf(before, after) });

const AXLES: PerAxle<Axle> = [0, 1];
/** How large an effect is, the same there and back: a half as large as a double. */
const sizeOf = ({ before, after }: Effect): number => (before === after ? 0 : Math.abs(Math.log(after / before)));
/** The largest effect, the first of equals. */
const largest = <E extends Effect>(effects: readonly E[]): E => effects.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));

function changesOf({ car: a, road: ra, speed: va }: ChainRun, { car: b, road: rb, speed: vb }: ChainRun): readonly TyreChange[] {
  const changed: TyreChange[] = [];
  if (a.set.type !== b.set.type) changed.push({ of: 'type', before: a.set.type, after: b.set.type });
  for (const axle of AXLES) {
    const [before, after] = [a.set.sizes[axle], b.set.sizes[axle]];
    if (before.widthMm !== after.widthMm) changed.push({ of: 'width', axle, before, after });
    else if (before.aspect !== after.aspect) changed.push({ of: 'profile', axle, before, after });
  }
  const bars = AXLES.map((axle) => ({ axle, before: pressureOf(a.set, axle), after: pressureOf(b.set, axle) })).filter(({ before, after }) => before !== after);
  const [one, two] = bars;
  if (two && one!.before === two.before && one!.after === two.after) changed.push({ of: 'pressure', before: two.before, after: two.after });
  else for (const bar of bars) changed.push({ of: 'pressure', ...bar });
  if (a.set.tread !== b.set.tread) changed.push({ of: 'tread', before: a.set.tread, after: b.set.tread });
  if (ra.surface !== rb.surface) changed.push({ of: 'surface', before: ra.surface, after: rb.surface });
  if (ra.temperature !== rb.temperature) changed.push({ of: 'temperature', before: ra.temperature, after: rb.temperature });
  if (ra.water !== rb.water) changed.push({ of: 'water', before: ra.water, after: rb.water });
  if (va !== vb) changed.push({ of: 'speed', before: va, after: vb });
  return changed;
}

function patchEffects(a: ChainRun, b: ChainRun): readonly PatchEffect[] {
  const patches = AXLES.map((axle) => [axle, patchOf(a.car, a.road, axle, a.speed), patchOf(b.car, b.road, axle, b.speed)] as const);
  const all = <K extends 'length' | 'dry' | 'sag'>(of: K) => patches.map(([axle, before, after]) => ({ of, ...told(axle, before[of], after[of]) }) as PatchEffect);
  const shape = [...all('length'), ...all('dry')];
  // How far it sinks follows from the rest and is told where nothing else of the patch moves: another profile.
  const sag = all('sag');
  return shape.some(moved) || !sag.some(moved) ? shape : sag;
}

const paved = ({ road: { surface } }: ChainRun): boolean => surface === 'dry' || surface === 'wet';
const stands = ({ road }: ChainRun): Millimetres => (road.surface === 'wet' && road.water > 0 ? road.water : Millimetres(0));

const floatEffects = (a: ChainRun, b: ChainRun): readonly CarEffect[] => {
  if (!paved(a) || !paved(b)) return [];
  // A tyre off a dry road onto water has no speed to compare the new one with.
  if (stands(a) > 0 !== stands(b) > 0) return [];
  const puddle = !(stands(a) > 0);
  const [before, after] = [floatsAt(a.car, puddle ? PUDDLE : stands(a)), floatsAt(b.car, puddle ? PUDDLE : stands(b))];
  return AXLES.map((axle) => ({ of: 'floats', puddle, ...told(axle, before[axle], after[axle]) }));
};

/** Why so little came of these changes; asked where fewer than two cells moved. */
function onlyWhere(changed: readonly TyreChange[], frictions: readonly FrictionEffect[], a: ChainRun, b: ChainRun): OnlyWhere {
  if (frictions.every(({ before, after }) => before === 0 && after === 0)) return 'afloat';
  const all = (...of: readonly TyreChange['of'][]): boolean => changed.every((change) => of.includes(change.of));
  if (all('tread') && b.road.surface === 'wet') return stands(a) > 0 ? 'little' : 'inWater';
  // Nobody we have read measured friction on snow against its temperature, and no law of the tread is for snow or ice yet.
  return all('tread', 'temperature') && (b.road.surface === 'snow' || (b.road.surface === 'ice' && all('tread'))) ? 'noLaw' : 'little';
}

/** What the change from one run to the other does, by the model run on both. */
export function chainOf(before: ChainRun, after: ChainRun): Chain {
  const changed = changesOf(before, after);
  const patch = largest(patchEffects(before, after));
  const frictions = AXLES.map((axle): FrictionEffect => ({
    of: 'friction', ...told(axle, axleFriction(before.car, before.road, axle, before.speed), axleFriction(after.car, after.road, axle, after.speed)),
  }));
  const friction = largest(frictions);
  const bend: CarEffect = { of: 'bend', ...told(null, bendSpeed(before.car, before.road, before.bend), bendSpeed(after.car, after.road, after.bend)) };
  const floats = floatEffects(before, after);
  const felt = (of: 'sameRevs' | 'response', by: (car: ShodCar, axle: Axle) => number, axles: readonly Axle[] = AXLES): CarEffect =>
    largest(axles.map((axle): CarEffect => ({ of, ...told(axle, by(before.car, axle), by(after.car, axle)) })));
  // The engine's revs reach the road through the axles it drives: a larger front tyre does nothing to them on a rear-driven car.
  const driven = AXLES.filter((axle) => after.car.chassis.driven[axle]);
  const bySize = (effects: readonly CarEffect[]): readonly CarEffect[] => effects.filter(moved).sort((x, y) => sizeOf(y) - sizeOf(x));
  const seen = bySize([bend, ...(floats.length ? [largest(floats)] : [])]);
  const outcomes = [...seen, ...bySize([felt('sameRevs', rollsBy, driven), felt('response', response)])].slice(0, 2);
  const cells = [patch, friction].filter(moved).length + (outcomes.length ? 1 : 0);
  return {
    changed, patch, friction, car: outcomes[0] ?? bend, outcomes,
    only: !changed.length || cells >= 2 ? null : onlyWhere(changed, frictions, before, after),
  };
}
