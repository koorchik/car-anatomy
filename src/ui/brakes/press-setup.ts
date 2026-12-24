// What the visitor set in the scene 'Pedal': what is broken, how the circuits go, how large the pistons are, and on a car
// whose motors brake too what kind of pedal it has. Pure: the address carries the change in `b` beside the other scenes'
// fields (setup.ts), and the tests move every control.

import { BY_WIRE_PEDAL } from '../../data/brake-by-wire.ts';
import type { HydraulicFaults } from '../../brakes/hydraulics.ts';
import { specProblems, type BrakeSpec, type CircuitLayout, type WheelBrake } from '../../brakes/spec.ts';
import { M, M3 } from '../../brakes/units.ts';
import type { AxleEnd } from '../../brakes/balance.ts';
import { readChanges, writeChanges } from './setup.ts';

export const BREAKS = ['none', 'first', 'second'] as const;
export type CircuitBreak = (typeof BREAKS)[number];
export const CIRCUITS: readonly CircuitLayout[] = ['front-rear', 'diagonal'];
/** A pedal that presses the fluid as the car's own, or a spring, with a pump between it and the fluid. */
export const PEDALS = ['wire', 'fluid'] as const;
export type PedalKind = (typeof PEDALS)[number];

export interface PressSetup {
  pedal: PedalKind;
  /** The booster gives nothing; by wire, the pump. */
  boosterFailed: boolean;
  broken: CircuitBreak;
  circuits: CircuitLayout;
  /** In the first circuit, at the atmosphere's pressure. */
  airCm3: number;
  /** The largest of a brake's pistons; its others keep their ratio to it. */
  pistonFrontMm: number;
  pistonRearMm: number;
}

export type PressNumber = 'airCm3' | 'pistonFrontMm' | 'pistonRearMm';
export interface Range {
  min: number;
  max: number;
  step: number;
}
export type PressRanges = Readonly<Record<PressNumber, Range>>;

const AIR: Range = { min: 0, max: 12, step: 0.5 };
/** A piston goes this far either way of the car's own, as a share of it, while the pad still has room for it. */
const PISTON_SPREAD = 0.25;
const FIELDS = ['pedal', 'boosterFailed', 'broken', 'circuits', 'airCm3', 'pistonFrontMm', 'pistonRearMm'] as const;

/** Whether the page lets the visitor choose the pedal: only where motors brake as well does anyone build it by wire. */
export const choosesPedal = (spec: BrakeSpec): boolean => spec.regen;

export const pistonOf = (brake: WheelBrake): number => Number((1000 * (brake.kind === 'disc' ? Math.max(...brake.calliper.pistonsM) : brake.cylinderM)).toFixed(2));

function withPiston(brake: WheelBrake, millimetres: number): WheelBrake {
  const own = pistonOf(brake);
  if (millimetres === own) return brake;
  if (brake.kind === 'drum') return { ...brake, cylinderM: M(millimetres / 1000) };
  return { ...brake, calliper: { ...brake.calliper, pistonsM: brake.calliper.pistonsM.map((bore) => M((bore * millimetres) / own)) } };
}

/** The page's car as made; a page that lets the pedal be chosen opens on the one by wire, which is what it is about. */
export const factoryPress = (spec: BrakeSpec): PressSetup => ({
  pedal: choosesPedal(spec) ? 'wire' : 'fluid',
  boosterFailed: false,
  broken: 'none',
  circuits: spec.circuits,
  airCm3: 0,
  pistonFrontMm: pistonOf(spec.front),
  pistonRearMm: pistonOf(spec.rear),
});

/** The brakes with the visitor's pedal, circuits and pistons. */
export function pressSpec(own: BrakeSpec, setup: PressSetup): BrakeSpec {
  const wire = setup.pedal === 'wire' && choosesPedal(own);
  return { ...own, booster: wire ? BY_WIRE_PEDAL : own.booster, circuits: setup.circuits, front: withPiston(own.front, setup.pistonFrontMm), rear: withPiston(own.rear, setup.pistonRearMm) };
}

/** The sizes of an axle's pistons that can be built: whole millimetres round the car's own until a pad has no room for them. */
function pistonRange(spec: BrakeSpec, end: AxleEnd): Range {
  const own = pistonOf(spec[end]);
  const stands = (mm: number): boolean => specProblems({ ...spec, [end]: withPiston(spec[end], mm) }).length === 0;
  const reach = (by: 1 | -1): number => {
    let at = own;
    while (Math.abs(at + by - own) <= own * PISTON_SPREAD && stands(at + by)) at += by;
    return at;
  };
  return { min: reach(-1), max: reach(1), step: 1 };
}

export const pressRanges = (spec: BrakeSpec): PressRanges => ({ airCm3: AIR, pistonFrontMm: pistonRange(spec, 'front'), pistonRearMm: pistonRange(spec, 'rear') });

/** A setup from anywhere, a link included, with only what the page can show. */
export function clampPress(asked: Readonly<Record<string, unknown>>, factory: PressSetup, spec: BrakeSpec): PressSetup {
  const ranges = pressRanges(spec);
  const number = (key: PressNumber): number => {
    const value = asked[key];
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(ranges[key].max, Math.max(ranges[key].min, value)) : factory[key];
  };
  const one = <T extends string>(list: readonly T[], value: unknown, or: T): T => (list.includes(value as T) ? (value as T) : or);
  return {
    pedal: choosesPedal(spec) ? one(PEDALS, asked.pedal, factory.pedal) : factory.pedal,
    boosterFailed: asked.boosterFailed === true,
    broken: one(BREAKS, asked.broken, factory.broken),
    circuits: one(CIRCUITS, asked.circuits, factory.circuits),
    airCm3: number('airCm3'),
    pistonFrontMm: number('pistonFrontMm'),
    pistonRearMm: number('pistonRearMm'),
  };
}

export const pressFromQuery = (query: Readonly<Record<string, string>>, factory: PressSetup, spec: BrakeSpec): PressSetup => clampPress(readChanges(query.b), factory, spec);

/** `b` of an address with this setup in it; null when nothing is changed. */
export const pressQuery = (setup: PressSetup, factory: PressSetup, b: string | undefined): { b: string | null } => ({ b: writeChanges(b, setup, factory, FIELDS) });

/** Writes the faults of a setup for the core. */
export function writeFaults(setup: PressSetup, out: HydraulicFaults): HydraulicFaults {
  out.boosterFailed = setup.boosterFailed;
  out.broken[0] = setup.broken === 'first';
  out.broken[1] = setup.broken === 'second';
  out.airM3[0] = M3(setup.airCm3 * 1e-6);
  out.airM3[1] = M3(0);
  return out;
}
