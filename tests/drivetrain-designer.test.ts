// The drivetrain designer's model (stage V9a): a design always builds and settles once, a car as made stays the car as
// made, the quick figures stand beside the runs they stand for, and every control has something to say.
import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { fourWheelDrive } from '../src/data/driveline-drive.ts';
import { k2RunOf, withFigures } from '../src/data/k2-car.ts';
import { anyK2RunOf, hasK2Run } from '../src/data/k2-electric.ts';
import { siteZeroTo100 } from '../src/data/site-time.ts';
import { decodeDriveline, encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { DESIGN_KEYS, factoryDesign, isFactory, isFlag, optionsOf, RANGES, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { controlsOf, DRIVELINE_CONTROLS, triesOf } from '../src/drive-layout/designer/controls.ts';
import type { DesignKey, DrivelineDesign, NumberKey } from '../src/drive-layout/designer/design.ts';
import { diagnoseDriveline, type FindingCode } from '../src/drive-layout/designer/diagnostics.ts';
import { DONOR_IDS, donorOf } from '../src/drive-layout/designer/donors.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import { DRIVELINE_PRESETS, presetById } from '../src/drive-layout/designer/presets.ts';
import { causesPass, previewChange } from '../src/drive-layout/designer/sensitivity.ts';
import { designToDriveline } from '../src/drive-layout/designer/to-driveline.ts';
import { newK2Moment, sampleK2, waySlip, type K2Record } from '../src/drive-layout/k2-record.ts';
import { awdVehicle, CENTRE_FRONT, CENTRE_REAR, COUPLING, couplingIds, couplingLead, FRONT_SHAFT, REAR_SHAFT } from '../src/drivetrain/awd.ts';
import type { CentreDef } from '../src/drivetrain/awd-car.ts';
import { iceFrontLimitGrade } from '../src/drivetrain/awd-figures.ts';
import { AwdRig } from '../src/drivetrain/awd-rig.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { CouplingControl } from '../src/drivetrain/control/coupling.ts';
import { CLUTCH, CRANK, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { limitGrade } from '../src/drivetrain/diff-rig.ts';
import { fullLoadTorque } from '../src/drivetrain/engine-stub.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { awdCarOf } from '../src/drivetrain/driveline-record.ts';
import { FINDINGS } from '../src/ui/drivetrains/designer/words.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { cgHeightM } from '../src/vehicle/car.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';

const LC100 = 'toyota-land-cruiser-100';
const STI = 'subaru-wrx-sti-va';
const LUAZ = 'luaz-969m';
const YARIS = 'toyota-gr-yaris';
const C4 = 'porsche-911-carrera-4-992';
const wheels = (id: SurfaceId): [number, number, number, number] => [SURFACE_MU[id], SURFACE_MU[id], SURFACE_MU[id], SURFACE_MU[id]];
const design = (donor: string, patch: Partial<DrivelineDesign> = {}): DrivelineDesign => editDesign(factoryDesign(donor), patch);
const share = (a: number, b: number): number => Math.abs(a / b - 1);

/** A repeatable stream of numbers 0…1 (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Somebody's link: any value of any field, some of them of the wrong type or far outside the range. */
function hostile(random: () => number): Partial<Record<DesignKey, unknown>> {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const donor = pick(DONOR_IDS);
  const raw: Partial<Record<DesignKey, unknown>> = { donor };
  const words = ['open', 'plate', 'helical', 'torsen', 'locked', 'dog', 'twin-clutch', 'superposition', 'viscous', 'self-locking', 'front', 'rear', 'both', 'permanent', 'part-time', 'coupling', 'electric', 'slip', 'predictive'];
  const wrong = [undefined, null, Number.NaN, Number.POSITIVE_INFINITY, '7', 'x', {}, [], -1e9, 1e9, true];
  for (const key of DESIGN_KEYS) {
    if (key === 'donor') continue;
    const dice = random();
    if (dice < 0.2) raw[key] = pick(wrong);
    else if (dice < 0.9) {
      if (Object.hasOwn(RANGES, key)) {
        const { min, max } = RANGES[key as NumberKey];
        raw[key] = min + (max - min) * (random() * 1.4 - 0.2);
      } else raw[key] = isFlag(key) ? random() < 0.5 : pick(optionsOf(factoryDesign(donor), key) && random() < 0.7 ? optionsOf(factoryDesign(donor), key)! : words);
    }
  }
  return raw;
}

describe('a design', () => {
  it('settles once, whatever it came from, and builds', () => {
    const random = seeded(9);
    for (let i = 0; i < 1500; i++) {
      const raw = hostile(random);
      const d = resolveDriveline(raw);
      expect(resolveDriveline(d), JSON.stringify(raw)).toEqual(d);
      const driveline = designToDriveline(d);
      expect(driveline.driven).toBe(d.driven);
      if (d.driven === 'both' && d.cls !== 'electric') awdCarOf(driveline);
      if (i % 10 > 0) continue;
      const p = evaluateDriveline(d);
      for (const [name, n] of Object.entries({ speed: p.dry.at5sKmh, snow: p.snow.at5sKmh, ice: p.ice.grade, gas: p.gas.understeerRad, windup: p.windup.wheelNm, eta: p.efficiency, mass: p.car.massKg })) expect(Number.isFinite(n), `${name} ${JSON.stringify(d)}`).toBe(true);
      diagnoseDriveline(p);
    }
  });

  it('of an unknown donor or of nothing is still a car', () => {
    expect(DONOR_IDS).toContain(resolveDriveline({}).donor);
    expect(isFactory(resolveDriveline({ donor: 'no-such-car' }))).toBe(true);
  });

  it('never moves the engine: across the car its front wheels are driven and come first', () => {
    const across = DONOR_IDS.map(donorOf).filter((x) => x.kind === 'engine' && x.transverse);
    expect(across.map((x) => x.id)).toEqual(expect.arrayContaining(['civic-type-r-fk8', 'toyota-gr-yaris', 'ford-focus-rs-mk3']));
    for (const { id } of across) {
      expect(design(id, { driven: 'rear' }).driven).not.toBe('rear');
      expect(design(id, { driven: 'both', cls: 'coupling', primary: 'rear' }).primary).toBe('front');
    }
    for (const id of ['bmw-m3-e30', 'porsche-718-cayman-gt4', STI]) expect(design(id, { driven: 'rear' }).driven).toBe('rear');
  });

  it('of an electric donor has motors and nothing between the axles', () => {
    const d = design('tesla-model-3-lr-awd', { cls: 'permanent', driven: 'rear', deviceR: 'twin-clutch' });
    expect(d.cls).toBe('electric');
    expect(d.deviceR).toBe('open');
    const { power, link, front } = designToDriveline(d);
    expect('motors' in power && power.motors.front).toBeNull();
    expect(link).toBeNull();
    expect(front).toBeNull();
    for (const id of DONOR_IDS.filter((x) => donorOf(x).kind === 'engine')) expect(design(id, { cls: 'electric' }).cls).not.toBe('electric');
  });

  it('of the donor as made is its own record, not a copy', () => {
    for (const id of DONOR_IDS) {
      const d = factoryDesign(id);
      expect(resolveDriveline(d), id).toEqual(d);
      expect(designToDriveline(d), id).toBe(donorOf(id).own);
      expect(evaluateDriveline(d).car.addedKg, id).toBe(0);
    }
  });

  it('survives its link', () => {
    const random = seeded(21);
    const some = [...DRIVELINE_PRESETS.map((p) => p.design()), ...Array.from({ length: 200 }, () => resolveDriveline(hostile(random)))];
    for (const d of some) expect(decodeDriveline(encodeDriveline(d))).toEqual(d);
    for (const p of DRIVELINE_PRESETS.filter((x) => x.factory)) expect(encodeDriveline(p.design()).length).toBeLessThan(60);
    for (const text of ['', '!!!', 'bnVsbA', 'WzFd', 'NQ']) expect(decodeDriveline(text), text).toBeNull();
    // An old or foreign link's unknown fields are dropped, the known ones checked.
    const foreign = btoa(JSON.stringify({ donor: LUAZ, colour: 'red', low: 99, __proto__: 3 }));
    expect(decodeDriveline(foreign)).toEqual(design(LUAZ, { low: RANGES.low.max }));
  });
});

describe('the quick figures', () => {
  /** The run that answers for a car: on four wheels where it has a chassis there, else on the longitudinal one. */
  const runOf = (id: string, surface: SurfaceId): number | null =>
    hasK2Run(id) ? anyK2RunOf({ car: id, lane: 'own', surfaceMu: wheels(surface) }).finish().to100KmhS : awdDynamicRun(fourWheelDrive(id)!, { surfaceMu: SURFACE_MU[surface] }).zeroTo100S;

  it('launch every car as made within 5 % of its run', () => {
    for (const id of DONOR_IDS) {
      if (id === LUAZ) continue;
      const p = evaluateDriveline(factoryDesign(id));
      // The Focus RS is an open miss of the run. Its driver gives the front axle all four wheels' torque before the rear
      // clutches have closed, the clutch locks on the spinning front wheels and the engine falls to 1500 rpm.
      expect(share(p.dry.toHundredS!, runOf(id, 'dry')!), `${id} dry`).toBeLessThan(id === 'ford-focus-rs-mk3' ? 0.06 : 0.05);
      if (id !== LC100) expect(share(p.snow.toHundredS!, runOf(id, 'snow')!), `${id} snow`).toBeLessThan(0.05);
    }
  }, 120_000);

  it('are the gearbox section\'s own quasi-static run on one driven axle', () => {
    // The two differ in the step and the tyre's table, and by the height of the centre of mass each section takes.
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992']) {
      expect(share(evaluateDriveline(factoryDesign(id)).dry.toHundredS!, siteZeroTo100(id)!), id).toBeLessThan(0.02);
    }
  }, 60_000);

  it('do so for the LuAZ by its speed at 5 s, for it never sees 100', () => {
    const p = evaluateDriveline(factoryDesign(LUAZ));
    expect(p.dry.toHundredS).toBeNull();
    for (const surface of ['dry', 'snow'] as const) {
      const run = awdDynamicRun(fourWheelDrive(LUAZ)!, { surfaceMu: SURFACE_MU[surface], maxS: 6 });
      expect(share(p[surface].at5sKmh, run.speeds[Math.round(5 / run.sampleS)]! * 3.6), surface).toBeLessThan(0.05);
    }
  }, 60_000);

  // On snow one rear wheel of the Land Cruiser spins past its peak behind three open differentials: the propshaft's torque
  // unloads it on the live axle, and the driver lets it. The quick launch has both wheels of an axle alike, as the
  // longitudinal run has, so it is held to that one, and what the four-wheel run adds is stated.
  it('know the Land Cruiser on snow without the wheel that spins', () => {
    const quick = evaluateDriveline(factoryDesign(LC100)).snow.toHundredS!;
    expect(share(quick, awdDynamicRun(fourWheelDrive(LC100)!, { surfaceMu: SURFACE_MU.snow }).zeroTo100S!)).toBeLessThan(0.05);
    const run = anyK2RunOf({ car: LC100, lane: 'own', surfaceMu: wheels('snow') }).finish();
    const m = newK2Moment();
    const mean = [0, 0, 0, 0];
    for (let t = 3; t < 8; t += 0.05) {
      sampleK2(run, t, m);
      for (let i = 0; i < 4; i++) mean[i]! += waySlip(m, i) / 100;
    }
    expect(Math.max(...mean)).toBeGreaterThan(2 * Math.min(...mean));
    expect(run.to100KmhS!).toBeGreaterThan(quick);
  }, 60_000);

  it('launch a rebuilt car within 5 % of the four-wheel run of the same masses', () => {
    const cases = [
      ['porsche-718-cayman-gt4', 'fwd', { driven: 'front' }],
      ['civic-type-r-fk8', 'split', { driven: 'both', cls: 'permanent', centreSplit: 0.3 }],
      ['bmw-m3-e30', 'split', { driven: 'both', cls: 'permanent', centreSplit: 0.5 }],
      [STI, 'rwd', { driven: 'rear' }],
    ] as const;
    for (const [car, lane, patch] of cases) {
      const d = design(car, { deviceF: 'open', deviceR: 'open', ...patch });
      const p = evaluateDriveline(d);
      const { massKg, frontShare, cgHeightM } = p.car;
      for (const surface of ['dry', 'snow'] as const) {
        const run = k2RunOf({ car, lane, splitFront: d.centreSplit, surfaceMu: wheels(surface), figures: { massKg, frontShare, cgHeightM } }).finish();
        expect(share(p[surface].toHundredS!, run.to100KmhS!), `${car} ${lane} ${surface}`).toBeLessThan(0.05);
      }
    }
  }, 120_000);

  it('show a car as made with exactly the figure of the site, and scale a change from it', () => {
    for (const id of ['civic-type-r-fk8', STI, 'tesla-model-3-lr-awd']) {
      const site = siteZeroTo100(id)!;
      const own = evaluateDriveline(factoryDesign(id), { siteTo100S: site });
      expect(own.dry.toHundredS).toBeCloseTo(site, 9);
      expect(own.dry.anchored).toBe(true);
      expect(own.snow.anchored).toBe(false);
    }
    const d = design(STI, { driven: 'front' });
    const [free, tied] = [evaluateDriveline(d), evaluateDriveline(d, { siteTo100S: 5 })];
    expect(free.dry.anchored).toBe(false);
    expect(tied.dry.toHundredS! / 5).toBeCloseTo(free.dry.toHundredS! / evaluateDriveline(factoryDesign(STI)).dry.toHundredS!, 9);
    expect(siteZeroTo100(LUAZ)).toBeNull();
  }, 60_000);

  it('wind tied axles up at 6 m as the tight-turn run does', () => {
    const cars = [LC100, STI];
    for (const id of cars) {
      const run = k2RunOf({ car: id, lane: 'own', lockCentre: true, surfaceMu: wheels('dry'), figures: { cgHeightM: factoryDesign(id).cgHeightM }, run: { kind: 'tight-turn', maxS: 11 } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) {
        sampleK2(run, 9 + i / 50, m);
        sum += Math.abs(m.windupNm) / 100;
      }
      expect(share(evaluateDriveline(factoryDesign(id)).windup.shaftNm, sum), id).toBeLessThan(0.08);
    }
    expect(evaluateDriveline(design(STI, { centreLock: false })).windup).toMatchObject({ shaftNm: 0, by: 'none' });
    expect(evaluateDriveline(design(LUAZ, { cls: 'permanent', centreLock: false })).windup.by).toBe('none');
  }, 60_000);

  it('wind clutches up at 6 m as the run does: a parked coupling hardly, a fluid by the part of the gap it takes from the tyres', () => {
    const steady = (car: string, centre: Partial<CentreDef>): number => {
      const run = k2RunOf({ car, lane: 'own', devices: { centre }, surfaceMu: wheels('dry'), figures: { cgHeightM: factoryDesign(car).cgHeightM }, run: { kind: 'tight-turn', maxS: 11 } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) sum += Math.abs(sampleK2(run, 9 + i / 50, m).windupNm) / 100;
      return sum;
    };
    const fluid = (nmPerRadS: number, more: Partial<CentreDef>): Partial<CentreDef> => ({ device: { kind: 'viscous', nmPerRadS }, lock: false, ...more });
    const hung = { frontShare: 1, overspeed: undefined };
    const cases: Array<[string, Partial<DrivelineDesign>, Partial<CentreDef>]> = [
      [YARIS, {}, {}],
      [YARIS, { couplingMode: 'viscous', centreViscous: 100 }, fluid(100, hung)],
      [STI, { centreDevice: 'viscous', centreLock: false, centreViscous: 100 }, fluid(100, {})],
    ];
    for (const [car, patch, centre] of cases) {
      const { windup } = evaluateDriveline(design(car, patch));
      expect(share(windup.shaftNm, steady(car, centre)), `${car} ${JSON.stringify(patch)}`).toBeLessThan(0.08);
      expect(windup.by).toBe('clutch');
    }
    // The electronics let go what tied axles would hold; a fluid cannot.
    const { windup } = evaluateDriveline(factoryDesign(YARIS));
    expect(windup.ofTied).toBeLessThan(0.2);
    // A torque on a shaft becomes one at the wheels by the ratio of the axle that shaft leads to.
    const c4 = evaluateDriveline(factoryDesign(C4)).windup;
    expect(c4.wheelNm / c4.shaftNm).toBeCloseTo(fourWheelDrive(C4)!.front.ratio, 9);
    expect(windup.wheelNm / windup.shaftNm).toBeCloseTo(fourWheelDrive(YARIS)!.rear.ratio, 9);
  }, 60_000);

  it('wind an axle geared ahead up at 6 m as the run does: the control takes off what the real angle of the wheels makes, not what the circle does', () => {
    // The front tyres slip sideways, so the wheels are held further round than the circle's own atan(L/R).
    const cases: Array<[string, Partial<DrivelineDesign>]> = [
      [YARIS, { overspeed: 0.05 }],
      [YARIS, { overspeed: 0.1, couplingNm: 1500 }],
      // Geared a tenth ahead, the front shaft lags the rear one even in the turn: there is no lead of the turn's to take off.
      [STI, { cls: 'coupling', primary: 'rear', couplingMode: 'slip', couplingNm: 1500, overspeed: 0.1 }],
    ];
    const both = (car: string, patch: Partial<DrivelineDesign>): [number, number] => {
      const d = design(car, patch);
      const { centre } = awdCarOf(designToDriveline(d));
      const run = k2RunOf({ car, lane: 'own', devices: { centre }, surfaceMu: wheels('dry'), figures: { cgHeightM: d.cgHeightM }, run: { kind: 'tight-turn', maxS: 11 } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) sum += Math.abs(sampleK2(run, 9 + i / 50, m).windupNm) / 100;
      return [evaluateDriveline(d).windup.shaftNm, sum];
    };
    for (const [car, patch] of cases) expect(share(...both(car, patch)), `${car} ${JSON.stringify(patch)}`).toBeLessThan(0.1);
    // A coupling that only answers to slip finds none in the turn and lets the axles go.
    for (const nm of both(YARIS, { couplingMode: 'slip' })) expect(nm).toBeLessThan(1);
  }, 60_000);

  it('push the car out of its circle, or its tail, the way the run does', () => {
    const deg = 180 / Math.PI;
    const understeer = (run: K2Record): number => {
      const m = newK2Moment();
      const before = sampleK2(run, 1, m).understeer;
      return (sampleK2(run, 1.5, m).understeer - before) * deg;
    };
    let off = 0;
    let n = 0;
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', LC100, STI]) {
      for (const [lane, patch] of [['fwd', { driven: 'front' }], ['rwd', { driven: 'rear' }], ['split', { driven: 'both', cls: 'permanent' }]] as const) {
        const d = design(id, patch);
        if (d.driven !== patch.driven) continue;
        const run = understeer(k2RunOf({ car: id, lane, splitFront: d.centreSplit, surfaceMu: wheels('dry'), run: { kind: 'circle', maxS: 1.6 } }).finish());
        const quick = evaluateDriveline(d).gas.understeerRad * deg;
        expect(Math.sign(quick), `${id} ${lane}: ${quick} for ${run}`).toBe(Math.sign(run));
        expect(Math.abs(quick - run), `${id} ${lane}`).toBeLessThan(1.6);
        off += Math.abs(quick - run);
        n++;
      }
    }
    expect(off / n).toBeLessThan(0.6);
  }, 120_000);

  it('climb with a wheel on ice by what the axles and the link can do', () => {
    const grade = (id: string, patch: Partial<DrivelineDesign> = {}): number => evaluateDriveline(design(id, patch)).ice.grade;
    // Open differentials all round leave the car with four times what the ice holds; each lock adds to it.
    const open = grade(STI, { centreLock: false, deviceF: 'open', deviceR: 'open' });
    const helical = grade(STI, { centreLock: false });
    const centre = grade(STI);
    const all = grade(STI, { deviceF: 'locked', deviceR: 'locked' });
    expect([open, helical, centre, all]).toEqual([open, helical, centre, all].sort((a, b) => a - b));
    expect(grade(STI, { edl: true })).toBeGreaterThan(centre - 1e-9);
    expect(grade('porsche-718-cayman-gt4', { deviceR: 'open' })).toBeLessThan(grade('porsche-718-cayman-gt4'));
  });

  it('climb with a wheel on ice as the core\'s own limit grades say', () => {
    const at = (id: string, patch: Partial<DrivelineDesign>) => evaluateDriveline(design(id, { cgHeightM: cgHeightM(carById(id)!), ...patch })).ice;
    for (const [id, axle] of [['bmw-m3-e30', 'R'], ['civic-type-r-fk8', 'F']] as const) {
      const drive = buildCarDrive(id);
      expect(share(at(id, { [`device${axle}`]: 'open' }).grade, limitGrade(drive).grade), `${id} open`).toBeLessThan(0.01);
      const helical = at(id, { [`device${axle}`]: 'helical', [`tbr${axle}`]: 2.5, [`preload${axle}`]: 0 });
      expect(share(helical.grade, limitGrade(drive, { kind: 'helical', tbr: 2.5 }).grade), `${id} helical`).toBeLessThan(0.01);
    }
    // One wheel on ice behind an open differential leaves its axle no more than two of them would.
    const free = at(STI, { deviceF: 'open', deviceR: 'open', centreLock: false, centreSplit: 0.6 });
    expect(free.axle).toBe('front');
    expect(share(free.grade, iceFrontLimitGrade(buildAwdDrive(STI), 0.6))).toBeLessThan(0.01);
  });

  it('count the brake of a spinning wheel as torque the centre gears share, as the rig does', () => {
    const d = design(STI, { deviceF: 'open', deviceR: 'open', centreLock: false, centreSplit: 0.5, edl: true });
    const { car, ice } = evaluateDriveline(d);
    expect(ice.axle).toBe('rear');
    // By hand: each side of the icy axle carries the ice's force and the brake's, the other axle as much again.
    const { massKg, frontShare } = car;
    const theta = Math.atan(ice.grade);
    const load = massKg * 9.81 * (Math.cos(theta) * (1 - frontShare) + (Math.sin(theta) * d.cgHeightM) / car.body.body.wheelbaseM);
    const iceN = SURFACE_MU.ice * car.table.peakN(load / 2);
    const brakeN = (0.7 * massKg * 9.81 * (1 - frontShare)) / 2;
    expect(share(massKg * 9.81 * Math.sin(theta) + car.roadLoad.a, 4 * iceN + 3 * brakeN)).toBeLessThan(0.01);
    const donor = donorOf(STI);
    if (donor.kind !== 'engine') throw new Error('an engine turns the STI');
    const records = { car: withFigures(donor.car, { massKg, frontShare, cgHeightM: d.cgHeightM }), driveline: designToDriveline(d), gearbox: donor.gearbox, map: donor.map };
    const gains = (grade: number): number => {
      const rig = new AwdRig({ build: (o) => ({ ...twoAxleDrive(records, o), tyre: donor.tyre }) });
      rig.setBrakeControl({ edl: true, vectoring: false });
      rig.setGround(2, 'ice');
      rig.setGrade(grade);
      rig.go(true);
      rig.advance(8);
      const { v } = rig.chassis;
      rig.advance(1);
      return rig.chassis.v > 0.05 ? rig.chassis.v - v : -1;
    };
    expect(gains(0.9 * ice.grade)).toBeGreaterThan(-1e-3);
    expect(gains(1.1 * ice.grade)).toBeLessThan(-1e-3);
  }, 60_000);

  it('give an axle no more than its own motor has', () => {
    const tesla = 'tesla-model-3-lr-awd';
    const weak = evaluateDriveline(design(tesla, { motorNmR: 50, motorKwR: 30 }));
    // With a front wheel on ice the rear motor's 50 N·m through 9:1 and what the ice holds twice are all there is.
    const rearN = (50 * 9) / weak.car.radii.rear;
    const { massKg, frontShare, table } = weak.car;
    const most = (rearN + 2 * SURFACE_MU.ice * table.peakN((massKg * 9.81 * frontShare) / 2)) / (massKg * 9.81);
    expect(weak.ice).toMatchObject({ axle: 'front', by: 'power' });
    expect(weak.ice.grade).toBeGreaterThan(0);
    expect(weak.ice.grade).toBeLessThan(Math.tan(Math.asin(most)));
  });

  it('take the low range away with the transfer case', () => {
    const own = evaluateDriveline(factoryDesign(LC100));
    const two = evaluateDriveline(design(LC100, { driven: 'rear' }));
    expect(designToDriveline(two.design).transfer).toBeNull();
    expect(two.crawlKmh! / own.crawlKmh!).toBeCloseTo(factoryDesign(LC100).low, 2);
    expect(two.pullG).toBeLessThan(own.pullG / 2);
  });

  it('move no more torque across a twin-clutch axle than one clutch holds', () => {
    const focus = 'ford-focus-rs-mk3';
    for (const clutchNmR of [200, 400, 600, 1500]) {
      const p = evaluateDriveline(design(focus, { clutchNmR }));
      expect(p.vectoring!.yawNm, `${clutchNmR}`).toBeGreaterThan(0);
      expect(p.vectoring!.yawNm, `${clutchNmR}`).toBeLessThanOrEqual((clutchNmR * p.car.body.body.trackRearM) / (2 * p.car.radii.rear) + 1e-6);
    }
  });

  it('run a coupling on the lead its gears and tyres make, not on its overspeed alone', () => {
    const c4 = 'porsche-911-carrera-4-992';
    const { clutch } = evaluateDriveline(factoryDesign(c4));
    expect(clutch!.lead).toBeCloseTo(couplingLead(fourWheelDrive(c4)!)!, 9);
    expect(clutch!.lead).toBeGreaterThan(factoryDesign(c4).overspeed);
    expect(evaluateDriveline(design(c4, { overspeed: 0 })).clutch!.tyreW).toBeGreaterThan(0);
  });

  /** The whole core held at 130 km/h in top gear, the coupling clamped by the pedal that takes: heat of the discs and of the tyres, W. */
  function cruise(maxNm: number, overspeed: number): { clutchW: number; tyreW: number } {
    const own = buildAwdDrive(YARIS).centre;
    if (own.device.kind !== 'coupling') throw new Error('a coupling');
    const ad = buildAwdDrive(YARIS, { centre: { ...own, device: { ...own.device, maxNm }, overspeed } });
    const veh = awdVehicle(ad);
    const { solver: s, bus } = veh;
    const [crank, front, rear] = [CRANK, CENTRE_FRONT, CENTRE_REAR].map((id) => memberIndex(s.core, id)) as [number, number, number];
    const control = new CouplingControl(s, { ...own.device, maxNm }, couplingIds(ad));
    const gear = ad.gears.at(-1)!;
    const omega = (130 / 3.6 / ad.radius[0]!) * gear.ratio * ad.front.ratio;
    s.command[elementIndex(s.core, gear.element)] = 600;
    s.command[elementIndex(s.core, CLUTCH)] = 1;
    const shafts = [FRONT_SHAFT, REAR_SHAFT].map((id) => s.core.springs.ids.indexOf(id));
    const h = 1 / 3000;
    const full = fullLoadTorque(ad.map, omega) * gear.ratio;
    let pedal = 0.2;
    let [clutchW, tyreW, n] = [0, 0, 0];
    while (veh.time < 22) {
      s.drive[crank] = omega * Math.min(1, veh.time / 15);
      control.step(s, h, pedal, 0, (veh.chassis as LongitudinalChassis).v);
      veh.step(h);
      const asked = shafts.reduce((nm, i) => nm + s.springApplied[i]!, 0) / full;
      pedal += ((Math.min(1, Math.max(0, asked)) - pedal) * h) / 0.2;
      if (veh.time < 21) continue;
      n++;
      clutchW += Math.abs(s.torque[elementIndex(s.core, COUPLING)]! * (s.memberSpeed(front) - s.memberSpeed(rear)));
      for (let k = 0; k < 4; k++) tyreW += bus.fx[k]! * (bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!);
    }
    return { clutchW: clutchW / n, tyreW: tyreW / n };
  }

  it('charge a lead to the tyres while the discs hold and to the discs only once they slip, as the core does', () => {
    const level = cruise(1300, 0).tyreW;
    for (const [couplingNm, overspeed] of [[1300, 0.01], [1300, 0.03], [100, 0.03], [450, 0.1]] as const) {
      const clutch = evaluateDriveline(design(YARIS, { couplingNm, overspeed })).clutch!;
      const run = cruise(couplingNm, overspeed);
      const name = `${couplingNm} N·m, ${overspeed}`;
      expect(share(clutch.tyreW, run.tyreW - level), name).toBeLessThan(0.15);
      if (couplingNm === 1300) expect([clutch.heatW, run.clutchW < 1], name).toEqual([0, true]);
      else expect(share(clutch.heatW, run.clutchW), name).toBeLessThan(0.15);
    }
    // While the discs hold the loss goes with the square of the lead: the force between the axles grows with it, and so does the slip.
    const at = (overspeed: number) => evaluateDriveline(design(YARIS, { overspeed })).clutch!.tyreW;
    expect(at(0.02) / at(0.01)).toBeCloseTo(4, 0);
  }, 120_000);

  it('rank the losses: one driven axle loses the least, two axles for good the most', () => {
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', STI]) {
      const own = evaluateDriveline(design(id, { driven: 'front', deviceF: 'open' }));
      const both = evaluateDriveline(design(id, { driven: 'both', cls: 'permanent', centreSplit: 0.5 }));
      expect(both.efficiency).toBeLessThan(own.efficiency);
      expect(own.efficiencyRank.place).toBe(1);
      expect(both.efficiencyRank.place).toBeGreaterThan(own.efficiencyRank.place);
      expect(both.car.massKg).toBeGreaterThan(own.car.massKg + 30);
    }
  });
});

describe('the findings', () => {
  const codes = (d: DrivelineDesign): FindingCode[] => diagnoseDriveline(evaluateDriveline(d)).map((f) => f.code);
  const severity = (d: DrivelineDesign, code: FindingCode) => diagnoseDriveline(evaluateDriveline(d)).find((f) => f.code === code)?.severity;

  it('are never fatal for a car as made or a preset', () => {
    for (const p of DRIVELINE_PRESETS) for (const f of diagnoseDriveline(evaluateDriveline(p.design()))) {
      expect(f.severity, `${p.id} ${f.code}`).not.toBe('fatal');
      if (p.factory) expect(f.severity, `${p.id} ${f.code}`).toBe('note');
    }
  });

  it('name a dog shut on asphalt, and only warn once it is', () => {
    expect(severity(design(LUAZ), 'windup-dog')).toBe('note');
    expect(severity(design(LUAZ, { dogEngaged: true }), 'windup-dog')).toBe('warning');
    expect(codes(design(LUAZ, { cls: 'permanent', centreLock: false }))).not.toContain('windup-dog');
  });

  it('name a lifted wheel under a device that only multiplies, until brakes or a preload help it', () => {
    expect(codes(design(STI))).toContain('lifted-wheel');
    expect(codes(design(STI, { edl: true }))).not.toContain('lifted-wheel');
    expect(codes(design(STI, { preloadF: 100, preloadR: 100 }))).not.toContain('lifted-wheel');
    expect(codes(design(STI, { deviceF: 'open', deviceR: 'open' }))).not.toContain('lifted-wheel');
  });

  it('name two clutches without overspeed, or inside the radii their overspeed leaves', () => {
    const focus = 'ford-focus-rs-mk3';
    expect(severity(design(focus), 'vectoring-radius')).toBe('note');
    expect(severity(design(focus, { overspeed: 0.012 }), 'vectoring-radius')).toBe('warning');
    expect(severity(design(focus, { overspeed: 0 }), 'vectoring-no-overspeed')).toBe('warning');
  });

  it('name a coupling too weak for its axle, one without a lead, and one that burns', () => {
    const yaris = 'toyota-gr-yaris';
    expect(codes(design(yaris, { overspeed: 0 }))).toContain('coupling-no-lead');
    expect(codes(design(yaris))).not.toContain('coupling-no-lead');
    expect(severity(design(yaris, { couplingNm: 200 }), 'clutch-short')).toBe('warning');
    expect(codes(design(yaris))).not.toContain('clutch-short');
    // Discs that hold leave a big lead to the tyres; weak ones slip under it and burn.
    expect(severity(design(yaris, { overspeed: 0.05 }), 'lead-scrub')).toBe('warning');
    expect(codes(design(yaris, { overspeed: 0.05 }))).not.toContain('coupling-heat');
    expect(severity(design(yaris, { overspeed: 0.05, couplingNm: 100 }), 'coupling-heat')).toBe('warning');
  });

  it('name a clutch that resists a tight turn only where nothing lets it go', () => {
    expect(codes(design(YARIS))).not.toContain('windup-clutch');
    expect(codes(design(C4))).not.toContain('windup-clutch');
    expect(codes(design(YARIS, { couplingMode: 'viscous', centreViscous: 100 }))).toContain('windup-clutch');
  });

  it('say of two clutches over which radii they cannot push off the gas, and how the gas narrows them', () => {
    const p = evaluateDriveline(design(YARIS, { deviceR: 'twin-clutch', overspeed: 0.01 }));
    const { dead, deadAtGas, yawNm } = p.vectoring!;
    expect(dead!.from).toBeLessThan(40);
    expect(dead!.to).toBeGreaterThan(40);
    // The moment on the 40 m circle is the one at full gas, so it has to stand outside the radii left there.
    expect(yawNm).toBeGreaterThan(0);
    expect(deadAtGas === null || deadAtGas.to < 40).toBe(true);
    const text = FINDINGS['vectoring-radius'].text(diagnoseDriveline(p).find((f) => f.code === 'vectoring-radius')!);
    expect(text).toMatch(/Без газу/);
    expect(text).toMatch(/Під повним газом/);
  });

  it('name a split far from the share the tyres would like', () => {
    const gt4 = 'porsche-718-cayman-gt4';
    expect(severity(design(gt4, { driven: 'both', cls: 'permanent', centreSplit: 0.6 }), 'split-far')).toBe('warning');
    expect(codes(design(gt4, { driven: 'both', cls: 'permanent', centreSplit: 0.3 }))).not.toContain('split-far');
  });
});

describe('the controls', () => {
  /** Every preset, and layouts that bring out the parts no car of the section has. */
  const bases: DrivelineDesign[] = [
    ...DRIVELINE_PRESETS.map((p) => p.design()),
    design('civic-type-r-fk8', { deviceF: 'plate' }),
    design('civic-type-r-fk8', { driven: 'both', cls: 'permanent', centreDevice: 'self-locking', centreLock: false, deviceR: 'plate' }),
    design('porsche-911-carrera-4-992', { cls: 'permanent', centreDevice: 'self-locking', centreSplit: 0.45, deviceR: 'superposition' }),
    design(STI, { centreDevice: 'viscous', centreLock: false }),
    design('bmw-m3-e30', { driven: 'both', cls: 'coupling', primary: 'rear', deviceF: 'twin-clutch', overspeed: 0.02 }),
    design('bmw-m3-e30', { driven: 'both', cls: 'coupling', primary: 'rear', deviceF: 'superposition' }),
  ];

  it('cover every field of a design once', () => {
    const keys = DRIVELINE_CONTROLS.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual([...DESIGN_KEYS].sort());
  });

  it('no control is dead', () => {
    for (const { key, only } of DRIVELINE_CONTROLS) {
      if (key === 'donor') continue;
      const shown = bases.filter((d) => controlsOf(d).some((c) => c.key === key));
      expect(shown.length, `${key} applies to no base`).toBeGreaterThan(0);
      const moves = shown.some((d) => triesOf(d, key).some((value) => previewChange(d, key, value).length > 0));
      expect(moves, key).toBe(!only);
    }
  }, 60_000);

  it('name what a figure hangs on, one control at a time', () => {
    const pass = causesPass(design('toyota-gr-yaris'), 'ice', 5);
    let steps = 0;
    let done = pass.next();
    for (; !done.done; done = pass.next()) steps++;
    expect(steps).toBeGreaterThan(5);
    expect(done.value.length).toBeGreaterThan(0);
    expect(done.value.every((c, i, all) => i === 0 || c.change.size <= all[i - 1]!.change.size)).toBe(true);
  });

  it('another donor starts from that car as made', () => {
    const d = editDesign(design(STI, { driven: 'front', low: 3 }), { donor: 'bmw-m3-e30' });
    expect(d).toEqual(factoryDesign('bmw-m3-e30'));
  });

  it('presets are every car of the pages and three questions', () => {
    expect(DRIVELINE_PRESETS.filter((p) => p.factory).map((p) => p.id)).toEqual([...DONOR_IDS]);
    expect(presetById('gt4-fwd')!.design()).toMatchObject({ donor: 'porsche-718-cayman-gt4', driven: 'front' });
    expect(presetById('civic-awd-30-70')!.design()).toMatchObject({ donor: 'civic-type-r-fk8', driven: 'both', cls: 'permanent', centreSplit: 0.3 });
    expect(presetById('luaz-full-time')!.design()).toMatchObject({ donor: LUAZ, driven: 'both', cls: 'permanent' });
    for (const id of DONOR_IDS) expect(donorOf(id).kind === 'motors' || carById(id), id).toBeTruthy();
  });
});
