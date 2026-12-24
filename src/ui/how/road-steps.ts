// Steps 7 to 9 of «How a car works» as the page knows them before their 3D is here: which steps they are, what the
// visitor may choose on each, which recorded run a choice means, and at what speed it plays. No DOM, no Three.js, no
// recorder: the page draws the controls from it (road-controls.ts), and the runs themselves come in a chunk of their
// own (road.ts), which reads the same choice.

import { KmPerH, Metres } from '../../shared/units.ts';
import type { TimeCapabilities } from '../../shell/section.ts';
import { HOW_STEP_IDS, type HowStepId } from './steps.ts';
import { oneOf } from '../../shared/parse.ts';

export const ROAD_STEP_IDS = ['tyre', 'spring', 'brakes'] as const satisfies readonly HowStepId[];
export type RoadStepId = (typeof ROAD_STEP_IDS)[number];

export const isRoadStep = (id: HowStepId): id is RoadStepId => oneOf(ROAD_STEP_IDS, id) !== null;

/** From this step of the route on, the runs are worked out: the visitor reads the step before the road. */
export const ROAD_READY_FROM = HOW_STEP_IDS.indexOf(ROAD_STEP_IDS[0]) - 1;

export type RoadSurface = 'dry' | 'snow';
export type RoadGas = 'gentle' | 'floored';

/** What the visitor has chosen on the three steps; it waits while they are elsewhere. */
export interface RoadChoice {
  gas: RoadGas;
  /** Shared by the tyre's step and the brake's: one road. */
  surface: RoadSurface;
  dampers: boolean;
  /** The brake pedal, a share of its way in steps of PEDAL.step. */
  pedal: number;
}

export const PEDAL = { min: 0.1, max: 1, step: 0.05 } as const;

/**
 * The brake's step opens on a firm pedal: on a dry road the wheels still roll, and on snow the tyre has no more to give,
 * so the first two tries already show the three times of the card's words. At 0.3 the foot limits the dry stop, and snow
 * makes it only twice as long.
 */
export const newRoadChoice = (): RoadChoice => ({ gas: 'gentle', surface: 'dry', dampers: true, pedal: 0.55 });

/** A recorded run by its name: what road.ts works out and keeps. */
export type RunKey = `tyre:${RoadGas}:${RoadSurface}` | `spring:${'on' | 'off'}` | `brakes:${number}:${RoadSurface}`;

/** The pedal in hundredths of its way, on the slider's own steps. */
const hundredths = (pedal: number): number => Math.round((Math.min(PEDAL.max, Math.max(PEDAL.min, pedal)) / PEDAL.step)) * Math.round(PEDAL.step * 100);

export function runKey(step: RoadStepId, c: RoadChoice): RunKey {
  if (step === 'tyre') return `tyre:${c.gas}:${c.surface}`;
  if (step === 'spring') return `spring:${c.dampers ? 'on' : 'off'}`;
  return `brakes:${hundredths(c.pedal)}:${c.surface}`;
}

/** Every run a step may ask for at the press of a button, the chosen one first. */
function runsOf(step: RoadStepId, c: RoadChoice): RunKey[] {
  if (step === 'tyre') {
    const surfaces: RoadSurface[] = c.surface === 'dry' ? ['dry', 'snow'] : ['snow', 'dry'];
    return surfaces.flatMap((surface) => (['floored', 'gentle'] as const).map((gas) => runKey('tyre', { ...c, gas, surface })));
  }
  if (step === 'spring') return [runKey('spring', c), runKey('spring', { ...c, dampers: !c.dampers })];
  return [runKey('brakes', c), runKey('brakes', { ...c, surface: c.surface === 'dry' ? 'snow' : 'dry' })];
}

/** The runs to have ready on a step of the route, in the order they are worked out: its own, then the next step's. */
export function runsFor(id: HowStepId, c: RoadChoice): RunKey[] {
  const at = HOW_STEP_IDS.indexOf(id);
  return [at, at + 1].flatMap((i) => {
    const step = HOW_STEP_IDS[i];
    return step && isRoadStep(step) ? runsOf(step, c) : [];
  });
}

/** The factors of the slow motion on the road, and the one the hump's step opens with. */
const FACTORS = [1 / 2, 1 / 4, 1 / 8] as const;
export const HUMP_FACTOR = 1 / 8;

/** The speeds the three steps offer: real time and slow motion of the same record. */
export const roadTime = (why: string): TimeCapabilities => ({ modes: ['real', 'slowdown'], slowdown: FACTORS, unavailable: { slow: why, readable: why } });

/** A stop from the speed of the step, as the record has it. */
export interface Stop {
  /** From the moment the pedal went down. */
  metres: Metres;
  /** The front wheels stood while the car still slid. */
  locked: boolean;
  pedal: number;
  surface: RoadSurface;
}

/** The ways of the body and of the wheel under it over a whole run, evenly in time: their heights from where the run starts. */
export interface Swing {
  readonly body: readonly Metres[];
  readonly wheel: readonly Metres[];
}

/** What the card shows of the run now; every number is the record's (road-readings.ts). */
export interface RoadReading {
  step: RoadStepId;
  /** 'waiting': asked for, and still being worked out. 'failed': it could not be. */
  state: 'idle' | 'waiting' | 'playing' | 'done' | 'failed';
  /** The car's speed and the speed of the driven wheels' tread. */
  car: KmPerH;
  wheel: KmPerH;
  /** Metres since the brake went down, up to the stop; null before the first attempt. */
  braked: Metres | null;
  /** The stop just made, once the car stands, and the one before it. */
  stop: Stop | null;
  previous: Stop | null;
  /** The front wheels stand while the car slides. */
  locked: boolean;
  /** Over the hump: the ways the car's body and its wheel make in the run played, and the share of it shown by now. */
  swing: Swing | null;
  played: number;
}

export const newRoadReading = (step: RoadStepId): RoadReading => ({
  step, state: 'idle', car: KmPerH(0), wheel: KmPerH(0), braked: null, stop: null, previous: null, locked: false, swing: null, played: 0,
});
