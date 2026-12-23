// What the visitor set in the scene 'Heat': the brakes (discs, pads, fluid, ducts), the load, the tyres, and the run they
// go through. Pure: the address carries the change alone (`b`, `t`), and the test moves every control of it.
//
// The load over the rear axle is the balance scene's own field (`bootKg`, setup.ts), so it stays from scene to scene.

import type { DiscShape } from '../../brakes/pedal-pulse.ts';
import type { BrakeRecord } from '../../brakes/record.ts';
import { ALPINE_RUN, LAPS_MAX, PACE, TEN_STOPS_RUN } from '../../brakes/runs/protocols.ts';
import type { BrakeFluid, BrakeSpec, DiscFace, PadCompound } from '../../brakes/spec.ts';
import { WET_WATER } from '../../brakes/fluid.ts';
import { DUCT_FACTOR } from '../../brakes/thermal.ts';
import { changedBrakes, type BrakeChange } from '../../brakes/change.ts';
import { M, Ms, S } from '../../brakes/units.ts';
import type { HeatRequest } from '../../data/brake-heat.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { readChanges, SETUP_RANGES, tyresOf, writeChanges } from './setup.ts';

export const HEAT_RUNS = ['stops', 'descent', 'laps'] as const;
export type HeatRunKind = (typeof HEAT_RUNS)[number];
export const DUCTS = ['none', 'weak', 'track'] as const;
export type Ducts = (typeof DUCTS)[number];
export const FACES = ['plain', 'drilled', 'dimpled', 'grooved'] as const satisfies readonly DiscFace[];
/** Of discs; a drum has its lining. */
export const PADS = ['street', 'track-day', 'race'] as const satisfies readonly PadCompound[];
export const FLUIDS = ['DOT 3', 'DOT 4', 'DOT 5.1'] as const satisfies readonly BrakeFluid['kind'][];
export const AXLES = ['front', 'rear'] as const;
/** The gear left in on the way down: neutral, or one of the first four (every geared car here has them). */
export const GEARS = ['n', '1', '2', '3', '4'] as const;
export type Gear = (typeof GEARS)[number];

/** How long the car stands after the run, s: the fluid is the hottest within it (Volvo's 15 minutes, docs/research/brakes.md). */
export const STAND = S(900);
/** What the ducts of each kind add to the forced convection: a road car's guides are put half way to the track's [estimates]. */
const AIRFLOW: Readonly<Record<Ducts, number>> = { none: 1, weak: (1 + DUCT_FACTOR) / 2, track: DUCT_FACTOR };

export interface HeatSetup {
  /** Whose brakes: null the ones the site's car wears, else BrakeOption.id. */
  option: string | null;
  solid: boolean;
  face: DiscFace;
  pad: PadCompound;
  fluid: BrakeFluid['kind'];
  /** With the water of the standard's wet fluid in it. */
  old: boolean;
  ducts: Ducts;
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
  bootKg: SETUP_RANGES.bootKg,
  runoutMm: { min: 0, max: 0.1, step: 0.01 },
  depositMm: { min: 0, max: 0.03, step: 0.005 },
  grade: { min: 0.04, max: 0.16, step: 0.01 },
  speedKmh: { min: 30, max: 110, step: 5 },
  laps: { min: 1, max: LAPS_MAX, step: 1 },
  pace: { ...PACE, step: 0.05 },
};

/** What of the page's car the setup depends on. */
export interface HeatPage {
  car: string;
  record: BrakeRecord;
  tyre: TyreId;
  /** The site drives its lap with an engine, and the plan gives the laps to the car for the track. */
  laps: boolean;
  /** Whether it has gears to hold it on a descent. */
  geared: boolean;
  vmaxKmh: number;
}

/** The runs a page offers. */
export const runsOf = (page: HeatPage): readonly HeatRunKind[] => HEAT_RUNS.filter((run) => run !== 'laps' || page.laps);

/** The record's brakes of an option, or its own. */
export const recordSpec = (record: BrakeRecord, option: string | null): BrakeSpec => (option === null ? record.spec : (record.options.find((o) => o.id === option)?.spec ?? record.spec));

/** The fastest the car goes down the hill: nobody holds it near its top speed there. */
export const descentMaxKmh = (page: HeatPage): number => Math.min(HEAT_RANGES.speedKmh.max, Math.floor((0.9 * page.vmaxKmh) / 5) * 5);

export function factoryHeat(page: HeatPage): HeatSetup {
  const { front, fluid } = page.record.spec;
  return {
    option: null,
    solid: false,
    face: front.kind === 'disc' ? front.face : 'plain',
    pad: front.kind === 'disc' ? front.pad : 'street',
    fluid: fluid.kind,
    old: false,
    ducts: 'none',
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
  const { front, rear } = page.record.spec;
  const out = new Set<keyof HeatSetup>(['fluid', 'old', 'ducts', 'bootKg', 'tyre', 'axle', 'run', 'grade', 'speedKmh']);
  if (page.record.options.length) out.add('option');
  if (front.kind === 'disc' || rear.kind === 'disc') out.add('face').add('pad').add('runoutMm').add('depositMm');
  if ((front.kind === 'disc' && front.vanes > 0) || (rear.kind === 'disc' && rear.vanes > 0)) out.add('solid');
  if (page.geared) out.add('gear');
  if (page.laps) out.add('laps').add('pace').add('cool');
  return out;
}

/** A setup from anywhere, a link included, with only what the page can show: anything else stays as made. */
export function clampHeat(asked: Readonly<Record<string, unknown>>, page: HeatPage): HeatSetup {
  const out = factoryHeat(page);
  const has = heatControls(page);
  const one = <K extends keyof HeatSetup>(key: K, list: ReadonlyArray<HeatSetup[K]>): void => {
    if (has.has(key) && list.includes(asked[key] as HeatSetup[K])) out[key] = asked[key] as HeatSetup[K];
  };
  for (const key of Object.keys(HEAT_RANGES) as HeatNumber[]) {
    const value = asked[key];
    if (!has.has(key) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const { min, max, step } = HEAT_RANGES[key];
    const top = key === 'speedKmh' ? descentMaxKmh(page) : max;
    out[key] = Number((min + Math.round((Math.min(top, Math.max(min, value)) - min) / step) * step).toFixed(3));
  }
  one('option', [null, ...page.record.options.map((o) => o.id)]);
  one('solid', [false, true]);
  one('face', FACES);
  one('pad', PADS);
  one('fluid', FLUIDS);
  one('old', [false, true]);
  one('ducts', DUCTS);
  one('tyre', tyresOf(page.tyre));
  one('axle', AXLES);
  one('run', runsOf(page));
  one('gear', GEARS);
  one('cool', [false, true]);
  return out;
}

const CODED = ['option', 'solid', 'face', 'pad', 'fluid', 'old', 'ducts', 'bootKg', 'runoutMm', 'depositMm', 'axle', 'run', 'grade', 'speedKmh', 'gear', 'laps', 'pace', 'cool'] as const satisfies ReadonlyArray<keyof HeatSetup>;

export const heatFromQuery = (query: Readonly<Record<string, string>>, page: HeatPage): HeatSetup => clampHeat({ ...readChanges(query.b), tyre: query.t }, page);

/** The keys of the address for a setup: the other scenes' fields of `b` stay, and what is as made is left out. */
export function heatQuery(setup: HeatSetup, page: HeatPage, before: string | undefined): Record<'b' | 't', string | null> {
  const factory = factoryHeat(page);
  return { b: writeChanges(before, setup, factory, CODED), t: setup.tyre === factory.tyre ? null : setup.tyre };
}

/** The brakes' part of the setup: what 'Remember as A' keeps, while the run follows the page. */
export const BRAKES_PART = ['option', 'solid', 'face', 'pad', 'fluid', 'old', 'ducts', 'bootKg', 'runoutMm', 'depositMm', 'tyre'] as const satisfies ReadonlyArray<keyof HeatSetup>;

export const sameBrakes = (a: HeatSetup, b: HeatSetup): boolean => BRAKES_PART.every((key) => a[key] === b[key]);

/** What the setup changes on the record's brakes; undefined where nothing. */
function changeOf(setup: HeatSetup, page: HeatPage): BrakeChange | undefined {
  const factory = factoryHeat(page);
  const change: BrakeChange = {
    ...(setup.solid ? { solid: true } : {}),
    ...(setup.face !== factory.face ? { face: setup.face } : {}),
    ...(setup.pad !== factory.pad ? { pad: setup.pad } : {}),
    ...(setup.fluid !== factory.fluid || setup.old ? { fluid: { kind: setup.fluid, water: setup.old ? WET_WATER : 0 } } : {}),
  };
  return Object.keys(change).length ? change : undefined;
}

/** The brakes as set, for the drawing and the words. */
export const heatSpec = (setup: HeatSetup, page: HeatPage): BrakeSpec => changedBrakes(recordSpec(page.record, setup.option), changeOf(setup, page));

/** The disc of the setup, for the drawing and the pedal. */
export const shapeOf = (setup: HeatSetup): DiscShape => ({ runoutM: M(setup.runoutMm / 1000), depositM: M(setup.depositMm / 1000) });

/** The run of a setup as the worker takes it. Its JSON is its key: the same setup gives the same text. */
export function heatRequest(setup: HeatSetup, page: HeatPage): HeatRequest {
  const change = changeOf(setup, page);
  const run: HeatRequest['run'] =
    setup.run === 'stops'
      ? { kind: 'stops', stops: TEN_STOPS_RUN.stops }
      : setup.run === 'descent'
        ? { kind: 'descent', grade: setup.grade, speed: Ms(setup.speedKmh / 3.6), gear: setup.gear === 'n' ? null : Number(setup.gear) - 1 }
        : { kind: 'laps', laps: setup.laps, pace: setup.pace, ...(setup.cool ? { coolDown: true } : {}) };
  return {
    car: page.car,
    option: setup.option,
    tyre: setup.tyre,
    run,
    heat: { stand: STAND, airflow: AIRFLOW[setup.ducts] },
    ...(change ? { change } : {}),
    ...(setup.bootKg > 0 ? { rearLoadKg: setup.bootKg } : {}),
  };
}
