// Drivetrain dynamics (gearbox plan, tests/drivetrain-dynamics: 1, 2 and 5 at stage K2a, 3, 4, 6, 9, 14 and 17 at
// stage K2b, 13 and 16 with the real engine at stage K2c; the elements). The step is 1/3000 s, as in tests/sim.test.ts,
// unless a test says otherwise. Tests that only hold our defaults against published bands say "calibration" in their
// name, so they are not taken for physics.
import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import {
  BRAKE, CLUTCH, CRANK, DAMPER, type CoreDraft, type DrivetrainCore, buildCore, drivetrainCore, elementIndex, gearboxDraft, launchDraft, memberIndex,
  mergeDrafts,
} from '../src/drivetrain/core.ts';
import { DISC_DAMPER, DMF_DAMPER, ESTIMATED_SYNCHRO, STIFF_DISC_HZ, dryClutch, pedalClamp, plateHeatCapacity, stiffDisc } from '../src/drivetrain/elements.ts';
import { naturalModes, stableStep } from '../src/drivetrain/modes.ts';
import { DrivetrainSolver, LOCKED, OPEN, SLIP } from '../src/drivetrain/solver.ts';
import type { DamperDef, DifferentialDef, FrictionDef } from '../src/drivetrain/spec.ts';
import { coneTorque, syncTime } from '../src/drivetrain/synchro-math.ts';
import { buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { cardanRatio, singleJoint, twoJoints } from '../src/drivetrain/cardan.ts';
import { DiffRig, HILL_HOLD_S, deviceDef, limitGrade, type DiffDevice } from '../src/drivetrain/diff-rig.ts';
import { benchPose, propshaftLayout, propshaftPose } from '../src/drivetrain/propshaft-pose.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { buildCarDrive, buildPowerSplitDrive } from '../src/data/car-drive.ts';
import { carVehicle, type CarDrive } from '../src/drivetrain/car-model.ts';
import { DISC } from '../src/drivetrain/core.ts';
import { stribeckMu } from '../src/drivetrain/elements.ts';
import { stubTorque } from '../src/drivetrain/engine-stub.ts';
import { DIFF_CASE, HELICAL_TBR_ESTIMATE, LSD, lockOfTbr, SIDE_LEFT, SIDE_RIGHT } from '../src/drivetrain/final-drive.ts';
import { dynamicRun, inputForForce, setRolling } from '../src/drivetrain/runs.ts';
import { vehicleModes } from '../src/drivetrain/vehicle-modes.ts';
import {
  CrankNm, CrankRadPerS, CrankRpm, Degrees, FrictionCoefficient, G, KilogramSquareMetres, KmPerH, Metres, MetresPerS, MetresPerS2, Millimetres,
  NewtonMetres, NewtonMetreSecondsPerRad, Newtons, RAD_PER_DEG, RAD_S_PER_RPM, Radians, RadPerS, RPM_PER_RAD_S, Seconds,
} from '../src/shared/units.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import { longitudinalPeakN } from '../src/vehicle/tyre.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { brakeTorque, peakTorque } from '../src/engine/torque-map.ts';
import { VehicleLoad, type VehicleCommand } from '../src/vehicle/vehicle-load.ts';
import type { MotorLimits } from '../src/drivetrain/control/ths.ts';
import { ENGINE_CARRIER, MG1_ROTOR, RING } from '../src/drivetrain/layouts/power-split.ts';
import { hybridRig, hybridRun, mg1Crossing, runRig } from '../src/drivetrain/power-split-runs.ts';
import { COLD_OIL_DRAG, DriverSynchro, LAB_SYNCHRO, SLEEVE_AT, SYNCHRO_PHASES, runSynchroLab, type SynchroLabCase } from '../src/drivetrain/synchro.ts';
import { blocks, blockingMargin, crunchHz } from '../src/drivetrain/synchro-math.ts';
import { DriveStory } from '../src/drivetrain/drive-story.ts';
import { SYNC_WINDOW } from '../src/drivetrain/elements.ts';
import { buildCvtDrive } from '../src/data/car-drive.ts';
import { cvtRun, type CvtRun } from '../src/drivetrain/cvt-runs.ts';
import { variatorDraft } from '../src/drivetrain/cvt-car.ts';
import { reductionRatio } from '../src/drivetrain/layouts/cvt.ts';
import { beltLength, ratioLimits, ratioRate, variatorLength, variatorPose } from '../src/drivetrain/variator.ts';

const STEPS = [1 / 3000, 16 / 44100, 32 / 48000, 0.001, 0.005];
const box = buildGearbox(gearboxSpec(gearboxById('manual-rwd')!));
const s14 = catalogueTorqueMap(engineById(carById('bmw-m3-e30')!.engine)!);
const ENGINE = s14.inertia;
const PEAK = Math.max(...s14.wotNm);
const e30 = (damper: DamperDef = DISC_DAMPER, clutch: FrictionDef = dryClutch(CrankNm(PEAK))): DrivetrainCore =>
  drivetrainCore(box, { engineInertia: ENGINE, damper, clutch }, { kind: 'brake', capacityNm: NewtonMetres(3000) });

const friction = (capacityNm: number, extra: Partial<FrictionDef> = {}): FrictionDef => ({
  faces: 1, rIn: Millimetres(100), rOut: Millimetres(100), muStatic: FrictionCoefficient(0.3), muKinetic: FrictionCoefficient(0.27), stribeck: RadPerS(3), clampN: Newtons(capacityNm / (0.3 * 0.1)), actuator: 'diaphragm', ...extra,
});
const draft = (members: Array<[string, number]>, elements: CoreDraft['elements']): CoreDraft => ({
  members: members.map(([id, inertia]) => ({ id, inertia: KilogramSquareMetres(inertia) })), links: [], springs: [], elements, prefer: members.map(([id]) => id), drag: null, meshes: [],
});
/** Two bodies a and b and one element between them. */
const twoBodies = (j1: number, j2: number, element: CoreDraft['elements'][number]) => buildCore(draft([['a', j1], ['b', j2]], [element]));

describe('1. no chatter', () => {
  it.each(STEPS)('two bodies: a locked clutch under steady torques holds for 10 s at h = %f s', (h) => {
    const core = twoBodies(0.2, 0.05, { id: 'c', kind: 'friction', a: 'a', b: 'b', friction: friction(500) });
    const s = new DrivetrainSolver(core);
    s.memberTorque.set([150, -40]);
    s.command[0] = 1;
    s.phiDot.set([100, 100]);
    const expected = -(0.05 * 150 - 0.2 * -40) / 0.25;
    for (let i = 0; i < Math.round(10 / h); i++) {
      s.step(Seconds(h));
      expect(s.state[0]).toBe(LOCKED);
    }
    expect(Math.abs(s.slip[0]!)).toBeLessThan(1e-9);
    expect(s.torque[0]).toBeCloseTo(expected, 9);
  });

  it.each(STEPS)('BMW M3 E30 in first, output braked: 200 N·m on the crank never unlocks anything at h = %f s', (h) => {
    const core = e30();
    const s = new DrivetrainSolver(core);
    const [clutch, sync, brake] = [CLUTCH, 'sync-1', BRAKE].map((id) => elementIndex(core, id));
    s.command[clutch!] = pedalClamp(0);
    s.command[sync!] = 600;
    s.command[brake!] = 1;
    s.memberTorque[memberIndex(core, CRANK)] = 200;
    // Start in equilibrium: the damper already carries the torque.
    s.phi[core.coords.indexOf(CRANK)] = 200 / DISC_DAMPER.stiffness;
    for (let i = 0; i < Math.round(10 / h); i++) {
      s.step(Seconds(h));
      expect([s.state[clutch!], s.state[sync!], s.state[brake!]]).toEqual([LOCKED, LOCKED, LOCKED]);
    }
    expect(Math.abs(s.slip[clutch!]!)).toBeLessThan(1e-9);
    expect(s.torque[clutch!]).toBeCloseTo(-200, 6);
  });

  // The damper mode with the box free is 64–72 Hz: hω at 5 ms is above 2, beyond any explicit spring. The main
  // thread steps the drivetrain in substeps of 1 ms or less (gearbox plan, «Інтегрування»).
  it.each(STEPS.filter((h) => h <= 0.001))('BMW M3 E30 accelerating in first against a load holds its clutch at h = %f s', (h) => {
    const core = e30();
    const s = new DrivetrainSolver(core);
    const [clutch, sync] = [CLUTCH, 'sync-1'].map((id) => elementIndex(core, id));
    s.command[clutch!] = 1;
    s.command[sync!] = 600;
    const crank = memberIndex(core, CRANK);
    const output = memberIndex(core, 'output');
    for (let i = 0; i < Math.round(10 / h); i++) {
      const ramp = Math.min(1, (i * h) / 0.5);
      s.memberTorque[crank] = 200 * ramp;
      s.memberTorque[output] = -650 * ramp;
      s.step(Seconds(h));
      expect(s.state[clutch!]).toBe(LOCKED);
    }
    expect(Math.abs(s.slip[clutch!]!)).toBeLessThan(1e-9);
    expect(s.memberSpeed(crank)).toBeGreaterThan(50);
  });
});

describe('2. the lock law', () => {
  it.each(STEPS)('two bodies with steady torques lock with (J₂T₁ − J₁T₂)/(J₁ + J₂) passing from a to b at h = %f s', (h) => {
    const [j1, j2, t1, t2] = [0.2, 0.05, 100, -30];
    const core = twoBodies(j1, j2, { id: 'c', kind: 'friction', a: 'a', b: 'b', friction: friction(500) });
    const s = new DrivetrainSolver(core);
    s.memberTorque.set([t1, t2]);
    s.command[0] = 1;
    s.phiDot.set([50, 0]);
    for (let i = 0; i < Math.round(1 / h); i++) s.step(Seconds(h));
    expect(s.state[0]).toBe(LOCKED);
    // The torque on a holds it back: what passes to b is its negative.
    const passed = -s.torque[0]!;
    const expected = (j2 * t1 - j1 * t2) / (j1 + j2);
    expect(Math.abs(passed - expected) / expected).toBeLessThan(1e-6);
  });

  it('a slip that changes sign within a step locks at the crossing, and the lock holds', () => {
    const core = twoBodies(0.1, 0.1, { id: 'c', kind: 'friction', a: 'a', b: 'b', friction: friction(300) });
    const s = new DrivetrainSolver(core);
    s.command[0] = 1;
    s.phiDot.set([0.3, 0]);
    const h = 0.005; // the slip closes at 6000 rad/s² in 0.05 ms: far inside one step
    s.step(Seconds(h));
    s.step(Seconds(h));
    expect(s.state[0]).toBe(LOCKED);
    expect(s.phiDot[0]).toBeCloseTo(0.15, 9);
    expect(s.phiDot[1]).toBeCloseTo(0.15, 9);
  });

  it('the projection never adds energy: a dog closing between two spinning bodies loses exactly ½·J₁J₂/(J₁+J₂)·Δω²', () => {
    for (const [j1, j2, w1, w2] of [[0.2, 0.05, 300, 100], [0.01, 0.5, -40, 60], [0.3, 0.3, 10, 10.001]] as const) {
      const core = twoBodies(j1, j2, { id: 'd', kind: 'dog', a: 'a', b: 'b' });
      const s = new DrivetrainSolver(core);
      s.phiDot.set([w1, w2]);
      const before = s.kineticEnergy();
      const momentum = j1 * w1 + j2 * w2;
      s.command[0] = 1;
      s.step(Seconds(1 / 3000));
      const lost = before - s.kineticEnergy();
      const expected = (0.5 * j1 * j2 * (w1 - w2) ** 2) / (j1 + j2);
      expect(lost).toBeGreaterThanOrEqual(0);
      expect(Math.abs(lost - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
      expect(Math.abs(s.energy[0]! - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
      expect(j1 * s.phiDot[0]! + j2 * s.phiDot[1]!).toBeCloseTo(momentum, 9);
    }
  });

  it('a new lock projects only itself: a held lock with a drift comes back to zero slip, not to minus the drift', () => {
    // a–b held by a clutch, b–c closed by a dog in this very step. The clutch's drift is corrected once, by its own
    // row (rhs −Δω/h); a projection that also zeroed it would leave it at +drift after the step.
    const d = draft([['a', 0.2], ['b', 0.05], ['c', 0.1]], [
      { id: 'clutch', kind: 'friction', a: 'a', b: 'b', friction: friction(500) },
      { id: 'dog', kind: 'dog', a: 'b', b: 'c' },
    ]);
    const s = new DrivetrainSolver(buildCore(d));
    s.command[0] = 1;
    s.phiDot.set([100, 100, 50]);
    for (let i = 0; i < 10; i++) s.step(Seconds(1e-3));
    expect(s.state[0]).toBe(LOCKED);
    s.phiDot[1]! += 1e-3;
    s.command[1] = 1;
    s.step(Seconds(1e-3));
    expect([s.state[0], s.state[1]]).toEqual([LOCKED, LOCKED]);
    expect(Math.abs(s.slip[0]!)).toBeLessThan(1e-9);
    expect(Math.abs(s.slip[1]!)).toBeLessThan(1e-9);
  });

  it('friction data that would give 0/0 or let go below its kinetic torque does not build', () => {
    for (const bad of [{ stribeck: RadPerS(0) }, { muStatic: FrictionCoefficient(0.2), muKinetic: FrictionCoefficient(0.27) }, { muKinetic: FrictionCoefficient(0) }]) {
      expect(() => twoBodies(0.1, 0.1, { id: 'c', kind: 'friction', a: 'a', b: 'b', friction: friction(100, bad) })).toThrow(/μ_s ≥ μ_k > 0/);
    }
  });

  it('the projection never adds energy in a geared box either: closing first with the clutch locked', () => {
    const core = e30();
    const s = new DrivetrainSolver(core);
    const [clutch, sync] = [CLUTCH, 'sync-1'].map((id) => elementIndex(core, id));
    s.command[clutch!] = 1;
    s.step(Seconds(1 / 3000));
    // Input at 200 rad/s, output 0.1 rad/s off the first-gear speed: inside the synchroniser's window.
    const w = 200;
    s.phiDot.set([w, w, w, w / stateByName(box, '1').ratio! + 0.1]);
    const before = s.kineticEnergy();
    s.command[sync!] = 600;
    s.step(Seconds(1e-9));
    expect(s.state[sync!]).toBe(LOCKED);
    expect(s.kineticEnergy()).toBeLessThanOrEqual(before);
    expect(before - s.kineticEnergy()).toBeCloseTo(s.energy[sync!]!, 6);
  });
});

/** Frequency of the damper's free swing measured from the simulation: zero crossings of the spring's twist. */
function measuredHz(core: DrivetrainCore, s: DrivetrainSolver, h: number, seconds: number): number {
  const spring = core.springs.ids.indexOf(DAMPER);
  const crossings: number[] = [];
  let prev = s.springTwist(spring);
  for (let i = 0; i < Math.round(seconds / h); i++) {
    s.step(Seconds(h));
    const x = s.springTwist(spring);
    if (prev < 0 && x >= 0) crossings.push(s.time - h * (x / (x - prev)));
    prev = x;
  }
  return (crossings.length - 1) / (crossings.at(-1)! - crossings[0]!);
}

describe('5. damper modes', () => {
  const undamped = (d: DamperDef): DamperDef => ({ ...d, damping: NewtonMetreSecondsPerRad(0) });
  const dampers: Array<[string, DamperDef]> = [['disc', DISC_DAMPER], ['dual-mass', DMF_DAMPER], ['stiff disc', stiffDisc(ENGINE)]];
  const pair = (k: number, j1: number, j2: number) => Math.sqrt(k * (1 / j1 + 1 / j2)) / (2 * Math.PI);

  it.each(dampers)('%s, clutch open: the swing between the crank and the ring is √(k(1/J₁ + 1/J₂))/2π to 2 %%', (_name, damper) => {
    const core = e30(undamped(damper));
    const s = new DrivetrainSolver(core);
    s.phi[core.coords.indexOf(CRANK)] = 0.01;
    const expected = pair(damper.stiffness, ENGINE, damper.inertia);
    expect(Math.abs(measuredHz(core, s, 1 / 3000, 40 / expected) / expected - 1)).toBeLessThan(0.02);
    expect(naturalModes(core, { locked: [] })[0]!.hz).toBeCloseTo(expected, 9);
  });

  it.each(dampers)('%s, clutch locked in neutral: the gearbox side joins the ring, to 2 %%', (_name, damper) => {
    const core = e30(undamped(damper));
    const s = new DrivetrainSolver(core);
    s.command[elementIndex(core, CLUTCH)] = 1;
    s.phi[core.coords.indexOf(CRANK)] = 0.01;
    // In neutral the input coordinate carries the hub, the input shaft, the countershaft and every loose gear.
    const input = core.coords.indexOf('input');
    const j2 = damper.inertia + core.mass[input * core.n + input]!;
    const expected = pair(damper.stiffness, ENGINE, j2);
    expect(Math.abs(measuredHz(core, s, 1 / 3000, 40 / expected) / expected - 1)).toBeLessThan(0.02);
    expect(naturalModes(core, { locked: [CLUTCH] })[0]!.hz).toBeCloseTo(expected, 9);
  });

  it('the stiff disc stays at 150 Hz in the lightest configuration, lower in every other, and is stable at 1 ms', () => {
    const damper = stiffDisc(ENGINE);
    const core = e30(damper);
    expect(naturalModes(core, { locked: [] })[0]!.hz).toBeCloseTo(STIFF_DISC_HZ, 6);
    for (const gear of ['N', '1', '5']) {
      const locked = gear === 'N' ? [CLUTCH] : [CLUTCH, `sync-${gear}`];
      for (const m of naturalModes(core, { locked })) expect(m.hz).toBeLessThan(STIFF_DISC_HZ);
    }
    const s = new DrivetrainSolver(core);
    const crank = core.coords.indexOf(CRANK);
    s.phi[crank] = 0.01;
    let late = 0;
    for (let i = 0; i < 2000; i++) {
      s.step(Seconds(0.001));
      if (i >= 1000) late = Math.max(late, Math.abs(s.springTwist(0)));
    }
    expect(Number.isFinite(late)).toBe(true);
    expect(late).toBeLessThan(0.01);
  });

  it('the stable step is 1/ω of the fastest mode, and no lock makes the drivetrain faster', () => {
    for (const damper of [DISC_DAMPER, DMF_DAMPER, stiffDisc(ENGINE)]) {
      const core = e30(damper);
      const h = stableStep(core);
      expect(h).toBeCloseTo(1 / Math.sqrt(damper.stiffness * (1 / ENGINE + 1 / damper.inertia)), 9);
      for (const locked of [[CLUTCH], [CLUTCH, 'sync-1'], [CLUTCH, 'sync-5', BRAKE]]) {
        for (const m of naturalModes(core, { locked })) expect(2 * Math.PI * m.hz * h).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
    expect(stableStep(e30(stiffDisc(ENGINE))) * 1000).toBeCloseTo(1.06, 2);
  });

  it.each([1, 2, 3, 4, 5])('calibration of the dampers: the E30 box mode in gear %i is 40–80 Hz with a disc, 7.5–15 Hz with a DMF (LuK)', (gear) => {
    // The box in gear with the clutch locked, the output free: the gearbox side swings against the engine. LuK,
    // research §6: mode 2 is 40–80 Hz with a disc damper and 7.5–15 Hz with a dual-mass flywheel.
    const locked = [CLUTCH, `sync-${gear}`];
    const disc = naturalModes(e30(DISC_DAMPER), { locked });
    const dmf = naturalModes(e30(DMF_DAMPER), { locked });
    expect(disc).toHaveLength(1);
    expect(disc[0]!.hz).toBeGreaterThan(40);
    expect(disc[0]!.hz).toBeLessThan(80);
    expect(dmf[0]!.hz).toBeGreaterThan(7.5);
    expect(dmf[0]!.hz).toBeLessThan(15);
  });
});

describe('elements', () => {
  it('a one-way clutch drives when the other side would overtake it and lets go when its torque would turn', () => {
    // b may not run ahead of a: the clutch holds Δω = ω_a − ω_b ≥ 0 only by pushing b back… here b is driven,
    // so the clutch carries a along. Then b brakes: a overruns and coasts.
    const core = twoBodies(0.1, 0.1, { id: 'o', kind: 'oneway', a: 'a', b: 'b' });
    const s = new DrivetrainSolver(core);
    s.memberTorque.set([0, 10]);
    for (let i = 0; i < 3000; i++) s.step(Seconds(1 / 3000));
    expect(s.state[0]).toBe(LOCKED);
    expect(s.phiDot[0]).toBeCloseTo(50, 6);
    expect(s.phiDot[1]).toBeCloseTo(50, 6);
    expect(s.torque[0]).toBeCloseTo(5, 6);
    s.memberTorque.set([0, -10]);
    for (let i = 0; i < 3000; i++) s.step(Seconds(1 / 3000));
    expect(s.state[0]).toBe(OPEN);
    expect(s.phiDot[0]).toBeCloseTo(50, 6);
    expect(s.phiDot[1]).toBeCloseTo(-50, 6);
  });

  it('a clutch that cannot hold slips at its kinetic torque, and between μ_k and μ_s it holds without chatter', () => {
    const f = friction(100);
    const run = (t: number) => {
      const core = twoBodies(0.2, 0.05, { id: 'c', kind: 'friction', a: 'a', b: 'b', friction: f });
      const s = new DrivetrainSolver(core);
      s.command[0] = 1;
      // Torque to hold: (J₂·t + J₁·t)/(J₁ + J₂) = t, against a static capacity of 100 N·m and a kinetic one of 90.
      s.memberTorque.set([t, -t]);
      let changes = 0;
      let prev = s.state[0];
      for (let i = 0; i < 6000; i++) {
        s.step(Seconds(1 / 3000));
        if (s.state[0] !== prev) changes++;
        prev = s.state[0];
      }
      return { s, changes };
    };
    const over = run(150);
    expect(over.s.state[0]).toBe(SLIP);
    expect(over.changes).toBe(1);
    expect(over.s.torque[0]).toBeCloseTo(-f.muKinetic * (100 / 0.3), 3);
    const between = run(95);
    expect(between.s.state[0]).toBe(LOCKED);
    expect(between.changes).toBe(1);
    expect(between.s.torque[0]).toBeCloseTo(-95, 6);
  });

  it('the pedal: free play to 0.3, the full clamp released, nothing floored, never rising as it goes down', () => {
    expect(pedalClamp(0)).toBe(1);
    expect(pedalClamp(0.3)).toBe(1);
    expect(pedalClamp(1)).toBe(0);
    for (let p = 0; p < 1; p += 0.01) expect(pedalClamp(p + 0.01)).toBeLessThanOrEqual(pedalClamp(p));
  });

  it('the ideal synchroniser closes in the analytic time J·Δω·i/(T_C + i·T_drag) to 5 %, then holds like a dog', () => {
    // E30, 2→3 with the clutch floored: the input side (hub, shafts, loose gears) is slowed by the third-gear cone
    // while the output, on a car, keeps its speed. Spin loss a constant 1 N·m, as in the formula.
    const d = mergeDrafts(launchDraft('input', { engineInertia: ENGINE, damper: DISC_DAMPER, clutch: dryClutch(CrankNm(PEAK)) }), gearboxDraft(box));
    d.drag = { member: 'input', loss: { a: NewtonMetres(1), b: NewtonMetreSecondsPerRad(0) } };
    const core = buildCore(d);
    const s = new DrivetrainSolver(core);
    const [i2, i3] = ['2', '3'].map((g) => stateByName(box, g).ratio!);
    const out = 6000 * (Math.PI / 30) / i2!;
    const input = core.coords.indexOf('input');
    s.phiDot[input] = out * i2!;
    s.drive[memberIndex(core, 'output')] = out;
    s.phiDot[core.coords.indexOf('output')] = out;
    const sync = elementIndex(core, 'sync-3');
    s.command[sync] = 600;
    const h = 1 / 3000;
    while (s.state[sync] !== LOCKED && s.time < 1) s.step(Seconds(h));
    const expected = syncTime({
      inputInertia: KilogramSquareMetres(core.mass[input * core.n + input]!), inputSpeedChange: RadPerS(out * (i2! - i3!)), ratio: i3!,
      coneNm: coneTorque(ESTIMATED_SYNCHRO, Newtons(600)), dragNm: NewtonMetres(1), direction: 'up',
    });
    expect(Math.abs(s.time / expected - 1)).toBeLessThan(0.05);
    expect(s.memberSpeed(memberIndex(core, 'input'))).toBeCloseTo(out * i3!, 6);
    s.step(Seconds(h));
    expect(s.state[sync]).toBe(LOCKED);
  });

  it('the disc heats by the slip work over the plate heat capacity, and cools toward the bell housing', () => {
    const core = e30();
    const s = new DrivetrainSolver(core);
    const clutch = elementIndex(core, CLUTCH);
    const crank = memberIndex(core, CRANK);
    // Engine held at 2000 rpm, output braked: everything the crank gives goes into the disc.
    s.drive[crank] = 2000 * (Math.PI / 30);
    s.phiDot.set([s.drive[crank], s.drive[crank], 0, 0]);
    s.command[elementIndex(core, 'sync-1')] = 600;
    s.command[elementIndex(core, BRAKE)] = 1;
    s.command[clutch] = 0.3;
    const t0 = s.temperature[clutch]!;
    for (let i = 0; i < 3000; i++) s.step(Seconds(1 / 3000));
    const heat = plateHeatCapacity(dryClutch(CrankNm(PEAK)));
    expect(s.state[clutch]).toBe(SLIP);
    // One second against a 60 s time constant: the rise is the work over the heat capacity, less under 1 %.
    const rise = s.temperature[clutch]! - t0;
    expect(rise).toBeGreaterThan(0.98 * (s.energy[clutch]! / heat));
    expect(rise).toBeLessThanOrEqual(s.energy[clutch]! / heat);
    // The work is the slip torque times the slip.
    expect(s.energy[clutch]!).toBeCloseTo(-s.torque[clutch]! * s.drive[crank], -2);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The car (stage K2b): the BMW M3 E30's drivetrain on the longitudinal chassis, the engine on the stub.

const H = 1 / 3000;
const chassisOf = (veh: VehicleStep) => veh.chassis as LongitudinalChassis;

/** The car at rest in first with the engine held at `rpm` and the clutch open. */
function heldEngine(cd: CarDrive, rpm: number): VehicleStep {
  const veh = carVehicle(cd);
  const s = veh.solver;
  const w = rpm * RAD_S_PER_RPM;
  s.drive[memberIndex(s.core, CRANK)] = w;
  s.core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = w;
  });
  s.command[elementIndex(s.core, 'sync-1')] = 600;
  return veh;
}

describe('3. launch energy', () => {
  // Engine held at 2000 rpm, first gear, the clutch passing a steady 60 N·m until it locks.
  const cd = buildCarDrive('bmw-m3-e30');
  const veh = heldEngine(cd, 2000);
  const s = veh.solver;
  const c = s.core;
  const ch = chassisOf(veh);
  const crank = memberIndex(c, CRANK);
  const disc = memberIndex(c, DISC);
  const clutch = elementIndex(c, CLUTCH);
  const E = c.elements;
  let road = 0;
  let tyres = 0;
  let damping = 0;
  let impulse = 0;
  while (s.state[clutch] !== LOCKED && s.time < 10) {
    s.command[clutch] = 60 / (stribeckMu(E.muStatic[clutch]!, E.muKinetic[clutch]!, E.stribeck[clutch]!, s.slip[clutch]!) * E.scale[clutch]!);
    veh.step(H);
    road += roadLoadN(ch.spec.roadLoad, ch.v, Radians(0)) * ch.v * H;
    for (let i = 0; i < 4; i++) tyres += veh.bus.fx[i]! * (veh.bus.omega[i]! * veh.bus.rEff[i]! - ch.v) * H;
    for (let j = 0; j < c.springs.ids.length; j++) if (c.springs.ids[j] !== DAMPER) damping += c.springs.damping[j]! * s.springRate(j) ** 2 * H;
    impulse += -s.torque[clutch]! * H;
  }
  // What sits behind the clutch, moving and twisted, and what the resistances took meanwhile.
  let behind = 0.5 * ch.spec.roadLoad.massKg * ch.v ** 2 + wheelEnergy(veh.bus, veh.wheelInertia);
  for (let i = 0; i < c.members.length; i++) if (i !== crank && i !== disc) behind += 0.5 * c.inertia[i]! * s.memberSpeed(i) ** 2;
  for (let j = 0; j < c.springs.ids.length; j++) if (c.springs.ids[j] !== DAMPER) behind += 0.5 * c.springs.stiffness[j]! * s.springTwist(j) ** 2;
  const resist = road + tyres + s.lossEnergy + damping;

  it('the clutch locks within the run, with the car moving at the speed first gear gives 2000 rpm', () => {
    expect(s.state[clutch]).toBe(LOCKED);
    expect(ch.v).toBeGreaterThan(0.95 * ((2000 * RAD_S_PER_RPM) / (stateByName(cd.box, '1').ratio! * cd.axle.ratio)) * cd.radius[RL]!);
  });

  it('dissipates in the clutch the energy given to the car plus the work of the resistances while it slipped, to 2 %', () => {
    // Exact for steady torques: E_slip = ½J·ω² + ∫T_r·ω dt (the gearbox plan's launch rule).
    expect(Math.abs((behind + resist) / s.energy[clutch]! - 1)).toBeLessThan(0.02);
  });

  it('balances exactly: what the engine passed through the clutch went into the slip, the car and the resistances', () => {
    expect(Math.abs((2000 * RAD_S_PER_RPM * impulse) / (s.energy[clutch]! + behind + resist) - 1)).toBeLessThan(0.002);
  });

  it('dissipates at least the body\'s kinetic energy at the synchronous speed (research §15.3: 14.8 kJ for the KAIST car)', () => {
    // The car alone at the speed first gear gives 2000 rpm; the turning parts and the resistances only add to it.
    const vSync = ((2000 * RAD_S_PER_RPM) / (stateByName(cd.box, '1').ratio! * cd.axle.ratio)) * cd.radius[RL]!;
    expect(s.energy[clutch]!).toBeGreaterThan(0.5 * ch.spec.roadLoad.massKg * vSync ** 2);
  });
});

describe('4. shunt', () => {
  /** Frequency of the halfshaft torque's swing after a step from 500 to 1500 N at the wheels, at 3000 rpm. */
  function shuntHz(cd: CarDrive, gear: string): { sim: number; linear: number } {
    const g = cd.gears.find((x) => x.name === gear)!;
    const w = 3000 * RAD_S_PER_RPM;
    const v = (w / (g.ratio * cd.axle.ratio)) * cd.radius[RL]!;
    const veh = carVehicle(cd);
    const s = veh.solver;
    setRolling(cd, veh, MetresPerS(v), g);
    const crank = memberIndex(s.core, CRANK);
    const [before, after] = [500, 1500].map((f) => inputForForce(cd, g, Newtons(f), RadPerS(w)));
    const torque: number[] = [];
    for (let i = 0; i < 3 / H; i++) {
      s.memberTorque[crank] = i < 1 / H ? before! : after!;
      veh.step(H);
      if (i >= 1 / H) torque.push(veh.bus.driveNm[RL]! + veh.bus.driveNm[RR]!);
    }
    // Swing about the trend of the last second (the car keeps accelerating): the first upward crossings.
    const tail = torque.slice(-1 / H);
    const mid = (tail.length - 1) / 2;
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    const slope = tail.reduce((a, y, i) => a + (i - mid) * (y - mean), 0) / tail.reduce((a, _, i) => a + (i - mid) ** 2, 0);
    const trend = (i: number) => mean + slope * (i - (torque.length - tail.length) - mid);
    const up: number[] = [];
    for (let i = 1; i < torque.length && up.length < 3; i++) {
      const a = torque[i - 1]! - trend(i - 1);
      const b = torque[i]! - trend(i);
      if (a < 0 && b >= 0) up.push((i - 1 + a / (a - b)) * H);
    }
    return { sim: 2 / (up[2]! - up[0]!), linear: vehicleModes(cd, g, MetresPerS(v))[0]!.hz };
  }
  const withShaft = buildCarDrive('bmw-m3-e30');
  const bolted = buildCarDrive('bmw-m3-e30', { propshaft: false });
  const gears = withShaft.gears.map((g) => g.name);
  const runs = Object.fromEntries(gears.map((g) => [g, { shaft: shuntHz(withShaft, g), bolted: shuntHz(bolted, g) }]));

  it.each(gears)('gear %s: the swing after a torque step is the linearised car\'s shunt to 10 %, propshaft or not', (g) => {
    for (const r of [runs[g]!.shaft, runs[g]!.bolted]) expect(Math.abs(r.sim / r.linear - 1)).toBeLessThan(0.1);
  });

  it('lies in 1.5–12 Hz and rises from first to fifth (LuK: 2–10 Hz)', () => {
    const hz = gears.map((g) => runs[g]!.shaft.sim);
    for (const f of hz) {
      expect(f).toBeGreaterThan(1.5);
      expect(f).toBeLessThan(12);
    }
    for (let i = 1; i < hz.length; i++) expect(hz[i]!).toBeGreaterThan(hz[i - 1]!);
  });

  it('is higher in every gear with the pinion bolted to the gearbox: the propshaft and its coupling soften the shunt', () => {
    for (const g of gears) expect(runs[g]!.bolted.sim).toBeGreaterThan(runs[g]!.shaft.sim);
  });
});

describe('6. the step does not matter', () => {
  const cd = buildCarDrive('bmw-m3-e30');
  const ref = dynamicRun(cd, { dt: Seconds(1 / 3000), sampleS: Seconds(0.05) });

  it.each([['32/48000', 32 / 48000], ['0.001', 0.001]])('a standing start to 100 km/h at h = %s s gives the speed curve of h = 1/3000 s to 1 %', (_name, dt) => {
    const run = dynamicRun(cd, { dt: Seconds(dt), sampleS: Seconds(0.05) });
    expect(Math.abs(run.zeroTo100S! / ref.zeroTo100S! - 1)).toBeLessThan(0.01);
    const n = Math.min(ref.speeds.length, run.speeds.length);
    for (let i = 0; i < n && i * ref.sampleS <= ref.zeroTo100S!; i++) {
      // A hundredth of a metre per second covers the first instants, when the speed itself is near zero.
      expect(Math.abs(run.speeds[i]! - ref.speeds[i]!), `t = ${(i * ref.sampleS).toFixed(2)} s`).toBeLessThan(0.01 * ref.speeds[i]! + 0.01);
    }
  });
});

describe('8. the synchroniser', () => {
  // The research example (§4.2): 2→3 at 6000 rpm, i₂ 2.05, i₃ 1.30, J_in 0.010 kg·m², 600 N, a spin loss of 1 N·m.
  const OUT = (6000 * Math.PI) / 30 / 2.05;
  const base: SynchroLabCase = {
    def: LAB_SYNCHRO, forceN: Newtons(600), inputInertia: KilogramSquareMetres(0.01), ratio: 1.3, outputOmega: RadPerS(OUT), inputOmega: RadPerS(OUT * 2.05), spinLoss: { a: NewtonMetres(1), b: NewtonMetreSecondsPerRad(0) }, dragScale: 1,
  };
  /** The same gap and gear, closed from above (upshift) or from below (downshift). */
  const both = (c: Partial<SynchroLabCase> = {}) => {
    const up = runSynchroLab({ ...base, ...c });
    const gap = base.inputOmega - base.outputOmega * base.ratio;
    const down = runSynchroLab({ ...base, ...c, inputOmega: RadPerS(base.outputOmega * base.ratio - gap) });
    return { up, down };
  };
  const blockingS = (r: ReturnType<typeof runSynchroLab>) => r.starts.unblock - r.starts.blocking;
  const analytic = (r: ReturnType<typeof runSynchroLab>, direction: 'up' | 'down', c: SynchroLabCase = base) =>
    syncTime({
      inputInertia: c.inputInertia, inputSpeedChange: RadPerS(Math.abs(r.slipAtBlock) * c.ratio), ratio: c.ratio, coneNm: coneTorque(c.def, c.forceN),
      dragNm: NewtonMetres(c.spinLoss.a * c.dragScale), direction,
    });

  it('goes through every phase in order, the sleeve standing at the ring while the cone works, home at the end', () => {
    const r = runSynchroLab(base);
    const order = ['neutral', 'presync', 'blocking', 'unblock', 'flight', 'engage', 'engaged'] as const;
    for (let k = 1; k < order.length; k++) expect(r.starts[order[k]!], order[k]).toBeGreaterThan(r.starts[order[k - 1]!]);
    expect(Number.isNaN(r.starts.crunch)).toBe(true);
    for (let i = 0; i < r.length; i++) if (SYNCHRO_PHASES[r.phase[i]!] === 'blocking') expect(r.x[i]).toBeCloseTo(SLEEVE_AT.chamfers, 6);
    expect(r.x[r.length - 1]).toBe(1);
    // The ring turns half a pitch in presync and stands there while it blocks.
    const mid = Math.round((r.starts.blocking + r.starts.unblock) / 2 / r.dt);
    expect(Math.abs(r.ring[mid]!)).toBeCloseTo(0.5, 6);
    expect(r.ring[r.length - 1]).toBe(0);
  });

  it('takes the analytic time J·Δω·i/(T_C ± i·T_drag) to 5 %, up and down', () => {
    const { up, down } = both();
    expect(Math.abs(blockingS(up) / analytic(up, 'up') - 1)).toBeLessThan(0.05);
    expect(Math.abs(blockingS(down) / analytic(down, 'down') - 1)).toBeLessThan(0.05);
    // The research example's 0.15 s.
    expect(blockingS(up)).toBeGreaterThan(0.13);
    expect(blockingS(up)).toBeLessThan(0.17);
  });

  it('is quicker up than down at the same speeds with a spin loss, and cold oil widens the difference', () => {
    const warm = both();
    expect(blockingS(warm.up)).toBeLessThan(blockingS(warm.down));
    const cold = both({ dragScale: COLD_OIL_DRAG });
    expect(blockingS(cold.down) / blockingS(cold.up)).toBeGreaterThan(blockingS(warm.down) / blockingS(warm.up));
    // Without a spin loss the two are the same.
    const none = both({ spinLoss: { a: NewtonMetres(0), b: NewtonMetreSecondsPerRad(0) } });
    expect(blockingS(none.down) / blockingS(none.up)).toBeCloseTo(1, 2);
  });

  it('three times the force synchronises sooner but never lets the sleeve past the ring before the speeds match', () => {
    const r1 = runSynchroLab(base);
    const r3 = runSynchroLab({ ...base, forceN: Newtons(1800) });
    expect(blocks(base.def)).toBe(true);
    expect(blockingS(r3)).toBeLessThan(blockingS(r1) / 2);
    for (const r of [r1, r3]) {
      // Where the sleeve first gets past the ring's chamfers, read from its position alone: the speeds match there.
      let past = -1;
      for (let i = 0; i < r.length && past < 0; i++) if (r.x[i]! > SLEEVE_AT.chamfers + 1e-6) past = i;
      expect(past).toBeGreaterThan(0);
      expect(Math.abs(r.slip[past]!)).toBeLessThan(SYNC_WINDOW);
      // Until then the sleeve stood at the ring while the slip fell from where it started.
      expect(Math.abs(r.slip[past]!)).toBeLessThan(Math.abs(r.slipAtBlock) / 100);
      expect(Number.isNaN(r.starts.crunch)).toBe(true);
    }
  });

  it('a 100° roof breaks the inequality: the sleeve gets through early and crunches at z·|Δω|/2π, the pitch falling', () => {
    const def = { ...base.def, chamfer: Degrees(50) };
    expect(blockingMargin(base.def)).toBeGreaterThan(1.3);
    expect(blockingMargin(def)).toBeLessThan(1);
    const r = runSynchroLab({ ...base, def });
    expect(Number.isNaN(r.starts.blocking)).toBe(true);
    expect(r.starts.crunch).toBeGreaterThan(0);
    let last = Infinity;
    let heard = 0;
    for (let i = 0; i < r.length; i++) {
      if (!(r.crunchHz[i]! > 0)) continue;
      heard++;
      expect(r.crunchHz[i]!).toBeCloseTo(crunchHz(def, RadPerS(r.slip[i]!)), 3);
      expect(r.crunchHz[i]!).toBeCloseTo((def.dogTeeth * Math.abs(r.slip[i]!)) / (2 * Math.PI), 3);
      expect(r.crunchHz[i]!).toBeLessThanOrEqual(last + 1e-3);
      last = r.crunchHz[i]!;
    }
    expect(heard).toBeGreaterThan(100);
    // It does go in once the knocks have brought the speeds together, later than a sound ring would.
    expect(r.doneS).toBeGreaterThan(runSynchroLab(base).doneS);
  });

  it('three cones at the same force synchronise about 2.6 times as fast', () => {
    const one = runSynchroLab({ ...base, spinLoss: { a: NewtonMetres(0), b: NewtonMetreSecondsPerRad(0) } });
    const three = runSynchroLab({ ...base, spinLoss: { a: NewtonMetres(0), b: NewtonMetreSecondsPerRad(0) }, def: { ...base.def, cones: 3 } });
    const ratio = blockingS(one) / blockingS(three);
    expect(ratio).toBeGreaterThan(2.45);
    expect(ratio).toBeLessThan(2.75);
  });

  describe('in the car, without the clutch', () => {
    // The E30 in third at a light throttle, then the driver's own pedal (auto clutch off) left up for a shift.
    function cruising() {
      const cd = buildCarDrive('bmw-m3-e30');
      const load = new VehicleLoad(vehicleLoadSpec(cd));
      const sim = new EngineSim(synthConfig(buildEngine(engineById(carById('bmw-m3-e30')!.engine)!)).sim);
      sim.attach(new LoadedCrank(cd.map, load));
      const story = new DriveStory(cd, load, sim);
      const h = 1 / 3000;
      while (!story.shifts.some((s) => s.to === '3' && s.tLocked !== null) && story.time < 30) {
        story.drive(Seconds(h));
        sim.step(Seconds(h));
      }
      for (let i = 0; i < 1500; i++) {
        story.drive(Seconds(h));
        sim.step(Seconds(h));
      }
      load.command({ kind: 'vehicle', action: 'autoClutch', on: false });
      sim.pedal = 0.15;
      for (let i = 0; i < 3000; i++) sim.step(Seconds(h));
      return { load, sim, h };
    }
    function shift(gear: string, revMatch: boolean, pedal: number) {
      const { load, sim, h } = cruising();
      load.command({ kind: 'vehicle', action: 'revMatch', on: revMatch });
      sim.pedal = pedal;
      load.command({ kind: 'vehicle', action: 'gear', gear });
      let heard = 0;
      let inAt = Number.NaN;
      for (let i = 0; i < 4500; i++) {
        sim.step(Seconds(h));
        if (load.control.synchro.sound.crunchHz > 0) heard++;
        if (Number.isNaN(inAt) && load.control.gearIn(load.vehicle.solver) === gear) inAt = i * h;
      }
      return { load, heard, inAt, gear: load.control.gearIn(load.vehicle.solver) };
    }

    it('the driver pushes harder only once the lever has stood longer than an ordinary synchronisation', () => {
      // With the clutch open the cone matches the speeds within a reaction time: that shift runs at the nominal force.
      const driver = new DriverSynchro();
      expect(driver.step(ESTIMATED_SYNCHRO, Newtons(600), RadPerS(50), Seconds(0.1))).toBe(600);
      expect(driver.step(ESTIMATED_SYNCHRO, Newtons(600), RadPerS(50), Seconds(0.1))).toBe(600);
      for (let i = 0; i < 5; i++) driver.step(ESTIMATED_SYNCHRO, Newtons(600), RadPerS(50), Seconds(0.1));
      expect(driver.step(ESTIMATED_SYNCHRO, Newtons(600), RadPerS(50), Seconds(0.1))).toBeGreaterThan(900);
    });

    it('a downshift without a blip crunches, and the driver gives up to neutral', () => {
      const r = shift('2', false, 0);
      expect(r.load.control.synchro.crunches).toBe(1);
      expect(r.heard).toBeGreaterThan(100);
      expect(r.gear).toBe('N');
    }, 60_000);

    it('the same downshift with the rev matching\'s blip goes in without a crunch', () => {
      const r = shift('2', true, 0);
      expect(r.load.control.synchro.crunches).toBe(0);
      expect(r.gear).toBe('2');
      expect(r.inAt).toBeLessThan(0.6);
    }, 60_000);

    it('an upshift with the foot off goes in as the engine slows; with the throttle held it crunches', () => {
      const lifted = shift('4', false, 0);
      expect(lifted.load.control.synchro.crunches).toBe(0);
      expect(lifted.gear).toBe('4');
      const held = shift('4', false, 1);
      expect(held.load.control.synchro.crunches).toBe(1);
      expect(held.gear).toBe('N');
    }, 60_000);
  });
});

describe('9. differentials', () => {
  const open = buildCarDrive('bmw-m3-e30', { differential: { kind: 'open' } });
  /**
   * Left rear wheel on ice, the engine held at 2000 rpm in first, the clutch closing over 1.5 s. With `holdS` the
   * front brakes hold the car that long, so the spinning wheel is up to speed before it is let go.
   */
  function iceRun(cd: CarDrive, grade: number, seconds: number, each?: (veh: VehicleStep) => void, holdS = 0): VehicleStep {
    const veh = heldEngine(cd, 2000);
    const ch = chassisOf(veh);
    ch.surfaceMu[RL] = SURFACE_MU.ice;
    ch.gradeRad = Radians(Math.atan(grade));
    const clutch = elementIndex(veh.solver.core, CLUTCH);
    while (veh.time < seconds) {
      veh.solver.command[clutch] = Math.min(1, veh.time / 1.5);
      veh.bus.brakeNm[FL] = veh.bus.brakeNm[FR] = veh.time < holdS ? 3000 : 0;
      veh.step(H);
      if (veh.time >= holdS) each?.(veh);
    }
    return veh;
  }
  // Undriven wheels, the right one and the spinning one all take a share of the car's acceleration.
  const meq = (cd: CarDrive, ch: LongitudinalChassis) => ch.spec.roadLoad.massKg + [FL, FR, RL, RR].reduce((s, i) => s + cd.wheelInertia[i]! / cd.radius[i]! ** 2, 0);

  it('open: ω_case = (ω_l + ω_r)/2 and the two halfshafts carry the same torque, the left wheel spinning on ice', () => {
    const veh = iceRun(open, 0, 4, (v) => {
      const s = v.solver;
      const [l, r, c] = [SIDE_LEFT, SIDE_RIGHT, DIFF_CASE].map((id) => s.memberSpeed(memberIndex(s.core, id)));
      expect(Math.abs(c! - (l! + r!) / 2)).toBeLessThan(1e-9 * Math.max(1, Math.abs(c!)));
    });
    const b = veh.bus;
    expect(b.omega[RL]! * b.rEff[RL]!).toBeGreaterThan(5 * chassisOf(veh).v);
    expect(Math.abs(b.driveNm[RL]! / b.driveNm[RR]! - 1)).toBeLessThan(0.01);
  });

  it('open, left wheel on ice, level road: the car crawls at (2·F_ice − F_roll)/m_eq to 5 %, the right wheel rolling with it', () => {
    let worst = 0;
    let samples = 0;
    let fIce = 0;
    iceRun(open, 0, 6, (veh) => {
      if (veh.time < 2) return;
      const ch = chassisOf(veh);
      const b = veh.bus;
      fIce = b.fx[RL]!;
      // The acceleration the two equal torques can give, against what the car does, step by step.
      const expected = (2 * b.fx[RL]! - roadLoadN(ch.spec.roadLoad, ch.v, Radians(0))) / meq(open, ch);
      worst = Math.max(worst, Math.abs(ch.ax / expected - 1));
      samples++;
      // The right wheel rolls with the car; the left one spins at 2ω_case − ω_r.
      expect(Math.abs(b.omega[RR]! * b.rEff[RR]! - ch.v)).toBeLessThan(0.05 * ch.v + 0.01);
      const s = veh.solver;
      const ce = s.memberSpeed(memberIndex(s.core, DIFF_CASE));
      expect(Math.abs(b.omega[RL]! - (2 * ce - b.omega[RR]!))).toBeLessThan(0.02 * b.omega[RL]!);
    });
    expect(samples).toBeGreaterThan(1000);
    expect(worst).toBeLessThan(0.05);
    // The ice pulls with sliding friction: at most its peak μ_ice·F_z, and not much less.
    const fz = chassisOf(carVehicle(open)).axleLoads(MetresPerS2(0)).rear / 2;
    expect(fIce).toBeLessThanOrEqual(longitudinalPeakN(open.tyre.set, Newtons(fz), 0, SURFACE_MU.ice) * 1.02);
    expect(fIce).toBeGreaterThan(0.6 * longitudinalPeakN(open.tyre.set, Newtons(fz), 0, SURFACE_MU.ice));
  });

  it('open, left wheel on ice: let go on the limit grade plus 2 points, the car never moves up in 10 s; 2 points below it climbs', () => {
    // The limit, as the differential scene computes it (stage K6b; demonstration 6 sets this very grade): on it
    // m·g·sin θ = 2·F_ice − F_roll, with the ice pulling its peak at the left wheel's load on that grade (a standing
    // tyre holds its peak on the carcass spring).
    const scene = limitGrade(open);
    const limit = scene.grade;
    const ch = chassisOf(carVehicle(open));
    ch.gradeRad = Radians(Math.atan(limit));
    const fIce = longitudinalPeakN(open.tyre.set, Newtons(ch.axleLoads(MetresPerS2(0)).rear / 2), 0, SURFACE_MU.ice);
    expect(scene.driveN).toBeCloseTo(2 * fIce, 6);
    expect(ch.spec.roadLoad.massKg * G * Math.sin(ch.gradeRad)).toBeCloseTo(2 * fIce - ch.spec.roadLoad.a, 6);
    // The brakes hold it while the clutch closes and the ice wheel spins up: that spin-up passes extra torque to the
    // other wheel for a moment, which the steady limit is not about.
    let top = 0;
    iceRun(open, limit + 0.02, 13, (veh) => (top = Math.max(top, chassisOf(veh).v)), 3);
    expect(top).toBeLessThanOrEqual(0);
    const below = iceRun(open, limit - 0.02, 13, undefined, 3);
    expect(chassisOf(below).v).toBeGreaterThan(0.1);
  });

  /** The left rear wheel in the air, the front wheels braked, the engine held at 1500 rpm in first. */
  function hoisted(cd: CarDrive): VehicleStep {
    const veh = heldEngine(cd, 1500);
    chassisOf(veh).lifted[RL] = 1;
    veh.bus.brakeNm[FL] = veh.bus.brakeNm[FR] = 3000;
    const clutch = elementIndex(veh.solver.core, CLUTCH);
    while (veh.time < 4) {
      veh.solver.command[clutch] = Math.min(1, veh.time / 1.5);
      veh.step(H);
    }
    return veh;
  }
  const plate = (lockDrive: number, preloadNm: number) => buildCarDrive('bmw-m3-e30', { differential: { kind: 'plate', lockDrive, lockCoast: lockDrive, preloadNm: NewtonMetres(preloadNm) } });

  it('a wheel in the air: the open differential gives the wheel on the ground nothing', () => {
    expect(Math.abs(hoisted(open).bus.driveNm[RR]!)).toBeLessThan(1);
  });

  it('a wheel in the air: a plate differential gives its preload, and with a locking value S, preload/(1 − S)', () => {
    // T_high − T_low = preload + S·(T_high + T_low) with T_low = 0 (gearbox plan: a 50 N·m preload gives 50 N·m).
    expect(hoisted(plate(0, 50)).bus.driveNm[RR]!).toBeCloseTo(50, 0);
    const e30 = hoisted(plate(0.25, 50));
    expect(Math.abs(e30.bus.driveNm[RR]! / (50 / 0.75) - 1)).toBeLessThan(0.02);
    expect(e30.solver.state[elementIndex(e30.solver.core, LSD)]).toBe(SLIP);
  });

  it('the E30\'s plate differential splits the torque (1 + S)/(1 − S) = 1.67 with one wheel on ice', () => {
    const veh = iceRun(buildCarDrive('bmw-m3-e30'), 0, 4);
    expect(veh.bus.driveNm[RR]! / veh.bus.driveNm[RL]!).toBeCloseTo(1.25 / 0.75, 2);
  });

  // Stage K6a: the helical (Torsen), viscous and locked differentials on the same axle.
  const withDiff = (differential: DifferentialDef) => buildCarDrive('bmw-m3-e30', { differential });

  it('helical with a torque bias ratio of 3, one wheel on ice: the right wheel gets three times the left one\'s torque', () => {
    const veh = iceRun(withDiff({ kind: 'helical', tbr: 3 }), 0, 4);
    expect(veh.bus.driveNm[RR]! / veh.bus.driveNm[RL]!).toBeCloseTo(3, 1);
    expect(veh.solver.state[elementIndex(veh.solver.core, LSD)]).toBe(SLIP);
  });

  it('a Torsen follows the same law as a helical one: T_f = k·|T_case|, k = (TBR − 1)/(TBR + 1)', () => {
    expect(lockOfTbr(3)).toBeCloseTo(0.5, 12);
    expect(lockOfTbr(1)).toBe(0);
    const veh = iceRun(withDiff({ kind: 'torsen', tbr: 4 }), 0, 4);
    expect(veh.bus.driveNm[RR]! / veh.bus.driveNm[RL]!).toBeCloseTo(4, 1);
  });

  it('a wheel in the air: helical without preload gives nothing (TBR × 0 = 0), with a preload preload/(1 − k)', () => {
    expect(Math.abs(hoisted(withDiff({ kind: 'helical', tbr: 3 })).bus.driveNm[RR]!)).toBeLessThan(1);
    const pre = hoisted(withDiff({ kind: 'helical', tbr: 3, preloadNm: NewtonMetres(40) }));
    expect(Math.abs(pre.bus.driveNm[RR]! / (40 / (1 - lockOfTbr(3))) - 1)).toBeLessThan(0.02);
  });

  it('viscous: the coupling between the side gears holds c·Δω, so the halfshafts differ by 2c·Δω, the wheel in the air spinning', () => {
    const c = 15;
    const veh = hoisted(withDiff({ kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(c) }));
    const b = veh.bus;
    const dw = b.omega[RL]! - b.omega[RR]!;
    expect(dw).toBeGreaterThan(10);
    // The coupling's torque goes to one side gear and against the other, as a plate pack's does: the wheel in the air
    // takes almost nothing, the one on the ground twice the coupling's torque.
    expect(Math.abs(b.driveNm[RL]!)).toBeLessThan(1);
    expect(Math.abs(b.driveNm[RR]! / (2 * c * dw) - 1)).toBeLessThan(0.03);
    // On ice the same: the difference between the two halfshafts is twice the coupling's torque.
    const ice = iceRun(withDiff({ kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(c) }), 0, 4).bus;
    expect(Math.abs((ice.driveNm[RR]! - ice.driveNm[RL]!) / (2 * c * (ice.omega[RL]! - ice.omega[RR]!)) - 1)).toBeLessThan(0.03);
  });

  it('locked: both wheels turn as one and the wheel on the ground takes everything the wheel in the air does not', () => {
    const veh = hoisted(withDiff({ kind: 'locked' }));
    const b = veh.bus;
    expect(Math.abs(b.omega[RL]! - b.omega[RR]!)).toBeLessThan(1e-6);
    expect(b.driveNm[RR]!).toBeGreaterThan(200);
    expect(Math.abs(b.driveNm[RL]!)).toBeLessThan(0.02 * b.driveNm[RR]!);
  });

  // Stage K6b: the differential page's scene (diff-rig.ts), the same axle in a turn and on the limit grade.
  const factory = driveCarById('bmw-m3-e30')!.differential;
  const rig = () => new DiffRig({ build: (differential) => buildCarDrive('bmw-m3-e30', { differential }), factory });

  it.each([10, 25])('a turn of radius %i m: the wheel centres differ by v·w/R, the open differential\'s wheels follow them and the case stays their mean', (R) => {
    const r = rig();
    r.setDevice('open');
    r.setTurn(Metres(R));
    r.go(true);
    r.advance(Seconds(6));
    const x = r.readings();
    const w = r.cd.car.body.trackRearM;
    expect(x.v).toBeGreaterThan(4);
    expect(Math.abs(x.ground[1] - x.ground[0] - (x.v * w) / R)).toBeLessThan(1e-9);
    // Each wheel rolls on its own road (the tyres' slip under drive is small), so the wheels turn by the same ratio.
    const rr = r.cd.radius[RL]!;
    expect(Math.abs((x.omega[1] - x.omega[0]) * rr - (x.v * w) / R)).toBeLessThan(0.03 * ((x.v * w) / R));
    expect(Math.abs(x.caseOmega - (x.sideOmega[0] + x.sideOmega[1]) / 2)).toBeLessThan(1e-9 * x.caseOmega);
    // The open differential gives both the same torque in the turn.
    expect(Math.abs(x.torque[0] / x.torque[1] - 1)).toBeLessThan(0.01);
  });

  it('the scene\'s limit grade by device grows open < plate < helical < locked; the helical device climbs the open limit plus 2 points', () => {
    const cd = buildCarDrive('bmw-m3-e30');
    const g = (d: DifferentialDef) => limitGrade(cd, d).grade;
    const open = g({ kind: 'open' });
    expect(open).toBeLessThan(g(factory));
    expect(g(factory)).toBeLessThan(g({ kind: 'helical', tbr: HELICAL_TBR_ESTIMATE }));
    expect(g({ kind: 'helical', tbr: HELICAL_TBR_ESTIMATE })).toBeLessThan(g({ kind: 'locked' }));
    // The plate pack with S = 0.25: the dry wheel takes (1 + S)/(1 − S) times the ice's torque.
    const pack = limitGrade(cd, factory);
    expect(pack.driveN / pack.iceN).toBeCloseTo(1 + 1.25 / 0.75, 9);
    const r = rig();
    r.setDevice('helical');
    r.setGround(0, 'ice');
    r.setGrade(open + 0.02);
    r.go(true);
    r.advance(Seconds(10));
    expect(r.readings().v).toBeGreaterThan(0.1);
    expect(r.readings().torque[1] / r.readings().torque[0]).toBeCloseTo(HELICAL_TBR_ESTIMATE, 1);
  });

  it.each([['plate'], ['helical'], ['locked'], ['plate', 200]] as Array<[DiffDevice, number?]>)('the scene\'s limit grade of the %s device (preload %s N·m) holds on the car: a point above it the car never climbs, a point below it climbs', (device, preload) => {
    const lim = limitGrade(buildCarDrive('bmw-m3-e30'), deviceDef(device, factory, preload as NewtonMetres | undefined)).grade;
    const run = (grade: number) => {
      const r = rig();
      r.setDevice(device, preload as NewtonMetres | undefined);
      r.setGround(0, 'ice');
      r.setGrade(grade);
      r.go(true);
      // The brakes let go after HILL_HOLD_S; from then on the car's speed is what the device can do.
      let top = Number.NEGATIVE_INFINITY;
      for (let t = 0; t < 13; t += 0.1) {
        r.advance(Seconds(0.1));
        if (r.readings().time > HILL_HOLD_S) top = Math.max(top, r.readings().v);
      }
      return { top, end: r.readings().v };
    };
    expect(run(lim + 0.01).top).toBeLessThanOrEqual(0);
    expect(run(lim - 0.01).end).toBeGreaterThan(0.1);
  }, 60_000);

  it('a Haldex-type coupling is not an axle differential, and a bias ratio below 1 does not build', () => {
    expect(() => withDiff({ kind: 'coupling', maxNm: NewtonMetres(1000), lagS: Seconds(0.1), control: 'slip' })).toThrow(/centre/);
    expect(() => withDiff({ kind: 'helical', tbr: 0.5 })).toThrow(/below 1/);
  });

  it('the Civic Type R\'s helical differential in its transaxle, front-left wheel on ice: the estimated bias ratio', () => {
    const cd = buildCarDrive('civic-type-r-fk8');
    expect(cd.axle.inBox).toBe(true);
    const veh = heldEngine(cd, 2000);
    const ch = chassisOf(veh);
    ch.surfaceMu[FL] = SURFACE_MU.ice;
    const clutch = elementIndex(veh.solver.core, CLUTCH);
    while (veh.time < 4) {
      veh.solver.command[clutch] = Math.min(1, veh.time / 1.5);
      veh.step(H);
    }
    expect(veh.bus.driveNm[FR]! / veh.bus.driveNm[FL]!).toBeCloseTo(HELICAL_TBR_ESTIMATE, 1);
    // The side gears turn about the gearbox's own output, the case: ω_case = (ω_l + ω_r)/2.
    const s = veh.solver;
    const [l, r, c] = [SIDE_LEFT, SIDE_RIGHT, cd.box.spec.output].map((id) => s.memberSpeed(memberIndex(s.core, id)));
    expect(Math.abs(c! - (l! + r!) / 2)).toBeLessThan(1e-9 * Math.max(1, Math.abs(c!)));
  });
});

describe('14. engine braking', () => {
  it('coasting from 80 km/h slows the car more in third with the throttle shut than in neutral', () => {
    const cd = buildCarDrive('bmw-m3-e30');
    const third = cd.gears.find((g) => g.name === '3')!;
    const decel = (inGear: boolean) => {
      const veh = carVehicle(cd);
      const s = veh.solver;
      setRolling(cd, veh, MetresPerS(80 / 3.6), third);
      if (!inGear) s.command[elementIndex(s.core, third.element)] = 0;
      const crank = memberIndex(s.core, CRANK);
      while (veh.time < 1) {
        s.memberTorque[crank] = stubTorque(cd.map, CrankRadPerS(s.memberSpeed(crank)), 0);
        veh.step(H);
      }
      return (80 / 3.6 - chassisOf(veh).v) / veh.time;
    };
    const coast = decel(false);
    const braked = decel(true);
    expect(coast).toBeGreaterThan(0);
    expect(braked).toBeGreaterThan(1.5 * coast);
  });
});

/** The real engine (EngineSim on LoadedCrank) on the E30's drivetrain (VehicleLoad), stage K2c. */
const e30Engine = synthConfig(buildEngine(engineById(carById('bmw-m3-e30')!.engine)!)).sim;
const e30Car = buildCarDrive('bmw-m3-e30');
const e30Load = vehicleLoadSpec(e30Car);
function engineOnCar(): { sim: EngineSim; load: VehicleLoad; cmd: (c: VehicleCommand extends infer C ? (C extends unknown ? Omit<C, 'kind'> : never) : never) => void } {
  const sim = new EngineSim(e30Engine);
  const load = new VehicleLoad(e30Load);
  sim.attach(new LoadedCrank(e30Car.map, load));
  return { sim, load, cmd: (c) => load.command({ kind: 'vehicle', ...c }) };
}
const runFor = (sim: EngineSim, seconds: number, each?: (t: number) => void): void => {
  for (let i = 0, n = Math.round(seconds / H); i < n; i++) {
    each?.(i * H);
    sim.step(Seconds(H));
  }
};

describe('13. stall', () => {
  /** Idling, the driver's own clutch floored and first engaged, then the pedal comes up over releaseS (0: dumped). */
  const release = (throttle: number, releaseS: number) => {
    const { sim, load, cmd } = engineOnCar();
    sim.start();
    cmd({ action: 'autoClutch', on: false });
    runFor(sim, 2);
    cmd({ action: 'clutch', pedal: 1 });
    runFor(sim, 0.3);
    cmd({ action: 'gear', gear: '1' });
    runFor(sim, 1);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('1');
    expect(Math.abs(sim.rpm - e30Car.map.idleRpm)).toBeLessThan(60);
    sim.pedal = throttle;
    let stalledAt: number | null = null;
    runFor(sim, 4, (t) => {
      cmd({ action: 'clutch', pedal: releaseS === 0 ? 0 : Math.max(0, 1 - t / releaseS) });
      if (stalledAt === null && sim.state !== 'running') stalledAt = t;
    });
    return { sim, load, stalledAt };
  };

  it('first gear, clutch dumped, throttle shut, a level road: the engine stalls', () => {
    const { sim, load, stalledAt } = release(0, 0);
    expect(stalledAt).not.toBeNull();
    expect(stalledAt!).toBeLessThan(1);
    expect(sim.state === 'stopping' || sim.state === 'off').toBe(true);
    expect(load.chassis.v).toBeLessThan(1);
  });

  it('the same with the throttle at 0.4 and the clutch let up over 1.5 s: the car pulls away', () => {
    const { sim, load, stalledAt } = release(0.4, 1.5);
    expect(stalledAt).toBeNull();
    expect(sim.state).toBe('running');
    expect(load.vehicle.solver.state[load.control.spec.clutch]).toBe(LOCKED);
    expect(load.chassis.v).toBeGreaterThan(3);
  });
});

describe('16. state hand-over', () => {
  // The car at 80 km/h in fourth on part throttle: a snapshot, then a new engine and a new load restored from it, as
  // the worklet and the main-thread copy hand over (Drive's loadRestore with the engine's speed).
  const fourth = e30Car.gears.find((g) => g.name === '4')!;
  const rolling = () => {
    const r = engineOnCar();
    setRolling(e30Car, r.load.vehicle, MetresPerS(80 / 3.6), fourth);
    const c = r.load.control;
    c.target = c.sleeve = c.gearIndex('4')!;
    r.sim.startImmediately();
    r.sim.rpm = CrankRpm(((80 / 3.6 / e30Car.radius[e30Car.driven[0]]!) * e30Car.axle.ratio * fourth.ratio * 30) / Math.PI);
    r.sim.pedal = 0.5;
    runFor(r.sim, 1);
    return r;
  };

  it('a second later the restored car is within 1 % of the speed of the one that went on, in the same gear, the clutch locked', () => {
    const a = rolling();
    const b = engineOnCar();
    b.sim.startImmediately();
    b.sim.rpm = a.sim.rpm;
    b.sim.pedal = a.sim.pedal;
    b.load.restore(structuredClone(a.load.snapshot()));
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
    runFor(a.sim, 1);
    runFor(b.sim, 1);
    expect(a.load.chassis.v).toBeGreaterThan(80 / 3.6);
    expect(Math.abs(b.load.chassis.v / a.load.chassis.v - 1)).toBeLessThan(0.01);
    expect(b.load.control.gearIn(b.load.vehicle.solver)).toBe('4');
    expect(b.load.vehicle.solver.state[b.load.control.spec.clutch]).toBe(a.load.vehicle.solver.state[a.load.control.spec.clutch]);
    expect(b.load.vehicle.solver.state[b.load.control.spec.clutch]).toBe(LOCKED);
  });

  it('the copy that was not stepped meanwhile is still cranking from the start: it takes the engine\'s state too', () => {
    // Drive's local copy starts with the audio thread and then waits; at the hand-over it takes the reported one.
    const a = rolling();
    const b = engineOnCar();
    b.sim.start();
    b.sim.pedal = a.sim.pedal;
    b.sim.restore(structuredClone(a.sim.snapshot()));
    expect(b.sim.state).toBe('running');
    let damperPeak = 0;
    const damper = b.load.vehicle.solver.core.springs.ids.indexOf('damper');
    runFor(a.sim, 1);
    runFor(b.sim, 1, () => (damperPeak = Math.max(damperPeak, Math.abs(b.load.vehicle.solver.springApplied[damper]!))));
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
    // A starter dragging the crank would wind the damper far past the engine's own torque.
    expect(damperPeak).toBeLessThan(peakTorque(e30Car.map).nm);
  });

  it('without the snapshot the new load starts from rest: the hand-over is what keeps the car going', () => {
    const fresh = engineOnCar();
    expect(fresh.load.chassis.v).toBe(0);
    expect(fresh.load.control.gearIn(fresh.load.vehicle.solver)).toBe('N');
  });
});

describe('17. Cardan joints', () => {
  const turn = Array.from({ length: 720 }, (_, i) => (i * 2 * Math.PI) / 720);

  it.each([3, 10, 30])('one joint at %i°: the 3D geometry gives ω₂/ω₁ = cos β/(1 − sin²β·cos²θ) to 1e-9, 1 on average over a turn', (deg) => {
    const beta = deg * RAD_PER_DEG;
    for (const t of turn) expect(Math.abs(singleJoint(Radians(t), Radians(beta)).omega - cardanRatio(Radians(t), Radians(beta)))).toBeLessThan(1e-9);
    const mean = turn.reduce((s, t) => s + singleJoint(Radians(t), Radians(beta)).omega, 0) / turn.length;
    expect(Math.abs(mean - 1)).toBeLessThan(1e-9);
  });

  it.each([3, 10, 30])('two joints at %i° with the intermediate yokes in one plane turn the output evenly to 1e-9', (deg) => {
    for (const t of turn) expect(Math.abs(twoJoints(Radians(t), Radians(deg * RAD_PER_DEG), Radians(0)) - 1)).toBeLessThan(1e-9);
  });

  // Stage K6b: the kinematics the 3D turns its shafts by (propshaft-pose.ts), which the bench and the axle draw.
  const unwrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  it.each([3, 10, 30])('the bench as drawn, one joint at %i°: its output shaft turns at cos β/(1 − sin²β·cos²θ), by its speed to 1e-9 and by its angle to 1e-6', (deg) => {
    const beta = deg * RAD_PER_DEG;
    const h = 1e-5;
    for (const t of turn) {
      expect(Math.abs(benchPose(Radians(beta), 1, Radians(0), Radians(t)).speeds[1]! - cardanRatio(Radians(t), Radians(beta)))).toBeLessThan(1e-9);
      const d = unwrap(benchPose(Radians(beta), 1, Radians(0), Radians(t + h)).angles[1]! - benchPose(Radians(beta), 1, Radians(0), Radians(t - h)).angles[1]!) / (2 * h);
      expect(Math.abs(d - cardanRatio(Radians(t), Radians(beta)))).toBeLessThan(1e-6);
    }
  });

  it('the bench as drawn, two joints at 30° in phase: the output\'s angle keeps the input\'s to 1e-9; at 90° it swings twice one joint\'s', () => {
    const beta = 30 * RAD_PER_DEG;
    const lead = unwrap(benchPose(Radians(beta), 2, Radians(0), Radians(0)).angles[2]!);
    for (const t of turn) expect(Math.abs(unwrap(benchPose(Radians(beta), 2, Radians(0), Radians(t)).angles[2]! - t - lead))).toBeLessThan(1e-9);
    const range = (f: (t: number) => number) => Math.max(...turn.map(f)) - Math.min(...turn.map(f));
    const one = range((t) => benchPose(Radians(beta), 1, Radians(0), Radians(t)).speeds[1]!);
    expect(one).toBeCloseTo(1 / Math.cos(beta) - Math.cos(beta), 6);
    expect(range((t) => benchPose(Radians(beta), 2, Radians(Math.PI / 2), Radians(t)).speeds[2]!) / one).toBeGreaterThan(1.9);
  });

  it('the E30 propshaft as drawn: two equal joint angles with the rear tube\'s yokes in one plane, the pinion even to 1e-9, the rear tube swinging 1/cos β − cos β', () => {
    const layout = propshaftLayout(driveCarById('bmw-m3-e30')!.driveline.propshaft!.points);
    const [a, b] = layout.angles;
    expect(Math.abs(a - b)).toBeLessThan(1e-9);
    // A few degrees, as a propshaft runs [the points are estimates]: a tenth of a per cent of unevenness or so.
    expect(a / RAD_PER_DEG).toBeGreaterThan(1);
    expect(a / RAD_PER_DEG).toBeLessThan(6);
    for (const t of turn) expect(Math.abs(propshaftPose(layout, Radians(t)).speeds[2] - 1)).toBeLessThan(1e-9);
    const swing = Math.max(...turn.map((t) => propshaftPose(layout, Radians(t)).speeds[1])) - Math.min(...turn.map((t) => propshaftPose(layout, Radians(t)).speeds[1]));
    expect(swing).toBeCloseTo(1 / Math.cos(a) - Math.cos(a), 8);
  });

  it('turning the intermediate yokes by 90° doubles the unevenness instead (10°: to 1 %)', () => {
    const range = (f: (t: number) => number) => Math.max(...turn.map(f)) - Math.min(...turn.map(f));
    const one = range((t) => singleJoint(Radians(t), Radians(10 * RAD_PER_DEG)).omega);
    expect(Math.abs(range((t) => twoJoints(Radians(t), Radians(10 * RAD_PER_DEG), Radians(Math.PI / 2))) / one - 2)).toBeLessThan(0.02);
  });
});

// Whole runs with the real engine at 1 ms (45 s of road in the first): longer than vitest's 5 s on a busy machine.
describe('11. the Prius power-split hybrid', () => {
  const pd = buildPowerSplitDrive('toyota-prius-xw30');
  const k = pd.kin;

  it('keeps 30·ω_MG1 + 78·ω_ring = 108·ω_engine on every step of a floored start, and never passes a motor\'s or the battery\'s limits', () => {
    const b = pd.hybrid.battery;
    let willis = 0;
    let steps = 0;
    const over: string[] = [];
    let socLo = 1;
    hybridRun(pd, { seconds: Seconds(45), observe: (r) => {
      const s = r.load.vehicle.solver;
      const c = r.load.control;
      const m = (id: string) => s.memberSpeed(s.core.members.indexOf(id));
      const e = m(ENGINE_CARRIER);
      willis = Math.max(willis, Math.abs(30 * m(MG1_ROTOR) + 78 * m(RING) - 108 * e) / Math.max(1, Math.abs(108 * e)));
      steps++;
      const lim = (name: string, nm: number, w: number, l: MotorLimits) => {
        if (Math.abs(nm) > l.maxNm + 1e-9) over.push(`${name} torque`);
        if (Math.abs(nm * w) > l.maxW + 1e-6) over.push(`${name} power`);
        if (Math.abs(w) > l.maxOmega) over.push(`${name} speed`);
      };
      lim('MG1', c.mg1Nm, c.mg1Omega, pd.mg1);
      lim('MG2', c.mg2Nm, c.mg2Omega, pd.mg2);
      if (c.batteryW > 1000 * b.maxDischargeKw + 1 || c.batteryW < -1000 * b.maxChargeKw - 1) over.push('battery');
      socLo = Math.min(socLo, c.soc);
    } });
    expect(steps).toBeGreaterThan(10000);
    expect(willis).toBeLessThan(1e-9);
    expect([...new Set(over)]).toEqual([]);
    expect(socLo).toBeGreaterThan(b.socMin - 0.005);
  }, 60_000);

  it('MG1 stands where the analytic ring speed (108/78)·ω_engine says, with the engine held at 1000 and 2000 rpm', () => {
    for (const rpm of [1000, 2000]) {
      const run = mg1Crossing(pd, CrankRpm(rpm));
      expect(run, `${rpm} rpm`).not.toBeNull();
      expect(Math.abs(run!.ringRpm - (108 / 78) * rpm), `${rpm} rpm`).toBeLessThan(0.5);
    }
    // Research §12's example, gens 1–2 share the set: engine 2000 rpm, ring 3000 rpm, MG1 −600 rpm.
    expect(k.mg1[0] * 2000 + (k.mg1[1] * 3000) / k.ring).toBeCloseTo(-600, 9);
  }, 60_000);

  it('splits the engine torque 72/28: MG1 holds 30/108 of what the car takes from the crank, the ring gets the rest', () => {
    const r = hybridRig(pd);
    const c = r.load.control;
    c.holdOmega = 2500 / RPM_PER_RAD_S;
    c.holdShare = 0.6;
    c.pedal = 0.3;
    runRig(r, Seconds(8));
    expect(r.sim.state).toBe('running');
    const s = r.load.vehicle.solver;
    const sunIndex = s.core.members.indexOf(MG1_ROTOR);
    const w0 = s.memberSpeed(sunIndex);
    r.load.readings();
    let mg1 = 0;
    let n = 0;
    runRig(r, Seconds(1), () => {
      mg1 += c.mg1Nm;
      n++;
    });
    const crank = r.load.readings().crankNm;
    // The car still gathers speed, so MG1 slows: what its rotor gives up reaches the sun too.
    const sun = -(mg1 / n) + s.core.inertia[sunIndex]! * (s.memberSpeed(sunIndex) - w0);
    // The sun holds 28 % of the crank's torque; the set's balance leaves the other 72 % to the ring.
    expect(Math.abs(sun / crank - 30 / 108)).toBeLessThan(0.01 * (30 / 108));
  }, 60_000);

  it('pulls away on MG2 alone with the engine at rest, and the floored pedal lights the engine with MG1, never cranking it', () => {
    const r = hybridRig(pd);
    r.load.control.pedal = 0.15;
    const states = new Set<string>();
    runRig(r, Seconds(8), () => void states.add(r.sim.state));
    expect([...states]).toEqual(['off']);
    expect(r.load.chassis.v * 3.6).toBeGreaterThan(15);
    expect(r.sim.rpm).toBe(0);
    r.load.control.pedal = 1;
    runRig(r, Seconds(3), () => void states.add(r.sim.state));
    expect(r.sim.state).toBe('running');
    expect(states.has('cranking')).toBe(false);
  }, 60_000);

  it('a lifted pedal brings the engine down without a surge of the car or a stall on the way', () => {
    for (const kmh of [50, 100]) {
      const r = hybridRig(pd);
      const c = r.load.control;
      c.pedal = 1;
      runRig(r, Seconds(30), () => r.load.chassis.v > kmh / 3.6);
      c.pedal = 0;
      let t = 0;
      let lowest = Number.POSITIVE_INFINITY;
      const at: number[] = [];
      runRig(r, Seconds(3), () => {
        t += r.dt;
        // While the control still wants the engine, MG1 brings it down to its target and holds it there.
        if (c.engineOn) lowest = Math.min(lowest, r.sim.rpm);
        for (const mark of [0.15, 0.5, 1]) if (at.length < 3 && Math.abs(t - mark) < r.dt / 2) at.push(r.load.chassis.v);
      });
      expect(lowest, `${kmh} km/h`).toBeGreaterThan(0.8 * pd.map.idleRpm);
      // The engine's torque dies with its throttle in tens of milliseconds; after that the car only slows. The
      // engine's spin-down energy goes into the battery, or the engine comes down more slowly: it does not drive the car.
      expect(at[1]!, `${kmh} km/h`).toBeLessThan(at[0]!);
      expect(at[2]!, `${kmh} km/h`).toBeLessThan(at[1]!);
    }
  }, 60_000);

  it('gathers speed evenly at a steady pedal: the engine and MG1 do not feed the halfshafts\' swing', () => {
    for (const pedal of [0.25, 0.3, 0.4, 0.5, 0.6, 0.8]) {
      const r = hybridRig(pd);
      const c = r.load.control;
      c.pedal = pedal;
      const v: number[] = [];
      const battery: number[] = [];
      let runs = -1;
      runRig(r, Seconds(12), () => {
        v.push(r.load.chassis.v);
        battery.push(c.batteryW / 1000);
        if (runs < 0 && r.sim.state === 'running') runs = v.length;
      });
      expect(runs, `pedal ${pedal}`).toBeGreaterThan(0);
      // Acceleration over 20 steps, and its swing within any 0.3 s once the engine has settled in.
      const accel = v.map((x, i) => (i < 20 ? 0 : (x - v[i - 20]!) / (20 * r.dt)));
      const window = Math.round(0.3 / r.dt);
      let jerk = 0;
      let swing = 0;
      for (let from = runs + Math.round(0.7 / r.dt); from + window < v.length; from += 20) {
        const spread = (of: number[]): number => {
          const w = of.slice(from, from + window);
          return Math.max(...w) - Math.min(...w);
        };
        jerk = Math.max(jerk, spread(accel));
        swing = Math.max(swing, spread(battery));
      }
      expect(jerk, `pedal ${pedal}, m/s²`).toBeLessThan(0.3);
      expect(swing, `pedal ${pedal}, kW`).toBeLessThan(15);
    }
  }, 60_000);

  it('braking after a hard pull keeps MG1 inside its speed limit, brings the engine down and gives it no fuel', () => {
    for (const soc of [0.6, 0.8]) {
      for (const kmh of [40, 60, 100, 120]) {
        for (const brake of [0.1, 0.3, 0.5, 1]) {
          const name = `${kmh} km/h, brake ${brake}, charge ${soc}`;
          const r = hybridRig(pd);
          const c = r.load.control;
          c.pedal = 1;
          runRig(r, Seconds(30), () => r.load.chassis.v > kmh / 3.6);
          c.soc = soc;
          c.pedal = 0;
          c.brake = brake;
          let mg1 = 0;
          let throttle = 0;
          let t = 0;
          let down = Number.NaN;
          runRig(r, Seconds(2), () => {
            t += r.dt;
            mg1 = Math.max(mg1, Math.abs(c.mg1Omega));
            throttle = Math.max(throttle, c.request.throttle);
            if (Number.isNaN(down) && r.sim.rpm < 1.2 * pd.map.idleRpm) down = t;
          });
          expect(mg1, name).toBeLessThan(pd.mg1.maxOmega);
          expect(throttle, name).toBe(0);
          // With room in the battery MG1 has the engine down in a second; a full one leaves it to the engine's own drag.
          if (soc < 0.7) expect(down, name).toBeLessThan(1);
        }
      }
    }
  }, 60_000);

  it('a car standing with a low battery charges it in one go and then rests its engine: the fuel does not switch on and off', () => {
    for (const brake of [0, 0.5]) {
      const r = hybridRig(pd, { soc: 0.44 });
      const c = r.load.control;
      c.brake = brake;
      let switches = 0;
      let last = -1;
      runRig(r, Seconds(60), () => {
        if (r.sim.state !== 'running') return;
        const fuel = c.request.throttle > 0 ? 1 : 0;
        if (last >= 0 && fuel !== last) switches++;
        last = fuel;
      });
      expect(switches, `brake ${brake}`).toBeLessThanOrEqual(1);
      expect(c.soc, `brake ${brake}`).toBeGreaterThan(0.49);
      expect(r.sim.state, `brake ${brake}`).toBe('off');
    }
  }, 60_000);

  it('the brake pedal stops the car and holds it: recovery only slows it, and MG2 never drives it backward', () => {
    const r = hybridRig(pd);
    const c = r.load.control;
    c.pedal = 0.5;
    runRig(r, Seconds(30), () => r.load.chassis.v > 50 / 3.6);
    c.pedal = 0;
    c.brake = 0.4;
    let vMin = 0;
    let recovered = 0;
    let driven = 0;
    let pushedBack = 0;
    let t = 0;
    runRig(r, Seconds(10), () => {
      t += r.dt;
      const v = r.load.chassis.v;
      vMin = Math.min(vMin, v);
      // MG2's mechanical power is negative while it recovers. Once the engine's torque has died away with its
      // throttle (the manifold empties in tens of milliseconds), MG2 never drives under the brake pedal: an engine
      // spinning down must not have its energy sent to the wheels against the brakes. Standing or rolling back, MG2
      // holds no torque (the control sees the speed a step late, hence a newton-metre's slack).
      const p2 = c.mg2Nm * c.mg2Omega;
      if (v > 5) recovered = Math.min(recovered, p2);
      if (t > 0.1) driven = Math.max(driven, p2);
      if (v <= 0) pushedBack = Math.max(pushedBack, Math.abs(c.mg2Nm));
    });
    expect(recovered).toBeLessThan(-10000);
    expect(driven).toBeLessThan(50);
    expect(pushedBack).toBeLessThan(1);
    // The tyres' own spring lets the body settle back a little once the wheels stand, nothing more.
    expect(vMin * 3.6).toBeGreaterThan(-1);
    expect(Math.abs(r.load.chassis.v * 3.6)).toBeLessThan(0.05);
    // Standing on the brake with nothing asked, the motors hold no torque against it.
    c.brake = 1;
    runRig(r, Seconds(1));
    expect(Math.abs(c.mg2Nm)).toBe(0);
    expect(r.load.vehicle.bus.brakeNm.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  }, 60_000);
});

// Stage K14: the Subaru Lineartronic TR580 of the Forester SJ 2.5i (src/data/gearboxes/cvt.ts). Whole runs with the
// real engine at 1 ms take a few seconds each on a busy machine.
describe('10. the variator', () => {
  const cd = buildCvtDrive('subaru-forester-sj');
  const v = cd.variator;
  const reduction = reductionRatio(cd.desc);
  const sp = (run: CvtRun) => run.rig.load.control.spec;

  it('keeps the chain\'s length over the whole range (1e-6 relative), and the sheaves move by 2·Δr·tan λ', () => {
    const L = variatorLength(v);
    const { low, high } = ratioLimits(v);
    let last = -Infinity;
    for (let k = 0; k <= 200; k++) {
      const i = low * (high / low) ** (k / 200);
      const p = variatorPose(v, i);
      expect(Math.abs(p.length / L - 1)).toBeLessThan(1e-6);
      expect(Math.abs(beltLength(p.rp, p.rs, v.centre) / L - 1)).toBeLessThan(1e-6);
      expect(Math.abs(p.ratio / i - 1)).toBeLessThan(1e-9);
      // A smaller ratio: the primary's sheave closes in and the chain climbs, the secondary's opens.
      expect(p.primaryShift).toBeGreaterThan(last);
      last = p.primaryShift;
      const t = 2 * Math.tan((v.sheaveHalfAngle * Math.PI) / 180);
      expect(p.primaryShift).toBeCloseTo(t * (p.rp - v.rMin), 9);
      expect(p.secondaryShift).toBeCloseTo(t * (p.rs - v.rMin), 9);
    }
  });

  it('reaches the TR580\'s published 3.581–0.570 with its reduction pair', () => {
    const { low, high } = ratioLimits(v);
    expect((low * reduction).toFixed(3)).toBe('3.581');
    expect((high * reduction).toFixed(3)).toBe('0.570');
    expect(cd.gearbox.published.ratios).toEqual([3.581, 0.57]);
  });

  it('holds ω_p = i·ω_s while the ratio moves, and slips past its capacity', () => {
    const d = mergeDrafts(
      { members: [{ id: 'p', inertia: KilogramSquareMetres(0.05) }, { id: 's', inertia: KilogramSquareMetres(0.3) }, { id: 'a', inertia: KilogramSquareMetres(0) }], links: [[['a', 1], ['p', -1]]], springs: [], elements: [], prefer: ['p', 's'], drag: null, meshes: [] },
      { ...variatorDraft({ variator: { ...v, primary: 'p', secondary: 's' } }, 1), losses: [] },
    );
    const core = buildCore(d);
    const s = new DrivetrainSolver(core);
    const e = elementIndex(core, 'variator');
    const pi = memberIndex(core, 'p');
    const si = memberIndex(core, 's');
    s.ratio[e] = 2.5;
    s.command[e] = 200;
    s.phiDot[0] = 250;
    s.phiDot[1] = 100;
    s.memberTorque[pi] = 80;
    for (let k = 0; k < 3000; k++) {
      s.ratioRate[e] = ratioRate(s.ratio[e], 0.5, 2, Seconds(0.1), Seconds(H));
      s.step(Seconds(H));
      expect(s.state[e]).toBe(LOCKED);
      expect(Math.abs(s.memberSpeed(pi) - s.ratio[e] * s.memberSpeed(si))).toBeLessThan(1e-9 * s.memberSpeed(pi));
    }
    expect(s.ratio[e]).toBeLessThan(0.6);
    // The torque on the secondary is i times the primary's: what the primary pushes in, the secondary passes on.
    s.memberTorque[si] = -1000;
    s.command[e] = 50;
    for (let k = 0; k < 30; k++) s.step(Seconds(H));
    expect(s.state[e]).toBe(SLIP);
    expect(Math.abs(s.torque[e]!)).toBeCloseTo(50, 6);
  });

  it('at full throttle in "sport" holds the revs within ±150 of the target while the car gathers speed and the sheaves move, the chain\'s length the same', () => {
    const run = cvtRun(cd, { mode: 'sport', seconds: Seconds(30), every: Seconds(0.005) });
    const sp = run.rig.load.control.spec;
    const top = sp.ratioHigh * sp.reduction;
    const from = run.samples.findIndex((x) => x.t > 0 && Math.abs(x.rpm - x.targetRpm) < 150);
    expect(from).toBeGreaterThan(0);
    const held = run.samples.slice(from).filter((x) => x.overall > top * 1.001);
    expect(held.length).toBeGreaterThan(1000);
    for (const x of held) expect(Math.abs(x.rpm - x.targetRpm), `${x.t.toFixed(2)} s`).toBeLessThan(150);
    // The target is the engine's peak power, and the car keeps gathering speed while the ratio falls.
    expect(sp.powerOmega * 30 / Math.PI).toBeGreaterThan(5500);
    const first = held[0]!;
    const last = held[held.length - 1]!;
    expect(last.kmh - first.kmh).toBeGreaterThan(80);
    expect(first.overall - last.overall).toBeGreaterThan(1.5);
    expect(last.primaryShift - first.primaryShift).toBeGreaterThan(5);
    expect(first.secondaryShift - last.secondaryShift).toBeGreaterThan(5);
    const L = variatorLength(v);
    for (const x of run.samples) expect(Math.abs(x.length / L - 1)).toBeLessThan(1e-6);
    // The clamp kept the chain from slipping.
    for (const x of held) expect(Math.abs(x.beltNm)).toBeLessThanOrEqual(x.capacityNm);
  }, 120_000);

  it('at part throttle in "eco" settles on the line\'s revs without hunting', () => {
    // Pedal straight to the engine, the ratio regulating the revs: the driveline's 5 Hz mode must not be fed. The
    // revs climb in the lowest ratio, reach the line's speed and stay there while the car gathers speed.
    for (const pedal of [0.3, 0.5]) {
      const run = cvtRun(cd, { mode: 'eco', pedal, seconds: Seconds(20), every: Seconds(0.01) });
      const after = run.samples.filter((x) => x.t > 0);
      const reached = after.findIndex((x) => Math.abs(x.rpm / x.targetRpm - 1) < 0.03);
      expect(reached, `pedal ${pedal}`).toBeGreaterThan(0);
      // Peak to peak in each second from the first arrival on: a swing, not a hunt, and gone after 16 s: at pedal 0.3
      // the arrival itself takes 8 s, and from 12 s on each second leaves under three quarters of the swing.
      for (let from = after[reached]!.t; from + 1 <= 20; from = Seconds(from + 1)) {
        const w = after.filter((x) => x.t >= from && x.t < from + 1).map((x) => x.rpm);
        const swing = Math.max(...w) - Math.min(...w);
        expect(swing, `pedal ${pedal}, ${from.toFixed(1)} s`).toBeLessThan(from >= 16 ? 30 : 300);
      }
      const end = after[after.length - 1]!;
      expect(Math.abs(end.rpm / end.targetRpm - 1), `pedal ${pedal}`).toBeLessThan(0.01);
      expect(end.overall).toBeGreaterThan(sp(run).ratioHigh * sp(run).reduction);
      expect(end.kmh - after[reached]!.kmh, `pedal ${pedal}`).toBeGreaterThan(15);
    }
  }, 120_000);

  it('in "eco" runs the engine on the line it aims at: near full load, giving the power the pedal stands for', () => {
    for (const pedal of [0.25, 0.3, 0.5, 0.7]) {
      const run = cvtRun(cd, { mode: 'eco', pedal, seconds: Seconds(30), every: Seconds(0.01) });
      const end = run.samples[run.samples.length - 1]!;
      expect(end.rpm / end.targetRpm, `pedal ${pedal}`).toBeCloseTo(1, 2);
      // The last step's torque at its speed: LINE_SHARE of the full load, and the pedal's share of the peak power.
      const now = brakeTorque(cd.map, end.rpm, end.charge);
      const load = now / brakeTorque(cd.map, end.rpm, 1);
      expect(load, `pedal ${pedal}`).toBeGreaterThan(0.8);
      expect(load, `pedal ${pedal}`).toBeLessThan(0.9);
      expect((now * end.rpm * Math.PI) / 30 / (pedal * sp(run).powerW), `pedal ${pedal}`).toBeCloseTo(1, 1);
      // Nothing surges on the way: the acceleration's swing within 0.3 s, once the converter is locked.
      const after = run.samples.filter((x) => x.t > 2.2);
      const accel = after.map((x, i) => (i < 5 ? 0 : (x.kmh - after[i - 5]!.kmh) / 3.6 / 0.05));
      for (let from = 5; from + 30 < accel.length; from += 5) {
        const w = accel.slice(from, from + 30);
        expect(Math.max(...w) - Math.min(...w), `pedal ${pedal}, ${after[from]!.t.toFixed(1)} s`).toBeLessThan(1);
      }
    }
  }, 120_000);

  it('a steady 90 km/h in "eco" brings the chain to the overdrive, the published 0.570, with the engine under 2000 rpm', () => {
    const run = cvtRun(cd, { mode: 'eco', pedal: 0.5, cruiseKmh: KmPerH(90), seconds: Seconds(30), every: Seconds(0.02) });
    const cruise = run.samples.filter((x) => x.t > 18);
    for (const x of cruise) {
      expect(Math.abs(x.kmh - 90), `${x.t.toFixed(1)} s`).toBeLessThan(1.5);
      expect(x.overall.toFixed(3)).toBe('0.570');
      expect(x.rpm).toBeLessThan(2000);
      expect(x.rp).toBeCloseTo(75.2, 1);
    }
  }, 60_000);

  it('in "7 steps" holds one fixed ratio at a time and the revs drop at every shift up', () => {
    const run = cvtRun(cd, { mode: 'steps', seconds: Seconds(30), every: Seconds(0.01) });
    const steps = run.rig.load.control.spec.stepRatios;
    expect(steps).toHaveLength(7);
    const on = run.samples.filter((x) => x.t > 0 && steps.some((r) => Math.abs(x.overall / r - 1) < 0.002));
    expect(on.length / run.samples.filter((x) => x.t > 0).length).toBeGreaterThan(0.85);
    const used = new Set(on.map((x) => steps.findIndex((r) => Math.abs(x.overall / r - 1) < 0.002)));
    expect(used.size).toBeGreaterThanOrEqual(4);
    // Each change of step lowers the revs by about the step: the engine falls from near its shift speed.
    let drops = 0;
    for (let k = 1; k < run.samples.length; k++) if (run.samples[k]!.rpm < run.samples[k - 1]!.rpm - 20) drops++;
    expect(drops).toBeGreaterThan(10);
  }, 120_000);
});
