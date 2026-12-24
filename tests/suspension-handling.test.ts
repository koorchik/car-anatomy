// The free car and its driver (stage P12a; suspensions plan, tests of suspension-handling): the linear limit against the
// bicycle model, the skidpad's understeer gradient and limit, the step, the compliance, and the free car settling where
// the prescribed mode says a steady turn settles.

import { describe, expect, it, vi } from 'vitest';
import { pageCar, suspensionPage, SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { Degrees, G, Gravities, MetresPerS2, Milliseconds, RAD_PER_DEG, Seconds } from '../src/shared/units.ts';
import { TYPICAL_RWD } from '../src/suspension-designer/page-cars.ts';
import { handlingBaseDesign, ROLL_HOT_HATCH, rollChassis, rollSpec, sceneCarOf } from '../src/suspension-designer/roll-cars.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { CirclePath, PathFollower, SpeedController } from '../src/suspension/driver.ts';
import { bicycleModel, COMPLIANCE_ILLUSTRATIVE, type LinearTyres } from '../src/suspension/free-car.ts';
import { freeCarOf } from '../src/suspension/own-tyres.ts';
import { runSkidpad, SAMPLE_EVERY_S, SkidpadRun, SKIDPAD_RADIUS_M } from '../src/suspension/skidpad.ts';
import { settle } from '../src/suspension/statics.ts';
import { withAxle } from '../src/suspension-designer/design.ts';
import { BrakeTurnRun } from '../src/suspension/brake-turn.ts';
import { MooseRun, mooseTrack, MooseSearch, MOOSE_DRIVER, MOOSE_START_KMH } from '../src/suspension/moose.ts';
import { crossing, runStepSteer, STEP_AY, STEP_SPEED_MS } from '../src/suspension/step-steer.ts';
import {
  GM_DO_BRASIL_1_SHARES, UndersteerBreakdown, UNDERSTEER_TERMS, type UndersteerBreakdownResult,
} from '../src/suspension/understeer-breakdown.ts';

const rwd = rollChassis(rollSpec(TYPICAL_RWD, null));
const hotHatch = rollChassis(rollSpec(ROLL_HOT_HATCH, null));
/** The semi-trailing page's E30: rear arms whose side-view lines are steep, so a force along the road that is put
 *  through the wrong point of the arm lifts or squats the body hard. */
const w201 = rollChassis(rollSpec(pageCar(suspensionPage('multilink')!, 'mercedes-190-w201')!.design, 'mercedes-190-w201'));
const e30 = rollChassis(rollSpec(pageCar(suspensionPage('semi-trailing')!, 'bmw-325i-e30')!.design, 'bmw-325i-e30'));
/** Cornering stiffness of one tyre front and rear, N/rad: a typical road tyre's 15–25 per radian of its load. */
const LINEAR: LinearTyres = { cornering: [55000, 75000], longitudinal: 120000 };

const skidpads = new Map<string, ReturnType<typeof runSkidpad>>();
const skidpad = (name: 'rwd' | 'hot hatch' | 'e30', dt = 0.001) => {
  const key = `${name} ${dt}`;
  if (!skidpads.has(key)) skidpads.set(key, runSkidpad(name === 'rwd' ? rwd : name === 'e30' ? e30 : hotHatch, { dt: Seconds(dt) }));
  return skidpads.get(key)!;
};

describe('the linear limit', () => {
  it('has the understeer gradient of the bicycle model, W_f/C_f − W_r/C_r', () => {
    const { result } = runSkidpad(rwd, { car: { linear: LINEAR }, maxG: Gravities(0.5) });
    const k = bicycleModel(rwd, LINEAR, 20).gradient;
    expect(k).toBeGreaterThan(0.5 * RAD_PER_DEG);
    expect(result.gradient / k).toBeGreaterThan(0.95);
    expect(result.gradient / k).toBeLessThan(1.05);
    // The understeer angle starts from nothing: δ = L/R + K·a_y.
    expect(Math.abs(result.intercept)).toBeLessThan(0.05 * k);
  });

  it('turns into a step of steer at 100 km/h as the characteristic polynomial says', () => {
    const u = 100 / 3.6;
    const bm = bicycleModel(rwd, LINEAR, u);
    // About 1 Hz of yaw at 100 km/h, damped (docs/research/suspensions.md, 5).
    expect(bm.omegaN / (2 * Math.PI)).toBeGreaterThan(0.7);
    expect(bm.omegaN / (2 * Math.PI)).toBeLessThan(2);
    const car = freeCarOf(rwd, { linear: LINEAR });
    car.place(0, 0, 0, u, 0);
    const speed = new SpeedController();
    // The bicycle model in time: ṙ + B·ṙ… written as its two first-order equations.
    const m = rwd.massKg;
    const iz = rwd.inertia.izz;
    const { a, b } = rwd;
    const cf = 2 * LINEAR.cornering[0];
    const cr = 2 * LINEAR.cornering[1];
    const steer = 0.5 * RAD_PER_DEG;
    const dt = 0.001;
    let v = 0;
    let r = 0;
    let worst = 0;
    let peakFree = 0;
    let peakRef = 0;
    for (let k = 0; k < 3000; k++) {
      const d = k * dt >= 0.2 ? steer : 0;
      car.steer = d;
      car.setDrive(speed.accel(u, 0, car.u, dt));
      car.step(dt);
      const fyf = -cf * ((v + a * r) / u - d);
      const fyr = -cr * ((v - b * r) / u);
      v += dt * ((fyf + fyr) / m - u * r);
      r += dt * ((a * fyf - b * fyr) / iz);
      worst = Math.max(worst, Math.abs(car.r - r));
      peakFree = Math.max(peakFree, car.r);
      peakRef = Math.max(peakRef, r);
    }
    const steady = bm.yawGain * steer;
    // The closed-form steady gain is the one the integrated model reaches.
    expect(r / steady).toBeCloseTo(1, 3);
    expect(worst / steady).toBeLessThan(0.05);
    expect(Math.abs(car.r / steady - 1)).toBeLessThan(0.05);
    // The overshoot of a car with this damping ratio, in both.
    expect(Math.abs(peakFree / peakRef - 1)).toBeLessThan(0.05);
  });
});

describe('the skidpad', () => {
  it('drives Car and Driver’s 300 ft circle', () => {
    expect(SKIDPAD_RADIUS_M).toBeCloseTo(45.72, 2);
    const { run, result } = skidpad('rwd');
    // The driver holds the circle while the tyres can: up to 0.6 g, on the way to the limit.
    const tr = run.trace;
    for (let k = 0; k * SAMPLE_EVERY_S < result.limitT; k++) if (tr.ay[k]! < 0.6 * G) expect(Math.abs(tr.offset[k]!)).toBeLessThan(0.5);
  });

  it('gives an understeer gradient and a limit', () => {
    for (const name of ['rwd', 'hot hatch'] as const) {
      const { result } = skidpad(name);
      const chassis = name === 'rwd' ? rwd : hotHatch;
      expect(result.gradient).toBeGreaterThan(0);
      expect(result.gradient).toBeLessThan(6 * RAD_PER_DEG);
      expect(result.end === 'wide' || result.end === 'spin').toBe(true);
      // The limit is below the steady estimate of the designer, which takes each axle's peak side force with nothing
      // asked of the tyres along the road: on the skidpad they also drive the car against the cornering drag.
      const estimate = evaluateChassis(chassis.spec).skidpadAcc;
      expect(result.limitAy).toBeLessThan(estimate);
      expect(result.limitAy).toBeGreaterThan(0.75 * estimate);
    }
    // The hot hatch with 62 % in front understeers more than the typical rear-driven car with 52 %.
    expect(skidpad('hot hatch').result.gradient).toBeGreaterThan(skidpad('rwd').result.gradient);
  });

  it('gives the same run at 1/3000 and 1/1000 s', () => {
    for (const name of ['rwd', 'hot hatch', 'e30'] as const) {
      const fine = skidpad(name, 1 / 3000).result;
      const coarse = skidpad(name, 1 / 1000).result;
      expect(Math.abs(fine.gradient / coarse.gradient - 1)).toBeLessThan(0.01);
      expect(Math.abs(fine.limitAy / coarse.limitAy - 1)).toBeLessThan(0.01);
    }
  });

  it('keeps every wheel on the road while the lateral acceleration rises slowly, on every page car', () => {
    // Over the range the gradient is read on the car is close to a steady turn at each moment: a wheel's load follows
    // the lateral transfer, a small fraction of its static load per sample (what is left of the throttle's jolt at the
    // start of the rise dies out at a few per cent). A wheel hopping off the road and back, as the semi-trailing arms
    // did when the wheels' own spin-up was put through the brake's point of the arm, is the model feeding itself.
    for (const page of SUSPENSION_PAGES) {
      for (const car of page.cars) {
        const chassis = rollChassis(rollSpec(car.design, car.link.car));
        const { run } = runSkidpad(chassis, { maxG: Gravities(0.5) });
        const tr = run.trace;
        let worst = 0;
        let least = Infinity;
        for (let k = 1; k < tr.n && tr.ay[k]! < 0.45 * G; k++) {
          if (tr.ayFiltered[k]! < 0.1 * G) continue;
          for (let i = 0; i < 4; i++) {
            const staticN = chassis.corners[i]!.staticN;
            worst = Math.max(worst, Math.abs(tr.fz[4 * k + i]! - tr.fz[4 * (k - 1) + i]!) / staticN);
            least = Math.min(least, tr.fz[4 * k + i]! / staticN);
          }
        }
        expect(least, car.link.car).toBeGreaterThan(0.2);
        expect(worst, car.link.car).toBeLessThan(0.05);
      }
    }
    // A skidpad run per page car: the time grows with every car a page adds.
  }, 60_000);

  it('rises slowly enough to be nearly a steady turn', () => {
    // The speed on the circle grows as √a_y, so the slow rise also accelerates the car along (0.17 g at 0.1 g): half
    // the rate moves the gradient and the limit by a few per cent (docs/suspension-model.md), and no more.
    for (const name of ['rwd', 'hot hatch'] as const) {
      const fast = skidpad(name).result;
      const slow = runSkidpad(name === 'rwd' ? rwd : hotHatch, { rampGPerS: 0.025 }).result;
      expect(Math.abs(fast.gradient / slow.gradient - 1), name).toBeLessThan(0.07);
      expect(Math.abs(fast.limitAy / slow.limitAy - 1), name).toBeLessThan(0.06);
    }
  });

  it('turns as a steady turn of the prescribed mode does', () => {
    // On the way up the car is in a steady turn at each moment: its roll and loads are settle()'s.
    const { run } = skidpad('rwd');
    const tr = run.trace;
    const k = Array.from(tr.ay.subarray(0, tr.n)).findIndex((a) => a > 0.4 * G);
    const s = settle(rwd, MetresPerS2(tr.ay[k]!));
    expect(tr.roll[k]! / s.roll).toBeGreaterThan(0.95);
    expect(tr.roll[k]! / s.roll).toBeLessThan(1.05);
    // Each axle's lateral load transfer; the loads themselves differ by the fore-aft transfer of the drive the free car
    // needs against its cornering drag, which a steady turn of the prescribed mode has not.
    for (const axle of [0, 2]) {
      const free = (tr.fz[4 * k + axle + 1]! - tr.fz[4 * k + axle]!) / 2;
      const steady = (s.fz[axle + 1]! - s.fz[axle]!) / 2;
      expect(free / steady).toBeGreaterThan(0.96);
      expect(free / steady).toBeLessThan(1.04);
    }
  });

  it('adds understeer through the compliance as much as the front wheels’ side force turns them', () => {
    const without = runSkidpad(hotHatch, { car: { compliance: null } }).result.gradient;
    const added = skidpad('hot hatch').result.gradient - without;
    // Each front wheel takes about half the front axle's side force: δ_c = C·m·a_y·(b/L)/2.
    const expected = (COMPLIANCE_ILLUSTRATIVE.steerPerN[0] * hotHatch.massKg * G * hotHatch.frontShare) / 2;
    expect(added).toBeGreaterThan(0.6 * expected);
    expect(added).toBeLessThan(1.2 * expected);
  });

  it('steers the rear wheels as the share asks', () => {
    // Rear wheels turned with the front ones (in phase) take understeer in; against them, oversteer.
    const base = skidpad('rwd').result.gradient;
    const inPhase = runSkidpad(rwd, { car: { rearSteerShare: 0.1 }, maxG: Gravities(0.45) }).result.gradient;
    const against = runSkidpad(rwd, { car: { rearSteerShare: -0.1 }, maxG: Gravities(0.45) }).result.gradient;
    expect(inPhase).toBeGreaterThan(base);
    expect(against).toBeLessThan(base);
  });

  it('is computed in portions that give the same run', () => {
    const run = new SkidpadRun(rwd);
    while (!run.advance(Milliseconds(0.5)));
    const whole = skidpad('rwd').run;
    expect(run.trace.n).toBe(whole.trace.n);
    expect(run.result()).toEqual(whole.result());
    expect(run.seconds).toBeCloseTo((run.trace.n - 1) * SAMPLE_EVERY_S, 9);
  });

  it('runs fast enough for the main thread', () => {
    // Suspensions plan, the time budget: the free mode with four Magic Formula tyres ≤ 8 µs a step (with margin here).
    const car = freeCarOf(rwd);
    car.place(0, 0, 0, 20, 0.3);
    car.steer = 0.06;
    for (let k = 0; k < 2000; k++) car.step(0.001);
    const n = 20000;
    const t0 = performance.now();
    for (let k = 0; k < n; k++) car.step(0.001);
    const us = ((performance.now() - t0) / n) * 1000;
    expect(us).toBeLessThan(30);
  });
});

describe('the driver', () => {
  it('finds where a car stands off a circle', () => {
    const path = new CirclePath(0, 10, 10);
    const at = path.locate(0, -1, { s: 0, offset: 0 });
    expect(at.s).toBeCloseTo(0, 9);
    expect(at.offset).toBeCloseTo(1, 9);
    const p = path.point(Math.PI * 5, new Float64Array(2));
    expect(p[0]).toBeCloseTo(10, 9);
    expect(p[1]).toBeCloseTo(10, 9);
  });

  it('steers no faster than its hands', () => {
    const f = new PathFollower(2.6, 1.3);
    f.reset(0);
    const path = new CirclePath(0, 5, 5);
    const steer = f.update(path, 0, 0, 0, 10, 0, 0.01);
    expect(Math.abs(steer)).toBeLessThanOrEqual(f.params.steerRateRad * 0.01 + 1e-12);
  });
});

describe('the handling scene', () => {
  it('is on the suspension pages', async () => {
    const { SCENES } = await import('../src/ui/suspensions/scenes.ts');
    expect(SCENES).toContain('handling');
  });

  it('keeps the car still and moves the ground under it as the car moves on the plane', async () => {
    const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    const THREE = await import('three');
    const { HandlingModel, newHandlingFrame } = await import('../src/scene/suspension/handling-model.ts');
    const { designCorner } = await import('../src/suspension-designer/page-cars.ts');
    const { factorySetup, resolveCorner } = await import('../src/suspension/setup.ts');
    const { steadyRoll } = await import('../src/suspension/roll.ts');
    const corner = (end: 'F' | 'R') => {
      const c = designCorner(TYPICAL_RWD, end);
      return resolveCorner(c, factorySetup(c));
    };
    const model = new HandlingModel({
      roll: {
        chassis: rwd,
        axles: [
          { which: 'front', corner: corner('F'), barMm: 22 },
          { which: 'rear', corner: corner('R'), barMm: 16 },
        ],
      },
      circle: { x: 0, y: SKIDPAD_RADIUS_M, radiusM: SKIDPAD_RADIUS_M },
    });
    const frame = newHandlingFrame(steadyRoll(rwd, MetresPerS2(0.5 * G))!);
    frame.x = 12;
    frame.y = 3;
    frame.yaw = 0.4;
    model.update(frame);
    model.group.updateMatrixWorld(true);
    // The circle's centre, (0, R) on the plane, is drawn where it lies in the car's frame: scene = (y, z, x)·10.
    let ring: InstanceType<typeof THREE.Mesh> | null = null;
    model.group.traverse((o) => {
      const m = o as InstanceType<typeof THREE.Mesh>;
      if (m.isMesh && m.geometry.type === 'RingGeometry' && !ring) ring = m;
    });
    expect(ring).not.toBeNull();
    const p = (ring! as InstanceType<typeof THREE.Mesh>).getWorldPosition(new THREE.Vector3());
    const dx = 0 - frame.x;
    const dy = SKIDPAD_RADIUS_M - frame.y;
    const fx = Math.cos(frame.yaw) * dx + Math.sin(frame.yaw) * dy;
    const fy = -Math.sin(frame.yaw) * dx + Math.cos(frame.yaw) * dy;
    expect(p.x).toBeCloseTo(fy * 10, 6);
    expect(p.z).toBeCloseTo(fx * 10, 6);
    expect(model.car.group.position.length()).toBe(0);
    model.dispose();
    vi.unstubAllGlobals();
  });

  it('draws every page car, or the typical car in its place, with finite geometry', async () => {
    // The stage frames the model by its bounding box: a NaN in any position spoils the camera and the console. A car
    // the 3D cannot draw (the Tatra 11's front beam) gives way to the page's typical car, as the scene does.
    const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    const THREE = await import('three');
    const { HandlingModel, newHandlingFrame } = await import('../src/scene/suspension/handling-model.ts');
    const { designCorner } = await import('../src/suspension-designer/page-cars.ts');
    const { factorySetup, resolveCorner } = await import('../src/suspension/setup.ts');
    const { steadyRoll } = await import('../src/suspension/roll.ts');
    for (const page of SUSPENSION_PAGES) {
      // A solid-axle page (stage P6b) offers its axle's rig and the roll scene, a twist-beam page (stage P6a) its beam's
      // travel and the roll scene, not this one.
      if (page.solid || page.beam) continue;
      for (const choice of [null, ...page.cars]) {
        const shown = sceneCarOf(page, choice, handlingBaseDesign(page));
        expect(shown.substituted === null, choice?.link.car).toBe(choice === null || choice.link.car !== 'tatra-11');
        const id = shown.car?.link.car ?? null;
        const chassis = rollChassis(rollSpec(shown.design, id));
        const corner = (end: 'F' | 'R') => {
          const c = designCorner(shown.design, end);
          return resolveCorner(c, factorySetup(c));
        };
        const model = new HandlingModel({
          roll: {
            chassis,
            axles: [
              { which: 'front', corner: corner('F'), barMm: 22 },
              { which: 'rear', corner: corner('R'), barMm: 16 },
            ],
          },
          circle: { x: 0, y: SKIDPAD_RADIUS_M, radiusM: SKIDPAD_RADIUS_M },
        });
        model.update(newHandlingFrame(steadyRoll(chassis, MetresPerS2(0.5 * G))!));
        const bad: string[] = [];
        model.group.traverse((o) => {
          const position = (o as InstanceType<typeof THREE.Mesh>).geometry?.attributes?.position;
          if (position && Array.from(position.array as ArrayLike<number>).some((v) => !Number.isFinite(v))) bad.push(String(o.userData.part ?? o.name));
        });
        expect(bad, `${page.id} ${id}`).toEqual([]);
        model.dispose();
      }
    }
    vi.unstubAllGlobals();
    // One model per page car: the list grows with the pages.
  }, 30_000);
});

describe('the understeer breakdown (stage P12b)', () => {
  const breakdowns = new Map<string, UndersteerBreakdownResult>();
  const breakdown = (name: 'hot hatch' | 'w201') => {
    if (!breakdowns.has(name)) breakdowns.set(name, new UndersteerBreakdown(name === 'hot hatch' ? hotHatch : w201).finish());
    return breakdowns.get(name)!;
  };

  it('adds up to the whole gradient the skidpad gives', () => {
    // The shares telescope by construction; what is checked is that the breakdown's whole car is the skidpad's car.
    for (const name of ['hot hatch', 'w201'] as const) {
      const b = breakdown(name);
      const sum = UNDERSTEER_TERMS.reduce((s, term) => s + b.shares[term], 0);
      expect(Math.abs(sum / b.total - 1), name).toBeLessThan(1e-9);
      const skid = skidpad(name === 'hot hatch' ? 'hot hatch' : 'rwd').result.gradient;
      if (name === 'hot hatch') expect(Math.abs(b.total / skid - 1)).toBeLessThan(0.05);
    }
  });

  it('gives every term the sign GM do Brasil found on its vehicle 1', () => {
    // Vilela & Barbosa 2011, Table 3, vehicle 1: the tyres with the load transfer, the aligning moment, the compliance
    // and the kinematic steer each add understeer. The camber on roll is not in their table; on a strut it adds too.
    const { shares } = breakdown('hot hatch');
    for (const term of UNDERSTEER_TERMS) expect(shares[term], term).toBeGreaterThan(0);
    expect(GM_DO_BRASIL_1_SHARES.tyres).toBeGreaterThan(0);
    expect(GM_DO_BRASIL_1_SHARES.aligning).toBeGreaterThan(0);
    expect(GM_DO_BRASIL_1_SHARES.compliance).toBeGreaterThan(0);
    expect(GM_DO_BRASIL_1_SHARES.kinematic).toBeGreaterThan(0);
  });

  it('has the illustrative compliance give the share GM do Brasil measured, within 10 points', () => {
    // COMPLIANCE_ILLUSTRATIVE is fitted on the macpherson page's typical car (free-car.ts): 1.95 of 3.92°/g there.
    const b = breakdown('hot hatch');
    expect(GM_DO_BRASIL_1_SHARES.compliance).toBeCloseTo(1.95 / 3.92, 6);
    expect(Math.abs(b.shares.compliance / b.total - GM_DO_BRASIL_1_SHARES.compliance)).toBeLessThan(0.1);
  });

  // The plan asks every share within 10 points of vehicle 1's. The compliance is the only number fitted; the rest come
  // from the car, and the typical geometry steers its wheels some 0.3°/g on roll where GM do Brasil's car steered them
  // 1.21°/g, so the tyres' share is twice theirs and the kinematic steer's a quarter. Fitting the roll steer would be
  // inventing geometry (suspensions plan, risks): this expectation fails on purpose until a car with measured kinematics
  // stands on the page.
  it.fails('gives every share within 10 points of GM do Brasil’s vehicle 1', () => {
    const b = breakdown('hot hatch');
    const share = (v: number) => v / b.total;
    expect(Math.abs(share(b.shares.tyres) - GM_DO_BRASIL_1_SHARES.tyres)).toBeLessThan(0.1);
    expect(Math.abs(share(b.shares.compliance) - GM_DO_BRASIL_1_SHARES.compliance)).toBeLessThan(0.1);
    expect(Math.abs(share(b.shares.rollSteer + b.shares.camber) - GM_DO_BRASIL_1_SHARES.kinematic)).toBeLessThan(0.1);
  });

  it('is computed in portions that give the same numbers', () => {
    const portions = new UndersteerBreakdown(hotHatch);
    while (!portions.advance(0.5));
    expect(portions.result()).toEqual(breakdown('hot hatch'));
  });
});

describe('the step steer, ISO 7401 (stage P12b)', () => {
  const steps = new Map<string, ReturnType<typeof runStepSteer>>();
  const step = (name: 'rwd' | 'linear') => {
    if (!steps.has(name)) steps.set(name, runStepSteer(rwd, name === 'linear' ? { car: { linear: LINEAR } } : {}));
    return steps.get(name)!;
  };

  it('turns the wheels from 10 to 90 % within 0.15 s, to the angle of 4 m/s² at 100 km/h', () => {
    const { result } = step('rwd');
    expect(STEP_SPEED_MS).toBeCloseTo(100 / 3.6, 9);
    expect(result.steerRise).toBeLessThanOrEqual(0.15);
    expect(result.steerRise).toBeGreaterThan(0.05);
    expect(Math.abs(result.ay / STEP_AY - 1)).toBeLessThan(0.03);
  });

  it('reads the response time as the standard defines it: from half the steer to 90 % of the steady yaw rate', () => {
    const { run, result } = step('rwd');
    const dt = run.dt;
    // Straight from the recorded steps, without the run's helpers.
    let half = Number.NaN;
    let reach = Number.NaN;
    let peak = 0;
    let peakT = 0;
    for (let k = 1; k < run.steerAt.length; k++) {
      if (Number.isNaN(half) && run.steerAt[k]! >= 0.5 * result.steer) half = k * dt;
      if (Number.isNaN(reach) && run.yawAt[k]! >= 0.9 * result.yawRate) reach = k * dt;
      if (run.yawAt[k]! > peak) {
        peak = run.yawAt[k]!;
        peakT = k * dt;
      }
    }
    expect(Math.abs(result.responseTime - (reach - half))).toBeLessThan(2 * dt);
    expect(Math.abs(result.peakTime - (peakT - half))).toBeLessThan(2 * dt);
    expect(result.overshoot).toBeCloseTo(peak / result.yawRate - 1, 6);
    // A road car answers in a fifth of a second or so (docs/research/suspensions.md, 5).
    expect(result.responseTime).toBeGreaterThan(0.05);
    expect(result.responseTime).toBeLessThan(0.4);
  });

  it('answers as the bicycle model does in the linear limit', () => {
    const { run, result } = step('linear');
    // The bicycle model driven by the same steer, at the speed the run had (two first-order equations, as above).
    const m = rwd.massKg;
    const iz = rwd.inertia.izz;
    const { a, b } = rwd;
    const cf = 2 * LINEAR.cornering[0];
    const cr = 2 * LINEAR.cornering[1];
    const u = STEP_SPEED_MS;
    const dt = run.dt;
    const yaw = new Float32Array(run.steerAt.length);
    let v = 0;
    let r = 0;
    for (let k = 1; k < yaw.length; k++) {
      const d = run.steerAt[k]!;
      const fyf = -cf * ((v + a * r) / u - d);
      const fyr = -cr * ((v - b * r) / u);
      v += dt * ((fyf + fyr) / m - u * r);
      r += dt * ((a * fyf - b * fyr) / iz);
      yaw[k] = r;
    }
    const steady = yaw[yaw.length - 1]!;
    const half = crossing(run.steerAt, 0.5 * result.steer, dt);
    const reference = crossing(yaw, 0.9 * steady, dt, half) - half;
    expect(Math.abs(result.responseTime / reference - 1)).toBeLessThan(0.05);
    expect(Math.abs(result.yawRate / steady - 1)).toBeLessThan(0.03);
  });
});

describe('the moose test, ISO 3888-2 (stage P12b)', () => {
  it('lays out the track of the standard', () => {
    const track = mooseTrack(1.8);
    expect(track.lengthM).toBeCloseTo(61, 9);
    const [l1, l3, l5] = track.lanes;
    expect(l1.yHi - l1.yLo).toBeCloseTo(1.1 * 1.8 + 0.25, 9);
    expect(l3.yHi - l3.yLo).toBeCloseTo(1.8 + 1, 9);
    expect(l5.yHi - l5.yLo).toBeCloseTo(3, 9);
    expect(l3.yLo - l1.yHi).toBeCloseTo(1, 9);
    expect(l5.yLo).toBe(l1.yLo);
    expect(l3.x0 - l1.x1).toBeCloseTo(13.5, 9);
    expect(l5.x0 - l3.x1).toBeCloseTo(12.5, 9);
    // Every cone stands outside the lanes, its base touching an edge.
    for (const c of track.cones) for (const l of track.lanes) if (c.x > l.x0 && c.x < l.x1) expect(c.y < l.yLo || c.y > l.yHi).toBe(true);
  });

  it('drives a failed car on when asked to, with the same verdict and the same record up to it', () => {
    const short = new MooseRun(rwd, 90);
    const long = new MooseRun(rwd, 90, { onwardS: 1 });
    const end = short.finish();
    expect(end).not.toBe('pass');
    expect(long.finish()).toBe(end);
    expect(long.failX).toBe(short.failX);
    expect(long.car.t - short.car.t).toBeGreaterThan(0.9);
    expect(long.car.t - short.car.t).toBeLessThan(1.1);
    expect([...long.trace.y.subarray(0, short.trace.n - 1)]).toEqual([...short.trace.y.subarray(0, short.trace.n - 1)]);
    // A pass ends where it ended.
    const [a, b] = [new MooseRun(rwd, 40), new MooseRun(rwd, 40, { onwardS: 1 })];
    expect([a.finish(), b.finish()]).toEqual(['pass', 'pass']);
    expect(b.trace.n).toBe(a.trace.n);
  });

  it('gives A against B with the same driver bit for bit, and another driver other speeds', () => {
    const a = new MooseSearch(rwd);
    const b = new MooseSearch(rwd);
    expect(b.finish()).toEqual(a.finish());
    expect(a.result()!.passKmh).toBeGreaterThan(MOOSE_START_KMH);
    expect(Array.from(b.lastPass!.trace.y.subarray(0, b.lastPass!.trace.n))).toEqual(Array.from(a.lastPass!.trace.y.subarray(0, a.lastPass!.trace.n)));
    // The site shows only A against B because the speed is the driver's as much as the car's: a slower pair of hands
    // passes at another speed.
    const slow = new MooseSearch(rwd, { driver: { ...MOOSE_DRIVER, steerRateRad: MOOSE_DRIVER.steerRateRad / 2 } }).finish();
    expect(slow.passKmh).not.toBe(a.result()!.passKmh);
  });

  it('lets the car show through the driver: more grip passes faster', () => {
    const street = new MooseSearch(rwd).finish();
    const slick = new MooseSearch(rollChassis(rollSpec({ ...TYPICAL_RWD, tyre: 'slick' }, null))).finish();
    expect(slick.passKmh).toBeGreaterThan(street.passKmh);
  });
});

describe('the ghost (stage P12b)', () => {
  it('drives the same path bit for bit with the same setup', () => {
    // Two simulators with the same inputs give the same states to the last bit: the ghost of setup A is honest.
    const one = new SkidpadRun(hotHatch, { untilG: Gravities(0.5) });
    const two = new SkidpadRun(hotHatch, { untilG: Gravities(0.5) });
    one.finish();
    while (!two.advance(Milliseconds(0.3)));
    for (const key of ['x', 'y', 'yaw', 'roll', 'steer', 'fz'] as const) {
      expect(two.trace[key].subarray(0, two.trace.n), key).toEqual(one.trace[key].subarray(0, one.trace.n));
    }
    const s1 = new Float64Array(one.car.snapshotSize());
    const s2 = new Float64Array(two.car.snapshotSize());
    one.car.snapshot(s1, 0);
    two.car.snapshot(s2, 0);
    expect(s2).toEqual(s1);
  });

  it('is drawn where the car is when it has the same setup and the same moment', async () => {
    // The ghost stands on the moving ground and the car stays put while the ground moves under it: with the same frame
    // both mappings must put every part in the same place, or an equal setup would not cover the car. (The ghost hides
    // its overlays, so every mesh is compared, shown or not.)
    const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    const THREE = await import('three');
    const { HandlingModel, newHandlingFrame } = await import('../src/scene/suspension/handling-model.ts');
    const { designCorner } = await import('../src/suspension-designer/page-cars.ts');
    const { factorySetup, resolveCorner } = await import('../src/suspension/setup.ts');
    const { steadyRoll } = await import('../src/suspension/roll.ts');
    const corner = (end: 'F' | 'R') => {
      const c = designCorner(TYPICAL_RWD, end);
      return resolveCorner(c, factorySetup(c));
    };
    const roll = {
      chassis: rwd,
      axles: [
        { which: 'front' as const, corner: corner('F'), barMm: 22 },
        { which: 'rear' as const, corner: corner('R'), barMm: 16 },
      ] as const,
    };
    const model = new HandlingModel({ roll, circle: { x: 0, y: SKIDPAD_RADIUS_M, radiusM: SKIDPAD_RADIUS_M } });
    model.setGhostCar(roll);
    const frame = newHandlingFrame(steadyRoll(rwd, MetresPerS2(0.5 * G))!);
    frame.x = 31;
    frame.y = -7;
    frame.yaw = 2.2;
    frame.rack = 0.01;
    model.update(frame, frame);
    model.group.updateMatrixWorld(true);
    const ghost = (model as unknown as { ghost: { group: InstanceType<typeof THREE.Group> } }).ghost.group;
    const places = (root: InstanceType<typeof THREE.Object3D>): number[] => {
      const out: number[] = [];
      const p = new THREE.Vector3();
      root.traverse((o) => {
        if ((o as InstanceType<typeof THREE.Mesh>).isMesh) out.push(...o.getWorldPosition(p).toArray());
      });
      return out;
    };
    const car = places(model.car.group);
    const shadow = places(ghost);
    expect(shadow.length).toBe(car.length);
    expect(car.length).toBeGreaterThan(30);
    for (let k = 0; k < car.length; k++) expect(shadow[k]!).toBeCloseTo(car[k]!, 4);
    model.dispose();
    vi.unstubAllGlobals();
  });
});

describe('toe drag', () => {
  it('grows with the square of the toe', () => {
    // A wheel toed in runs at its toe as its slip angle; its side force, turned along the car, holds it back: twice the
    // toe, four times the drag (5 %).
    const drag = (toeDeg: number): number => {
      const chassis = rollChassis(rollSpec(withAxle(TYPICAL_RWD, 'F', { toeDeg: Degrees(toeDeg) }), null));
      const car = freeCarOf(chassis);
      const speed = new SpeedController();
      car.place(0, 0, 0, 25, 0);
      for (let k = 0; k < 3000; k++) {
        car.setDrive(speed.accel(25, 0, car.u, 0.001));
        car.step(0.001);
      }
      // The front tyres' side forces along the car, backward positive.
      return car.bus.fy[0]! * Math.sin(car.delta[0]!) + car.bus.fy[1]! * Math.sin(car.delta[1]!);
    };
    const none = drag(0);
    const one = drag(0.2) - none;
    const two = drag(0.4) - none;
    expect(one).toBeGreaterThan(0);
    expect(Math.abs(two / one / 4 - 1)).toBeLessThan(0.05);
  });
});

describe('braking in a turn (stage P12b)', () => {
  it('holds its circle until the brakes, and the anti-lock works only when the tyres cannot give the deceleration', () => {
    const soft = new BrakeTurnRun(rwd, { decelG: 0.3 });
    const r = soft.finish();
    const tr = soft.trace;
    // Before the brakes the car drives one circle: no drift off it.
    const before = Math.round(soft.brakeTime / SAMPLE_EVERY_S) - 1;
    expect(Math.abs(tr.r[before]! - tr.r[Math.round(before / 2)]!)).toBeLessThan(0.005);
    expect(r.absActive).toBe(false);
    expect(Math.abs(r.decel / (0.3 * G) - 1)).toBeLessThan(0.15);
    const hard = new BrakeTurnRun(rwd, { decelG: 1.2 }).finish();
    expect(hard.absActive).toBe(true);
    expect(hard.decel).toBeLessThan(1.05 * G);
    expect(hard.decel).toBeGreaterThan(0.6 * G);
  });
});
