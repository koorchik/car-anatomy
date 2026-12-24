// What the visitor set in the scene 'Heat': the page's brakes (page-brakes.ts), how crooked their disc runs, the load, the
// tyres, and the run they go through. Pure: the address carries the change alone (`b`, `t`), and the test moves every control of it.
//
// The load over the rear axle is the balance scene's own field (`bootKg`, setup.ts), so it stays from scene to scene.

import type { DiscShape } from '../../brakes/pedal-pulse.ts';
import { ALPINE_RUN, LAPS_MAX, PACE, TEN_STOPS_RUN } from '../../brakes/runs/protocols.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { sameDesign, type BrakeDesign } from '../../brake-designer/design.ts';
import { airflowOf, brakesToSpec } from '../../brake-designer/to-spec.ts';
import { M, Ms, S } from '../../brakes/units.ts';
import type { HeatRequest } from '../../data/brake-heat.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { brakesOn, pageBase } from './page-brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import { BOOT_KG } from './setup.ts';
import { tyresOf } from './tyre-list.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryTo } from '../../shell/routes.ts';

export const HEAT_RUNS = ['stops', 'descent', 'laps'] as const;
export type HeatRunKind = (typeof HEAT_RUNS)[number];
export const AXLES = ['front', 'rear'] as const;
/** The gear left in on the way down: neutral, or one of the first four (every geared car here has them). */
export const GEARS = ['n', '1', '2', '3', '4'] as const;
export type Gear = (typeof GEARS)[number];

/** How long the car stands after the run, s: the fluid is the hottest within it (Volvo's 15 minutes, docs/research/brakes.md). */
export const STAND = S(900);

export interface HeatSetup {
  brakes: BrakeDesign;
  bootKg: number;
  /** How crooked the disc shown stands, and how thick a print of pad material lies on it. They change the pedal and no temperature. */
  runoutMm: number;
  depositMm: number;
  tyre: TyreId;
  /** The brake drawn. */
  axle: (typeof AXLES)[number];
  run: HeatRunKind;
  /** The descent. */
  grade: number;
  speedKmh: number;
  gear: Gear;
  /** The laps. */
  laps: number;
  pace: number;
  /** A slow lap after them. */
  cool: boolean;
}

export type HeatNumber = 'bootKg' | 'runoutMm' | 'depositMm' | 'grade' | 'speedKmh' | 'laps' | 'pace';
export const HEAT_RANGES: Readonly<Record<HeatNumber, { min: number; max: number; step: number }>> = {
  bootKg: BOOT_KG,
  runoutMm: { min: 0, max: 0.1, step: 0.01 },
  depositMm: { min: 0, max: 0.03, step: 0.005 },
  grade: { min: 0.04, max: 0.16, step: 0.01 },
  speedKmh: { min: 30, max: 110, step: 5 },
  laps: { min: 1, max: LAPS_MAX, step: 1 },
  pace: { ...PACE, step: 0.05 },
};

/** What of the page's car the setup depends on. */
export interface HeatPage {
  car: BodyCarId;
  tyre: TyreId;
  /** The site drives its lap with an engine, and the plan gives the laps to the car for the track. */
  laps: boolean;
  /** Whether it has gears to hold it on a descent. */
  geared: boolean;
  vmaxKmh: number;
}

/** The runs a page offers. */
export const runsOf = (page: HeatPage): readonly HeatRunKind[] => HEAT_RUNS.filter((run) => run !== 'laps' || page.laps);

/** The fastest the car goes down the hill: nobody holds it near its top speed there. */
export const descentMaxKmh = (page: HeatPage): number => Math.min(HEAT_RANGES.speedKmh.max, Math.floor((0.9 * page.vmaxKmh) / 5) * 5);

export function factoryHeat(page: HeatPage): HeatSetup {
  return {
    brakes: pageBase(page.car),
    bootKg: 0,
    runoutMm: 0,
    depositMm: 0,
    tyre: page.tyre,
    axle: 'front',
    run: 'stops',
    grade: ALPINE_RUN.grade,
    speedKmh: Math.round(ALPINE_RUN.speed * 3.6),
    gear: 'n',
    laps: 8,
    pace: 0.7,
    cool: false,
  };
}

/** Which of the setup's fields a page has a control for, beside the run's own. */
export function heatControls(page: HeatPage): ReadonlySet<keyof HeatSetup> {
  const { brakeF, brakeR } = pageBase(page.car);
  const out = new Set<keyof HeatSetup>(['bootKg', 'tyre', 'axle', 'run', 'grade', 'speedKmh']);
  if (brakeF === 'disc' || brakeR === 'disc') out.add('runoutMm').add('depositMm');
  if (page.geared) out.add('gear');
  if (page.laps) out.add('laps').add('pace').add('cool');
  return out;
}

/** A setup from anywhere, a link included, with only what the page can show: anything else stays as made. */
export function clampHeat(asked: Readonly<Record<string, unknown>>, page: HeatPage): HeatSetup {
  const out = { ...factoryHeat(page), brakes: brakesOn(page.car, asked.brakes) };
  const has = heatControls(page);
  const one = <K extends keyof HeatSetup>(key: K, list: ReadonlyArray<HeatSetup[K]>): void => {
    const value = list.find((v) => v === asked[key]);
    if (has.has(key) && value !== undefined) out[key] = value;
  };
  for (const key of Object.keys(HEAT_RANGES) as HeatNumber[]) {
    const value = asked[key];
    if (!has.has(key) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const { min, max, step } = HEAT_RANGES[key];
    const top = key === 'speedKmh' ? descentMaxKmh(page) : max;
    out[key] = Number((min + Math.round((Math.min(top, Math.max(min, value)) - min) / step) * step).toFixed(3));
  }
  one('tyre', tyresOf(page.tyre));
  one('axle', AXLES);
  one('run', runsOf(page));
  one('gear', GEARS);
  one('cool', [false, true]);
  return out;
}

const CODED = ['bootKg', 'runoutMm', 'depositMm', 'axle', 'run', 'grade', 'speedKmh', 'gear', 'laps', 'pace', 'cool'] as const satisfies ReadonlyArray<keyof HeatSetup>;

export const heatFromQuery = (query: QueryText, page: HeatPage): HeatSetup => clampHeat({ ...readChanges(query.b), tyre: query.t }, page);

/** The keys of the address for a setup: the other scenes' fields of `b` stay, and what is as made is left out. */
export function heatQuery(setup: HeatSetup, page: HeatPage, before: string | undefined): Pick<QueryTo<'brakes'>, 'b' | 't'> {
  const factory = factoryHeat(page);
  return { b: writeChanges(before, setup, factory, CODED), t: setup.tyre === factory.tyre ? null : setup.tyre };
}

/** The car's part of the setup: what is A's own beside the one there now, while the run follows the page. */
const CAR_PART = ['brakes', 'bootKg', 'runoutMm', 'depositMm', 'tyre'] as const satisfies ReadonlyArray<keyof HeatSetup>;

/** The car of A on the run of the page. */
export const onRunOf = (now: HeatSetup, a: HeatSetup): HeatSetup => ({ ...now, ...Object.fromEntries(CAR_PART.map((key) => [key, a[key]])) });

export const sameCar = (a: HeatSetup, b: HeatSetup): boolean => CAR_PART.every((key) => (key === 'brakes' ? sameDesign(a.brakes, b.brakes) : a[key] === b[key]));

/** The brakes as set, for the drawing and the words. */
export const heatSpec = (setup: HeatSetup): BrakeSpec => brakesToSpec(setup.brakes);

/** The disc of the setup, for the drawing and the pedal. */
export const shapeOf = (setup: HeatSetup): DiscShape => ({ runoutM: M(setup.runoutMm / 1000), depositM: M(setup.depositMm / 1000) });

/** The run of a setup as the worker takes it. Its JSON is its key: the same setup gives the same text. */
export function heatRequest(setup: HeatSetup, page: HeatPage): HeatRequest {
  const run: HeatRequest['run'] =
    setup.run === 'stops'
      ? { kind: 'stops', stops: TEN_STOPS_RUN.stops }
      : setup.run === 'descent'
        ? { kind: 'descent', grade: setup.grade, speed: Ms(setup.speedKmh / 3.6), gear: setup.gear === 'n' ? null : Number(setup.gear) - 1 }
        : { kind: 'laps', laps: setup.laps, pace: setup.pace, ...(setup.cool ? { coolDown: true } : {}) };
  return {
    car: page.car,
    option: null,
    spec: heatSpec(setup),
    tyre: setup.tyre,
    run,
    heat: { stand: STAND, airflow: airflowOf(setup.brakes) },
    ...(setup.bootKg > 0 ? { rearLoadKg: setup.bootKg } : {}),
  };
}
