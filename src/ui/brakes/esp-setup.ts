// What the visitor sets in the scene 'ESP and traction' besides the page's brakes (page-brakes.ts), whose switch 'ESP' puts
// the unit on the car or takes it off: what happens to the car, on what road and tyres, how fast, how hard it is steered,
// and whether the unit is late. On snow and ice the car is on winter tyres until the visitor picks others. Pure: the address carries it (`b` the fields with the other scenes', `t` the tyres, `g`
// the road) and the tests move every control.

import type { BrakeDesign } from '../../brake-designer/design.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { Kmh, Rad } from '../../brakes/units.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { GAS_PLACES, shodFor, startsOnMotors, type EspSceneRequest, type GasPlace } from '../../data/brake-esp-request.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { readChanges, writeChanges } from './changes.ts';
import { brakesOn, editOnPage, pageBase } from './page-brakes.ts';
import { tyresOf } from './tyre-list.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryTo } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export const ESP_EVENTS = ['dwell', 'moose', 'gas'] as const;
export type EspEvent = (typeof ESP_EVENTS)[number];

export interface EspSetup {
  brakes: BrakeDesign;
  espEvent: EspEvent;
  /** The unit answers late (LATE_S). Only of the two manoeuvres: the gas has a control of its own. */
  espLate: boolean;
  surface: SurfaceId;
  tyre: TyreId;
  dwellKmh: number;
  /** The peaks of the steering, ° at the front wheels. */
  steerDeg: number;
  mooseKmh: number;
  gasPlace: GasPlace;
}

export type EspNumber = 'dwellKmh' | 'steerDeg' | 'mooseKmh';

/** The ranges of the sliders [chosen]: from a manoeuvre no car minds to one that asks more than a dry road has. */
export const ESP_RANGES: Readonly<Record<EspNumber, { min: number; max: number; step: number }>> = {
  dwellKmh: { min: 50, max: 120, step: 10 },
  steerDeg: { min: 4, max: 16, step: 1 },
  // The search of the test goes by the same steps (MOOSE_STEP_KMH).
  mooseKmh: { min: 30, max: 90, step: 2 },
};

/** On the wet road the scene opens on, a moose this page's car passes with the unit and does not without (tests/brakes-esp-scene.test.ts). */
const MOOSE_KMH: Readonly<Partial<Record<BrakePageId, number>>> = { fixed: 50, blended: 44 };

/** The bend the gas is floored in, m of its radius, and the speed the car comes to it at, km/h (TRACTION_BEND, src/data/brake-traction.ts). */
export const BEND_M = 40;
export const BEND_KMH = 40;

/** A car with motors has a straight start alone (brake-esp-scene.ts). */
export const placesOf = (car: BodyCarId): readonly GasPlace[] => (startsOnMotors(car) ? ['start'] : GAS_PLACES);

/** The road an event opens on, where it tells the most: a wet one for steering, ice under one side, snow under all four. */
export const eventRoad = (event: EspEvent, place: GasPlace): SurfaceId => (event !== 'gas' || place === 'bend' ? 'wet' : place === 'side' ? 'ice' : 'snow');

export const espFactory = (page: BrakePageId, car: BodyCarId, tyre: TyreId): EspSetup => ({
  brakes: pageBase(car),
  espEvent: 'dwell',
  espLate: false,
  surface: eventRoad('dwell', 'start'),
  tyre,
  dwellKmh: 80,
  steerDeg: 10,
  mooseKmh: MOOSE_KMH[page] ?? 50,
  gasPlace: startsOnMotors(car) ? 'start' : 'side',
});

/** A setup from anywhere, a link included, with only what the scene can show. A road left out is the event's own. */
export function clampEsp(asked: Readonly<Record<string, unknown>>, factory: EspSetup): EspSetup {
  const { car } = factory.brakes;
  const one = <T extends string | number>(list: readonly T[], value: unknown, or: T): T => (oneOf(list, value) ?? or);
  const number = (key: EspNumber): number => {
    const { min, max, step } = ESP_RANGES[key];
    const value = asked[key];
    const at = typeof value === 'number' && Number.isFinite(value) ? value : factory[key];
    return Math.min(max, Math.max(min, min + Math.round((at - min) / step) * step));
  };
  const espEvent = one<EspEvent>(ESP_EVENTS, asked.espEvent, factory.espEvent);
  const gasPlace = one(placesOf(car), asked.gasPlace, factory.gasPlace);
  const surface = one(SURFACE_IDS, asked.surface, eventRoad(espEvent, gasPlace));
  return {
    brakes: brakesOn(car, asked.brakes),
    espEvent,
    espLate: typeof asked.espLate === 'boolean' ? asked.espLate : factory.espLate,
    surface,
    tyre: one(tyresOf(factory.tyre), asked.tyre, shodFor(surface, factory.tyre)),
    dwellKmh: number('dwellKmh'),
    steerDeg: number('steerDeg'),
    mooseKmh: number('mooseKmh'),
    gasPlace,
  };
}

/** The tyres the visitor has picked himself; undefined on the ones the car stands on by itself. */
const picked = ({ tyre, surface }: EspSetup, own: TyreId): TyreId | undefined => (tyre === shodFor(surface, own) ? undefined : tyre);

/** A move of a control: another event or place comes with its own road, and a road with its tyres. */
export const editEsp = (setup: EspSetup, change: Partial<EspSetup>, factory: EspSetup): EspSetup =>
  clampEsp({ ...setup, tyre: picked(setup, factory.tyre), ...(change.espEvent || change.gasPlace ? { surface: undefined } : {}), ...change }, factory);

export const espFromQuery = (query: QueryText, factory: EspSetup): EspSetup =>
  clampEsp({ ...readChanges(query.b), tyre: query.t, surface: query.g }, factory);

const FIELDS = ['espEvent', 'espLate', 'dwellKmh', 'steerDeg', 'mooseKmh', 'gasPlace'] as const;

/** The keys of the address: null for what is as the event opens. `b` is the address's now. */
export function espQuery(setup: EspSetup, factory: EspSetup, b?: string): Pick<QueryTo<'brakes'>, 'b' | 't' | 'g'> {
  return {
    b: writeChanges(b, setup, factory, FIELDS),
    t: picked(setup, factory.tyre) ?? null,
    g: setup.surface === eventRoad(setup.espEvent, setup.gasPlace) ? null : setup.surface,
  };
}

/** The run of a setup. */
export function espRequest(s: EspSetup): EspSceneRequest {
  const { brakes, surface, tyre } = s;
  const car = { car: brakes.car, spec: brakesToSpec(brakes), surface, tyre };
  const { esp } = brakes;
  if (s.espEvent === 'gas') return { ...car, event: 'gas', place: s.gasPlace, traction: esp };
  const unit = { ...car, esp, late: esp && s.espLate };
  return s.espEvent === 'dwell' ? { ...unit, event: 'dwell', fromKmh: Kmh(s.dwellKmh), amplitude: Rad((s.steerDeg * Math.PI) / 180) } : { ...unit, event: 'moose', fromKmh: Kmh(s.mooseKmh) };
}

/** The search for the highest speed of the moose test of the same car on the same road. */
export function limitsRequest({ brakes, surface, tyre, espLate }: EspSetup): EspSceneRequest {
  return { car: brakes.car, spec: brakesToSpec(brakes), surface, tyre, esp: brakes.esp, late: brakes.esp && espLate, event: 'limits' };
}

/** The same car with the unit the other way about: what the scene lays beside it until the visitor keeps a car of his own. */
export function otherUnit(s: EspSetup): EspSetup {
  const { esp, abs } = s.brakes;
  // There is no unit without the pump and the valves of the anti-lock.
  const armed = esp || abs ? s.brakes : editOnPage(s.brakes, 'abs', true);
  return { ...s, brakes: editOnPage(armed, 'esp', !esp), espLate: false };
}

/** The car of A, with its unit and the tyres picked for it, in what happens on the page now. `own` are the page's. */
export const onRoadOf = (now: EspSetup, a: EspSetup, own: TyreId): EspSetup => ({ ...now, brakes: a.brakes, espLate: a.espLate, tyre: picked(a, own) ?? shodFor(now.surface, own) });

/** Whether two setups are the same run: what the other car is told by, then, is nothing. */
export const sameRun = (a: EspSetup, b: EspSetup): boolean => JSON.stringify(espRequest(a)) === JSON.stringify(espRequest(b));
