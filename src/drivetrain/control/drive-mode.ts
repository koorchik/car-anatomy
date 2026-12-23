// The drive modes of a car, Normal, Sport and Sport Plus (stage W10): one set of figures per mode, which the controls
// already on the car read. A mode touches five things and no others:
//   - the pedal: how much throttle a travel of it asks for, p^γ, so nothing and the floor mean the same in every mode and
//     the engine's full load is the same torque (pedalThrottle);
//   - the automatic control of the gearbox: its upshift lines moved toward the full-pedal ones and its downshift lines
//     closer under them (modeShiftMap), a gear held through a corner, a top gear left out, faster swaps;
//   - the coupling to the axle that is not always driven: a clamp it keeps, how much it closes for the throttle and how
//     soon the axle counts as needed (CouplingMode, coupling.ts);
//   - the idle speed;
//   - the standing start: from idle with the foot straight down, or off the launch control, which holds the engine up
//     against its clutch until the turbo has its boost (launch-driver.ts).
// A mode of NEUTRAL_MODE's figures changes nothing, to the last bit, and neither does a car without modes.
//
// The figures are data (src/data/drive-modes.ts), found by the car's gearbox; hardly any maker publishes them. Built on
// the main thread, plain data for the audio thread (modesOf). No DOM and no text.

import { mapAt, type ShiftMap } from './automatic.ts';

/** How the coupling's control reads the driver in a mode. */
export interface CouplingMode {
  /** What the plates hold at the least, N·m: above 0 the axle behind them is never let go. */
  preloadNm: number;
  /** The clamp asked for ahead of the slip, per throttle, times the car's own. */
  gain: number;
  /** The pedal and the slip at which the axle is wanted, times the car's own thresholds (LetGoRule, DecoupleRule). */
  wake: number;
}

/** What a mode does to the gearbox's automatic control. */
export interface ShiftMode {
  /** How far the upshift line lies from the car's own (0) to the full-pedal shift (1), at every pedal. */
  later: number;
  /** The downshift line's distance under the upshift line, as a share of its speed; null: the map's own. */
  hysteresis: number | null;
  /** The highest gear the box takes by itself, counted from 1; null: the top one. */
  topGear: number | null;
  /** No upshift while the car pulls sideways harder than this, m/s²; null: it shifts in a corner as elsewhere. */
  cornerMs2: number | null;
  /** The swap's torque and inertia phases, times the car's own. */
  time: number;
}

export interface DriveModeDef {
  /** The mode's own name in lower case, unique among the car's: a command and the page's address name it. */
  id: string;
  /** The throttle is the pedal's travel to this power: under 1 the first half of the pedal asks for more. */
  pedalPower: number;
  shift: ShiftMode;
  coupling: CouplingMode;
  /** Idle speed over the engine's own, rpm. */
  idleRaiseRpm: number;
  /** The standing start: the foot down from idle, the launch control, or null, the protocol of runs.ts as it is. */
  launch: 'pedal' | 'control' | null;
}

const NO_COUPLING_CHANGE: Readonly<CouplingMode> = Object.freeze({ preloadNm: 0, gain: 1, wake: 1 });
const NO_SHIFT_CHANGE: Readonly<ShiftMode> = Object.freeze({ later: 0, hysteresis: null, topGear: null, cornerMs2: null, time: 1 });

/** The mode that changes nothing: a def is this with its own changes. */
export const NEUTRAL_MODE: Readonly<Omit<DriveModeDef, 'id'>> = Object.freeze({
  pedalPower: 1, shift: NO_SHIFT_CHANGE, coupling: NO_COUPLING_CHANGE, idleRaiseRpm: 0, launch: null,
});

/** A mode as the load carries it: its figures and its shift map, null for a box the driver shifts. */
export interface DriveModeSpec extends DriveModeDef {
  map: ShiftMap | null;
}

/** The share of the engine's torque a travel of the pedal asks for, both 0 to 1. */
export function pedalThrottle(power: number, pedal: number): number {
  return power === 1 ? pedal : Math.min(1, Math.max(0, pedal)) ** power;
}

/** The pedal that asks for a throttle: pedalThrottle the other way. */
export const throttlePedal = (power: number, throttle: number): number => (power === 1 ? throttle : Math.min(1, Math.max(0, throttle)) ** (1 / power));

/**
 * A shift map with its lines moved: each upshift line toward its own full-pedal end, which stays where it is, and each
 * downshift line under the new upshift one. The map itself for a mode that moves neither.
 */
export function modeShiftMap(map: ShiftMap, mode: Pick<ShiftMode, 'later' | 'hysteresis'>): ShiftMap {
  const { later, hysteresis } = mode;
  if (later === 0 && hysteresis === null) return map;
  const up = map.up.map((line) => line.map((v) => v + later * (line[line.length - 1]! - v)));
  const down = map.down.map((line, g) => line.map((v, k) => up[g]![k]! * (hysteresis === null ? v / map.up[g]![k]! : 1 - hysteresis)));
  return { ...map, up, down };
}

/** The modes ready for a load whose dual-clutch box shifts by `map`, or whose box the driver shifts. */
export const modesOf = (defs: readonly DriveModeDef[], map: ShiftMap | null): DriveModeSpec[] =>
  defs.map((d) => {
    if (!(d.pedalPower > 0 && d.shift.later >= 0 && d.shift.later <= 1 && d.shift.time > 0 && d.coupling.gain >= 0 && d.coupling.wake > 0 && d.coupling.preloadNm >= 0)) throw new Error(`drive mode ${d.id}: a figure out of its range`);
    return { ...d, map: map && modeShiftMap(map, d.shift) };
  });

/** A load of the car with its modes, ready for either thread; the load itself for a car without any. */
export function withModes<L extends { control: { dct?: { map: ShiftMap } } }>(load: L, defs: readonly DriveModeDef[] | null | undefined): L & { modes?: DriveModeSpec[] } {
  return defs?.length ? { ...load, modes: modesOf(defs, load.control.dct?.map ?? null) } : load;
}

/** The speeds of the driven wheels, m/s, at which a map leaves gear `g` (0 the first) at a pedal: up, and down to the gear below; NaN for none. */
export function shiftSpeeds(map: ShiftMap, g: number, pedal: number): { up: number; down: number } {
  const up = map.up[g];
  const down = map.down[g - 1];
  return { up: up ? mapAt(map, up, pedal) : Number.NaN, down: down ? mapAt(map, down, pedal) : Number.NaN };
}
