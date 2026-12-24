// The differential page (stage K6b): every step of demonstration 6 reads the model's own figures and the limit grade
// is the one drivetrain-dynamics test 9 checks; the spider gears turn on their pin in a turn; on the Cardan bench a
// single joint at 30° visibly jerks the output as drawn and a second one in phase takes it away. The 3D is checked on
// the angles the models actually draw.

import { describe, expect, it, vi } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { cardanRatio } from '../src/drivetrain/cardan.ts';
import { DIFF_DEVICES, DiffRig, deviceDef, limitGrade, type RigAngles } from '../src/drivetrain/diff-rig.ts';
import { propshaftLayout, propshaftPose } from '../src/drivetrain/propshaft-pose.ts';
import { AxleModel, SIDE_TO_SPIDER } from '../src/scene/gearbox/axle-model.ts';
import { CardanBenchModel } from '../src/scene/gearbox/cardan-bench-model.ts';
import { Metres, type NewtonMetres, RAD_PER_DEG, Radians, Seconds } from '../src/shared/units.ts';
import { pageShown } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { differentialArticleHtml } from '../src/ui/gearboxes/differential/article.ts';
import { applyAxleScene, cardanDemo, demoFacts, differentialDemo, type DemoControls } from '../src/ui/gearboxes/differential/demo.ts';

// The cast aluminium's bump map is drawn on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const CAR = 'bmw-m3-e30';
const drive = driveCarById(CAR)!;
const car = carById(CAR)!;
const newRig = () => new DiffRig({ build: (differential) => buildCarDrive(CAR, { differential }), factory: drive.differential });
const layout = propshaftLayout(drive.driveline.propshaft!.points);
const TAU = Math.PI * 2;
const unwrap = (a: number) => a - TAU * Math.round(a / TAU);

describe('the data the page stands on', () => {
  it('has the E30\'s final drive teeth from the parts catalogue, 39:12 = 3.25, and its 25 % plate pack', () => {
    expect(drive.finalDrive.teeth).toEqual([12, 39]);
    expect(drive.finalDrive.teeth![1] / drive.finalDrive.teeth![0]).toBeCloseTo(drive.finalDrive.ratio, 12);
    expect(drive.differential).toMatchObject({ kind: 'plate', lockDrive: 0.25 });
    expect(drive.dynamics!.propshaft).toMatchObject({ ujoints: 2, centreBearing: true });
    expect(drive.dynamics!.propshaft!.couplingNmPerRad).not.toBeNull();
  });

  it('switches the device on the same axle, the plate pack being the car\'s own', () => {
    expect(deviceDef('plate', drive.differential)).toBe(drive.differential);
    expect(deviceDef('open', drive.differential)).toEqual({ kind: 'open' });
    expect(deviceDef('locked', drive.differential)).toEqual({ kind: 'locked' });
    expect(deviceDef('helical', drive.differential).kind).toBe('helical');
    expect(() => deviceDef('plate', { kind: 'open' })).toThrow(/plate/);
  });
});

describe('demonstration 6', () => {
  const rig = newRig();
  const facts = demoFacts(rig.cd, layout);
  let switched = 0;
  const controls: DemoControls = {
    setDevice: (device, preloadNm) => {
      switched++;
      rig.setDevice(device, preloadNm as NewtonMetres | undefined);
      rig.restart();
      rig.go(true);
    },
  };
  /** Runs a step's scene for `seconds` of the scene, calling its result each 1/30 s as the page does, and gives the last line. */
  function run(index: number, seconds: number): string {
    const step = differentialDemo(facts)[index]!;
    if (step.scene.kind !== 'axle') throw new Error('an axle step');
    applyAxleScene(rig, step.scene);
    let line = '';
    for (let t = 0; t < seconds; t += 1 / 30) {
      rig.advance(Seconds(1 / 30));
      line = step.result({ rig: rig.readings(), bench: null }, controls);
    }
    return line;
  }
  const numbers = (line: string) => (line.match(/-?\d[\d\s]*(?:,\d+)?/g) ?? []).length;

  it('sets on its grade step the scene\'s limit plus 2 points, the limit test 9 holds', () => {
    const step = differentialDemo(facts)[2]!;
    const open = limitGrade(rig.cd);
    expect(step.scene).toMatchObject({ kind: 'axle', device: 'open', grounds: ['ice', 'dry'] });
    expect((step.scene as { grade: number }).grade).toBeCloseTo(open.grade + 0.02, 12);
    expect(facts.limits.open.grade).toBe(open.grade);
    for (const d of DIFF_DEVICES) expect(facts.limits[d].grade).toBe(limitGrade(rig.cd, deviceDef(d, drive.differential)).grade);
  });

  it('step 1, the turn: the wheels and the case read from the model, the spider gears turning on their pin', () => {
    const line = run(0, 5);
    expect(numbers(line)).toBeGreaterThanOrEqual(6);
    const r = rig.readings();
    const spider = ((r.sideOmega[0] - r.sideOmega[1]) / 2) * SIDE_TO_SPIDER;
    // The inner wheel is the left one: the spiders turn at half the difference times the teeth ratio, well above zero.
    expect(r.omega[0]).toBeLessThan(r.omega[1]);
    expect(Math.abs(spider)).toBeGreaterThan(1);
    // As drawn: the spider gears' angle on their pin follows the side gears' difference.
    const model = new AxleModel(car, drive, { quality: 'low' });
    const angles: RigAngles = rig.angles();
    model.update({ angles, device: 'open', grounds: ['dry', 'dry'], glow: [0, 0] });
    const half = (angles.sides[0] - angles.sides[1]) / 2;
    expect(Math.abs(half)).toBeGreaterThan(0.5);
    // Each spider as drawn turns on its pin by half the side gears' difference times the teeth ratio, and a moment
    // later it has turned on.
    const before = model.spiderAngles();
    for (const a of before) expect(Math.abs(unwrap(a - half * SIDE_TO_SPIDER))).toBeLessThan(1e-9);
    rig.advance(Seconds(0.2));
    model.update({ angles: rig.angles(), device: 'open', grounds: ['dry', 'dry'], glow: [0, 0] });
    model.spiderAngles().forEach((a, k) => expect(Math.abs(unwrap(a - before[k]!))).toBeGreaterThan(0.05));
    model.dispose();
  });

  it('step 2, one wheel on ice: the crawl the model gives matches (2·F_ice − F_roll)/m_eq in the caption to 5 %', () => {
    const line = run(1, 5);
    const r = rig.readings();
    const formula = (2 * r.force[0] - facts.limits.open.rollN) / facts.meqKg;
    expect(Math.abs(r.ax / formula - 1)).toBeLessThan(0.05);
    expect(numbers(line)).toBeGreaterThanOrEqual(7);
  });

  it('step 3, the limit plus 2 points: the car does not climb; step 4, the helical device on it: the car climbs', () => {
    const stuck = run(2, 10);
    expect(rig.readings().v).toBeLessThanOrEqual(0);
    expect(numbers(stuck)).toBeGreaterThanOrEqual(3);
    const climbs = run(3, 10);
    expect(rig.readings().v).toBeGreaterThan(0.1);
    expect(numbers(climbs)).toBeGreaterThanOrEqual(4);
  });

  it('step 5, a wheel in the air: open and helical give the dry wheel nothing, the preloaded pack its preload/(1 − S), the locked axle pulls', () => {
    switched = 0;
    const line = run(4, 13);
    expect(switched).toBe(3);
    // Each device's result reads «…: N Н·м, V км/год».
    const measured = [...line.matchAll(/: (-?\d[\d\s]*) Н·м, /g)].map((m) => Number(m[1]!.replace(/\s/g, '')));
    expect(measured).toHaveLength(4);
    // Open and helical: nothing but what spins the lifted wheel up (TBR × a few N·m on the helical).
    expect(measured[0]).toBe(0);
    expect(measured[1]).toBeLessThanOrEqual(2);
    expect(Math.abs(measured[2]! - 50 / 0.75)).toBeLessThan(2);
    expect(measured[3]).toBeGreaterThan(100);
  });

  it('step 6, the locked axle in a turn: the inner wheel pulls and the outer one brakes, the tyres slipping both ways', () => {
    const line = run(5, 6);
    const r = rig.readings();
    expect(r.torque[0]).toBeGreaterThan(100);
    expect(r.torque[1]).toBeLessThan(-100);
    expect(r.wheelSlip[0]).toBeGreaterThan(0);
    expect(r.wheelSlip[1]).toBeLessThan(0);
    expect(numbers(line)).toBeGreaterThanOrEqual(5);
  });
});

describe('demonstration 17 as drawn', () => {
  const bench = new CardanBenchModel();
  const samples = Array.from({ length: 360 }, (_, i) => (i * TAU) / 360);
  /** The output shaft's drawn angle minus the input's, over a turn. */
  function lag(mode: 'single' | 'double' | 'double-90', beta: number): number[] {
    return samples.map((theta) => {
      bench.update({ theta, beta, mode });
      const a = bench.shaftAngles();
      return unwrap(a[a.length - 1]! - a[0]!);
    });
  }

  it('one joint at 30°: the output as drawn runs ahead and behind the input by about 4° twice a turn, at cos β/(1 − sin²β·cos²θ)', () => {
    const l = lag('single', 30 * RAD_PER_DEG);
    const mean = Math.atan2(l.reduce((s, v) => s + Math.sin(v), 0), l.reduce((s, v) => s + Math.cos(v), 0));
    const swing = Math.max(...l.map((v) => unwrap(v - mean))) - Math.min(...l.map((v) => unwrap(v - mean)));
    expect(swing / RAD_PER_DEG).toBeGreaterThan(7.5);
    // The drawn angle's rate is the textbook ratio.
    const h = 1e-5;
    for (const theta of samples.filter((_, i) => i % 15 === 0)) {
      bench.update({ theta: theta + h, beta: 30 * RAD_PER_DEG, mode: 'single' });
      const up = bench.shaftAngles()[1]!;
      bench.update({ theta: theta - h, beta: 30 * RAD_PER_DEG, mode: 'single' });
      const down = bench.shaftAngles()[1]!;
      expect(Math.abs(unwrap(up - down) / (2 * h) - cardanRatio(Radians(theta), Radians(30 * RAD_PER_DEG)))).toBeLessThan(1e-5);
    }
  });

  it('a second joint at 30° in phase: the output as drawn keeps the input\'s angle exactly', () => {
    const l = lag('double', 30 * RAD_PER_DEG);
    for (const v of l) expect(Math.abs(unwrap(v - l[0]!))).toBeLessThan(1e-9);
    expect(bench.intermediatePhase()).toBe(0);
  });

  it('the yokes at 90°: drawn so, and the output as drawn then swings about twice one joint\'s', () => {
    const one = lag('single', 30 * RAD_PER_DEG);
    const ninety = lag('double-90', 30 * RAD_PER_DEG);
    expect(bench.intermediatePhase()).toBeCloseTo(Math.PI / 2, 12);
    const swing = (l: number[]) => {
      const mean = Math.atan2(l.reduce((s, v) => s + Math.sin(v), 0), l.reduce((s, v) => s + Math.cos(v), 0));
      return Math.max(...l.map((v) => unwrap(v - mean))) - Math.min(...l.map((v) => unwrap(v - mean)));
    };
    expect(swing(ninety) / swing(one)).toBeGreaterThan(1.8);
    expect(swing(ninety) / swing(one)).toBeLessThan(2.2);
  });

  it('has five steps over the bench and the real propshaft, the last one with the E30\'s joint angles from the scene', () => {
    const steps = cardanDemo(demoFacts(newRig().cd, layout));
    expect(steps.map((s) => s.scene.kind)).toEqual(['bench', 'bench', 'bench', 'bench', 'axle']);
    expect(steps.map((s) => (s.scene.kind === 'bench' ? s.scene.mode : null))).toEqual(['single', 'double', 'double-90', 'cv', null]);
    expect(steps[4]!.text).toContain((layout.angles[0] / RAD_PER_DEG).toFixed(1).replace('.', ','));
  });
});

describe('the axle model', () => {
  it('turns the propshaft by the joints\' kinematics from the pinion\'s angle, the pinion with the crown wheel at 39/12', () => {
    const model = new AxleModel(car, drive, { quality: 'low' });
    expect(model.ratio).toBeCloseTo(3.25, 12);
    const angles: RigAngles = { propFront: Radians(0.3), pinion: Radians(0.3), diffCase: Radians(0.3 / 3.25), sides: [Radians(0.1), Radians(0.08)], wheels: [Radians(0.1), Radians(0.08)], roads: [Metres(0), Metres(0)] };
    for (const device of DIFF_DEVICES) {
      for (const ground of ['dry', 'ice', 'air'] as const) model.update({ angles, device, grounds: [ground, 'dry'], glow: [0.5, 0.2] });
    }
    const pose = propshaftPose(layout, Radians(0.3));
    model.propshaftAngles().forEach((a, k) => expect(Math.abs(unwrap(a - pose.angles[k]!))).toBeLessThan(1e-12));
    model.dispose();
  });
});

describe('the article', () => {
  it('leads in «Як ще буває» to the drivetrains section and the pages of the layouts it names (stage V11a)', () => {
    const html = differentialArticleHtml({
      car, finalDrive: { ratio: 3.25, teeth: [12, 39] }, lockPct: 25, helicalTbr: 2.5, limits: { open: 1, plate: 2, helical: 3, locked: 4 }, propAnglesDeg: [5, 5], propSwingPct: 1, sources: [],
    });
    const routes = [...html.split('Як ще буває')[1]!.matchAll(/href="([^"]+)"/g)].map((m) => parseRoute(m[1]!));
    expect(routes.every((r) => r.section === 'drivetrains')).toBe(true);
    expect(routes[0]!.page).toBe('compare');
    const pages = routes.slice(1).map((r) => r.path[0]!);
    expect(pages).toEqual(['fwd', 'fr', 'mr', 'rr', 'full-time', 'centre-lsd', 'hang-on']);
    for (const page of pages) expect(pageShown('drivetrains', page), page).toBe(true);
  });
});
