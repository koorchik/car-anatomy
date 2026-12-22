// The gears' sound measured on a car's drive (stage K5): the full-throttle pull in second of the scripted drive
// (src/drivetrain/drive-story.ts), rendered as the worklet would, with the engine and the gears heard apart. Levels
// are A-weighted, as SMT's masking margin is. The gear
// calibration (calibrate-gears.ts), the gear orders (orders.ts --gears) and the sound's tests use it.

import { buildCarDrive } from '../src/data/car-drive.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import type { DriveStory } from '../src/drivetrain/drive-story.ts';
import type { EngineSynth, ListenPosition } from '../src/audio/synth.ts';
import type { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { EngineSynth as Synth, synthConfig } from '../src/audio/synth.ts';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { hasDrive, OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { VehicleLoad as Load } from '../src/vehicle/vehicle-load.ts';
import { renderDrive, rmsDb, type DriveRender } from './render-audio.ts';

const FS = 48000;

/** The cars whose gearbox drives them on a page and whines: those of the gearbox section (DriveCar.dynamics), and the
 *  car overview's with both axles driven (its lift and drive). */
export const WHINING_CARS = Object.values(DRIVE_CARS)
  .filter((d) => d.dynamics)
  .map((d) => d.car)
  .concat(AWD_CARS.filter((a) => hasDrive(a.car) && OVERVIEW_CARS.includes(a.car)).map((a) => a.car))
  .sort();

/** What to hear: the engine alone, the gears alone at their own level, or both, and from where. */
export interface PullHearing {
  part: 'engine' | 'gears' | 'both';
  listen?: ListenPosition;
  /** The teeth cut straight (demonstration 5's switch). */
  spur?: boolean;
}

export interface Pull {
  render: DriveRender;
  /** Samples of the pull in second: from the clutch's lock in second to the lever's move to third. */
  from: number;
  to: number;
}

/** The scripted drive up to the shift into third, heard as asked. */
export function secondGearPull(carId: string, hear: PullHearing): Pull {
  const prepare = (synth: EngineSynth, load: VehicleLoad): void => {
    if (hear.listen) synth.setListen(hear.listen);
    if (hear.part === 'engine') synth.whineLevel = 0;
    if (hear.part === 'gears') synth.engineLevel = 0;
    if (hear.spur) load.command({ kind: 'vehicle', action: 'teeth', spur: true });
  };
  const render = renderDrive(carId, { topS: 1, endIdleS: 0 }, 16, { prepare, stop: (s: DriveStory) => s.shifts.length >= 2 });
  const [first, second] = render.story.shifts;
  if (!first?.tLocked || !second) throw new Error(`${carId}: the drive did not pull in second`);
  // The synth's listening position and "Gearbox only" glide in over a few tenths: the pull starts seconds later.
  return { render, from: Math.round(first.tLocked * FS), to: Math.round(second.t * FS) };
}

/**
 * A-weighting (IEC 61672): the ear's sensitivity, k·s⁴/((s + ω₁)²(s + ω₂)(s + ω₃)(s + ω₄)²) with poles at 20.6,
 * 107.7, 737.9 and 12194 Hz, as first-order sections by the bilinear transform, 0 dB at 1 kHz. SMT's masking margin is
 * in dBA (research §18.1), and an engine's energy sits low where the ear hears little.
 */
export function aWeighted(x: Float32Array, from = 0, to = x.length): Float32Array {
  const poles = [20.6, 20.6, 107.7, 737.9];
  const lows = [12194, 12194];
  const k = 2 * FS;
  const out = x.slice(from, to);
  const section = (hz: number, high: boolean): void => {
    const w = 2 * Math.PI * hz;
    // H(s) = s/(s + w) or w/(s + w), s = k(1 − z⁻¹)/(1 + z⁻¹).
    const b0 = (high ? k : w) / (k + w);
    const b1 = high ? -b0 : b0;
    const a1 = (w - k) / (k + w);
    let x1 = 0;
    let y1 = 0;
    for (let i = 0; i < out.length; i++) {
      const xi = out[i]!;
      const y = b0 * xi + b1 * x1 - a1 * y1;
      x1 = xi;
      y1 = y;
      out[i] = y;
    }
  };
  for (const hz of poles) section(hz, true);
  for (const hz of lows) section(hz, false);
  // The analogue response at 1 kHz, to bring it to 0 dB there.
  const w = 2 * Math.PI * 1000;
  let gain = 1;
  for (const hz of poles) gain *= w / Math.hypot(w, 2 * Math.PI * hz);
  for (const hz of lows) gain *= (2 * Math.PI * hz) / Math.hypot(w, 2 * Math.PI * hz);
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / gain;
  return out;
}

/** A-weighted level of a stretch of a signal, dB. */
export const dbA = (x: Float32Array, from = 0, to = x.length): number => rmsDb(aWeighted(x, Math.max(0, from - FS / 2), to), Math.min(from, FS / 2));

/** A-weighted level of the pull in second, dB, both channels. */
export const pullDb = (p: Pull): number => (dbA(p.render.l, p.from, p.to) + dbA(p.render.r, p.from, p.to)) / 2;

/** The gears against the engine by the exhaust on the pull in second, dBA (negative: quieter). */
export function gearMarginDb(carId: string, listen: ListenPosition = 'exhaust'): number {
  return pullDb(secondGearPull(carId, { part: 'gears', listen })) - pullDb(secondGearPull(carId, { part: 'engine', listen }));
}

/** A gear's pull of the scripted drive, heard as asked: second's by default, or the top gear's full-throttle run. */
export function gearPull(carId: string, gear: number, hear: PullHearing): Pull {
  if (gear === 2) return secondGearPull(carId, hear);
  const prepare = (synth: EngineSynth, load: VehicleLoad): void => {
    if (hear.listen) synth.setListen(hear.listen);
    if (hear.part === 'engine') synth.whineLevel = 0;
    if (hear.part === 'gears') synth.engineLevel = 0;
    if (hear.spur) load.command({ kind: 'vehicle', action: 'teeth', spur: true });
  };
  const render = renderDrive(carId, { topS: 3, endIdleS: 0 }, 16, { prepare, stop: (s: DriveStory) => s.shifts.length >= gear || s.phase === 'brake' });
  const shifts = render.story.shifts;
  const into = shifts[gear - 2];
  if (!into?.tLocked) throw new Error(`${carId}: the drive did not reach gear ${gear}`);
  const out = shifts[gear - 1];
  return { render, from: Math.round(into.tLocked * FS), to: out ? Math.round(out.t * FS) : render.l.length };
}

export interface OrderLine {
  /** What makes it: a mesh's tone (its two gears) with its harmonic, or a sideband of one. */
  label: string;
  /** Engine order (cycles per crank revolution) and its frequency at the measured speed, Hz. */
  order: number;
  hz: number;
  /** Level, dB against the strongest line. */
  db: number;
}

/**
 * The order spectrum of a render round an engine speed (order tracking): the samples within `revs` crank revolutions
 * of the moment the engine passes `rpm` are resampled at even crank angles, so a tone that rises with the engine
 * stays one line. Returns the magnitude at an order.
 */
export function orderSpectrum(render: DriveRender, from: number, to: number, rpm: number, revs = 32): { at(order: number): number; binOrder: number; rpm: number } {
  const block = 128;
  // Where the engine passes the speed within the pull.
  let centre = -1;
  for (let i = Math.ceil(from / block); i < Math.floor(to / block); i++) {
    if (render.rpm[i]! >= rpm) {
      centre = i * block;
      break;
    }
  }
  if (centre < 0) throw new Error(`the engine did not reach ${rpm} rpm in the pull`);
  // Crank angle at every sample, in revolutions, from the speed every 128 samples.
  const speedAt = (n: number): number => {
    const x = n / block;
    const i = Math.min(render.rpm.length - 2, Math.max(0, Math.floor(x)));
    const f = x - i;
    return render.rpm[i]! * (1 - f) + render.rpm[i + 1]! * f;
  };
  const half = Math.round(((revs / 2) * 60 * FS) / rpm) + FS;
  const start = Math.max(0, centre - half);
  const end = Math.min(render.l.length, centre + half);
  const angle = new Float64Array(end - start);
  for (let n = start + 1; n < end; n++) angle[n - start] = angle[n - start - 1]! + speedAt(n) / 60 / FS;
  const mid = angle[centre - start]!;
  const perRev = 512;
  const count = revs * perRev;
  const even = new Float64Array(count);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const a = mid - revs / 2 + i / perRev;
    while (k < angle.length - 2 && angle[k + 1]! < a) k++;
    const f = (a - angle[k]!) / Math.max(1e-12, angle[k + 1]! - angle[k]!);
    even[i] = render.l[start + k]! * (1 - f) + render.l[start + k + 1]! * f;
  }
  const at = (order: number): number => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < count; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count);
      const ph = (2 * Math.PI * order * i) / perRev;
      re += even[i]! * w * Math.cos(ph);
      im += even[i]! * w * Math.sin(ph);
    }
    return Math.hypot(re, im) / count;
  };
  return { at, binOrder: 1 / revs, rpm };
}

/** A mesh's tone in a gear, as engine orders: the tooth order z_a·|ω_a − ω_c|/ω_crank and its shaft's order. */
export interface MeshOrder {
  label: string;
  order: number;
  shaft: number;
  /** The mesh carries the gear's torque. */
  loaded: boolean;
}

/** Every mesh's tooth order in a gear of the car's box, from the shift matrix (the clutch locked: input = crank). */
export function meshOrders(carId: string, gear: string): MeshOrder[] {
  const { box } = buildCarDrive(carId);
  const state = box.states.find((s) => s.name === gear);
  if (!state?.speeds || !state.meshLoads) throw new Error(`${carId}: no gear ${gear}`);
  const at = new Map(box.members.map((id, i) => [id, i]));
  const teeth = new Map(box.spec.gears.map((g) => [g.id, g.teeth]));
  return box.meshes.map((m, j) => {
    const shaft = Math.abs(state.speeds![at.get(m.memberA)!]! - (m.carrier ? state.speeds![at.get(m.carrier)!]! : 0));
    return { label: `${m.a} ${teeth.get(m.a)}/${m.b} ${teeth.get(m.b)}`, order: teeth.get(m.a)! * shaft, shaft, loaded: state.meshLoads![j]!.force !== 0 };
  });
}

/** The gear lines of a pull round an engine speed: each mesh's three harmonics and the first one's two sidebands. */
export function gearOrderLines(carId: string, gear: number, rpm: number, spur = false): OrderLine[] {
  const pull = gearPull(carId, gear, { part: 'gears', spur });
  const spectrum = orderSpectrum(pull.render, pull.from, pull.to, rpm);
  const lines: Array<Omit<OrderLine, 'db'> & { amp: number }> = [];
  for (const m of meshOrders(carId, String(gear))) {
    const add = (label: string, order: number): void => {
      if (order <= 0) return;
      lines.push({ label, order, hz: (order * rpm) / 60, amp: spectrum.at(order) });
    };
    for (let k = 1; k <= 3; k++) add(`${m.label}${m.loaded ? ' *' : ''} ×${k}`, k * m.order);
    add(`${m.label} −shaft`, m.order - m.shaft);
    add(`${m.label} +shaft`, m.order + m.shaft);
  }
  const top = Math.max(...lines.map((l) => l.amp));
  return lines.map(({ amp, ...l }) => ({ ...l, db: 20 * Math.log10(amp / top + 1e-12) }));
}

export interface LaunchRun {
  l: Float32Array;
  /** Samples from which the car moves off on the held pedal, to the end. */
  from: number;
  /** Engine speed, rpm, and road speed, m/s, at the end. */
  rpm: number;
  speed: number;
}

/**
 * A pull-away in a gear, reverse by default, heard as asked: the engine idles in neutral, the lever goes to the gear,
 * the auto clutch moves the car off and the pedal holds `pedal` for `seconds`.
 */
export function launchRun(carId: string, hear: PullHearing, gear = 'R', pedal = 0.35, seconds = 3): LaunchRun {
  const car = carById(carId);
  const spec = car && engineById(car.engine);
  if (!car || !spec) throw new Error(`Unknown car ${carId} or its engine`);
  const cd = buildCarDrive(carId);
  const synth = new Synth(synthConfig(buildEngine(spec)), FS);
  const load = new Load(vehicleLoadSpec(cd));
  synth.sim.attach(new LoadedCrank(cd.map, load));
  if (hear.listen) synth.setListen(hear.listen);
  if (hear.part === 'engine') synth.whineLevel = 0;
  if (hear.part === 'gears') synth.engineLevel = 0;
  if (hear.spur) load.command({ kind: 'vehicle', action: 'teeth', spur: true });
  synth.sim.start();
  const idle = 2;
  const total = idle + seconds;
  const l = new Float32Array(Math.round(total * FS));
  const r = new Float32Array(l.length);
  const block = 128;
  let from = -1;
  for (let offset = 0; offset + block <= l.length; offset += block) {
    const t = offset / FS;
    if (t >= idle && from < 0) {
      load.command({ kind: 'vehicle', action: 'gear', gear });
      from = offset;
    }
    synth.sim.pedal = t >= idle + 0.5 ? pedal : 0;
    synth.process(l.subarray(offset, offset + block), r.subarray(offset, offset + block));
  }
  // The pull-away's first second is the clutch's: the whine is measured once the car moves.
  return { l, from: from + FS, rpm: synth.sim.rpm, speed: load.chassis.v };
}
