// A driveline as a load on the crank (stage V2a; drivetrains plan, «Тести» 6 and 12): the car with both axles driven on
// the real engine, the control of what sits between its axles (control/driveline.ts), and its whole state in the
// snapshot that crosses threads.
import { describe, expect, it } from 'vitest';
import { applyRung } from '../src/audio/load-ladder.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { k2Build } from '../src/data/k2-car.ts';
import { CENTRE_CLUTCH, CENTRE_FRONT, CENTRE_HUMP, CENTRE_LOCK, CENTRE_REAR, COUPLING, RANGE_HIGH, RANGE_LOW, REAR_SHAFT } from '../src/drivetrain/awd.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { BRAKE_ON, CouplingControl, taperShare, type CouplingDef } from '../src/drivetrain/control/coupling.ts';
import { DOG_IN_SLIP, RANGE_STAND } from '../src/drivetrain/control/driveline.ts';
import { CRANK, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, oneAxleDrive, twoAxleDrive, type InterAxleLink, type TwoAxleDrive } from '../src/drivetrain/driveline.ts';
import { stableStep } from '../src/drivetrain/modes.ts';
import { LOCKED, SLIP } from '../src/drivetrain/solver.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { VehicleLoad, type VehicleCommand, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { awdDrive, DCCD_NM, LC100, onWholeChassis, STI, YARIS } from './awd-load.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { CrankNm, CrankRadPerS, Hertz, JoulesPerKelvin, KelvinDifference, Metres, MetresPerS, NewtonMetres, NewtonMetreSecondsPerRad, Radians, Seconds } from '../src/shared/units.ts';

const H = 1 / 3000;
const ICE = 0.1;
/** The Focus RS on its whole chassis, and an axle with Audi's stages (the numbers of its sport differential). */
const FOCUS = k2Build({ car: 'ford-focus-rs-mk3', lane: 'own' });
const SPORT = { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) } as const;
const FOCUS_SPORT = k2Build({ car: 'ford-focus-rs-mk3', lane: 'own', devices: { centre: { device: { kind: 'open' }, frontShare: 0.45 }, rear: SPORT } });
/** The load driven round a circle of 25 m, turning left. */
const onCircle = (load: VehicleLoadSpec): VehicleLoadSpec => {
  if (load.chassis?.kind !== 'road') throw new Error('the whole chassis is expected');
  return { ...load, chassis: { kind: 'road', core: { ...load.chassis.core, circle: { radiusM: Metres(25) } } } };
};

interface Rig {
  d: TwoAxleDrive;
  sim: EngineSim;
  load: VehicleLoad;
}

/** The car's own engine with the car on its crank, the engine idling. */
function rig(d: TwoAxleDrive, spec: VehicleLoadSpec = vehicleLoadSpec(d)): Rig {
  const sim = new EngineSim(synthConfig(buildEngine(engineById(d.car.engine)!)).sim);
  const load = createLoad(structuredClone(spec)) as VehicleLoad;
  sim.attach(new LoadedCrank(d.map, load));
  sim.startImmediately();
  return { d, sim, load };
}

const command = (r: Rig, cmd: VehicleCommand extends infer C ? (C extends { kind: 'vehicle' } ? Omit<C, 'kind'> : never) : never): void =>
  r.load.command({ kind: 'vehicle', ...cmd } as VehicleCommand);

function run(r: Rig, seconds: number, each?: () => void): void {
  for (let i = 0, n = Math.round(seconds / H); i < n; i++) {
    r.sim.step(Seconds(H));
    each?.();
  }
}

/** Pulls away in first with the pedal held. */
function pullAway(r: Rig, pedal: number, seconds: number, each?: () => void): void {
  command(r, { action: 'gear', gear: '1' });
  run(r, 0.5);
  r.sim.pedal = pedal;
  run(r, seconds, each);
}

/** The STI's gears with a viscous coupling across them that a second of slip brings to its hump. */
const viscousSti = (): TwoAxleDrive =>
  awdDrive(STI, { centre: { lock: false, device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(5), hump: { maxNm: NewtonMetres(900), onK: KelvinDifference(20), offK: KelvinDifference(5), heatJPerK: JoulesPerKelvin(50), coolingS: Seconds(3) } } } });

const outputs = (r: Rig): [number, number] => {
  const s = r.load.vehicle.solver;
  return [s.memberSpeed(memberIndex(s.core, CENTRE_FRONT)), s.memberSpeed(memberIndex(s.core, CENTRE_REAR))];
};
const elementState = (r: Rig, id: string): number => r.load.vehicle.solver.state[elementIndex(r.load.vehicle.solver.core, id)]!;

describe('the load of a driveline', () => {
  it('a car with one driven axle gets the load it always had, without a driveline control', () => {
    const { car, drive, gearbox, map } = buildCarDrive('bmw-m3-e30');
    const spec = vehicleLoadSpec(oneAxleDrive({ car, driveline: drivelineOfDriveCar(drive), gearbox, map }));
    expect(spec).toEqual(vehicleLoadSpec(buildCarDrive('bmw-m3-e30')));
    expect(spec).not.toHaveProperty('driveline');
    const load = new VehicleLoad(spec);
    expect(load.driveline).toBeNull();
    // Commands for parts it has not change nothing.
    const before = load.snapshot().values;
    for (const cmd of [{ action: 'range', range: 'low' }, { action: 'centreLock', locked: true }, { action: 'centreClutch', level: 1 }, { action: 'axleDog', engaged: true }] as const) {
      load.command({ kind: 'vehicle', ...cmd });
    }
    expect(load.snapshot().values).toEqual(before);
    expect(load.frame().driveline).toBeUndefined();
  });

  it.each([STI, YARIS, LC100] as const)('%s: the crank outside, the gears of its box, the rear shaft as the propshaft, the same from its Driveline and its AwdCar', (carId) => {
    const d = awdDrive(carId);
    const spec = vehicleLoadSpec(d);
    expect(spec).toEqual(vehicleLoadSpec(buildAwdDrive(carId)));
    expect(spec.drivetrain.members).not.toContain(CRANK);
    expect(spec.drivetrain.springs.ids[spec.propshaft]).toBe(REAR_SHAFT);
    expect(spec.control.gears.map((g) => g.name).filter((n) => n !== 'R')).toEqual(d.gears.map((g) => g.name));
    // The lever's ratios keep the way the members turn: reverse turns the output the other way than first.
    const ratio = (name: string) => spec.control.gears.find((g) => g.name === name)!.ratio;
    expect(Math.abs(ratio('1'))).toBeCloseTo(d.gears[0]!.ratio, 12);
    expect(Math.sign(ratio('R'))).toBe(-Math.sign(ratio('1')));
  });

  it('knows what each car has between its axles', () => {
    const of = (carId: BodyCarId) => vehicleLoadSpec(awdDrive(carId)).driveline!;
    expect(of(STI)).toMatchObject({ coupling: null, range: null, clutch: -1, dog: -1, dogEngaged: false });
    expect(of(STI).lock).toBeGreaterThanOrEqual(0);
    expect(of(YARIS)).toMatchObject({ coupling: { def: { maxNm: 1300, lagS: 0.1, control: 'predictive' } }, range: null, lock: -1 });
    expect(of(LC100).range).not.toBeNull();
    expect(of(LC100).lock).toBeGreaterThanOrEqual(0);
  });

  it('the STI pulls away and shifts up on its engine, 41 : 59 on its centre while the tyres grip', () => {
    const r = rig(awdDrive(STI));
    pullAway(r, 0.4, 3);
    const shares: number[] = [];
    run(r, 0.5, () => {
      const f = r.load.frame().driveline!;
      shares.push(f.frontNm / (f.frontNm + f.rearNm));
    });
    expect(r.load.control.gearIn(r.load.vehicle.solver)).toBe('1');
    // The centre's inertias take a trace of the torque while the car gathers speed.
    expect(shares.reduce((s, x) => s + x, 0) / shares.length).toBeCloseTo(0.41, 2);
    // The rear shaft's torque is what reacts on the body.
    expect(r.load.vehicle.bus.propNm).toBe(r.load.frame().driveline!.rearNm);
    for (const gear of ['2', '3']) {
      r.sim.pedal = 0;
      command(r, { action: 'gear', gear });
      run(r, 0.7);
      r.sim.pedal = 0.5;
      run(r, 2);
      expect(r.load.control.gearIn(r.load.vehicle.solver)).toBe(gear);
    }
    expect(r.sim.state).toBe('running');
    // Third at the engine's speed, through the published 3.90.
    const third = r.d.gears[2]!.ratio * 3.9;
    const v = ((r.sim.rpm * Math.PI) / 30 / third) * r.d.radius[2]!;
    expect(r.load.chassis.v).toBeGreaterThan(12);
    expect(Math.abs(r.load.chassis.v / v - 1)).toBeLessThan(0.03);
  });

  it('reverse drives the STI backwards', () => {
    const r = rig(awdDrive(STI));
    command(r, { action: 'gear', gear: 'R' });
    run(r, 0.5);
    r.sim.pedal = 0.3;
    run(r, 2);
    expect(r.load.chassis.v).toBeLessThan(-1);
    expect(r.sim.state).toBe('running');
  });
});

describe('the control between the axles', () => {
  it("the centre lock on the move: with the front on ice both axles turn as one, and unlocked the front spins ahead", () => {
    const r = rig(awdDrive(STI));
    command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, ICE, 1, 1] });
    pullAway(r, 0.5, 2);
    const [f0, r0] = outputs(r);
    expect(f0).toBeGreaterThan(1.5 * r0);
    command(r, { action: 'centreLock', locked: true });
    run(r, 0.3);
    const [f1, r1] = outputs(r);
    expect(Math.abs(f1 - r1)).toBeLessThan(1e-6);
    expect(r.load.frame().driveline).toMatchObject({ lock: true, lockHeld: true });
    command(r, { action: 'centreLock', locked: false });
    run(r, 0.05);
    expect(elementState(r, CENTRE_LOCK)).not.toBe(LOCKED);
    expect(r.load.frame().driveline!.lockHeld).toBe(false);
  });

  it("the DCCD's level is the torque its slipping clutch moves from the spinning front axle to the rear", () => {
    const r = rig(awdDrive(STI, { centre: { clutchNm: NewtonMetres(DCCD_NM) } }));
    command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, ICE, 1, 1] });
    pullAway(r, 0.6, 1.5);
    for (const level of [0.2, 0.4]) {
      command(r, { action: 'centreClutch', level });
      run(r, 0.3);
      const s = r.load.vehicle.solver;
      expect(elementState(r, CENTRE_CLUTCH)).toBe(SLIP);
      expect(Math.abs(s.torque[elementIndex(s.core, CENTRE_CLUTCH)]!)).toBeCloseTo(level * DCCD_NM, 6);
    }
    command(r, { action: 'centreClutch', level: 7 });
    expect(r.load.driveline!.clutchLevel).toBe(1);
  });

  it('the range changes with the car standing, one dog out before the other goes in, and the car then pulls in low', () => {
    const r = rig(awdDrive(LC100));
    const both = () => expect(elementState(r, RANGE_HIGH) === LOCKED && elementState(r, RANGE_LOW) === LOCKED).toBe(false);
    pullAway(r, 0.3, 2, both);
    expect(r.load.chassis.v).toBeGreaterThan(RANGE_STAND);
    // Asked for on the move, it waits.
    command(r, { action: 'range', range: 'low' });
    run(r, 0.5, both);
    expect(r.load.frame().driveline).toMatchObject({ range: 'low', rangeIn: 'high' });
    r.sim.pedal = 0;
    command(r, { action: 'gear', gear: 'N' });
    command(r, { action: 'brake', value: 0.5 });
    run(r, 4, both);
    expect(r.load.frame().driveline).toMatchObject({ range: 'low', rangeIn: 'low' });
    expect(elementState(r, RANGE_LOW)).toBe(LOCKED);
    command(r, { action: 'brake', value: 0 });
    pullAway(r, 0.3, 4, both);
    // First through the published low range and final drive.
    const { transfer, rear } = r.d.awd;
    const v = ((r.sim.rpm * Math.PI) / 30 / (r.d.gears[0]!.ratio * transfer!.low * rear.finalDrive.ratio)) * r.d.radius[2]!;
    expect(r.load.chassis.v).toBeGreaterThan(1);
    expect(Math.abs(r.load.chassis.v / v - 1)).toBeLessThan(0.03);
  });

  it('a range the case cannot take yet leaves the old one in: the car keeps its drive', () => {
    // Creeping in low first below RANGE_STAND, the high gear already turns 2.488 times the case: with the low dog taken
    // out there, the transfer case would stay in neutral with the engine racing, or, with the gearbox in neutral, with
    // its gears turning on for ever.
    const creeping = rig(awdDrive(LC100));
    command(creeping, { action: 'range', range: 'low' });
    run(creeping, 0.1);
    expect(creeping.load.frame().driveline!.rangeIn).toBe('low');
    command(creeping, { action: 'gear', gear: '1' });
    run(creeping, 0.5);
    creeping.sim.pedal = 0.15;
    for (let i = 0; i < 9000 && creeping.load.chassis.v < 0.84 * RANGE_STAND; i++) creeping.sim.step(Seconds(H));
    expect(creeping.load.chassis.v).toBeGreaterThan(0.8 * RANGE_STAND);
    expect(creeping.load.chassis.v).toBeLessThan(RANGE_STAND);
    // Asked for high with the wheels spinning on ice where the car stands: the same.
    const spinning = rig(awdDrive(LC100));
    command(spinning, { action: 'road', gradeRad: Radians(0), surfaceMu: [0.02, 0.02, 0.02, 0.02] });
    command(spinning, { action: 'gear', gear: '1' });
    run(spinning, 0.5);
    spinning.sim.pedal = 0.4;
    for (let i = 0; i < 9000 && outputs(spinning)[1] < 30; i++) spinning.sim.step(Seconds(H));
    expect(outputs(spinning)[1]).toBeGreaterThanOrEqual(30);
    expect(spinning.load.chassis.v).toBeLessThan(RANGE_STAND);
    for (const [r, from, to] of [[creeping, 'low', 'high'], [spinning, 'high', 'low']] as const) {
      command(r, { action: 'range', range: to });
      run(r, 1, () => expect(r.load.driveline!.rangeIn).toBe(from));
      // Stopped, it changes.
      r.sim.pedal = 0;
      command(r, { action: 'gear', gear: 'N' });
      command(r, { action: 'brake', value: 0.3 });
      let neutral = 0;
      run(r, 12, () => { if (r.load.driveline!.rangeIn === 'none') neutral++; });
      expect(neutral).toBe(1);
      expect(r.load.frame().driveline!.rangeIn).toBe(to);
    }
  });

  it('the part-time dog goes in once the axles turn alike, and then they do', () => {
    // The GR Yaris with a dog in the coupling's place: the front driven, the rear tied to it by the dog alone.
    const partTime = (engaged: boolean) => awdDrive(YARIS, { centre: { device: { kind: 'open' }, lock: true, partTime: { engaged }, overspeed: 0 } });
    const d = partTime(false);
    const spec = vehicleLoadSpec(d);
    expect(spec.driveline).toMatchObject({ coupling: null, lock: -1, hubs: [], dogEngaged: false });
    expect(spec.driveline!.dog).toBe(elementIndex(spec.drivetrain, CENTRE_LOCK));
    const r = rig(d, spec);
    command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, ICE, 1, 1] });
    pullAway(r, 0.4, 1.5);
    const [f0, r0] = outputs(r);
    expect(f0 - r0).toBeGreaterThan(DOG_IN_SLIP);
    command(r, { action: 'axleDog', engaged: true });
    run(r, 0.1);
    // The front spins on the ice: the dog waits.
    expect(r.load.frame().driveline).toMatchObject({ dog: true, dogHeld: false });
    r.sim.pedal = 0;
    command(r, { action: 'gear', gear: 'N' });
    run(r, 4);
    expect(r.load.frame().driveline!.dogHeld).toBe(true);
    const [f1, r1] = outputs(r);
    expect(Math.abs(f1 - r1)).toBeLessThan(1e-6);
    command(r, { action: 'axleDog', engaged: false });
    run(r, H);
    expect(r.load.frame().driveline!.dogHeld).toBe(false);
    // A record that starts engaged starts with it in.
    expect(new VehicleLoad(vehicleLoadSpec(partTime(true))).driveline!.dogIn).toBe(true);
  });

  it('freewheeling hubs go in and out with the part-time dog, and only with the car next to standing', () => {
    const { car, awd, gearbox, map } = buildAwdDrive(YARIS);
    const link: InterAxleLink = { kind: 'dog', primary: 'front', engaged: false, freewheelHubs: true };
    const r = rig(twoAxleDrive({ car, driveline: { ...drivelineOfAwdCar({ ...awd, centre: { ...awd.centre, device: { kind: 'open' } } }), link }, gearbox, map }));
    const { hubs, dog } = r.load.driveline!.spec;
    expect(hubs).toHaveLength(2);
    const held = () => [dog, ...hubs].map((e) => r.load.vehicle.solver.state[e] === LOCKED);
    pullAway(r, 0.3, 2);
    // Let go, the rear axle's shafts lag the wheels that roll with the car: all three dogs wait together.
    command(r, { action: 'axleDog', engaged: true });
    run(r, 0.3);
    expect(held()).toEqual([false, false, false]);
    r.sim.pedal = 0;
    command(r, { action: 'gear', gear: 'N' });
    command(r, { action: 'brake', value: 0.5 });
    run(r, 4);
    expect(held()).toEqual([true, true, true]);
    command(r, { action: 'axleDog', engaged: false });
    run(r, H);
    expect(held()).toEqual([false, false, false]);
  });

  it('the hump of a viscous coupling heats in the car: with the front on ice its plates touch and hold', () => {
    const r = rig(viscousSti());
    command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, ICE, 1, 1] });
    pullAway(r, 0.6, 0.2);
    expect(r.load.driveline!.hump!.touching).toBe(false);
    let held = 0;
    run(r, 3, () => {
      const s = r.load.vehicle.solver;
      held = Math.max(held, Math.abs(s.torque[elementIndex(s.core, CENTRE_HUMP)]!));
    });
    expect(held).toBeGreaterThan(100);
  });

  it('a clutch for each wheel comes with its control, on both axles driven and on one, and a split set by hand reaches a twin clutch only', () => {
    const r = rig(FOCUS.drive as TwoAxleDrive, FOCUS.car.load);
    command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 1, 1] });
    pullAway(r, 0.4, 2);
    const f = r.load.frame().driveline!;
    // Going straight the two clutches hold alike, on the mean of half a second: the half-shafts swing about it, each its own
    // way. The front axle's wheels have none.
    const held = [0, 0];
    run(r, 0.5, () => {
      const { sideNm } = r.load.frame().driveline!;
      held[0]! += sideNm![2]!;
      held[1]! += sideNm![3]!;
    });
    expect(f.sideNm![2]).toBeGreaterThan(50);
    expect(held[1]! / held[0]!).toBeCloseTo(1, 1);
    expect([f.sideNm![0], f.sideNm![1]]).toEqual([0, 0]);
    // The rear shaft's torque is what the clutches let through.
    expect(f.rearNm).toBeGreaterThan(50);

    const { car, drive, gearbox, map } = buildCarDrive('bmw-m3-e30');
    const own = drivelineOfDriveCar(drive);
    const one = vehicleLoadSpec(oneAxleDrive({ car, driveline: { ...own, rear: { ...own.rear!, device: SPORT } }, gearbox, map }));
    expect(one.driveline!.vectoring).toHaveLength(1);
    const load = new VehicleLoad(one);
    load.command({ kind: 'vehicle', action: 'sideSplit', split: { share: 0.55, outer: 0.9, hold: true } });
    expect(load.driveline!.vectoring[0]!.unit.kind).toBe('superposition');
  });
});

describe('the coupling in the car', () => {
  /** The GR Yaris with these rules added to its coupling, through the driveline's record. */
  const yaris = (rules: Partial<CouplingDef>): TwoAxleDrive => {
    const { car, awd, gearbox, map } = buildAwdDrive(YARIS);
    const device = { ...(awd.centre.device as { kind: 'coupling' } & CouplingDef), ...rules };
    return twoAxleDrive({ car, driveline: drivelineOfAwdCar({ ...awd, centre: { ...awd.centre, device } }), gearbox, map });
  };

  it('clamps from the pedal, and the rear axle pulls', () => {
    const r = rig(awdDrive(YARIS));
    pullAway(r, 0.6, 2);
    const f = r.load.frame().driveline!;
    expect(f.couplingNm / 1300).toBeCloseTo(0.6, 1);
    expect(f.rearNm).toBeGreaterThan(50);
  });

  it('open on braking (VW SSP 206): the brake pedal takes the capacity to nothing, whatever the throttle; without the rule it stays', () => {
    for (const openOnBrake of [true, false]) {
      const r = rig(yaris({ openOnBrake }));
      pullAway(r, 0.6, 2);
      expect(r.load.driveline!.coupling!.capacity).toBeGreaterThan(500);
      command(r, { action: 'brake', value: 0.3 });
      // Below a thousandth after seven lags of 0.1 s, and then nothing at all.
      run(r, 0.8);
      const s = r.load.vehicle.solver;
      if (openOnBrake) {
        expect(r.load.driveline!.coupling!.capacity).toBe(0);
        expect(s.torque[elementIndex(s.core, COUPLING)]).toBe(0);
        // The pedal up, it clamps again.
        command(r, { action: 'brake', value: 0 });
        run(r, 0.8);
        expect(r.load.driveline!.coupling!.capacity).toBeGreaterThan(500);
      } else expect(r.load.driveline!.coupling!.capacity).toBeGreaterThan(500);
    }
  });

  it('a brush of the pedal below the brake light switch leaves it closed', () => {
    const def: CouplingDef = { maxNm: NewtonMetres(800), lagS: Seconds(0.1), control: 'predictive', openOnBrake: true };
    const s = new VehicleLoad(vehicleLoadSpec(awdDrive(YARIS))).vehicle.solver;
    const c = new CouplingControl(s, def, { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR });
    for (let i = 0; i < 3000; i++) c.step(s, Seconds(H), 1, BRAKE_ON / 2);
    expect(c.capacity).toBeCloseTo(800, 0);
  });

  it('the taper lets the clamp fade with road speed, and an absent one changes nothing', () => {
    const taper = { fromMs: MetresPerS(10), toMs: MetresPerS(30), share: 0.4 };
    for (const [v, share] of [[0, 1], [10, 1], [20, 0.7], [-20, 0.7], [30, 0.4], [60, 0.4]] as const) expect(taperShare(taper, MetresPerS(v)), `${v} m/s`).toBeCloseTo(share, 12);
    const s = new VehicleLoad(vehicleLoadSpec(awdDrive(YARIS))).vehicle.solver;
    const ids = { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR };
    const def: CouplingDef = { maxNm: NewtonMetres(800), lagS: Seconds(0.1), control: 'predictive' };
    const settled = (d: CouplingDef, v: number): number => {
      const c = new CouplingControl(s, d, ids);
      for (let i = 0; i < 6000; i++) c.step(s, Seconds(H), 1, 0, v);
      return c.capacity;
    };
    expect(settled({ ...def, taper }, 20)).toBeCloseTo(0.7 * 800, 3);
    expect(settled(def, 20)).toBe(settled(def, 0));
    for (const bad of [{ fromMs: MetresPerS(30), toMs: MetresPerS(10), share: 0.4 }, { fromMs: MetresPerS(0), toMs: MetresPerS(10), share: 2 }]) expect(() => new CouplingControl(s, { ...def, taper: bad }, ids)).toThrow(/taper/);
  });
});

describe('snapshot and restore across threads', () => {
  const sti = awdDrive(STI, { centre: { clutchNm: NewtonMetres(DCCD_NM) } });
  const cases: Array<[string, TwoAxleDrive, VehicleLoadSpec, () => Rig, VehicleCommand[]]> = [
    [
      'the STI on the whole chassis, its DCCD slipping, the lock closed on the way', sti, onWholeChassis(sti),
      () => {
        const r = rig(sti, onWholeChassis(sti));
        command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, 0.2, 1, 0.9] });
        command(r, { action: 'centreClutch', level: 0.2 });
        pullAway(r, 0.5, 2);
        expect(elementState(r, CENTRE_CLUTCH)).toBe(SLIP);
        return r;
      },
      [{ kind: 'vehicle', action: 'centreLock', locked: true }],
    ],
    [
      'the GR Yaris, its coupling filling', awdDrive(YARIS), vehicleLoadSpec(awdDrive(YARIS)),
      () => {
        const r = rig(awdDrive(YARIS));
        command(r, { action: 'road', gradeRad: Radians(0.05), surfaceMu: [0.3, 0.3, 1, 1] });
        pullAway(r, 0.5, 0.2);
        const { capacity } = r.load.driveline!.coupling!;
        expect(capacity).toBeGreaterThan(100);
        expect(capacity).toBeLessThan(640);
        return r;
      },
      [{ kind: 'vehicle', action: 'brake', value: 0.3 }],
    ],
    [
      'the Land Cruiser with the low range asked for on the move', awdDrive(LC100), vehicleLoadSpec(awdDrive(LC100)),
      () => {
        const r = rig(awdDrive(LC100));
        pullAway(r, 0.2, 1.5);
        command(r, { action: 'range', range: 'low' });
        command(r, { action: 'gear', gear: 'N' });
        command(r, { action: 'brake', value: 1 });
        run(r, 0.02);
        expect(r.load.frame().driveline).toMatchObject({ range: 'low', rangeIn: 'high' });
        return r;
      },
      [{ kind: 'vehicle', action: 'centreLock', locked: true }],
    ],
    [
      'the Focus RS in a bend, the split of its rear clutches set by hand', FOCUS.drive as TwoAxleDrive, onCircle(FOCUS.car.load),
      () => {
        const r = rig(FOCUS.drive as TwoAxleDrive, onCircle(FOCUS.car.load));
        command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 1, 1] });
        command(r, { action: 'sideSplit', split: { share: 0.55, outer: 0.9, hold: true } });
        pullAway(r, 0.4, 2);
        const [, , left, right] = r.load.frame().driveline!.sideNm!;
        expect(right! / left!).toBeCloseTo(9, 0);
        return r;
      },
      [{ kind: 'vehicle', action: 'sideSplit', split: null }],
    ],
    [
      'the Focus RS with stages of a superposition on its rear axle', FOCUS_SPORT.drive as TwoAxleDrive, onCircle(FOCUS_SPORT.car.load),
      () => {
        const r = rig(FOCUS_SPORT.drive as TwoAxleDrive, onCircle(FOCUS_SPORT.car.load));
        command(r, { action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 1, 1] });
        pullAway(r, 0.4, 2);
        expect(r.load.frame().driveline!.sideNm![3]).toBeGreaterThan(20);
        return r;
      },
      [{ kind: 'vehicle', action: 'brake', value: 0.3 }],
    ],
  ];

  it("the hump's heat and touch travel with the rest", () => {
    const a = rig(viscousSti());
    command(a, { action: 'road', gradeRad: Radians(0), surfaceMu: [ICE, ICE, 1, 1] });
    pullAway(a, 0.6, 0.2);
    for (let i = 0; i < 9000 && !a.load.driveline!.hump!.touching; i++) a.sim.step(Seconds(H));
    expect(a.load.driveline!.hump!.touching).toBe(true);
    const copy = createLoad(structuredClone(a.load.spec)) as VehicleLoad;
    copy.restore(structuredClone(a.load.snapshot()));
    const input: CrankInput = { omega: a.load.crankSpeed, pedal: 0.6, engineNm: CrankNm(200), engineInertia: a.d.map.inertia, state: 'running' };
    for (let i = 0; i < 1500; i++) expect(copy.step(input, Seconds(H)).torqueNm).toBe(a.load.step(input, Seconds(H)).torqueNm);
    expect(copy.snapshot().values).toEqual(a.load.snapshot().values);
  });

  it.each(cases)('%s: a copy goes on bit for bit, and so does one that drove elsewhere before', (_name, d, spec, mid, later) => {
    const { load } = mid();
    const fresh = createLoad(structuredClone(spec)) as VehicleLoad;
    const elsewhere = rig(d, spec);
    elsewhere.load.command({ kind: 'vehicle', action: 'centreLock', locked: true });
    elsewhere.load.command({ kind: 'vehicle', action: 'centreClutch', level: 0.8 });
    pullAway(elsewhere, 0.7, 1);
    const copies = [fresh, elsewhere.load];
    for (const copy of copies) copy.restore(structuredClone(load.snapshot()));
    for (const copy of copies) expect(copy.snapshot().values).toEqual(load.snapshot().values);
    const input: CrankInput = { omega: CrankRadPerS(0), pedal: 0.6, engineNm: CrankNm(200), engineInertia: d.map.inertia, state: 'running' };
    for (let i = 0; i < 6000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      if (i === 1000) for (const l of [load, ...copies]) for (const cmd of later) l.command(cmd);
      const t = load.step(input, Seconds(H)).torqueNm;
      for (const copy of copies) if (copy.step(input, Seconds(H)).torqueNm !== t) throw new Error(`step ${i}: the copy's torque differs`);
    }
    for (const copy of copies) {
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
      expect(copy.frame()).toEqual(load.frame());
    }
    // The Land Cruiser's change of range fell inside the run.
    expect(load.driveline!.rangeIn).toBe(load.driveline!.range);
  });

  it('every field of the control travels, the ones that wait for their moment included', () => {
    const spec = vehicleLoadSpec(awdDrive(LC100));
    // A car with every part at once, for the snapshot alone.
    const all: VehicleLoadSpec = { ...spec, driveline: { ...spec.driveline!, clutch: spec.driveline!.lock, dog: spec.driveline!.lock } };
    const [a, b] = [new VehicleLoad(all), new VehicleLoad(all)];
    const c = a.driveline!;
    Object.assign(c, { range: 'low', rangeIn: 'none', lock: true, clutchLevel: 0.35, dog: true, dogIn: true });
    b.restore(structuredClone(a.snapshot()));
    const { range, rangeIn, lock, clutchLevel, dog, dogIn } = b.driveline!;
    expect({ range, rangeIn, lock, clutchLevel, dog, dogIn }).toEqual({ range: 'low', rangeIn: 'none', lock: true, clutchLevel: 0.35, dog: true, dogIn: true });
  });

  it('mute mid-pull: the other thread\'s copy goes on from the same speed with the same engine', () => {
    const spec = onWholeChassis(sti);
    const a = rig(sti, spec);
    command(a, { action: 'centreClutch', level: 0.5 });
    pullAway(a, 0.5, 2);
    const b = rig(sti, spec);
    b.sim.restore(structuredClone(a.sim.snapshot()));
    b.sim.pedal = a.sim.pedal;
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
    run(a, 1);
    run(b, 1);
    expect(a.load.chassis.v).toBeGreaterThan(5);
    // The throttle and the boost travel with the car (EngineSim.snapshot), so nothing is left to catch up.
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
    expect(b.sim.rpm).toBe(a.sim.rpm);
  });
});

describe('the step the audio thread may take', () => {
  it("the STI's core is not stable enough at 32 samples: the ladder keeps it on 16", () => {
    // The short front drive pinion shaft inside the gearbox is the stiffest mode: h = 1/ω_max is 0.40 ms, between the
    // 0.33 ms of 16 samples and the 0.67 ms of 32 at 48 kHz (0.36 and 0.73 ms at 44.1 kHz).
    const spec = vehicleLoadSpec(awdDrive(STI));
    expect(spec.maxStepS).toBe(stableStep(spec.drivetrain));
    for (const fs of [48000, 44100]) {
      expect(spec.maxStepS).toBeGreaterThan(16 / fs);
      expect(spec.maxStepS).toBeLessThan(32 / fs);
      const synth = { stepSamples: 16, lightGears: false };
      applyRung(synth, 1, new VehicleLoad(spec).maxStepS(), Hertz(fs));
      expect(synth.stepSamples).toBe(16);
    }
  });
});
