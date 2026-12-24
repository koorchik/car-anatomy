// The mechanical devices of stage V1b (drivetrains plan, «Тести» 5, 6 and 10; docs/research/drivetrains.md §6): the
// overspeed of the axle behind a coupling, a coupling to the front axle, the part-time dog with its freewheeling hubs,
// hub reductions, a centre lock with a value each way and a viscous coupling's hump. Every limit comes from the law of
// the device, not from the code. Most of it runs on a bench: the car's own drivetrain with the gearbox in neutral, a
// torque on the case of the centre and the four wheels turned at set speeds, so that the tyres have no say.
import { describe, expect, it } from 'vitest';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { AWD_RIG_RPM, AwdRig, iceLimitGrade } from '../src/drivetrain/awd-rig.ts';
import { awdWheelForceN } from '../src/drivetrain/awd-figures.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import type { AwdCar, CentreDef } from '../src/drivetrain/awd-car.ts';
import {
  awdDriveOf, awdVehicle, CENTRE_CASE, CENTRE_FRONT, CENTRE_HUMP, CENTRE_LOCK, CENTRE_LSD, CENTRE_REAR, COUPLING, couplingLead, FRONT, FRONT_SHAFT, humpOf, overallRatio, REAR,
  REAR_SHAFT, setPartTime, type AwdDrive,
} from '../src/drivetrain/awd.ts';
import { CouplingControl } from '../src/drivetrain/control/coupling.ts';
import { ViscousHumpControl } from '../src/drivetrain/control/viscous-hump.ts';
import { CLUTCH, CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import {
  awdCarOf, driveCarOf, drivelineDrive, drivelineOfAwdCar, drivelineOfDriveCar, oneAxleDrive, twoAxleDrive, type Driveline, type DrivelineRecords, type InterAxleLink,
} from '../src/drivetrain/driveline.ts';
import { DIFF_CASE, HUB_LEFT, PINION, SIDE_LEFT, SIDE_RIGHT } from '../src/drivetrain/final-drive.ts';
import { dynamicRun, quasiStaticRun } from '../src/drivetrain/runs.ts';
import { DrivetrainSolver, LOCKED, SLIP } from '../src/drivetrain/solver.ts';
import type { ViscousHumpDef } from '../src/drivetrain/spec.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { JoulesPerKelvin, KelvinDifference, MetresPerS, NewtonMetres, NewtonMetreSecondsPerRad, RAD_S_PER_RPM, Seconds } from '../src/shared/units.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';

const H = 1 / 3000;
const STI = 'subaru-wrx-sti-va';
const base = buildAwdDrive(STI);

/** The STI with another centre and, if asked, other fields of its axles. */
const withCentre = (centre: CentreDef, change: (awd: AwdCar) => Partial<AwdCar> = () => ({})): AwdDrive => {
  const awd: AwdCar = { ...base.awd, centre };
  return awdDriveOf({ ...base, awd: { ...awd, ...change(awd) } });
};
const coupled = (primary: 'front' | 'rear', overspeed = 0, maxNm = 300): AwdDrive =>
  withCentre({ device: { kind: 'coupling', maxNm: NewtonMetres(maxNm), lagS: Seconds(0.1), control: 'predictive' }, frontShare: primary === 'front' ? 1 : 0, lock: false, overspeed });

const shaft = (s: DrivetrainSolver, id: string): number => s.springApplied[s.core.springs.ids.indexOf(id)]!;
const speed = (s: DrivetrainSolver, id: string): number => s.memberSpeed(memberIndex(s.core, id));

/**
 * The bench: wheel speeds in rad/s (they come up over the first 0.2 s) and a torque on the centre's case, N·m, that
 * comes on after them. `each` runs before every step.
 */
function bench(ad: AwdDrive, o: { front: number; rear: number; caseNm: number; seconds: number; each?: (s: DrivetrainSolver, t: number) => void; solver?: DrivetrainSolver }): DrivetrainSolver {
  const s = o.solver ?? new DrivetrainSolver(ad.core);
  const t0 = s.time;
  const c = memberIndex(s.core, CENTRE_CASE);
  while (s.time - t0 < o.seconds) {
    const t = s.time - t0;
    const up = o.solver ? 1 : Math.min(1, t / 0.2);
    s.anchorSpeed[FL] = s.anchorSpeed[FR] = o.front * up;
    s.anchorSpeed[RL] = s.anchorSpeed[RR] = o.rear * up;
    s.memberTorque[c] = o.caseNm * Math.min(1, Math.max(0, t / 0.2 - 1));
    o.each?.(s, t);
    s.step(Seconds(H));
    for (let k = 0; k < 4; k++) s.anchorAngle[k]! += H * s.anchorSpeed[k]!;
  }
  return s;
}

/** Holds the coupling's capacity at `nm` whatever its control would say. */
const cap = (nm: number) => (s: DrivetrainSolver) => void (s.command[elementIndex(s.core, COUPLING)] = nm);

describe('a coupling passes torque only from the faster shaft: the rear axle driven, the front behind it', () => {
  it('without overspeed the front gets nothing while it is not slower: level speeds pass nothing, a faster front is held back', () => {
    const ad = coupled('rear');
    // The coupling closes at 1 s on shafts that turn alike, with the case torque already on the rear: nothing to pass.
    const level = bench(ad, { front: 30, rear: 30, caseNm: 400, seconds: 1.5, each: (s, t) => cap(t < 1 ? 0 : 300)(s) });
    expect(level.state[elementIndex(ad.core, COUPLING)]).toBe(LOCKED);
    expect(Math.abs(shaft(level, FRONT_SHAFT))).toBeLessThan(2);
    expect(shaft(level, REAR_SHAFT)).toBeCloseTo(400, -1);
    const loaded = bench(ad, { front: 35, rear: 30, caseNm: 400, seconds: 1.5, each: cap(300) });
    expect(loaded.state[elementIndex(ad.core, COUPLING)]).toBe(SLIP);
    expect(shaft(loaded, FRONT_SHAFT)).toBeCloseTo(-300, 0);
    expect(shaft(loaded, REAR_SHAFT)).toBeCloseTo(700, 0);
  });

  it('a front that falls behind is driven with the capacity, and the rear keeps the rest', () => {
    const s = bench(coupled('rear'), { front: 25, rear: 30, caseNm: 700, seconds: 1.5, each: cap(300) });
    expect(shaft(s, FRONT_SHAFT)).toBeCloseTo(300, 0);
    expect(shaft(s, REAR_SHAFT)).toBeCloseTo(400, 0);
  });

  it.each(['front', 'rear'] as const)('%s primary: the control brings the capacity 63 % of the way in lagS, and with overspeed the shaft carries it', (primary) => {
    const ad = coupled(primary, 0.05);
    const device = ad.centre.device;
    if (device.kind !== 'coupling') throw new Error('a coupling');
    let control: CouplingControl | null = null;
    const at: number[] = [];
    const s = bench(ad, {
      front: 30, rear: 30, caseNm: 0, seconds: 0.5 + device.lagS,
      each: (solver, t) => {
        control ??= new CouplingControl(solver, device, { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR });
        // The pedal goes down at 0.5 s; before it, a control that asks for nothing.
        if (t >= 0.5) control.step(solver, Seconds(H), 1);
        at.push(control.capacity);
      },
    });
    const want = 300 * (1 - Math.exp(-1));
    expect(Math.abs(at.at(-1)! / want - 1)).toBeLessThan(0.01);
    // The shaft follows the capacity within its own swing.
    expect(Math.abs(shaft(s, primary === 'front' ? REAR_SHAFT : FRONT_SHAFT) / want - 1)).toBeLessThan(0.1);
  });
});

describe('the overspeed of the axle behind the coupling', () => {
  it.each(['front', 'rear'] as const)('%s primary, all wheels at one speed: an overspeed of 1 % passes the capacity to the other axle, at any capacity', (primary) => {
    const ad = coupled(primary, 0.01);
    const [own, other] = primary === 'front' ? [FRONT_SHAFT, REAR_SHAFT] : [REAR_SHAFT, FRONT_SHAFT];
    // Capacity limits are what the modes of the GR Yaris come to: 40, 70 and 50 % of 600 N·m to the rear.
    for (const c of [240, 420, 300]) {
      const s = bench(ad, { front: 30, rear: 30, caseNm: 600, seconds: 1.5, each: cap(c) });
      expect(s.state[elementIndex(ad.core, COUPLING)], `${c}`).toBe(SLIP);
      expect(Math.abs(shaft(s, other) / c - 1), `${c}`).toBeLessThan(0.005);
      expect(Math.abs(shaft(s, own) / (600 - c) - 1), `${c}`).toBeLessThan(0.01);
    }
  });

  it('turns the coupling by the overspeed of the pinion, and the lead names it at the road', () => {
    const ad = coupled('front', 0.01);
    const s = bench(ad, { front: 30, rear: 30, caseNm: 0, seconds: 1 });
    expect(speed(s, CENTRE_FRONT) / speed(s, CENTRE_REAR)).toBeCloseTo(1.01, 6);
    // The STI rolls on four alike tyres, so the lead is the overspeed.
    expect(couplingLead(ad)).toBeCloseTo(0.01, 12);
    expect(couplingLead(coupled('rear', 0.01))).toBeCloseTo(0.01, 12);
    expect(couplingLead(coupled('rear'))).toBeCloseTo(0, 12);
    expect(couplingLead(base)).toBeNull();
  });

  /** The car pulling away in second on dry road at steady engine torque, the coupling's capacity held at `nm`. */
  function pull(ad: AwdDrive, nm: number): VehicleStep {
    const veh = awdVehicle(ad);
    const s = veh.solver;
    const w = 1500 * RAD_S_PER_RPM;
    s.drive[memberIndex(s.core, CRANK)] = w;
    s.core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = w;
    });
    s.command[elementIndex(s.core, ad.gears[1]!.element)] = 600;
    while (veh.time < 4) {
      s.command[elementIndex(s.core, CLUTCH)] = Math.min(1, veh.time / 1.5);
      cap(nm)(s);
      if (veh.time > 3) {
        s.drive[memberIndex(s.core, CRANK)] = Number.NaN;
        s.memberTorque[memberIndex(s.core, CRANK)] = 150;
      }
      veh.step(H);
    }
    return veh;
  }

  it('on the road, front driven: with 1 % the rear carries a capacity of 150 N·m; closed for good, the tyres set the split, and the overspeed moves it back', () => {
    const led = pull(coupled('front', 0.01), 150);
    expect(led.solver.state[elementIndex(led.solver.core, COUPLING)]).toBe(SLIP);
    expect(Math.abs(shaft(led.solver, REAR_SHAFT) / 150 - 1)).toBeLessThan(0.02);
    // With more capacity than the rear tyres ask for the plates hold: the capacity is no longer the torque, and the rear
    // gets what its tyres' slip makes, the overspeed on top of the front's.
    const share = (overspeed: number): number => {
      const s = pull(coupled('front', overspeed), 2000).solver;
      expect(s.state[elementIndex(s.core, COUPLING)]).toBe(LOCKED);
      return shaft(s, REAR_SHAFT) / (shaft(s, REAR_SHAFT) + shaft(s, FRONT_SHAFT));
    };
    const [alike, ahead] = [share(0), share(0.02)];
    expect(alike).toBeGreaterThan(0.4);
    expect(alike).toBeLessThan(0.6);
    expect(ahead).toBeGreaterThan(alike + 0.05);
  });

  it('0 leaves the car as it was, and the overall ratio stays that of the driven axle', () => {
    expect(coupled('front', 0).core).toEqual(coupled('front').core);
    // The record gives the car the 0.7 % its developers named: its drive without one is the axles at their own final drives.
    const gr = buildAwdDrive('toyota-gr-yaris', { centre: { overspeed: 0 } });
    const led = buildAwdDrive('toyota-gr-yaris');
    expect(led.core).not.toEqual(gr.core);
    expect(overallRatio(led, '1')).toBe(overallRatio(gr, '1'));
    expect(led.rear.ratio).toBeCloseTo(gr.rear.ratio / 1.007, 12);
    expect(led.front.ratio).toBe(gr.front.ratio);
  });

  it('is refused where the axles are tied', () => {
    expect(() => withCentre({ ...base.awd.centre, overspeed: 0.01 })).toThrow(/geared ahead/);
    expect(() => withCentre({ device: { kind: 'open' }, frontShare: 1, lock: true, partTime: { engaged: true }, overspeed: 0.01 })).toThrow(/geared ahead/);
    expect(() => coupled('front', -0.01)).toThrow(/overspeed/);
  });
});

/** The STI's box and body on the layout of the LuAZ-969M: front driven, the rear on a dog, hub reductions of 1.294. */
const LUAZ_HUBS = 1.294;
function partTime(primary: 'front' | 'rear', o: { engaged?: boolean; hubs?: boolean; hubRatio?: number | null; rearRatio?: number } = {}): AwdDrive {
  const d = drivelineOfAwdCar(base.awd);
  const hubRatio = o.hubRatio === undefined ? LUAZ_HUBS : o.hubRatio;
  const link: InterAxleLink = { kind: 'dog', primary, engaged: o.engaged ?? true, freewheelHubs: o.hubs ?? false };
  const open = { kind: 'open' } as const;
  const driveline: Driveline = {
    ...d, link,
    front: { ...d.front!, device: open, hubRatio, finalDrive: { ...d.front!.finalDrive, ratio: 4.125 } },
    rear: { ...d.rear!, device: open, hubRatio, finalDrive: { ...d.rear!.finalDrive, ratio: o.rearRatio ?? 4.125 } },
  };
  return twoAxleDrive({ car: base.car, driveline, gearbox: base.gearbox, map: base.map });
}

/** Both front wheels on ice, first gear, the engine held; the car is free. */
function iceStart(ad: AwdDrive, seconds: number, ice: readonly number[] = [FL, FR]): VehicleStep {
  const veh = awdVehicle(ad);
  const s = veh.solver;
  const w = AWD_RIG_RPM * RAD_S_PER_RPM;
  s.drive[memberIndex(s.core, CRANK)] = w;
  s.core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = w;
  });
  s.command[elementIndex(s.core, ad.gears[0]!.element)] = 600;
  for (const i of ice) (veh.chassis as LongitudinalChassis).surfaceMu[i] = SURFACE_MU.ice;
  while (veh.time < seconds) {
    s.command[elementIndex(s.core, CLUTCH)] = Math.min(1, veh.time / 1.5);
    veh.step(H);
  }
  return veh;
}

describe('a part-time drive: a dog and no centre gears', () => {
  it('front driven, the rear engaged (the LuAZ), the front on ice: both shafts turn as one, the axles at their ratios, and the rear pulls', () => {
    const ad = partTime('front', { rearRatio: 4.11 });
    const veh = iceStart(ad, 0.7);
    const s = veh.solver;
    expect(s.state[elementIndex(s.core, CENTRE_LOCK)]).toBe(LOCKED);
    expect(Math.abs(speed(s, CENTRE_FRONT) - speed(s, CENTRE_REAR))).toBeLessThan(1e-6);
    // Corrected for each axle's ratio the cases have turned alike, but for the twist of the two shafts.
    const turned = (id: string) => s.memberAngle(memberIndex(s.core, id));
    const S = s.core.springs;
    const twist = (id: string) => Math.abs(shaft(s, id)) / S.stiffness[S.ids.indexOf(id)]!;
    expect(turned(FRONT + DIFF_CASE) * 4.125).toBeGreaterThan(5);
    expect(Math.abs(turned(FRONT + DIFF_CASE) * 4.125 - turned(REAR + DIFF_CASE) * 4.11)).toBeLessThan(2 * (twist(FRONT_SHAFT) + twist(REAR_SHAFT)));
    expect(shaft(s, REAR_SHAFT)).toBeGreaterThan(3 * shaft(s, FRONT_SHAFT));
    // Out of gear with the rear, the same start stays on the ice.
    const alone = iceStart(partTime('front', { engaged: false }), 0.7);
    expect((veh.chassis as LongitudinalChassis).v).toBeGreaterThan(2 * (alone.chassis as LongitudinalChassis).v);
    expect(Math.abs(shaft(alone.solver, REAR_SHAFT))).toBeLessThan(0.05 * shaft(s, REAR_SHAFT));
  });

  it('with the dog closed the wheels held at different speeds wind the shafts up without end: no differential takes the difference', () => {
    const ad = partTime('front', { hubRatio: null });
    const run = (seconds: number) => bench(ad, { front: 30, rear: 30.3, caseNm: 0, seconds, each: (s) => setPartTime(s, true) });
    const [a, b] = [run(0.6), run(1.1)].map((s) => shaft(s, REAR_SHAFT));
    // 0.3 rad/s at the wheels for half a second, on the two axles' springs in series.
    const S = ad.core.springs;
    const k = (id: string) => S.stiffness[S.ids.indexOf(id)]!;
    const axle = (p: string, ratio: number) => 1 / k(`${p}propshaft`) + ratio ** 2 / (2 * k(`${p}halfshaft-left`));
    const rise = (0.3 * 0.5 * 4.125) / (axle(FRONT, 4.125) + axle(REAR, 4.125));
    expect(Math.abs((a! - b!) / rise - 1)).toBeLessThan(0.03);
  });

  it('freewheeling hubs: with the dog and the hubs open the rear halfshafts and propshaft stand while the wheels roll; together they lock', () => {
    const ad = partTime('front', { engaged: false, hubs: true });
    const s = bench(ad, { front: 30, rear: 30, caseNm: 100, seconds: 1 });
    expect(s.core.elements.ids.filter((id) => id.includes('hub-lock'))).toEqual(['rear-hub-lock-left', 'rear-hub-lock-right']);
    for (const id of [REAR + SIDE_LEFT, REAR + SIDE_RIGHT, REAR + PINION, CENTRE_REAR]) expect(Math.abs(speed(s, id)), id).toBeLessThan(1e-9);
    expect(speed(s, REAR + HUB_LEFT)).toBeCloseTo(30, 1);
    expect(speed(s, FRONT + SIDE_LEFT)).toBeCloseTo(30 * LUAZ_HUBS, 1);
    // Another device in place of the dog leaves nobody to lock the hubs, so they stay locked.
    const { centre: own } = base.awd;
    expect(awdDriveOf({ ...base, awd: ad.awd }, { centre: { ...own, partTime: undefined } }).core.elements.ids.some((id) => id.includes('hub-lock'))).toBe(false);
    // Rear driven with the front hubs, as on a classic off-roader, engaged standing.
    const jeep = partTime('rear', { hubs: true });
    const veh = iceStart(jeep, 0.7, [RL, RR]);
    expect(shaft(veh.solver, FRONT_SHAFT)).toBeGreaterThan(3 * shaft(veh.solver, REAR_SHAFT));
  });

  it('on the rig: starts as its record has it, and its limit grade on ice is that of the axle it drives', () => {
    const rig = new AwdRig({ build: (o) => ({ ...partTime('front'), ...(o.centre || o.frontDifferential ? awdDriveOf(partTime('front'), o) : {}) }) });
    expect(rig.mode).toBe('locked');
    rig.setMode('open');
    rig.setMode('torsen');
    expect(rig.ad.centre.partTime).toBeUndefined();
    const front = partTime('front');
    const rear = partTime('rear');
    // The front axle on ice alone climbs next to nothing; a driven rear one on dry road does not mind it.
    expect(iceLimitGrade(rear, 'open')).toBeGreaterThan(5 * iceLimitGrade(front, 'open')!);
    expect(iceLimitGrade(rear, 'locked')).toBeGreaterThan(iceLimitGrade(rear, 'open')!);
  });
});

describe('the rig and the figures on cars with these devices', () => {
  const rigOf = (ad: AwdDrive) => new AwdRig({ build: (o) => awdDriveOf(ad, o) });
  const crown = withCentre({ device: { kind: 'torsen' }, frontShare: 0.4, lock: false, lockToFront: 0.3, lockToRear: 0.25 });
  const gearless = withCentre({ device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(20) }, frontShare: 0, lock: false, overspeed: 0.01 });

  it('every centre the rig offers builds, and a comparison device brings nothing of the own one', () => {
    for (const ad of [crown, gearless, partTime('front')]) {
      const rig = rigOf(ad);
      for (const mode of rig.modes) {
        rig.setMode(mode);
        const { lockToFront, lockToRear, overspeed } = rig.ad.centre;
        // Its own gears with their own lock are no comparison: they keep the values of the record.
        expect([lockToFront, lockToRear, overspeed], mode).toEqual(mode === 'self-locking' ? [0.3, 0.25, undefined] : [undefined, undefined, undefined]);
      }
    }
    expect(rigOf(crown).modes).toContain('self-locking');
    for (const ad of [gearless, partTime('front'), base]) expect(rigOf(ad).modes).not.toContain('self-locking');
    // The Torsen of the comparison is the STI's own comparison Torsen, not one with the crown gears' limits.
    const [a, b] = [rigOf(crown), rigOf(base)];
    for (const rig of [a, b]) rig.setMode('torsen');
    expect(a.ad.core.diffs).toEqual(b.ad.core.diffs);
  });

  it('a centre without gears held open leaves the driven axle alone: a rear one on dry road does not mind the ice under the front', () => {
    const rig = rigOf(gearless);
    rig.setMode('open');
    rig.setGround(0, 'ice');
    rig.setGround(1, 'ice');
    rig.go(true);
    // Still gathering speed: once the car has caught up with the held engine nothing pulls at either end.
    rig.advance(Seconds(1));
    const r = rig.readings();
    expect(Math.abs(r.frontShaftNm)).toBeLessThan(0.05 * r.rearShaftNm);
    expect(r.v).toBeGreaterThan(2);
  });

  it("the driver of the standing start watches the driven wheels: with the front let go its tyres' size changes nothing", () => {
    const start = (front: string) => {
      const ad = partTime('rear', { engaged: false, hubRatio: null });
      const tyre = { ...base.car.tyre, size: front, sizeRear: base.car.tyre.size };
      return awdDynamicRun(twoAxleDrive({ car: { ...base.car, tyre }, driveline: { ...drivelineOfAwdCar(ad.awd) }, gearbox: base.gearbox, map: base.map }), {}).zeroTo100S!;
    };
    expect(start('225/35 R18') / start(base.car.tyre.size)).toBeCloseTo(1, 2);
  });

  it('the force at the tyres is taken on the radius of the axle the engine turns', () => {
    const size = base.car.tyre.size;
    const force = (primary: 'front' | 'rear') => {
      const ad = awdDriveOf({ ...base, car: { ...base.car, tyre: { ...base.car.tyre, size: '225/35 R18', sizeRear: size } }, awd: coupled(primary).awd });
      const radius = ad.radius[primary === 'front' ? FL : RL]!;
      // Both at the same engine speed, so the same torque.
      return { n: awdWheelForceN(ad, ad.gears[0]!, MetresPerS(10 * radius))!, radius, eta: ad[primary].efficiency };
    };
    const [f, r] = [force('front'), force('rear')];
    expect(f.radius).toBeLessThan(0.97 * r.radius);
    expect(f.n / f.eta / (r.n / r.eta)).toBeCloseTo(r.radius / f.radius, 6);
  });
});

describe('hub reductions', () => {
  it('the halfshaft and the case carry the torque of the wheel over the hub ratio, and turn that much faster', () => {
    const [hubs, none] = [partTime('front'), partTime('front', { hubRatio: null })];
    const run = (ad: AwdDrive) => bench(ad, { front: 30, rear: 30, caseNm: 400, seconds: 1.5, each: (s) => setPartTime(s, false) });
    const [a, b] = [run(hubs), run(none)];
    const wheels = (s: DrivetrainSolver) => shaft(s, 'front-halfshaft-left') + shaft(s, 'front-halfshaft-right');
    // The case's torque from the pinion's side: shaft torque times the final drive and its efficiency.
    const { efficiency } = hubs.front;
    const caseNm = shaft(a, FRONT_SHAFT) * 4.125 * efficiency;
    expect(caseNm / 2 / (wheels(a) / 2)).toBeCloseTo(1 / LUAZ_HUBS, 3);
    expect(wheels(a) / wheels(b)).toBeCloseTo(LUAZ_HUBS, 3);
    expect(speed(a, FRONT + SIDE_LEFT) / speed(b, FRONT + SIDE_LEFT)).toBeCloseTo(LUAZ_HUBS, 3);
  });

  it("the LuAZ's crawler gear comes to 38.4 overall: 7.2 × 4.125 × 1.294", () => {
    const ad = partTime('front');
    expect((overallRatio(ad, '1') / ad.gears[0]!.ratio) * 7.2).toBeCloseTo(38.4, 1);
    expect(awdWheelForceN(ad, ad.gears[0]!, MetresPerS(2 / LUAZ_HUBS))! / awdWheelForceN(partTime('front', { hubRatio: null }), ad.gears[0]!, MetresPerS(2))!).toBeCloseTo(LUAZ_HUBS, 2);
  });

  it('a self-locking differential ahead of the hubs keeps its bias at the wheels', () => {
    // Its law reads the case's torque, which the springs at the wheels carry LUAZ_HUBS times over.
    const S = 0.4;
    const d = drivelineOfAwdCar(base.awd);
    const rear = { ...d.rear!, device: { kind: 'plate', lockDrive: S, lockCoast: S } as const, hubRatio: LUAZ_HUBS };
    const link: InterAxleLink = { kind: 'dog', primary: 'rear', engaged: false, freewheelHubs: false };
    const ad = twoAxleDrive({ car: base.car, driveline: { ...d, link, rear, front: { ...d.front!, hubRatio: LUAZ_HUBS } }, gearbox: base.gearbox, map: base.map });
    const s = bench(ad, { front: 30, rear: 30, caseNm: 400, seconds: 1.5, each: (x) => void (x.anchorSpeed[RL] = x.anchorSpeed[RL]! * 1.3) });
    expect(shaft(s, 'rear-halfshaft-right') / shaft(s, 'rear-halfshaft-left')).toBeCloseTo((1 + S) / (1 - S), 2);
  });

  it('on one driven axle too: a smaller final drive with hubs making up for it is the same car', () => {
    const own = buildCarDrive('bmw-m3-e30');
    const d = drivelineOfDriveCar(own.drive);
    const rear = { ...d.rear!, hubRatio: 1.25, finalDrive: { ...d.rear!.finalDrive, ratio: d.rear!.finalDrive.ratio / 1.25 } };
    const portal = oneAxleDrive({ car: own.car, driveline: { ...d, rear }, gearbox: own.gearbox, map: own.map });
    expect(portal.axle.ratio).toBeCloseTo(own.axle.ratio, 12);
    const time = (r: { zeroTo100S: number | null }) => r.zeroTo100S!;
    expect(time(quasiStaticRun(portal)) / time(quasiStaticRun(own))).toBeCloseTo(1, 2);
    expect(time(dynamicRun(portal)) / time(dynamicRun(own))).toBeCloseTo(1, 2);
  }, 60_000);
});

describe('a torque-sensing centre with a value each way: the front share stops at s_f + k⁺ and s_f − k⁻', () => {
  const TORSEN = { kind: 'torsen' } as const;
  // Audi's centres (research §6.4): the front axle's share at both ends.
  it.each([
    ['crown gears of 2010, 70 % forward and 85 % back', 0.4, 0.3, 0.25, 0.7, 0.15],
    ['self-locking of 2005, 60 % forward and 80 % back', 0.4, 0.2, 0.2, 0.6, 0.2],
    ['Torsen T-1 of 1986, 75 % either way', 0.5, 0.25, 0.25, 0.75, 0.25],
  ])('%s', (_, frontShare, lockToFront, lockToRear, high, low) => {
    const ad = withCentre({ device: TORSEN, frontShare, lock: false, lockToFront, lockToRear });
    const share = (front: number, rear: number, caseNm: number) => {
      const s = bench(ad, { front, rear, caseNm, seconds: 1.5 });
      expect(shaft(s, FRONT_SHAFT) + shaft(s, REAR_SHAFT)).toBeCloseTo(caseNm, -1);
      return shaft(s, FRONT_SHAFT) / caseNm;
    };
    // On drive the slower axle is the one the lock helps; on coast the faster one brakes the engine more.
    expect(share(27, 33, 500)).toBeCloseTo(high, 2);
    expect(share(33, 27, 500)).toBeCloseTo(low, 2);
    expect(share(33, 27, -500)).toBeCloseTo(high, 2);
    expect(share(27, 33, -500)).toBeCloseTo(low, 2);
    // Wheels at one speed: the lock holds and nothing asks it for more than it has.
    const level = share(30, 30, 500);
    expect(level).toBeGreaterThan(low);
    expect(level).toBeLessThan(high);
  });

  it("the T-1's values are its bias ratio of 3 by the old law, and one element does", () => {
    const by = (centre: Partial<CentreDef>) => withCentre({ device: TORSEN, frontShare: 0.5, lock: false, ...centre }).core;
    expect(by({ lockToFront: 0.25, lockToRear: 0.25 })).toEqual(by({ device: { kind: 'torsen', tbr: 3 } }));
    expect(by({ lockToFront: 0.25, lockToRear: 0.25 }).elements.ids).toContain(CENTRE_LSD);
  });

  it('the pair of one-way elements goes on into the single one as its values come together', () => {
    const run = (lockToFront: number) => {
      const s = iceStart(withCentre({ device: TORSEN, frontShare: 0.4, lock: false, lockToFront, lockToRear: 0.25 }), 0.9).solver;
      return [shaft(s, FRONT_SHAFT), shaft(s, REAR_SHAFT)];
    };
    const [one, two] = [run(0.25), run(0.2501)];
    for (const i of [0, 1]) expect(Math.abs(two[i]! / one[i]! - 1)).toBeLessThan(0.03);
  });

  it('crown gears on the car, front axle on ice: the rear carries 85 % once the front spins', () => {
    const veh = iceStart(withCentre({ device: TORSEN, frontShare: 0.4, lock: false, lockToFront: 0.3, lockToRear: 0.25 }), 0.7);
    // Read before the rear tyres, on 85 % of it, start to hop: then the torque passes through zero with any lock.
    const [f, r] = [shaft(veh.solver, FRONT_SHAFT), shaft(veh.solver, REAR_SHAFT)];
    expect(Math.abs(r / (f + r) - 0.85)).toBeLessThan(0.01);
    expect(veh.solver.phiDot.every(Number.isFinite)).toBe(true);
  });

  it('takes both values or neither, on a device that senses torque, within the share there is', () => {
    const centre = (c: Partial<CentreDef>) => () => withCentre({ device: TORSEN, frontShare: 0.4, lock: false, ...c });
    expect(centre({ lockToFront: 0.3 })).toThrow(/both/);
    expect(centre({ device: { kind: 'open' }, lockToFront: 0.3, lockToRear: 0.25 })).toThrow(/torque-sensing/);
    expect(centre({ lockToFront: 0.3, lockToRear: 0.5 })).toThrow(/between 0 and 1/);
  });
});

describe('a viscous coupling with its hump', () => {
  // A light coupling with short times, so that the heating fits a test [no real car's figures].
  const hump: ViscousHumpDef = { maxNm: NewtonMetres(900), onK: KelvinDifference(60), offK: KelvinDifference(20), heatJPerK: JoulesPerKelvin(50), coolingS: Seconds(3) };
  const C = 2;
  const viscous = (frontShare: number, own: ViscousHumpDef | null = hump): AwdDrive =>
    withCentre({ device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(C), ...(own ? { hump: own } : {}) }, frontShare, lock: false });
  const controlled = (ad: AwdDrive, solver: DrivetrainSolver) => new ViscousHumpControl(solver, humpOf(ad.centre)!, { element: CENTRE_HUMP, front: CENTRE_FRONT, rear: CENTRE_REAR });

  it('no gears, rear driven (the 993 and 996 Carrera 4): the front gets c·Δω, and only from slip', () => {
    const ad = viscous(0, null);
    const s = bench(ad, { front: 28, rear: 30, caseNm: 600, seconds: 1.5 });
    const dw = 2 * base.awd.rear.finalDrive.ratio;
    expect(shaft(s, FRONT_SHAFT)).toBeCloseTo(C * dw, 1);
    const level = bench(ad, { front: 30, rear: 30, caseNm: 600, seconds: 1.5 });
    expect(Math.abs(shaft(level, FRONT_SHAFT))).toBeLessThan(0.5);
  });

  it('touches after slip has lasted long enough, by the thermal balance, holds near-lock torque, and lets go when it has cooled', () => {
    const ad = viscous(1);
    const slip = 6;
    const dw = slip * base.awd.rear.finalDrive.ratio;
    const steady = (C * dw * dw * hump.coolingS) / hump.heatJPerK;
    // ϑ = ϑ_∞·(1 − e^(−t/τ)) reaches onK here, counted from the end of the bench's run-up.
    const at = -hump.coolingS * Math.log(1 - hump.onK / steady);
    const s = new DrivetrainSolver(ad.core);
    const control = controlled(ad, s);
    let touched = -1;
    let before = 0;
    const each = (x: DrivetrainSolver) => {
      control.step(x, Seconds(H));
      if (!control.touching) before = shaft(x, REAR_SHAFT);
      else if (touched < 0) touched = x.time;
    };
    bench(ad, { front: 30, rear: 30, caseNm: 0, seconds: 0.3, solver: s, each });
    const from = s.time;
    bench(ad, { front: 30 + slip, rear: 30, caseNm: 0, seconds: at + 0.3, solver: s, each });
    expect(touched - from).toBeGreaterThan(0.95 * at);
    expect(touched - from).toBeLessThan(1.05 * at + 0.05);
    expect(before).toBeCloseTo(C * dw, 0);
    expect(shaft(s, REAR_SHAFT)).toBeGreaterThan(0.95 * hump.maxNm);
    // The wheels at one speed again: the plates hold the shafts together, make little heat, and let go once ϑ has fallen to offK.
    let released = -1;
    let caught: number | null = null;
    let held = 0;
    const between = (x: DrivetrainSolver) => x.memberAngle(memberIndex(x.core, CENTRE_FRONT)) - x.memberAngle(memberIndex(x.core, CENTRE_REAR));
    const start = s.time;
    let rise = 0;
    bench(ad, {
      front: 30, rear: 30, caseNm: 0, seconds: 3 * hump.coolingS, solver: s,
      each: (x) => {
        control.step(x, Seconds(H));
        if (released < 0 && !control.touching) released = x.time;
        // The wheels have come to one speed and the plates have caught the shafts: from here they turn as one.
        if (caught === null && x.time - start > 0.3) [caught, rise] = [between(x), control.riseK];
        if (control.touching) held = between(x);
      },
    });
    // The wound shafts give up their energy through the plates on the way: a twist of hump.maxNm on both axles' springs.
    const S = ad.core.springs;
    const k = (id: string) => S.stiffness[S.ids.indexOf(id)]!;
    const axle = (p: string) => 1 / k(`${p}propshaft`) + 3.9 ** 2 / (2 * k(`${p}halfshaft-left`));
    const twist = hump.maxNm * (axle(FRONT) + axle(REAR));
    expect(Math.abs(held - caught!)).toBeLessThan(1.1 * twist);
    // ϑ falls as e^(−t/τ) from there to offK, later at most by what those springs held as heat.
    const cooling = (from: number) => hump.coolingS * Math.log(from / hump.offK);
    expect(released - start - 0.3).toBeGreaterThan(0.99 * cooling(rise));
    expect(released - start - 0.3).toBeLessThan(1.02 * cooling(rise) + (hump.coolingS * (hump.maxNm * twist)) / 2 / (hump.heatJPerK * hump.offK));
    expect(control.capacity).toBe(0);
    expect(s.command[elementIndex(s.core, CENTRE_HUMP)]).toBe(0);
  });

  it('never touches on slip whose heat the cooling carries off', () => {
    const ad = viscous(1);
    // Two thirds of the slip that would hold it at onK for good.
    const dw = (2 / 3) * Math.sqrt((hump.onK * hump.heatJPerK) / (C * hump.coolingS));
    const s = new DrivetrainSolver(ad.core);
    const control = controlled(ad, s);
    bench(ad, { front: 30 + dw / base.awd.rear.finalDrive.ratio, rear: 30, caseNm: 0, seconds: 5 * hump.coolingS, solver: s, each: (x) => control.step(x, Seconds(H)) });
    expect(control.riseK).toBeCloseTo((4 / 9) * hump.onK, 0);
    expect(control.touching).toBe(false);
  });

  it('crosses between threads whole: a restored copy goes on bit for bit through the touch', () => {
    const ad = viscous(1);
    const [a, b] = [new DrivetrainSolver(ad.core), new DrivetrainSolver(ad.core)];
    const [ca, cb] = [controlled(ad, a), controlled(ad, b)];
    const run = (s: DrivetrainSolver, c: ViscousHumpControl, seconds: number) => bench(ad, { front: 40, rear: 30, caseNm: 0, seconds, solver: s, each: (x) => c.step(x, Seconds(H)) });
    run(a, ca, 2);
    expect(ca.touching).toBe(true);
    expect(setState(b, stateOf(a))).toBe(true);
    expect(setState(cb, stateOf(ca))).toBe(true);
    // The anchors are the caller's.
    b.anchorAngle.set(a.anchorAngle);
    run(a, ca, 0.5);
    run(b, cb, 0.5);
    expect(Array.from(b.phiDot)).toEqual(Array.from(a.phiDot));
    expect(cb.riseK).toBe(ca.riseK);
  });

  it('runs in the standing start of the site, and has no place in an axle', () => {
    const run = awdDynamicRun(viscous(0.41), { maxS: Seconds(2) });
    expect(run.speeds.at(-1)!).toBeGreaterThan(5);
    expect(() => buildAwdDrive(STI, { rearDifferential: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(20), hump } })).toThrow(/between the axles/);
  });
});

describe('the description reads the devices both ways', () => {
  const records = (): DrivelineRecords => ({ car: base.car, driveline: drivelineOfAwdCar(base.awd), gearbox: base.gearbox, map: base.map });

  it('a coupling, a dog and hubs come back as they went', () => {
    const coupling = { maxNm: NewtonMetres(500), lagS: Seconds(0.1), control: 'slip' } as const;
    const links: InterAxleLink[] = [
      { kind: 'coupling', primary: 'rear', coupling, overspeed: 0.01 },
      { kind: 'coupling', primary: 'front', coupling, overspeed: 0 },
      { kind: 'dog', primary: 'front', engaged: true, freewheelHubs: false },
      { kind: 'dog', primary: 'rear', engaged: false, freewheelHubs: true },
    ];
    for (const link of links) {
      const d = records().driveline;
      const unverified = link.kind === 'coupling' ? ['link.coupling.maxNm', 'link.overspeed', 'rear.hubRatio'] : ['link', 'rear.hubRatio'];
      const line: Driveline = { ...d, link, front: { ...d.front!, hubRatio: 1.2 }, rear: { ...d.rear!, hubRatio: 1.2 }, unverified };
      expect(drivelineOfAwdCar(awdCarOf(line)), link.kind).toEqual(line);
      const drive = drivelineDrive({ ...records(), driveline: line });
      if (!('awd' in drive)) throw new Error('two driven axles');
      // The AwdCar path builds the same car.
      expect(drive.core).toEqual(awdDriveOf({ ...base, awd: drive.awd }).core);
    }
    // What the record has not confirmed about the hubs' freewheels is said of the link, and comes back.
    const jeep: Driveline = { ...records().driveline, link: links[3]!, unverified: ['link.engaged', 'link.freewheelHubs', 'link'] };
    expect(awdCarOf(jeep).unverified).toEqual(['centre.partTime.engaged', 'front.freewheelHubs', 'centre.partTime']);
    expect(drivelineOfAwdCar(awdCarOf(jeep))).toEqual(jeep);
    const one = drivelineOfDriveCar(buildCarDrive('bmw-m3-e30').drive);
    const portal: Driveline = { ...one, rear: { ...one.rear!, hubRatio: 1.25 } };
    expect(drivelineOfDriveCar(driveCarOf(portal))).toEqual(portal);
  });

  it('refuses a record with more between the axles than its link can say', () => {
    const dog: CentreDef = { device: { kind: 'open' }, frontShare: 1, lock: true, partTime: { engaged: false } };
    const read = (centre: CentreDef) => () => drivelineOfAwdCar({ ...base.awd, centre });
    expect(read({ ...dog, clutchNm: NewtonMetres(300) })).toThrow(/only its dog/);
    expect(read({ ...dog, device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(20) } })).toThrow(/only its dog/);
    expect(read({ ...coupled('rear').awd.centre, lockToFront: 0.2, lockToRear: 0.2 })).toThrow(/coupling/);
    expect(() => withCentre({ ...dog, clutchNm: NewtonMetres(300) })).toThrow(/only its dog/);
  });

  it('refuses hubs that let go of an axle always driven', () => {
    const front = { ...base.awd.front, freewheelHubs: true };
    expect(() => drivelineOfAwdCar({ ...base.awd, front })).toThrow(/freewheeling/);
    const dog: CentreDef = { device: { kind: 'open' }, frontShare: 1, lock: true, partTime: { engaged: false } };
    expect(() => awdDriveOf({ ...base, awd: { ...base.awd, centre: dog, front } })).toThrow(/always driven/);
  });
});
