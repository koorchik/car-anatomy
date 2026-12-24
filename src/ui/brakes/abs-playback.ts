// A recorded stop as the scene 'ABS' shows it: the frame of the wheel in close-up at any moment, how far the pump has
// turned, since when a wheel has stood, and where the valves change next. Pure: every figure is the record's own, and
// what the record does not hold (the pump's turning) is worked out once per record, so a moment looks the same however
// one got to it.

import { VALVE } from '../../brakes/control.ts';
import type { PedalStand } from '../../brakes/pedal-pulse.ts';
import { STANDS_BELOW } from '../../brakes/runs/panic.ts';
import { newStopMoment, sampleStop, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopMoment, type StopRecord } from '../../brakes/runs/stop-record.ts';
import type { AbsFrame } from '../../scene/brakes/abs-corner.ts';
import { type Metres, Newtons, Radians, SlipRatio } from '../../shared/units.ts';
import { TYRE_FILES, TYRE_VERTICAL } from '../../vehicle/tyre-data.ts';
import { contactPatch } from '../../vehicle/tyre-patch.ts';
import { longitudinalPeakN, mfForces, newMfForces, type Tyre } from '../../vehicle/tyre.ts';

/** How far past a change of the valves nextPhase stands, and how far before one a part of the cycle ends, s. */
const PAST_S = 1e-4;
const HAIR_S = 2e-5;
/** The pump turns at this speed, rad/s: 3000 rpm [illustration], and runs on for so long after a valve last let fluid out, s. */
const PUMP_RAD_S = 100 * Math.PI;
const PUMP_ON_S = 0.3;
/** Slower than this a wheel that stands says nothing of a lock, m/s. */
const SLOW_MS = 0.5;

const mf = newMfForces();

/** The slip curve of a tyre at a load on a road: the braking force over the load, at slips from 0 to 1; with what the
 *  wheel ploughs up on a loose one (SURFACE_PLOUGH). */
export function slipCurve(tyre: Tyre, loadN: number, surfaceMu: number, points: number, plough = 0): Array<readonly [slip: number, mu: number]> {
  return Array.from({ length: points + 1 }, (_, i) => {
    // Closer together before the peak, where the curve bends.
    const slip = (i / points) ** 2;
    mfForces(tyre.set, 'right', SlipRatio(-slip), Radians(0), Radians(0), Newtons(loadN), surfaceMu, mf);
    return [slip, Math.max(0, -mf.fx / loadN + plough * slip)] as const;
  });
}

/**
 * Parts of a stop with the anti-lock at work: from the foot's touch until the wheel's pressure is first let out, until it is
 * first added again, until it is let out the next time; and the whole stop.
 */
export type AbsStretch = 'rise' | 'release' | 'refill' | 'whole';

export class AbsPlayback {
  readonly record: StopRecord;
  readonly moment: StopMoment = newStopMoment();
  /** Rolling radius of each wheel, m, off the first sample, where they all roll. */
  readonly rollingM: readonly number[];
  private readonly pump: Float32Array;
  /** Per sample and wheel: where the car was when the wheel came to stand, m; NaN while it turns. */
  private readonly stoodAt: Float32Array;

  constructor(record: StopRecord) {
    this.record = record;
    const { data, samples, sampleS } = record;
    const [u, x, valve, slip, omega] = [stopCarAt('u'), stopCarAt('x'), stopWheelAt('valve', 0), stopWheelAt('slip', 0), stopWheelAt('omega', 0)];
    this.rollingM = [0, 1, 2, 3].map((w) => data[u]! / data[omega + w]!);
    this.pump = new Float32Array(samples);
    this.stoodAt = new Float32Array(4 * samples).fill(Number.NaN);
    let on = 0;
    for (let i = 0; i < samples; i++) {
      const row = i * STOP_STRIDE;
      on -= sampleS;
      for (let w = 0; w < 4; w++) {
        if (data[row + valve + w] === VALVE.dump) on = PUMP_ON_S;
        if (data[row + slip + w]! < STANDS_BELOW && data[row + u]! > SLOW_MS) {
          const before = i > 0 ? this.stoodAt[4 * (i - 1) + w]! : Number.NaN;
          this.stoodAt[4 * i + w] = Number.isNaN(before) ? data[row + x]! : before;
        } else if (i > 0 && data[row + u]! <= SLOW_MS) this.stoodAt[4 * i + w] = this.stoodAt[4 * (i - 1) + w]!;
      }
      this.pump[i] = i === 0 ? 0 : this.pump[i - 1]! + (on > 0 ? PUMP_RAD_S * sampleS : 0);
    }
  }

  get duration(): number {
    return stopDuration(this.record);
  }

  /** The car and its wheels at `t`, s of the record: the same numbers for everything drawn of it. */
  at(t: number): StopMoment {
    return sampleStop(this.record, t, this.moment);
  }

  /** From the foot's touch, m. */
  wayAt(t: number): number {
    return this.at(t).x - this.record.result.reactionM;
  }

  /** The speed the car still has this far from the touch, m/s. */
  speedAfter(wayM: number): number {
    const { data, samples, result } = this.record;
    const [u, x] = [stopCarAt('u'), stopCarAt('x')];
    for (let i = 0; i < samples; i++) if (data[i * STOP_STRIDE + x]! - result.reactionM >= wayM) return data[i * STOP_STRIDE + u]!;
    return 0;
  }

  /** How far the car had slid by `t` on the first of its wheels that stands, m; 0 while they all turn. */
  slidM(t: number): number {
    const i = Math.min(this.record.samples - 1, Math.max(0, Math.floor(t / this.record.sampleS)));
    let slid = 0;
    for (let w = 0; w < 4; w++) slid = Math.max(slid, this.moment.x - this.stoodAt[4 * i + w]! || 0);
    return slid;
  }

  /** The slip of a wheel, 0 to 1, and the force over its load at `t`, on their own: the chart asks for moments gone by. */
  curveAt(t: number, wheel: number): readonly [slip: number, mu: number] {
    const { data, samples, sampleS } = this.record;
    const at = Math.min(samples - 1, Math.max(0, t / sampleS));
    const i = Math.min(samples - 2, Math.floor(at));
    const of = (channel: 'slip' | 'fx' | 'fz'): number => {
      const k = i * STOP_STRIDE + stopWheelAt(channel, wheel);
      return data[k]! + (data[k + STOP_STRIDE]! - data[k]!) * (at - i);
    };
    return [Math.min(1, Math.max(0, -of('slip'))), Math.max(0, -of('fx')) / Math.max(200, of('fz'))];
  }

  /** Whether the pump turns at `t`. */
  pumping(t: number): boolean {
    const { samples, sampleS } = this.record;
    // Like the valves, by the sample it is in and not by the one to come.
    const i = Math.min(samples - 1, Math.max(1, Math.floor(t / sampleS)));
    return this.pump[i]! > this.pump[i - 1]!;
  }

  /** The first moment the valves of the wheel do `phase`, or the wheel stands (`phase` null), s; null when it never comes. */
  first(phase: number | null, wheel: number): number | null {
    const { data, samples, sampleS } = this.record;
    const valve = stopWheelAt('valve', wheel);
    for (let i = 0; i < samples; i++) if (phase === null ? !Number.isNaN(this.stoodAt[4 * i + wheel]!) : data[i * STOP_STRIDE + valve] === phase) return i * sampleS;
    return null;
  }

  /** The frame of the wheel at the moment last asked for with at(). */
  frame(t: number, wheel: number, tyre: Tyre, surfaceMu: number, size: { freeRadiusM: number; widthM: number }, out: AbsFrame, plough = 0): AbsFrame {
    const m = this.moment;
    const { samples, sampleS } = this.record;
    const at = Math.min(samples - 1, Math.max(0, t / sampleS));
    const i = Math.min(samples - 1, Math.floor(at));
    const next = Math.min(samples - 1, i + 1);
    const fz = m.fz[wheel]!;
    const slip = m.slip[wheel]!;
    out.spin = m.angle[wheel]!;
    out.distanceM = m.x;
    out.pressure = m.pressure[wheel]!;
    out.foot = m.driver[wheel]!;
    out.valve = m.valve[wheel]!;
    out.pump = this.pump[i]! + (this.pump[next]! - this.pump[i]!) * (at - i);
    out.forceN = Math.max(0, -m.fx[wheel]!);
    out.limitN = fz > 0 ? longitudinalPeakN(tyre.set, fz as Newtons, 0, surfaceMu) : 0;
    if (plough > 0 && fz > 0) {
      // On loose stones the locked wheel may hold more than the peak of the rubber's friction.
      mfForces(tyre.set, 'right', (-1) as SlipRatio, 0 as Radians, 0 as Radians, fz as Newtons, surfaceMu, mf);
      out.limitN = Math.max(out.limitN, plough * fz - mf.fx);
    }
    // The brush of the site's tyre (tyre-patch.ts); a wheel that all but stands slides all over.
    const patch = contactPatch({ set: tyre.set, fz: fz as Newtons, alpha: 0 as Radians, kappa: Math.max(-0.98, Math.min(0, slip)) as SlipRatio, camber: 0 as Radians, freeRadiusM: size.freeRadiusM as Metres, ktNm: TYRE_FILES[TYRE_VERTICAL[tyre.id]].ktNm, widthM: size.widthM as Metres });
    out.patchLengthM = patch.lengthM;
    out.patchWidthM = patch.widthM;
    // The brush knows the dry road: on another its tread lets go at a smaller slip, as the limit is lower.
    out.sticks = Math.max(0, 1 - patch.phi / surfaceMu);
    const stood = this.stoodAt[4 * i + wheel]!;
    out.skidM = Number.isNaN(stood) ? 0 : Math.max(0, m.x - stood);
    return out;
  }

  /**
   * From when to when a part of the stop goes for a wheel, s; without its valves at work the whole stop. A part stands at
   * its end, so it ends a hair before the valves change: the picture there is still the one its words are about. The
   * hold between the outlet's shutting and the inlet's opening belongs to the refill.
   */
  stretch(part: AbsStretch, wheel: number): readonly [from: number, until: number] {
    const { brakeAtS } = this.record;
    const next = (phase: number, from: number): number => {
      for (let at: number | null = from; at !== null; at = this.nextPhase(at, wheel)) if (at > from && this.valveAt(at, wheel) === phase) return at;
      return this.duration;
    };
    const dump = this.first(VALVE.dump, wheel);
    if (part === 'whole' || dump === null) return [brakeAtS, this.duration];
    if (part === 'rise') return [brakeAtS, dump - HAIR_S];
    const shut = this.nextPhase(dump, wheel) ?? this.duration;
    return part === 'release' ? [dump, shut - PAST_S - HAIR_S] : [shut, next(VALVE.dump, shut) - PAST_S - HAIR_S];
  }

  private valveAt(t: number, wheel: number): number {
    const { data, samples, sampleS } = this.record;
    return data[Math.min(samples - 1, Math.max(0, Math.floor(t / sampleS + 1e-6))) * STOP_STRIDE + stopWheelAt('valve', wheel)]!;
  }

  /** When the wheel's valves next do something else, s; null when they do not. */
  nextPhase(t: number, wheel: number): number | null {
    const { data, samples, sampleS } = this.record;
    const valve = stopWheelAt('valve', wheel);
    const from = Math.min(samples - 1, Math.max(0, Math.floor(t / sampleS + 1e-6)));
    const now = data[from * STOP_STRIDE + valve]!;
    for (let i = from + 1; i < samples; i++) if (data[i * STOP_STRIDE + valve] !== now) return i * sampleS + PAST_S;
    return null;
  }
}

/** Where the pedal stands over a stop, mm of its travel: from the pressures of the wheels (PedalStand). */
export class PedalTravel {
  /** The highest and the deepest it goes while the valves work: before them it comes down from the top, and after them the foot is on the wheels again. */
  readonly least: number;
  readonly most: number;
  private readonly mm: Float32Array;
  private readonly sampleS: number;

  constructor({ data, samples, sampleS }: StopRecord, stand: PedalStand) {
    const at = stopWheelAt('pressure', 0);
    this.sampleS = sampleS;
    this.mm = Float32Array.from({ length: samples }, (_, i) => 1000 * stand.travel(data.subarray(i * STOP_STRIDE + at, i * STOP_STRIDE + at + 4)));
    const valve = stopWheelAt('valve', 0);
    const lets = Array.from({ length: samples }, (_, i) => i).filter((i) => data.subarray(i * STOP_STRIDE + valve, i * STOP_STRIDE + valve + 4).includes(VALVE.dump));
    const works = lets.length > 0 ? this.mm.subarray(lets[0]!, lets.at(-1)! + 1) : this.mm;
    this.least = works.reduce((a, b) => Math.min(a, b), Infinity);
    this.most = works.reduce((a, b) => Math.max(a, b), 0);
  }

  at(t: number): number {
    const { mm } = this;
    const x = Math.min(mm.length - 1, Math.max(0, t / this.sampleS));
    const i = Math.min(mm.length - 2, Math.floor(x));
    return mm[i]! + (mm[i + 1]! - mm[i]!) * (x - i);
  }
}

/** Where the energy has gone by the moment, J: into the brakes and into the tyres that slid. */
export function joules(m: StopMoment): { brakes: number; tyres: number } {
  let [brakes, tyres] = [0, 0];
  for (let w = 0; w < 4; w++) {
    brakes += m.brakeJ[w]!;
    tyres += Math.max(0, m.tyreJ[w]!);
  }
  return { brakes, tyres };
}
