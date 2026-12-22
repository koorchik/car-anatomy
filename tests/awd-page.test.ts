// The four-wheel-drive page (stage K16b): demonstration 14 reproduces its five steps with the model's own numbers.
// Each step's scene runs on the rig the page steps, its result line is read every 1/30 s as the page does, and the
// physics behind the line is checked: the crawl with the front axle on ice against the formula of the caption, the
// limit grade the core's test holds, the lock, the Torsen and the coupling climbing that hill, nothing pulling on the
// diagonal lift, and the Land Cruiser's low range slowing the car by its own ratio on the same hill. The 3D draws the
// angles the rig gives.

import { describe, expect, it, vi } from 'vitest';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { iceFrontLimitGrade } from '../src/drivetrain/awd-figures.ts';
import { AwdRig, centreModes, DEMO_COUPLING, iceLimitGrade, newAwdAngles, rangeForces, type AwdReadings } from '../src/drivetrain/awd-rig.ts';
import { AwdModel } from '../src/scene/gearbox/awd-model.ts';
import {
  applyAwdScene, awdDemo, awdDemoFacts, demoGrade, HILL_PHASE_S, LAND_CRUISER, LEVEL_PHASE_S, STI, type AwdDemoControls,
} from '../src/ui/gearboxes/awd/demo.ts';

// The cast aluminium's bump map is drawn on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const TAU = Math.PI * 2;
const unwrap = (a: number) => a - TAU * Math.round(a / TAU);
const rigOf = (id: string) => new AwdRig({ build: (o) => buildAwdDrive(id, o) });
const facts = awdDemoFacts(buildAwdDrive(STI), buildAwdDrive(LAND_CRUISER));
const numbers = (line: string) => (line.match(/-?\d[\d\s]*(?:,\d+)?/g) ?? []).length;

/** Runs step `index` on a rig of its car for `seconds`, calling the result each 1/30 s; `each` sees every frame. */
function run(index: number, seconds: number, each?: (r: AwdReadings, line: string) => void): { rig: AwdRig; line: string } {
  const step = awdDemo(facts)[index]!;
  const rig = rigOf(step.scene.car);
  const controls: AwdDemoControls = {
    setMode: (mode, openAxles) => {
      rig.setMode(mode, openAxles);
      rig.restart();
      rig.go(true);
    },
    setRange: (range) => {
      rig.restart();
      rig.setRange(range);
      rig.go(true);
    },
  };
  applyAwdScene(rig, step.scene);
  let line = '';
  for (let t = 0; t < seconds; t += 1 / 30) {
    rig.advance(1 / 30);
    const r = rig.readings();
    line = step.result({ rig: r, car: step.scene.car }, controls);
    each?.(r, line);
  }
  return { rig, line };
}

describe('the cars of the page', () => {
  it('are the WRX STI (base), the GR Yaris and the Land Cruiser 100, each with the centre devices it offers', () => {
    expect(AWD_CARS.map((a) => a.car)).toEqual(['subaru-wrx-sti-va', 'toyota-gr-yaris', 'toyota-land-cruiser-100']);
    expect(centreModes(buildAwdDrive(STI))).toEqual(['open', 'locked', 'torsen', 'coupling']);
    expect(centreModes(buildAwdDrive('toyota-gr-yaris'))).toEqual(['coupling', 'open']);
    expect(buildAwdDrive(LAND_CRUISER).awd.transfer?.low).toBe(2.488);
  });

  it('gives the GR Yaris its coupling: the rear axle joins on the throttle, and held open the car is front-wheel drive', () => {
    const rig = rigOf('toyota-gr-yaris');
    for (const k of [0, 1]) rig.setGround(k, 'ice');
    rig.go(true);
    // While the clutch still closes the car gathers speed; the held engine then sets it, and the drive only holds it.
    rig.advance(1.4);
    const own = rig.readings();
    expect(own.couplingNm).toBeGreaterThan(0.9 * 1300);
    // The front on ice holds little: the rear, through the coupling, carries more than the front.
    expect(own.rearShaftNm).toBeGreaterThan(own.frontShaftNm);
    rig.setMode('open');
    rig.restart();
    rig.go(true);
    rig.advance(4);
    expect(Math.abs(rig.readings().rearShaftNm)).toBeLessThan(1);
    expect(rig.readings().v).toBeGreaterThan(0.2);
  });
});

describe('demonstration 14', () => {
  it('has five steps; steps 1–4 run on the WRX STI and step 5 on the Land Cruiser 100', () => {
    const steps = awdDemo(facts);
    expect(steps).toHaveLength(5);
    expect(steps.map((s) => s.scene.car)).toEqual([STI, STI, STI, STI, LAND_CRUISER]);
  });

  it('sets on its hill the scene\'s limit plus 2 points, the limit drivetrain-awd 18 holds the dynamics to', () => {
    const steps = awdDemo(facts);
    const limit = iceFrontLimitGrade(buildAwdDrive(STI));
    expect(facts.limits.open).toBe(limit);
    expect(iceLimitGrade(buildAwdDrive(STI), 'open')).toBe(limit);
    for (const i of [1, 2, 4]) expect(steps[i]!.scene.grade).toBeCloseTo(limit + 0.02, 12);
    expect(steps[1]!.text).toContain(`${(100 * limit).toFixed(1).replace('.', ',')} %`);
  });

  it('step 1, front axle on ice: the crawl the model gives matches (F_front·(1 + s_r/s_f) − F_roll)/m_eq of the caption to 5 %', () => {
    let worst = 0;
    let samples = 0;
    const k = (1 - facts.frontShare) / facts.frontShare;
    const { line } = run(0, 5, (r) => {
      if (r.time < 3) return;
      const calc = ((r.force[0] + r.force[1]) * (1 + k) - facts.rollN) / facts.meqKg;
      worst = Math.max(worst, Math.abs(r.ax / calc - 1));
      samples++;
    });
    expect(samples).toBeGreaterThan(30);
    expect(worst).toBeLessThan(0.05);
    expect(numbers(line)).toBeGreaterThanOrEqual(8);
  });

  it('step 2, the limit plus 2 points with the centre open: the car never climbs', () => {
    let top = 0;
    const { rig, line } = run(1, 10, (r) => {
      if (r.time > 3) top = Math.max(top, r.v);
    });
    expect(top).toBeLessThanOrEqual(0.01);
    expect(rig.readings().v).toBeLessThanOrEqual(0.01);
    expect(numbers(line)).toBeGreaterThanOrEqual(3);
  });

  it('step 3, the same hill: locked, Torsen and the coupling each climb it, the coupling clamping after the front spins', () => {
    const ends: number[] = [];
    let last = -1;
    const { line } = run(2, 3 * HILL_PHASE_S + 0.2, (r) => {
      // A phase ends where the rig starts again from rest.
      if (r.time < last) ends.push(last);
      last = r.time;
    });
    expect(line.split(';')).toHaveLength(3);
    // Each phase's line says the car climbs, at a speed above zero.
    for (const part of line.split(';')) {
      expect(part).toMatch(/їде вгору|climbs/);
      expect(Number(/(\d+,\d) км\/год/.exec(part)![1]!.replace(',', '.'))).toBeGreaterThan(0.5);
    }
    // The coupling's capacity lags its target to first order, so from nothing it cannot reach half sooner than
    // ln 2 · lagS after the front starts to spin, even if the target jumped to full at once; within a few lags.
    const lag = Number(/за (\d+,\d+) с/.exec(line)![1]!.replace(',', '.'));
    expect(lag).toBeGreaterThanOrEqual(Math.LN2 * DEMO_COUPLING.lagS);
    expect(lag).toBeLessThan(5 * DEMO_COUPLING.lagS);
    expect(facts.limits.locked).toBeGreaterThan(demoGrade(facts));
    expect(facts.limits.torsen).toBeGreaterThan(demoGrade(facts));
  });

  it('step 4, the diagonal lift with open axle differentials: nothing pulls and the car stands, the centre open or locked', () => {
    let worst = 0;
    const { rig, line } = run(3, 2 * LEVEL_PHASE_S + 0.2, (r) => {
      if (r.time > 2.5) worst = Math.max(worst, Math.abs(r.force[1]) + Math.abs(r.force[2]), Math.abs(r.v) * 100);
    });
    expect(rig.openAxles).toBe(true);
    expect(worst).toBeLessThan(5);
    expect(line.split(';')).toHaveLength(2);
  });

  it('step 5, the Land Cruiser on the same hill: low range is slower by its own ratio, and the force at full load larger by it', () => {
    const forces = rangeForces(buildAwdDrive(LAND_CRUISER));
    expect(forces.low! / forces.high).toBeCloseTo(2.488, 9);
    const step = awdDemo(facts)[4]!;
    expect(step.text).toContain('2,488');
    // Toyota's transfer chapter names the centre device, so the caption has nothing left to check.
    expect(buildAwdDrive(LAND_CRUISER).awd.unverified).not.toContain('centre.device');
    expect(step.text).not.toMatch(/перевірити|to be checked/);
    const { line } = run(4, 2 * (HILL_PHASE_S + 2) + 0.2);
    const k = Number(/(\d+,\d+) раза менша/.exec(line)![1]!.replace(',', '.'));
    expect(Math.abs(k / 2.488 - 1)).toBeLessThan(0.02);
  });
});

describe('the 3D', () => {
  it.each(AWD_CARS.map((a) => a.car))('%s: the wheels and both cases turn by the angles the rig gives; the centre device shows as switched', (id) => {
    const rig = rigOf(id);
    rig.setGround(0, 'air');
    rig.go(true);
    rig.advance(3);
    const angles = rig.angles(newAwdAngles());
    const model = new AwdModel(carById(id)!, rig.ad.awd, { quality: 'low' });
    const frame = {
      angles, mode: rig.mode, locked: false, coupling: 0, range: rig.range, grounds: ['air', 'dry', 'dry', 'dry'] as const, glowWheels: [0, 0, 0, 0], glowFront: 0, glowRear: 0,
    };
    model.update(frame);
    model.wheelAngles().forEach((a, k) => expect(Math.abs(unwrap(a - angles.wheels[k]!)), `wheel ${k}`).toBeLessThan(1e-9));
    model.caseAngles().forEach((a, k) => expect(Math.abs(unwrap(a - angles.axles[k]!.diffCase)), `case ${k}`).toBeLessThan(1e-9));
    // The wheel in the air has turned well beyond the others.
    expect(Math.abs(angles.wheels[0]!)).toBeGreaterThan(Math.abs(angles.wheels[3]!) + 1);
    for (const mode of rig.modes) {
      model.update({ ...frame, mode });
      const shown = model.shownDevices();
      if (mode === 'torsen') expect(shown).toEqual(['torsen']);
      else if (mode === 'coupling') expect(shown).toEqual(['coupling']);
      else if (rig.ad.awd.centre.device.kind === 'coupling') expect(shown).toEqual(['coupling']);
      else expect(shown).toEqual(rig.ad.awd.centre.lock ? ['gears', 'lock'] : ['gears']);
    }
    model.dispose();
  });
});
