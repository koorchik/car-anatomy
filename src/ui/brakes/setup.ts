// What the visitor set on a page of the brakes: the brakes themselves (page-brakes.ts), the load in the boot, the tyres
// and the road, as made until something is changed; and what the brakes are to the split between the axles. Pure: the
// address carries it (`b` the brakes, `t` the tyres, `g` the road) and the tests move every control of it.
//
// `b` is the change alone, as JSON of named fields in base64url, like the designers' codes: a field a later stage adds
// keeps the links given out before it, and one this page does not know is left alone.

import { criticalDecelG, withRearLoad, type BrakeCar, type BrakeSplit } from '../../brakes/balance.ts';
import { PEDAL_MAX } from '../../brakes/runs/quasi.ts';
import { Kg, M, N, PA_PER_BAR } from '../../brakes/units.ts';
import { sameDesign, type BrakeDesign, type DesignKey } from '../../brake-designer/design.ts';
import { editBrakes } from '../../brake-designer/edit.ts';
import { shareOf, withFrontShare } from '../../brake-designer/presets.ts';
import { ColdStatics } from '../../brake-designer/statics.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { brakeCarOf } from '../../data/brake-cars.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import type { PageBalance } from '../../data/brakes.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import { brakesOn, editOnPage, pageBase } from './page-brakes.ts';

export interface BrakeSetup {
  brakes: BrakeDesign;
  /** The electronics share the force between the axles; the rest of the scene is a car without them. */
  ebd: boolean;
  /** Over the rear axle, kg. */
  bootKg: number;
  tyre: TyreId;
  surface: SurfaceId;
}

export const BOOT_KG = { min: 0, max: 200, step: 10 } as const;
/** The front share a slider offers, as far as the rear pistons that make it can be built. */
export const SHARE_RANGE = { min: 0.4, max: 0.95, step: 0.005 } as const;

/** The tyres a page offers: the shared ones, and its own car's when they are of another kind. */
export const tyresOf = (own: TyreId): readonly TyreId[] => (TYRE_IDS.includes(own) ? TYRE_IDS : [own, ...TYRE_IDS]);

/** The page's car as made, on a dry road. */
export const factorySetup = (car: string, page: PageBalance): BrakeSetup => ({ brakes: pageBase(car), ebd: false, bootKg: 0, tyre: page.tyre, surface: 'dry' });

/** The car with the boot loaded, and its brakes, for the core. */
export const loadedCar = (car: BrakeCar, setup: BrakeSetup): BrakeCar => (setup.bootKg > 0 ? withRearLoad(car, Kg(setup.bootKg)) : car);

// ---- The split of a design between the axles ----

const odds = (share: number): number => share / (1 - share);
const shareOfOdds = (o: number): number => o / (1 + o);

/**
 * The brakes as their share is told: a valve holds the rear back only past its knee, so the share is that without it. The
 * LuAZ's spring by the pedal is no such valve: a foot is past it at once, and the share of its car has it in itself.
 */
const springHeld = (d: BrakeDesign): boolean => brakesOf(d.car)?.spec.rearLimiter?.by === 'pedal-spring';
const told = (d: BrakeDesign): BrakeDesign => (d.limiter && !(springHeld(d) && kneeOf(d) === null) ? { ...d, limiter: false } : d);

/**
 * What the page's share is over that of the record's own hydraulics, as odds. The GT4's page takes its split from the GT3
 * its brakes come from, and what the visitor does to the brakes moves that split in the measure in which it moves the
 * hydraulics' own.
 */
const pageOver = (d: BrakeDesign, page: PageBalance): number => odds(page.frontForceShare) / odds(shareOf(pageBase(d.car)));

/** β, the front share of the brake force on the page, with a light foot. */
export const pageShare = (d: BrakeDesign, page: PageBalance): number =>
  sameDesign(d, pageBase(d.car)) ? page.frontForceShare : shareOfOdds(odds(shareOf(told(d))) * pageOver(d, page));

/** The brakes with rear pistons that give the front axle that share of the page. */
export function withPageShare(d: BrakeDesign, page: PageBalance, share: number): BrakeDesign {
  const out = withFrontShare(told(d), shareOfOdds(odds(share) / pageOver(d, page)));
  return out.limiter === d.limiter ? out : { ...out, limiter: d.limiter };
}

/** The shares the rear pistons can make, the slider's own ends inside. */
export function shareRange(d: BrakeDesign, page: PageBalance): { min: number; max: number } {
  const { min, max } = SHARE_RANGE;
  const at = (share: number): number => pageShare(withPageShare(d, page, share), page);
  return { min: Math.max(min, at(min)), max: Math.min(max, at(max)) };
}

/**
 * The split as the balance sees it: the share, and the valve with the deceleration at which the rear lines reach its
 * pressure.
 */
export function splitOf({ brakes, ebd = false }: Pick<BrakeSetup, 'brakes'> & Partial<BrakeSetup>, page: PageBalance): BrakeSplit {
  const frontShare = pageShare(brakes, page);
  if (ebd) return { frontShare, valve: { kind: 'ebd' } };
  const kneeG = brakes.limiter && told(brakes) !== brakes ? (kneeOf(brakes) ?? kneeOf(brakes, N(0))) : null;
  return { frontShare, valve: kneeG === null ? { kind: 'none' } : { kind: 'limiter', kneeG, slope: brakes.limiterSlope } };
}

/** A foot by which the share is told (forceShare), N. */
const LIGHT_FOOT = N(100);
const HALVINGS = 30;

const staticsOf = (d: BrakeDesign): ColdStatics => {
  const car = carBodyById(d.car)!;
  const { front, rear } = tyreRadiiM(car);
  return new ColdStatics({ ...brakesToSpec(d), rearLimiter: null }, brakeCarOf(car), { front: M(front), rear: M(rear) });
};

/** The deceleration at which the rear lines reach the valve's pressure, g; null for one that a foot of `from` is past. */
function kneeOf(d: BrakeDesign, from: N = LIGHT_FOOT): number | null {
  const statics = staticsOf(d);
  const knee = d.limiterBar * PA_PER_BAR;
  const reached = (foot: number): boolean => {
    statics.press(N(foot));
    return statics.state.pressure[RL]! >= knee;
  };
  if (from > 0 && reached(from)) return null;
  let [lo, hi] = [from as number, PEDAL_MAX as number];
  for (let i = 0; i < HALVINGS; i++) {
    const mid = (lo + hi) / 2;
    if (reached(mid)) hi = mid;
    else lo = mid;
  }
  return statics.press(N(hi));
}

/** A valve put in is set this much before the page's crossing, g [our choice, as the designer's is]. */
const KNEE_BEFORE_CROSSING_G = 0.1;
const KNEE_LEAST_G = 0.1;

/** A move of a control on a page: a valve put in is set for the split that the page shows, or as the car has its own. */
export function editPage(d: BrakeDesign, key: DesignKey, value: BrakeDesign[DesignKey], page: PageBalance | null): BrakeDesign {
  const out = editOnPage(d, key, value);
  if (key !== 'limiter' || !value) return out;
  const base = pageBase(d.car);
  if (base.limiter) return editBrakes(out, { limiterBar: base.limiterBar, limiterSlope: base.limiterSlope });
  if (!page) return out;
  const at = Math.max(KNEE_LEAST_G, criticalDecelG(brakeCarOf(carBodyById(d.car)!), pageShare(out, page)) - KNEE_BEFORE_CROSSING_G);
  const pressure = staticsOf(out).rearPressureAt(at);
  return pressure === null ? out : editBrakes(out, { limiterBar: Math.round(pressure / PA_PER_BAR) });
}

/** A setup from anywhere, a link included, with only what the page can show: anything else stays as made. */
export function clampSetup(asked: Readonly<Record<string, unknown>>, factory: BrakeSetup): BrakeSetup {
  const one = <T extends string>(list: readonly T[], value: unknown, or: T): T => (list.includes(value as T) ? (value as T) : or);
  const { bootKg } = asked;
  return {
    brakes: brakesOn(factory.brakes.car, asked.brakes),
    ebd: asked.ebd === true,
    bootKg: typeof bootKg === 'number' && Number.isFinite(bootKg) ? Math.min(BOOT_KG.max, Math.max(BOOT_KG.min, bootKg)) : factory.bootKg,
    tyre: one(tyresOf(factory.tyre), asked.tyre, factory.tyre),
    surface: one(SURFACE_IDS, asked.surface, factory.surface),
  };
}

type SetupQuery = Partial<Record<'b' | 't' | 'g', string>>;

/** The fields `b` of an address holds, of every scene that wrote into it; none in a link cut short or mistyped. */
export function readChanges(b: string | undefined): Record<string, unknown> {
  if (!b) return {};
  try {
    const read: unknown = JSON.parse(fromBase64Url(b));
    return typeof read === 'object' && read !== null && !Array.isArray(read) ? { ...read } : {};
  } catch {
    return {};
  }
}

/** `b` with these fields set and the others as they are; undefined takes a field out. Null when nothing is left to write. */
export function writeB(b: string | undefined, fields: Readonly<Record<string, unknown>>): string | null {
  const out = readChanges(b);
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) delete out[key];
    else out[key] = value;
  }
  return Object.keys(out).length ? toBase64Url(JSON.stringify(out)) : null;
}

/** `b` with a scene's fields as they now are: a value the factory's own is not written, and what the other scenes put there stays. */
export const writeChanges = <T extends object>(b: string | undefined, setup: T, factory: T, fields: ReadonlyArray<keyof T & string>): string | null =>
  writeB(b, Object.fromEntries(fields.map((field) => [field, setup[field] === factory[field] ? undefined : setup[field]])));

/** The setup an address asks for. */
export const setupFromQuery = (query: Readonly<Record<string, string>>, factory: BrakeSetup): BrakeSetup => clampSetup({ ...readChanges(query.b), tyre: query.t, surface: query.g }, factory);

/** The keys of the address for a setup: null for what is as made, so that the car's own address stays short. `b` is the address's now. */
export function setupQuery(setup: BrakeSetup, factory: BrakeSetup, b?: string): Record<keyof SetupQuery, string | null> {
  return {
    b: writeChanges(b, setup, factory, ['ebd', 'bootKg']),
    t: setup.tyre === factory.tyre ? null : setup.tyre,
    g: setup.surface === factory.surface ? null : setup.surface,
  };
}
