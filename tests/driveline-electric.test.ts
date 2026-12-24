// A motor on each axle and nothing between them (stage V1d; drivetrains plan, «Тести» 11; research drivetrains.md §6.8).
// The car here is a demo of round figures, not a car of the site. Every expected value follows from the physics: the
// loads on the axles, the first-order lag, the motors' maps and Newton's law on the whole car.
import { defineDriveline } from '../src/drivetrain/define-record.ts';
import { describe, expect, it } from 'vitest';
import {
  dynamicFrontShare, MOTOR_LAG_S, MotorControl, motorLimitNm, REGEN_G, SLIP_FLOOR_MS, SLIP_TARGET, SPLIT_MODES, splitModes, type SplitMode,
} from '../src/drivetrain/control/motors.ts';
import { CRANK, memberIndex, type CoreDraft } from '../src/drivetrain/core.ts';
import type { Driveline, DrivenAxle, MotorAxleDef } from '../src/drivetrain/driveline-record.ts';
import { electricBodyOf, electricDriveOf, electricVehicle, FRONT_MOTOR, REAR_MOTOR, type ElectricBody, type ElectricDrive } from '../src/drivetrain/electric.ts';
import { FINAL_DRIVE_EFFICIENCY } from '../src/drivetrain/final-drive.ts';
import { stableStep } from '../src/drivetrain/modes.ts';
import { carById } from '../src/data/cars.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { G, Kilograms, Kilowatts, Metres, MetresPerS, MetresPerS2, Millimetres, NewtonMetres, Newtons, Radians, RadPerS, Rpm, Seconds, SquareMetres } from '../src/shared/units.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { coeffsFromDrag, roadLoadN } from '../src/vehicle/road-load.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import { longitudinalOf, tyreAt } from '../src/vehicle/tyre.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const H = 1 / 3000;
const MASS = 1875;
const RADIUS = 0.33;
const RATIO = 9;
const FRONT_DEF: MotorAxleDef = { maxNm: NewtonMetres(220), maxKw: Kilowatts(130), maxRpm: Rpm(16000) };
const REAR_DEF: MotorAxleDef = { maxNm: NewtonMetres(330), maxKw: Kilowatts(190), maxRpm: Rpm(16000) };

const BODY: ElectricBody = {
  id: 'demo',
  chassis: { roadLoad: coeffsFromDrag(Kilograms(MASS), SquareMetres(0.56), 0.01), frontShare: 0.48, cgHeightM: Metres(0.48), wheelbaseM: Metres(2.8), radiusFront: Metres(RADIUS), radiusRear: Metres(RADIUS) },
  tyre: tyreAt('street', Newtons((MASS * G) / 4)),
};
const AXLE: DrivenAxle = {
  finalDrive: { ratio: RATIO, teeth: null, kind: 'helical' },
  device: { kind: 'open' },
  shaft: null,
  halfshaft: { diameterMm: Millimetres(28), lengthM: Metres(0.55) },
  hubRatio: null,
};
const DEMO = defineDriveline({
  car: 'demo' as BodyCarId,
  power: { motors: { front: FRONT_DEF, rear: REAR_DEF } },
  driven: 'both',
  transfer: null,
  link: { kind: 'none' },
  front: AXLE,
  rear: AXLE,
  brake: null,
  clutch: null,
  wheelInertia: 1.3,
  driveline: { diffOutputs: {}, propshaft: null },
  sources: [],
  unverified: [],
});
const demo = (change: Partial<Driveline> = {}): ElectricDrive => electricDriveOf(BODY, { ...DEMO, ...change });

interface Rig {
  ed: ElectricDrive;
  veh: VehicleStep;
  chassis: LongitudinalChassis;
  control: MotorControl;
  step(h?: number): void;
}

/** The car on the road, rolling at `v` when asked, with the control ahead of every step. */
function rig(o: { ed?: ElectricDrive; mode?: SplitMode; pedal?: number; regen?: number; v?: number; mu?: number[] } = {}): Rig {
  const ed = o.ed ?? demo();
  const veh = electricVehicle(ed);
  const chassis = veh.chassis as LongitudinalChassis;
  const control = new MotorControl(ed.control);
  if (o.mode) control.setMode(o.mode);
  control.pedal = o.pedal ?? 0;
  control.regen = o.regen ?? 0;
  if (o.mu) chassis.surfaceMu.set(o.mu);
  if (o.v) {
    chassis.v = MetresPerS(o.v);
    veh.bus.omega.fill(o.v / RADIUS);
    ed.core.coords.forEach((id, k) => (veh.solver.phiDot[k] = (o.v! / RADIUS) * (id.endsWith('motor') ? RATIO : 1)));
  }
  return {
    ed, veh, chassis, control,
    step(h = H) {
      control.step(veh.solver, veh.bus, chassis, Seconds(h));
      veh.step(h);
    },
  };
}

/** Seconds the driver's foot takes: a pedal slammed down at rest makes the wheels slip on the standing tyres. */
const FOOT_S = 0.3;

/** `foot`: the pedal goes to its place over FOOT_S rather than at once. */
function run(r: Rig, seconds: number, each?: (t: number) => void, foot = false): void {
  const n = Math.round(seconds / H);
  const pedal = r.control.pedal;
  for (let i = 0; i < n; i++) {
    if (foot) r.control.pedal = pedal * Math.min(1, ((i + 1) * H) / FOOT_S);
    r.step();
    each?.((i + 1) * H);
  }
}

/** The front axle's share of the load the chassis put on the wheels in the last step. */
const loadShare = ({ veh }: Rig): number => {
  const { fz } = veh.bus;
  return (fz[FL]! + fz[FR]!) / (fz[FL]! + fz[FR]! + fz[RL]! + fz[RR]!);
};

/** The groups of members a draft ties together by links, springs and elements. */
function groups(d: CoreDraft): string[][] {
  const root = new Map(d.members.map((m) => [m.id, m.id]));
  const find = (id: string): string => (root.get(id) === id ? id : find(root.get(id)!));
  const tie = (ids: Array<string | null>) => ids.filter((id) => id !== null).reduce((a, b) => (root.set(find(a), find(b)), b));
  for (const link of d.links) tie(link.map(([id]) => id));
  for (const s of d.springs) tie([s.a, s.b]);
  for (const e of d.elements) tie([e.a, e.b]);
  const out = new Map<string, string[]>();
  for (const m of d.members) out.set(find(m.id), [...(out.get(find(m.id)) ?? []), m.id]);
  return [...out.values()];
}

describe('the core of a car with two motors', () => {
  it('ties no member of one axle to the other by any link, spring or element', () => {
    const { draft, core } = demo();
    const parts = groups(draft);
    expect(parts).toHaveLength(2);
    for (const ids of parts) expect(new Set(ids.map((id) => id.split('-')[0])).size, ids.join(' ')).toBe(1);
    // The flat core the solver steps says the same: the mass matrix, the springs and the elements keep to one axle.
    const side = core.coords.map((id) => id.split('-')[0]);
    for (let a = 0; a < core.n; a++) for (let b = 0; b < core.n; b++) if (side[a] !== side[b]) expect(core.mass[a * core.n + b]).toBe(0);
    for (const rows of [core.springs.rows, core.elements.rows]) {
      for (let j = 0; j * core.n < rows.length; j++) {
        const used = new Set(side.filter((_, k) => rows[j * core.n + k] !== 0));
        expect(used.size).toBe(1);
      }
    }
  });

  it('has neither a crank nor a gearbox, and still steps', () => {
    const { core } = demo();
    expect(core.members).not.toContain(CRANK);
    expect(core.members.filter((id) => id.endsWith('motor'))).toEqual([FRONT_MOTOR, REAR_MOTOR]);
    expect(core.elements.ids).toEqual([]);
    const r = rig({ pedal: 1 });
    run(r, 1);
    expect(r.chassis.v).toBeGreaterThan(3);
  });

  it('spins one axle in the air and leaves the other dead still', () => {
    const r = rig({ mode: 'front', pedal: 0.2 });
    r.chassis.lifted.fill(1);
    run(r, 0.5);
    const s = r.veh.solver;
    expect(s.memberSpeed(memberIndex(s.core, FRONT_MOTOR))).toBeGreaterThan(5);
    s.core.members.forEach((id, i) => {
      if (id.startsWith('rear')) expect(s.memberSpeed(i), id).toBe(0);
    });
    expect([r.veh.bus.omega[RL], r.veh.bus.omega[RR]]).toEqual([0, 0]);
  });

  it("is stable on the rigs' step of 1/3000 s", () => {
    expect(stableStep(demo().core)).toBeGreaterThan(1.5 * H);
  });

  it('pulls as Newton says: both peak torques through the reductions against the road load and every turning mass', () => {
    const r = rig({ pedal: 1 });
    run(r, 2);
    const { chassis, control, ed } = r;
    expect(control.front!.nm).toBeCloseTo(FRONT_DEF.maxNm, 6);
    expect(control.rear!.nm).toBeCloseTo(REAR_DEF.maxNm, 6);
    const eta = FINAL_DRIVE_EFFICIENCY.helical ** 2;
    const push = (eta * RATIO * (FRONT_DEF.maxNm + REAR_DEF.maxNm)) / RADIUS - roadLoadN(ed.body.chassis.roadLoad, chassis.v, Radians(0));
    // The wheels slip a steady share, so each axle's inertia turns 1 + κ times as fast as the road; 1 % covers it.
    const mass = MASS + (ed.control.front!.inertia + ed.control.rear!.inertia) / RADIUS ** 2;
    expect(Math.abs(chassis.ax / (push / mass) - 1)).toBeLessThan(0.01);
  });
});

describe("the 'load' split", () => {
  const share = (ax: number, grade = 0) => dynamicFrontShare(demo().control.layout, MetresPerS2(ax), grade);

  it('is the front axle\'s share of the load, on the flat and on a grade, driving and braking', () => {
    const r = rig();
    for (const [ax, grade] of [[0, 0], [4, 0], [-3, 0], [1, 0.2], [0, -0.15]] as const) {
      r.chassis.gradeRad = Radians(grade);
      const { front, rear } = r.chassis.axleLoads(MetresPerS2(ax));
      expect(share(ax, grade)).toBeCloseTo(front / (front + rear), 12);
    }
    expect(share(4)).toBeLessThan(0.48);
    expect(share(-3)).toBeGreaterThan(0.48);
  });

  it.each([['driving', 0.4, 0], ['recovering', 0, 1]] as const)('%s: a step of the acceleration moves the share 63 %% of the way in 10 ms, at any step', (_, pedal, regen) => {
    for (const h of [1 / 3000, 1 / 1000]) {
      const c = new MotorControl(demo().control);
      c.pedal = pedal;
      c.regen = regen;
      // Rolling without slip at 10 m/s: far under the motors' corner speeds and under both limits.
      for (const a of [c.front!, c.rear!]) {
        a.omega = RadPerS((10 / RADIUS) * RATIO);
        a.sides.fill(RadPerS(10 / RADIUS));
        a.wheels.fill(RadPerS(10 / RADIUS));
      }
      const hold = (ax: number, seconds: number) => {
        for (let i = 0; i < Math.round(seconds / h); i++) c.advance({ v: MetresPerS(10), ax: MetresPerS2(ax) }, Seconds(h));
      };
      hold(0, 0.3);
      expect(c.share).toBeCloseTo(share(0), 9);
      const to = regen ? -5 : 5;
      hold(to, MOTOR_LAG_S);
      expect((c.share - share(0)) / (share(to) - share(0))).toBeCloseTo(1 - Math.exp(-1), 9);
      expect(c.shareTarget).toBe(share(to));
      hold(to, 0.2);
      expect(c.share).toBeCloseTo(share(to), 6);
    }
  });

  it.each([['pulling away', 0.5, 0, 0], ['recovering from 25 m/s', 0, 1, 25]] as const)('%s: the torques follow F_zf/(F_zf + F_zr) of the car itself through a 10 ms lag', (_, pedal, regen, v) => {
    const r = rig({ pedal, regen, v });
    const keep = Math.exp(-H / MOTOR_LAG_S);
    let lagged = 0.48;
    let worst = 0;
    let moved = 0;
    run(r, 2, (t) => {
      const now = loadShare(r);
      lagged = now + (lagged - now) * keep;
      if (t > 5 * MOTOR_LAG_S) worst = Math.max(worst, Math.abs(r.control.share - lagged));
      moved = Math.max(moved, Math.abs(now - 0.48));
    }, true);
    expect(worst).toBeLessThan(0.002);
    // The load did move, so the split had something to follow.
    expect(moved).toBeGreaterThan(0.03);
    expect(Math.sign(r.control.share - 0.48)).toBe(pedal ? -1 : 1);
  });

  it('keeps both axles inside the grip at a pull that spins the wheels of either fixed end', () => {
    const snow = [SURFACE_MU.snow, SURFACE_MU.snow, SURFACE_MU.snow, SURFACE_MU.snow];
    const seconds = (mode: SplitMode, axle: 'front' | 'rear') => {
      // The same force asked of every mode, three quarters of what the tyres hold on snow.
      const r = rig({ mode, mu: snow });
      const most = (RATIO / RADIUS) * (mode === 'load' ? FRONT_DEF.maxNm + REAR_DEF.maxNm : mode === 'front' ? FRONT_DEF.maxNm : REAR_DEF.maxNm);
      r.control.pedal = (0.75 * SURFACE_MU.snow * MASS * G) / most;
      let limited = 0;
      run(r, 2, (t) => (limited += t > 0.5 && r.control[axle]!.limiting ? H : 0));
      return { limited, v: r.chassis.v };
    };
    const [load, front, rear] = [seconds('load', 'rear'), seconds('front', 'front'), seconds('rear', 'rear')];
    expect(load.limited).toBe(0);
    expect(front.limited).toBeGreaterThan(1.4);
    expect(rear.limited).toBeGreaterThan(1.4);
    expect(load.v).toBeGreaterThan(1.25 * Math.max(front.v, rear.v));
  });
});

describe('the fixed splits', () => {
  it.each([['50:50', 0.5], ['rear', 0], ['front', 1]] as const)("'%s' holds its share pulling and recovering, whatever the load does", (mode, share) => {
    for (const r of [rig({ mode, pedal: 0.3 }), rig({ mode, regen: 1, v: 20 })]) {
      let worst = 0;
      run(r, 1, () => (worst = Math.max(worst, Math.abs(r.control.share - share))), true);
      expect(worst).toBeLessThan(1e-9);
    }
  });

  it('a floored 50:50 gives twice the weaker motor, the load split the sum of both', () => {
    const force = (mode: SplitMode) => {
      const r = rig({ mode, pedal: 1 });
      run(r, 2);
      return ((r.control.front!.nm + r.control.rear!.nm) * RATIO) / RADIUS;
    };
    expect(force('50:50')).toBeCloseTo((2 * FRONT_DEF.maxNm * RATIO) / RADIUS, 6);
    expect(force('load')).toBeCloseTo(((FRONT_DEF.maxNm + REAR_DEF.maxNm) * RATIO) / RADIUS, 6);
  });

  it('a car with one motor offers its own axle alone', () => {
    const ed = demo({ power: { motors: { front: null, rear: REAR_DEF } }, driven: 'rear', front: null, link: null });
    expect(splitModes(demo().control)).toEqual(SPLIT_MODES);
    expect(splitModes(ed.control)).toEqual(['rear']);
    const r = rig({ ed, pedal: 0.5 });
    expect(() => r.control.setMode('load')).toThrow(/motor/);
    run(r, 1);
    expect(r.veh.bus.driveNm[FL]).toBe(0);
    expect(r.chassis.v).toBeGreaterThan(1.5);
  });
});

describe('recovery', () => {
  it('slows the car by both motors, gives back less than the car loses and stops without pushing it back', () => {
    const r = rig({ regen: 1, v: 20 });
    let back = 0;
    let drove = false;
    let worstV = Infinity;
    let steady = 0;
    run(r, 14, (t) => {
      back -= r.control.powerW * H;
      drove ||= r.control.front!.nm > 0 || r.control.rear!.nm > 0;
      worstV = Math.min(worstV, r.chassis.v);
      if (Math.abs(t - 2) < H / 2) steady = -r.chassis.ax;
    });
    expect(drove).toBe(false);
    expect(worstV).toBeGreaterThanOrEqual(0);
    expect(r.chassis.v).toBeLessThan(0.05);
    const { front, rear } = r.ed.control;
    const energy = 0.5 * (MASS + (front!.inertia + rear!.inertia) / RADIUS ** 2) * 20 ** 2;
    expect(back).toBeLessThan(energy);
    expect(back).toBeGreaterThan(0.75 * energy);
    // REGEN_G at the tyres' share of the motors and the road load on top.
    expect(steady).toBeGreaterThan(REGEN_G * G);
    expect(steady).toBeLessThan(1.15 * REGEN_G * G);
  });
});

describe("the motors' maps", () => {
  it('peak torque up to the corner speed, constant power past it, nothing past the highest speed', () => {
    const limits = demo().control.rear!.limits;
    const corner = limits.maxW / limits.maxNm;
    expect(motorLimitNm(limits, RadPerS(0), 1)).toBe(limits.maxNm);
    expect(motorLimitNm(limits, RadPerS(0.99 * corner), 1)).toBe(limits.maxNm);
    for (const w of [1.1 * corner, 1.5 * corner, 0.97 * limits.maxOmega]) expect(motorLimitNm(limits, RadPerS(w), 1) * w).toBeCloseTo(limits.maxW, 6);
    expect(motorLimitNm(limits, limits.maxOmega, 1)).toBe(0);
    expect(motorLimitNm(limits, RadPerS(1.01 * limits.maxOmega), 1)).toBe(0);
    // It still slows a rotor that something else turns past it.
    expect(motorLimitNm(limits, RadPerS(1.01 * limits.maxOmega), -1)).toBeGreaterThan(0);
  });

  const dry = [1, 1, 1, 1];
  const ice = [0.1, 0.1, 0.1, 0.1];
  it.each<[string, Parameters<typeof rig>[0], number]>([
    ['a floored start on a dry road', { pedal: 1, mu: dry }, 12],
    ['a floored start on ice', { pedal: 1, mu: ice }, 3],
    ['recovery from 50 m/s', { regen: 1, v: 50 }, 4],
  ])('%s: neither the torque nor the power goes past them on any step', (_, o, seconds) => {
    const r = rig(o);
    const s = r.veh.solver;
    let worst = 0;
    let top = 0;
    run(r, seconds, () => {
      for (const a of [r.control.front!, r.control.rear!]) {
        const { limits, motor } = a.spec;
        const nm = Math.abs(s.memberTorque[motor]!);
        worst = Math.max(worst, nm / limits.maxNm, (nm * a.omega) / limits.maxW);
        top = Math.max(top, (nm * a.omega) / limits.maxW);
      }
    });
    expect(worst).toBeLessThanOrEqual(1 + 1e-12);
    // The dry start does run into the constant power.
    if (o!.pedal && o!.mu === dry) expect(top).toBeGreaterThan(0.999);
  });

  it('a motor geared short stops pulling at its highest speed', () => {
    const slow = (m: MotorAxleDef): MotorAxleDef => ({ ...m, maxRpm: Rpm(6000) });
    const r = rig({ ed: demo({ power: { motors: { front: slow(FRONT_DEF), rear: slow(REAR_DEF) } } }), pedal: 1 });
    let top = 0;
    run(r, 9, () => (top = Math.max(top, r.control.rear!.omega)));
    const max = r.ed.control.rear!.limits.maxOmega;
    expect(top).toBeLessThan(max);
    expect(top).toBeGreaterThan(0.97 * max);
  });
});

describe('the slip limit', () => {
  /** Slip of an axle's faster wheel over what the control allows. */
  const overLimit = (r: Rig, a: 'front' | 'rear') => {
    const v = r.chassis.v;
    const w = r.veh.bus.omega;
    return (Math.max(w[a === 'front' ? FL : RL]!, w[a === 'front' ? FR : RR]!) * RADIUS - v) / Math.max(SLIP_TARGET * v, SLIP_FLOOR_MS);
  };

  it('a floored start on snow: the wheels stay near the slip it allows and use nine tenths of the grip', () => {
    const r = rig({ pedal: 1, mu: [0.3, 0.3, 0.3, 0.3] });
    const tyre = longitudinalOf(BODY.tyre);
    const { fx, fz } = r.veh.bus;
    let used = 0;
    let worst = 0;
    run(r, 6, (t) => {
      if (t <= 3) return;
      used += (fx.reduce((s, f) => s + f, 0) / fz.reduce((s, f) => s + SURFACE_MU.snow * tyre.peakMu(Newtons(f)) * f, 0)) * (H / 3);
      worst = Math.max(worst, overLimit(r, 'front'), overLimit(r, 'rear'));
    });
    // Past its peak an open differential's two wheels take turns at the limit, so the loop hunts a little round it.
    expect(worst).toBeLessThan(1.25);
    expect(used).toBeGreaterThan(0.9);
    expect(used).toBeLessThanOrEqual(1);
  });

  it('a pedal stamped on a dry road: the halfshafts winding up are no slip, and the car leaves with all the motors have', () => {
    const r = rig({ pedal: 1 });
    run(r, 1);
    // Both peak torques on the whole turning mass for the second, less the lag and the wheels' first turn on standing tyres.
    const { front, rear } = r.ed.control;
    const push = (FINAL_DRIVE_EFFICIENCY.helical ** 2 * RATIO * (FRONT_DEF.maxNm + REAR_DEF.maxNm)) / RADIUS - roadLoadN(BODY.chassis.roadLoad, MetresPerS(0), Radians(0));
    const ideal = push / (MASS + (front!.inertia + rear!.inertia) / RADIUS ** 2);
    expect(r.chassis.v).toBeGreaterThan(0.95 * ideal);
    expect(r.chassis.v).toBeLessThan(ideal);
  });

  it('one front wheel on ice: it is that wheel the limit holds, not the mean of the two the motor turns at', () => {
    const r = rig({ pedal: 0.5, mu: [0.1, 1, 1, 1] });
    run(r, 3);
    expect(r.control.front!.limiting).toBe(true);
    expect(overLimit(r, 'front')).toBeCloseTo(1, 1);
    expect(r.control.rear!.limiting).toBe(false);
  });

  it('a car in a turn is not slipping: the outer wheels run ahead of its speed with the road under them', () => {
    const c = new MotorControl(demo().control);
    c.pedal = 0.3;
    // R = 6 m to the middle of the rear axle, a 1.6 m track: 13 % faster outside, past SLIP_TARGET.
    const wheelV = [Math.hypot(5.2, 2.8), Math.hypot(6.8, 2.8), 5.2, 6.8].map((d) => (5 * d) / 6);
    const step = (road?: number[]) => {
      for (const [a, left] of [[c.front!, FL], [c.rear!, RL]] as const) {
        a.sides[0] = RadPerS(wheelV[left]! / RADIUS);
        a.sides[1] = RadPerS(wheelV[left + 1]! / RADIUS);
        a.wheels.splice(0, 2, ...a.sides);
        a.omega = RadPerS((RATIO * (a.sides[0] + a.sides[1])) / 2);
      }
      c.advance({ v: MetresPerS(5), ax: MetresPerS2(0), ...(road ? { wheelV: road } : {}) }, Seconds(H));
      return [c.front!.limiting, c.rear!.limiting];
    };
    expect(step(wheelV)).toEqual([false, false]);
    expect(step()).toEqual([true, true]);
  });

  it('without the slip loop, on ice, the wheels spin and the motors give what the map says', () => {
    const spun = (holds: boolean) => {
      const r = rig({ pedal: 1, mu: [0.1, 0.1, 0.1, 0.1] });
      r.control.holdsSlip = holds;
      run(r, 2);
      return [overLimit(r, 'front'), overLimit(r, 'rear'), r.control.front!.limiting || r.control.rear!.limiting] as const;
    };
    const [held, free] = [spun(true), spun(false)];
    expect(held[2]).toBe(true);
    expect(free[2]).toBe(false);
    for (const axle of [0, 1] as const) expect(free[axle]).toBeGreaterThan(5 * held[axle]);
  });

  it("the front axle on ice: 'load' hands what it cannot take to the rear, 50:50 loses it", () => {
    const speed = (mode: SplitMode) => {
      const r = rig({ mode, pedal: 0.6, mu: [0.1, 0.1, 1, 1] });
      run(r, 3);
      expect(r.control.front!.limiting).toBe(true);
      return { v: r.chassis.v, sum: r.control.front!.nm + r.control.rear!.nm, rear: r.control.rear!.nm };
    };
    const [load, even] = [speed('load'), speed('50:50')];
    // The driver still gets all the torque asked for: six tenths of both motors.
    expect(load.sum).toBeCloseTo(0.6 * (FRONT_DEF.maxNm + REAR_DEF.maxNm), 3);
    expect(even.rear).toBeCloseTo(0.6 * FRONT_DEF.maxNm, 3);
    expect(load.v).toBeGreaterThan(1.5 * even.v);
  });

  it('recovery on ice does not lock the wheels', () => {
    const r = rig({ regen: 1, v: 15, mu: [0.1, 0.1, 0.1, 0.1] });
    let least = 1;
    run(r, 3, (t) => {
      if (t > 1) least = Math.min(least, ...Array.from(r.veh.bus.omega, (w) => (w * RADIUS) / r.chassis.v));
    });
    expect(least).toBeGreaterThan(0.88);
    // It does brake: near the ice's grip, not the 0.2 g asked for.
    expect(-r.chassis.ax).toBeGreaterThan(0.06 * G);
  });
});

describe('the state', () => {
  it.each<[string, Parameters<typeof rig>[0]]>([
    ['limited on snow', { pedal: 1, mu: [0.3, 0.3, 0.1, 0.3] }],
    ['recovering', { regen: 0.7, v: 18, mode: '50:50' }],
  ])('%s: a snapshot goes on bit for bit in another copy', (_, o) => {
    const a = rig(o);
    run(a, 0.7);
    const take = (r: Rig) => Float64Array.of(...stateOf(r.veh), ...stateOf(r.control));
    const b = rig();
    setState(b.veh, stateOf(a.veh));
    setState(b.control, stateOf(a.control));
    run(a, 0.5);
    run(b, 0.5);
    expect(Buffer.from(take(b).buffer).equals(Buffer.from(take(a).buffer))).toBe(true);
  });
});

describe('the description', () => {
  it('sizes a body from a car of the site and refuses what motors have no place for', () => {
    const car = carById('porsche-718-cayman-gt4')!;
    const body = electricBodyOf(car);
    const r = rig({ ed: electricDriveOf(body, { ...DEMO, car: car.id }), pedal: 0.5 });
    run(r, 0.5);
    expect(r.chassis.v).toBeGreaterThan(0.5);
    const refuse = (change: Partial<Driveline>) => () => demo(change);
    expect(refuse({ car: 'another' as BodyCarId })).toThrow(/body/);
    expect(refuse({ power: { gearbox: 'manual-rwd' } })).toThrow(/motors/);
    expect(refuse({ power: { motors: { front: null, rear: REAR_DEF } } })).toThrow(/front/);
    expect(refuse({ driven: 'rear' })).toThrow(/front/);
    expect(refuse({ power: { motors: { front: { ...FRONT_DEF, maxKw: Kilowatts(0) }, rear: REAR_DEF } } })).toThrow(/positive/);
    expect(refuse({ link: { kind: 'dog', primary: 'front', engaged: true, freewheelHubs: false } })).toThrow(/link/);
    expect(refuse({ transfer: { high: 1, low: 2 } })).toThrow(/transfer/);
    expect(refuse({ rear: { ...AXLE, device: { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) } } })).toThrow(/superposition/);
    expect(refuse({ rear: { ...AXLE, hubRatio: 1.3 } })).toThrow(/hub/);
    expect(refuse({ rear: { ...AXLE, shaft: { tubeOuterMm: Millimetres(60), tubeWallMm: Millimetres(2), couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: Metres(1) } } })).toThrow(/shaft/);
  });
});

describe('the budget', () => {
  // Thread CPU time, as in drivetrain-perf.test.ts: a busy machine does not count. The plan gives a rig on the main
  // thread 1 ms of a frame, which is 50 steps of 1/3000 s.
  const cpuMicros = (): number => {
    const u = typeof process.threadCpuUsage === 'function' ? process.threadCpuUsage() : process.cpuUsage();
    return u.user + u.system;
  };

  it('both motors, the control with both slip loops holding, tyres, wheels and chassis: under 20 µs per step', () => {
    const r = rig({ pedal: 1, mu: [0.3, 0.3, 0.3, 0.3] });
    run(r, 2);
    const n = 30000;
    const t0 = cpuMicros();
    for (let i = 0; i < n; i++) r.step();
    const us = (cpuMicros() - t0) / n;
    expect(r.control.front!.limiting && r.control.rear!.limiting).toBe(true);
    expect(us).toBeLessThan(20 * (process.env.CI ? 3 : 1));
  });
});
