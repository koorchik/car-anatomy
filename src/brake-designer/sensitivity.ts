// "What this changes" for the brakes: the model runs twice, as the design stands and with one control moved, and the
// figures that moved are named. The wording of a change is shared with the other designers (src/shared/sensitivity-core.ts);
// the figures, the edit and the controls are the brakes'. A pass over every control is the model some sixty times, so it is
// a generator that yields inside every run (evaluateSteps), and the page gives it slices of its idle time.
//
// The names and the units of the figures are the page's (MetricWords): the model has no text. No t().

import { compareMetrics, type Effect, type Metric } from '../shared/sensitivity-core.ts';
import { controlsFor, controlTries, type BrakeControl } from './controls.ts';
import type { BrakeDesign, DesignKey } from './design.ts';
import type { BrakeDonor } from './donor.ts';
import { editBrakes } from './edit.ts';
import { evaluateSteps, type BrakePerformance } from './evaluate.ts';
import { PA_PER_BAR } from '../brakes/units.ts';

type Unit = 'm' | 'mm' | 'N' | 'bar' | 'g' | '°C' | 'kg' | '%';

interface Figure {
  read: (p: BrakePerformance) => number;
  /** Null for one whose change is told in per cent of what it was. */
  unit: Unit | null;
  digits: number;
  /** The change that counts as 100 % where effects are ranked. */
  scale: number;
}

const inPercent = (read: Figure['read']): Figure => ({ read, unit: null, digits: 0, scale: 1 });
const figure = (unit: Unit, digits: number, scale: number, read: Figure['read']): Figure => ({ read, unit, digits, scale });

/** Every figure the changes are told in. One that a design has none of (z_cr of a car whose front always locks first) is NaN and stays silent. */
const FIGURES = {
  firstStop: figure('m', 1, 10, (p) => p.first.metres),
  tenthStop: figure('m', 1, 10, (p) => p.tenth.metres),
  tenthPedal: inPercent((p) => p.tenth.pedalN),
  pedal1g: inPercent((p) => p.pedal1g?.forceN ?? NaN),
  pressure1g: figure('bar', 0, 50, (p) => (p.pedal1g?.pressure ?? NaN) / PA_PER_BAR),
  travel1g: figure('mm', 1, 20, (p) => (p.pedal1g?.travelM ?? NaN) * 1000),
  strokeUse: figure('%', 0, 50, (p) => (p.pedal1g?.strokeUse ?? NaN) * 100),
  onPadsF: inPercent((p) => p.pedal1g?.onPads[0] ?? NaN),
  onPadsR: inPercent((p) => p.pedal1g?.onPads[1] ?? NaN),
  footG: inPercent((p) => p.footG),
  critical: figure('g', 2, 0.5, (p) => p.criticalG ?? NaN),
  noBooster: figure('g', 2, 0.5, (p) => p.noBoosterG),
  firstBroken: figure('g', 2, 0.5, (p) => p.brokenG[0]),
  secondBroken: figure('g', 2, 0.5, (p) => p.brokenG[1]),
  stopsF: figure('°C', 0, 200, (p) => p.stops.ring[0]),
  stopsR: figure('°C', 0, 200, (p) => p.stops.ring[1]),
  faceF: figure('°C', 0, 200, (p) => p.stops.face[0]),
  faceR: figure('°C', 0, 200, (p) => p.stops.face[1]),
  descentF: figure('°C', 0, 200, (p) => p.descent.ring[0]),
  descentR: figure('°C', 0, 200, (p) => p.descent.ring[1]),
  margin: figure('°C', 0, 50, (p) => p.descent.margin),
  parking: figure('%', 0, 20, (p) => p.parking.brake * 100),
  massF: figure('kg', 1, 5, (p) => p.discKg[0]),
  massR: figure('kg', 1, 5, (p) => p.discKg[1]),
} as const satisfies Record<string, Figure>;

export type MetricId = keyof typeof FIGURES;
export const METRIC_IDS = Object.keys(FIGURES) as readonly MetricId[];
export type MetricUnit = Unit;

/** The page's words: the name of a figure, and a unit in its language. */
export interface MetricWords {
  readonly name: (id: MetricId) => string;
  readonly unit: (unit: Unit) => string;
}
/** The codes themselves, for the tests and the scripts. */
const CODES: MetricWords = { name: (id) => id, unit: (unit) => unit };

export const brakeMetrics = (p: BrakePerformance, words: MetricWords = CODES): Metric[] =>
  METRIC_IDS.map((id) => {
    const { read, unit, digits, scale }: Figure = FIGURES[id];
    return { id, name: words.name(id), value: read(p), ...(unit === null ? { format: 'percent' } : { format: 'value', unit: words.unit(unit), digits, scale }) };
  });

function* snapshotSteps(d: BrakeDesign, donor: BrakeDonor, words: MetricWords): Generator<void, Metric[]> {
  return brakeMetrics(yield* evaluateSteps(d, donor), words);
}

/** What one try of a control changes, biggest first. */
export interface ControlEffects {
  readonly key: DesignKey;
  /** Which try it was: a Try's label. */
  readonly label: string;
  readonly effects: readonly Effect[];
}

/** Moves one control and tells what changed; with one try, or with all it has. `before` are the figures of the design as it stands. */
export function* controlSteps(d: BrakeDesign, donor: BrakeDonor, control: BrakeControl, before: Metric[], words: MetricWords = CODES, all = false): Generator<void, ControlEffects[]> {
  const out: ControlEffects[] = [];
  const tries = controlTries(d, control);
  for (const { value, label } of all ? tries : tries.slice(0, 1)) {
    const after = yield* snapshotSteps(editBrakes(d, { [control.key]: value }), donor, words);
    out.push({ key: control.key, label, effects: compareMetrics(before, after) });
    yield;
  }
  return out;
}

/** One pass over every control that applies: each moved once, the design itself left alone. */
export function* sensitivityPass(d: BrakeDesign, donor: BrakeDonor, words: MetricWords = CODES): Generator<void, ControlEffects[]> {
  const before = yield* snapshotSteps(d, donor, words);
  const out: ControlEffects[] = [];
  for (const control of controlsFor(d)) if (!control.only) out.push(...(yield* controlSteps(d, donor, control, before, words)));
  return out;
}

export interface BrakeCause {
  readonly key: DesignKey;
  readonly label: string;
  readonly effect: Effect;
}

/** What moves one figure the most, for this design, from where it stands: every try of every control. */
export function* causesPass(d: BrakeDesign, donor: BrakeDonor, metric: MetricId, words: MetricWords = CODES, limit = 5): Generator<void, BrakeCause[]> {
  const before = (yield* snapshotSteps(d, donor, words)).filter((m) => m.id === metric);
  const found: BrakeCause[] = [];
  for (const control of controlsFor(d)) {
    if (control.only) continue;
    const tried = yield* controlSteps(d, donor, control, before, words, true);
    const causes = tried.flatMap(({ key, label, effects }) => effects.map((effect) => ({ key, label, effect })));
    const best = causes.sort((a, b) => b.effect.size - a.effect.size)[0];
    if (best) found.push(best);
  }
  return found.sort((a, b) => b.effect.size - a.effect.size).slice(0, limit);
}

/** What another design would change, without going over to it. */
export function* previewSteps(from: BrakeDesign, to: BrakeDesign, donor: BrakeDonor, words: MetricWords = CODES, limit = 5): Generator<void, Effect[]> {
  const before = yield* snapshotSteps(from, donor, words);
  return compareMetrics(before, yield* snapshotSteps(to, donor, words)).slice(0, limit);
}
