// The scenes 'On ice' and 'Low range' of the pages of a car with both axles driven (stage V7a). Demonstration 14 came to
// them from the gearboxes' page of the four-wheel drives (stage K16b), and its figures are the ones it had there: they
// were taken on `next` before the move and are pinned here, moved since only by corrected data: the engines' own, the
// heights of the centre of mass (the STI's 0.53 m, the Land Cruiser's 0.72 m in place of 0.52 m for every car), and the
// street tyre, which since stage T6 of the tyres holds 1.8 % more along the road. Each
// step's scene runs on the rig the page steps, its result line is read every 1/30 s as the page does, and the physics
// behind the line is checked: the crawl with the front axle on ice against the formula of the caption, the limit grade
// the core's test holds, the lock, the Torsen and the coupling climbing that hill, nothing pulling on the diagonal
// lift, and the Land Cruiser's low range slowing the car by its own ratio on the same hill. The 3D draws the angles the
// rig gives.

import { describe, expect, it, vi } from 'vitest';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { buildTwoAxleDrive } from '../src/data/driveline-drive.ts';
import { iceFrontLimitGrade } from '../src/drivetrain/awd-figures.ts';
import { AwdRig, centreModes, DEMO_COUPLING, iceLimitGrade, newAwdAngles, rangeForces, TORSEN_TBR, type AwdReadings } from '../src/drivetrain/awd-rig.ts';
import { longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import { AwdModel } from '../src/scene/gearbox/awd-model.ts';
import { AWD_PARTS } from '../src/scene/gearbox/awd-parts.ts';
import {
  applyAwdScene, awdDemo, awdDemoFacts, demoGrade, EDL, GR_YARIS, HILL_PHASE_S, ICE_READ_S, LAND_CRUISER, LEVEL_PHASE_S, LUAZ, luazFacts, STI, stepsOf, type AwdDemoControls, type AwdDemoStep,
} from '../src/ui/drivetrains/layout/awd-steps.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

// The cast aluminium's bump map is drawn on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const TAU = Math.PI * 2;
const unwrap = (a: number) => a - TAU * Math.round(a / TAU);
const rigOf = (id: BodyCarId) => new AwdRig({ build: (o) => buildTwoAxleDrive(id, o) });
const facts = awdDemoFacts(buildAwdDrive(STI), buildAwdDrive(LAND_CRUISER));
const numbers = (line: string) => (line.match(/-?\d[\d\s]*(?:,\d+)?/g) ?? []).length;

/** Runs step `index` on a rig of its car for `seconds`, calling the result each 1/30 s; `each` sees every frame. */
function run(which: number | AwdDemoStep, seconds: number, each?: (r: AwdReadings, line: string, rig: AwdRig) => void, fps = 30): { rig: AwdRig; line: string } {
  const step = typeof which === 'number' ? awdDemo(facts)[which]! : which;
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
    setEdl: (on) => {
      rig.restart();
      rig.setBrakeControl(on ? EDL : null);
      rig.go(true);
    },
    setGear: (gear) => {
      rig.restart();
      rig.setGear(gear);
      rig.go(true);
    },
    setRearLock: (on) => {
      rig.restart();
      rig.setRearLock(on);
      rig.go(true);
    },
  };
  applyAwdScene(rig, step.scene);
  let line = '';
  for (let k = 0; k < Math.round(seconds * fps); k++) {
    rig.advance(Seconds(1 / fps));
    const r = rig.readings();
    const { brakes } = rig;
    line = step.result({ rig: r, car: step.scene.car, ...(brakes ? { brakes: { torque: brakes.torque, heatJ: brakes.heatJ } } : {}), wheelNm: rig.veh.bus.driveNm }, controls);
    each?.(r, line, rig);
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
    rig.advance(Seconds(1));
    const own = rig.readings();
    expect(own.couplingNm).toBeGreaterThan(0.9 * 1300);
    // The front on ice holds little: the rear, through the coupling, carries more than the front.
    expect(own.rearShaftNm).toBeGreaterThan(own.frontShaftNm);
    rig.setMode('open');
    rig.restart();
    rig.go(true);
    rig.advance(Seconds(4));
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
    const { line } = run(0, 4.5, (r) => {
      if (r.time < 2.5) return;
      const calc = ((r.force[0] + r.force[1]) * (1 + k) - facts.rollN) / facts.meqKg;
      worst = Math.max(worst, Math.abs(r.ax / calc - 1));
      samples++;
    });
    expect(samples).toBeGreaterThan(30);
    expect(worst).toBeLessThan(0.05);
    expect(numbers(line)).toBeGreaterThanOrEqual(8);
  });

  it('step 1 keeps what it found while the front wheels spun, once the car has caught up with the engine', () => {
    const told: string[] = [];
    run(0, 12, (_r, line) => void (line && told.push(line)));
    const last = told.at(-1)!;
    const ax = Number(/Прискорення (-?[\d,]+)/.exec(last)?.[1]?.replace(',', '.'));
    expect(ax, last).toBeGreaterThan(0.7);
    expect(ax, last).toBeLessThan(0.9);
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
    // The gears give more than the tyres hold, and the caption says so: on level dry asphalt a classic tyre of this
    // model peaks along the road some 18 % over its μ of 0.8 (PEAK_OVER_MU), so the four hold about 0.94 of the car's weight.
    const lc = buildAwdDrive(LAND_CRUISER);
    const weight = longitudinalSpec(lc.car).roadLoad.massKg * 9.81;
    expect(facts.lcHold.dry / weight).toBeGreaterThan(0.85);
    expect(facts.lcHold.dry / weight).toBeLessThan(1);
    expect(facts.lcHold.hill).toBeLessThan(facts.lcHold.dry);
    expect(forces.low!).toBeGreaterThan(1.5 * facts.lcHold.dry);
    expect(step.text).toMatch(/шини тримають разом/);
    // Toyota's transfer chapter names the centre device, so the caption has nothing left to check.
    expect(buildAwdDrive(LAND_CRUISER).awd.unverified).not.toContain('centre.device');
    expect(step.text).not.toMatch(/перевірити|to be checked/);
    const { line } = run(4, 2 * (HILL_PHASE_S + 2) + 0.2);
    const k = Number(/(\d+,\d+) раза менша/.exec(line)![1]!.replace(',', '.'));
    expect(Math.abs(k / 2.488 - 1)).toBeLessThan(0.02);
  });
});

describe('demonstration 14 after the move', () => {
  const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(1e-9 * Math.max(1, Math.abs(b)));

  // The Torsen's own figures were taken again when its bias went from 4 to the 3 of Audi's (TORSEN_TBR), the Land
  // Cruiser's forces when its intercooler came to follow the flow (coolerEffectiveness); the rest stands.
  it('has the limits, the forces and the masses it had', () => {
    near(facts.frontShare, 0.41);
    near(facts.limits.open, 0.1507652190234475);
    near(facts.limits.locked, 0.6940338891686045);
    near(facts.limits.torsen, 0.24758613769199506);
    near(facts.rollN, 182.4);
    near(facts.meqKg, 1672.1933815639804);
    const forces = rangeForces(buildAwdDrive(LAND_CRUISER));
    near(forces.high, 16782.939562178803);
    near(forces.low!, 41755.95363070086);
    const limits = (id: BodyCarId) => (['open', 'locked', 'torsen'] as const).map((mode) => iceLimitGrade(buildAwdDrive(id), mode)!);
    [0.059453034258793634, 0.7010510956053537, 0.24993997647548608].forEach((v, i) => near(limits(GR_YARIS)[i]!, v));
    [0.09451840427044722, 0.5801003032153275, 0.18785979744018003].forEach((v, i) => near(limits(LAND_CRUISER)[i]!, v));
  });

  it('gives the Torsen of the comparison one bias in the step and on its part card', () => {
    const share = `${Math.round((100 * TORSEN_TBR) / (1 + TORSEN_TBR))} %`;
    for (const text of [awdDemo(facts)[2]!.text, AWD_PARTS['gbx-awd-torsen'].text]) {
      expect(text).toContain(`TBR ${TORSEN_TBR}`);
      expect(text).toContain(share);
    }
  });

  // The seconds each step ran, where the car stood then and the line the page said, with the tyres' peak along the road
  // the whole car's braking has (docs/physics-audit.md).
  it.each<[number, number, string, (r: AwdReadings) => Array<[number, number]>]>([
    [0, 4, 'Прискорення 0,77 м/с²; за формулою (619 · (1 + 1,44) − 182) / 1 672 = 0,79 м/с². Передні колеса тягнуть 619 Н, задні 838 Н.',
      (r) => [[r.v, 3.8482992511422456], [r.ax, 0.7739141971994101], [r.force[0], 309.5127126551435], [r.force[2], 419.0262815157253]]],
    [1, 10, 'Авто стоїть: 0,00 км/год. Передні колеса буксують на 344 об/хв, задні тягнуть лише 1 547 Н.',
      (r) => [[r.v, 0], [r.omega[0], 36.01992827756724], [r.force[0], 515.9491530459053], [r.force[2], 773.3993909987375]]],
    [2, 17.9, 'блокування (верхній рівень DCCD): їде вгору, 16,8 км/год, задній вал 132 Н·м; Torsen 50:50, TBR 3: їде вгору, 5,2 км/год, задній вал 204 Н·м. Зараз: муфта підключення.',
      (r) => [[r.v, 4.555460252209928], [r.couplingNm, 160.59611569579315], [r.rearShaftNm, 166.16488489870795]]],
    [3, 7.9, 'міжосьовий вільний: колеса на землі тягнуть 0 Н, 0,0 км/год. Зараз: міжосьовий заблокований.', (r) => [[r.v, 0], [r.omega[0], 29.536346848888915]]],
    [4, 15.9, 'прямий діапазон: 17,8 км/год. Зараз: знижений діапазон.', (r) => [[r.v, 1.9908822107366195], [r.rearShaftNm, 345.65398839667864]]],
  ])('step %i runs as it did', (index, seconds, said, figures) => {
    const { rig, line } = run(index, seconds);
    for (const [now, before] of figures(rig.readings())) near(now, before);
    expect(line.replace(/[\u00a0\u202f]/g, ' ')).toBe(said);
  });
});

describe('the steps of the pages', () => {
  const build = (id: BodyCarId) => buildAwdDrive(id);
  const n = (text: string): number => Number(text.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));

  it('are the demonstration’s on the STI and in low range, and the section’s own after them', () => {
    expect(stepsOf('centre-lsd', 'ice', build).slice(0, 4).map((s) => s.title)).toEqual(awdDemo(facts).slice(0, 4).map((s) => s.title));
    expect(stepsOf('centre-lsd', 'ice', build)).toHaveLength(5);
    expect(stepsOf('full-time', 'low', build).map((s) => s.text)).toEqual([awdDemo(facts)[4]!.text]);
    expect(stepsOf('full-time', 'ice', build).every((s) => s.scene.car === LAND_CRUISER)).toBe(true);
    expect(stepsOf('hang-on', 'ice', build).every((s) => s.scene.car === GR_YARIS)).toBe(true);
    expect(stepsOf('fwd', 'ice', build)).toEqual([]);
  });

  it('on the STI’s diagonal the brakes bring the drive back: the same wheels in the air as the step before, and the car moves', () => {
    const [, , , lifted, held] = stepsOf('centre-lsd', 'ice', build);
    expect(held!.scene.grounds).toEqual(lifted!.scene.grounds);
    const without = run(lifted!, 5).rig.readings();
    let last!: AwdReadings;
    let read = 0;
    const { rig } = run(held!, 5, (r, said, { brakes }) => {
      last = r;
      // The line reads the brakes of the model while they hold the two wheels in the air, in the order of the wheels.
      const found = /моментом ([\d\s\u00a0\u202f]+) і ([\d\s\u00a0\u202f]+) Н·м/.exec(said);
      if (!found) return;
      read++;
      expect([n(found[1]!), n(found[2]!)]).toEqual([Math.round(brakes!.torque[0]!), Math.round(brakes!.torque[3]!)]);
    });
    expect(Math.abs(without.v)).toBeLessThan(0.05);
    expect(last.v).toBeGreaterThan(1);
    expect(read).toBeGreaterThan(20);
    expect(rig.brakes!.heatJ[0]! + rig.brakes!.heatJ[3]!).toBeGreaterThan(10_000);
  });

  it('the Land Cruiser with its front axle on ice pulls from the rear axle once the centre is locked, and climbs only then', () => {
    const [level, hill] = stepsOf('full-time', 'ice', build);
    const limits = { open: iceLimitGrade(build(LAND_CRUISER), 'open')!, locked: iceLimitGrade(build(LAND_CRUISER), 'locked')! };
    expect(hill!.scene.grade).toBeCloseTo(limits.open + 0.02, 12);
    expect(hill!.text).toContain(`${(100 * limits.open).toFixed(1).replace('.', ',')} %`);
    expect(hill!.text).toContain(`${(100 * limits.locked).toFixed(1).replace('.', ',')} %`);
    const { line } = run(level!, 2 * ICE_READ_S + 0.3);
    const rears = [...line.matchAll(/задня ([\d\s\u00a0\u202f]+) Н/g)].map((m) => n(m[1]!));
    const fronts = [...line.matchAll(/передня вісь тягне ([\d\s\u00a0\u202f]+) Н/g)].map((m) => n(m[1]!));
    expect(rears).toHaveLength(2);
    // The bevel gears give both axles the same torque; the lock lets the rear one take what it holds.
    expect(Math.abs(rears[0]! / fronts[0]! - 1)).toBeLessThan(0.1);
    expect(rears[1]!).toBeGreaterThan(2.5 * rears[0]!);
    const climbed = run(hill!, 2 * HILL_PHASE_S + 0.3).line;
    expect(climbed).toMatch(/міжосьовий вільний: (стоїть|сповзає назад).*міжосьовий заблокований: їде вгору/);
  });

  it('the GR Yaris climbs past the front axle’s limit only with its coupling, through which the torque goes back', () => {
    const [back, diagonal] = stepsOf('hang-on', 'ice', build);
    const limit = iceLimitGrade(build(GR_YARIS), 'open')!;
    expect(back!.scene.grade).toBeCloseTo(limit + 0.02, 12);
    expect(back!.text).toContain(`${(100 * limit).toFixed(1).replace('.', ',')} %`);
    let most = 0;
    const { line } = run(back!, 2 * HILL_PHASE_S + 0.3, (r) => {
      // The coupling passes torque only from the faster shaft to the slower one.
      if (r.couplingNm > 100 && r.frontOmega - r.rearOmega > 0.5) most = Math.max(most, r.rearShaftNm);
    });
    expect(line).toMatch(/муфта розімкнена: (стоїть|сповзає назад).*муфта працює: їде вгору/);
    expect(most).toBeGreaterThan(100);
    const lines = run(diagonal!, 2 * LEVEL_PHASE_S + 0.3).line;
    const speeds = [...lines.matchAll(/([\d,]+) км\/год/g)].map((m) => n(m[1]!));
    expect(speeds[0]).toBeLessThan(0.2);
    expect(speeds[1]).toBeGreaterThan(3);
    // The open axles give the wheels on the road what the ones in the air hold: nothing, once those have spun up.
    expect(n(/без EDL: колеса на землі тягнуть ([\d\s\u00a0\u202f]+) Н/.exec(lines)![1]!)).toBeLessThan(5);
    expect(lines).toMatch(/у гальма пішло [\d,]+ кДж/);
  });

  it('the GR Yaris’s shaft torque on the hill is the climb’s, not the wind-up the brakes let go of, and the same at any frame rate', () => {
    const [back] = stepsOf('hang-on', 'ice', build);
    const said = [30, 60, 144].map((fps) => run(back!, 2 * HILL_PHASE_S + 0.3, undefined, fps).line);
    const nm = said.map((line) => n(/муфта працює: .*задній вал до ([\d\s\u00a0\u202f]+) Н·м/.exec(line)![1]!));
    for (const v of nm) expect(Math.abs(v / nm[0]! - 1), said.join('\n')).toBeLessThan(0.03);
    // The rear tyres set it and not the coupling, as the caption says: well under what the plates can pass.
    expect(nm[0]!).toBeLessThan(0.65 * 1300);
  });

  it('say something at every moment and never a broken number', () => {
    for (const [page, scene] of [['centre-lsd', 'ice'], ['full-time', 'ice'], ['full-time', 'low'], ['hang-on', 'ice']] as const) {
      for (const step of stepsOf(page, scene, build)) run(step, 3, (_r, line) => expect(line, step.title).not.toMatch(/^$|NaN|undefined|Infinity/));
    }
  });
});

describe('the 3D', () => {
  it.each(AWD_CARS.map((a) => a.car))('%s: the wheels and both cases turn by the angles the rig gives; the centre device shows as switched', (id) => {
    const rig = rigOf(id);
    rig.setGround(0, 'air');
    rig.go(true);
    // While the car still gathers speed: once it has caught up with the held engine, no wheel runs ahead.
    rig.advance(Seconds(1));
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

describe('the LuAZ-969M’s creeper, hubs and lock (stage V7d)', () => {
  const steps = stepsOf('part-time', 'low', (id) => buildTwoAxleDrive(id));
  const luaz = luazFacts(buildTwoAxleDrive(LUAZ));

  it('works its captions’ figures out from the drive: 38.4 overall in the creeper, 20.3 in first, the hubs’ 1.294', () => {
    expect(luaz.overall[1]).toBeCloseTo(7.2 * 4.125 * 1.294, 2);
    expect(luaz.overall[0]).toBeCloseTo(3.8 * 4.125 * 1.294, 2);
    expect(luaz.finalDrive).toBeCloseTo(4.125, 6);
    expect(luaz.forceN[1] / luaz.forceN[0]).toBeCloseTo(7.2 / 3.8, 1);
    expect(steps).toHaveLength(3);
    for (const figure of ['38,4', '20,3', '1,294']) expect(steps[0]!.text).toContain(figure);
    expect(steps[1]!.text).toContain('280 мм');
    for (const { text } of steps) expect(text).not.toMatch(/NaN|undefined/);
  });

  it('stands in first on a hill past what first pulls, and climbs it in the creeper', () => {
    const { rig, line } = run(steps[0]!, 2 * (HILL_PHASE_S + 1) + 1);
    expect(line).toContain('перша: стоїть');
    expect(line).toContain('знижувальна: їде вгору');
    expect(rig.gear).toBe('L');
    // At the engine's held speed the creeper crawls at under 6 km/h.
    const kmh = rig.readings().v * 3.6;
    expect(kmh).toBeGreaterThan(5);
    expect(kmh).toBeLessThan(6);
  });

  it('has 1.294 times less torque in the halfshaft than at the wheel', () => {
    const { rig, line } = run(steps[1]!, 9);
    const nm = (rig.veh.bus.driveNm[2]! + rig.veh.bus.driveNm[3]!) / 2;
    expect(nm).toBeGreaterThan(300);
    expect(line).toContain(`${Math.round(nm)} Н·м`);
    expect(line).toContain(`${Math.round(nm / 1.294)} Н·м`);
  });

  it('does not move on its diagonal until the rear differential is locked', () => {
    const { rig, line } = run(steps[2]!, 2 * LEVEL_PHASE_S + 1);
    expect(line).toMatch(/^вільний: 0,0 км\/год; заблокований: 1\d,\d км\/год/);
    expect(rig.rearLock).toBe(true);
  });

  it('leaves the rig in first with its lock out for the next step', () => {
    const { rig } = run(steps[2]!, LEVEL_PHASE_S + 1);
    applyAwdScene(rig, steps[0]!.scene);
    expect([rig.gear, rig.rearLock]).toEqual(['1', false]);
    expect(() => rig.setGear('9')).toThrow();
  });
});
