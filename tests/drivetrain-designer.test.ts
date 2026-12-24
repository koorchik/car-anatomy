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
import { otherAxle, type DesignKey, type DrivelineDesign, type NumberKey } from '../src/drive-layout/designer/design.ts';
import { diagnoseDriveline, type FindingCode } from '../src/drive-layout/designer/diagnostics.ts';
import { DONOR_IDS, donorOf } from '../src/drive-layout/designer/donors.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { ENGINE_AXES, engineAxisOf, forcedAxle, turnEngine } from '../src/drive-layout/designer/engine-axis.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import { DRIVELINE_PRESETS, presetById } from '../src/drive-layout/designer/presets.ts';
import { randomDesign } from '../src/drive-layout/designer/random.ts';
import { causesPass, previewChange } from '../src/drive-layout/designer/sensitivity.ts';
import { designToDriveline } from '../src/drive-layout/designer/to-driveline.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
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
import { CrankRadPerS, DEG_PER_RAD, Kilowatts, Metres, NewtonMetres, NewtonMetreSecondsPerRad, Newtons, Seconds } from '../src/shared/units.ts';
import { FINDINGS } from '../src/ui/drivetrains/designer/words.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { cgHeightM } from '../src/vehicle/car.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';
import type { BodyCarId } from '../src/data/ids.ts';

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

  it('takes every switch and choice its panel offers', () => {
    const random = seeded(3);
    // A portal axle that gives its hubs' gears up for a superposition unit can have the other axle's halfshaft cut.
    const portal = design(LUAZ, { cls: 'coupling', couplingMode: 'predictive', deviceF: 'superposition', deviceR: 'open' });
    expect(portal.hub).toBe(1);
    expect(controlsOf(portal).map((c) => c.key)).toContain('decoupler');
    for (const d of [portal, ...Array.from({ length: 400 }, () => resolveDriveline(hostile(random)))]) {
      for (const { key } of controlsOf(d)) {
        if (key === 'donor' || Object.hasOwn(RANGES, key)) continue;
        for (const value of triesOf(d, key)) expect(editDesign(d, { [key]: value })[key], `${key} ${JSON.stringify(d)}`).toBe(value);
      }
    }
  });

  it('of an unknown donor or of nothing is still a car', () => {
    expect(DONOR_IDS).toContain(resolveDriveline({}).donor);
    expect(isFactory(resolveDriveline({ donor: 'no-such-car' }))).toBe(true);
  });

  it('never moves the engine: across the car its front wheels are driven and come first', () => {
    const across = DONOR_IDS.map(donorOf).filter((x) => x.kind === 'engine' && x.transverse);
    expect(across.map((x) => x.id)).toEqual(expect.arrayContaining(['civic-type-r-fk8', 'toyota-gr-yaris', 'ford-focus-rs-mk3'] as const));
    for (const { id } of across) {
      expect(design(id, { driven: 'rear' }).driven).not.toBe('rear');
      expect(design(id, { driven: 'both', cls: 'coupling', primary: 'rear' }).primary).toBe('front');
    }
    for (const id of ['bmw-m3-e30', 'porsche-718-cayman-gt4', STI] as const) expect(design(id, { driven: 'rear' }).driven).toBe('rear');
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

describe('a design of before stage W9', () => {
  // Links people keep: written by the designer when it had neither the coupling's place nor the cut halfshaft.
  const LINKS = [
    'eyJkb25vciI6InN1YmFydS13cngtc3RpLXZhIiwiY2xzIjoiY291cGxpbmciLCJjb3VwbGluZ0xhZ1MiOjAuMTgxNSwib3ZlcnNwZWVkIjowLjA0NSwicHJlbG9hZFIiOjEzMCwidGJyUiI6NC44MTAwMDAwMDAwMDAwMDA1LCJicmFrZVZlY3RvcmluZyI6dHJ1ZSwiaHViIjoxLjQsImNnSGVpZ2h0TSI6MC41MTV9',
    'eyJkb25vciI6ImJtdy1tMy1lMzAiLCJkcml2ZW4iOiJib3RoIiwiY2xzIjoiY291cGxpbmciLCJjb3VwbGluZ05tIjoxMDY1LCJjb3VwbGluZ0xhZ1MiOjAuMTMyNSwib3ZlcnNwZWVkIjowLjAxLCJsb2NrRHJpdmVSIjowLjIsImxvY2tDb2FzdFIiOjAuNjgsImxvdyI6Mi44LCJodWIiOjEuMiwiY2dIZWlnaHRNIjowLjg3MjV9',
    'eyJkb25vciI6InBvcnNjaGUtOTExLWNhcnJlcmEtNC05OTIiLCJvdmVyc3BlZWQiOjAuMDg1LCJlZGwiOnRydWUsImJyYWtlVmVjdG9yaW5nIjp0cnVlLCJjZ0hlaWdodE0iOjAuODE3NTAwMDAwMDAwMDAwMX0',
    'eyJkb25vciI6InRveW90YS1nci15YXJpcyIsImRldmljZVIiOiJkb2ciLCJjb3VwbGluZ01vZGUiOiJ2aXNjb3VzIiwiY2VudHJlVmlzY291cyI6NDAuNiwibG93IjoxLjksImh1YiI6MS4xNSwiY2dIZWlnaHRNIjowLjYyNX0',
    'eyJkb25vciI6InRveW90YS1sYW5kLWNydWlzZXItMTAwIiwiY2VudHJlRGV2aWNlIjoic2VsZi1sb2NraW5nIiwibG9ja1BsdXMiOjAuMjYsImxvY2tNaW51cyI6MC4yOCwiZGV2aWNlUiI6ImhlbGljYWwiLCJjZW50cmVQcmVsb2FkIjoyMDAsImVkbCI6dHJ1ZSwibG93IjoyLjM1LCJodWIiOjEuOTUsImNnSGVpZ2h0TSI6MC4zNX0',
    'eyJkb25vciI6ImNpdmljLXR5cGUtci1mazgiLCJkcml2ZW4iOiJib3RoIiwiY2VudHJlU3BsaXQiOjAuM30',
  ];

  it('is the same design: what its link says over the car as made, with a whole halfshaft', () => {
    for (const link of LINKS) {
      const said = JSON.parse(atob(link)) as Partial<DrivelineDesign>;
      const d = decodeDriveline(link)!;
      expect(d).toEqual({ ...factoryDesign(said.donor!), ...said });
      expect(d).toMatchObject({ couplingPlace: 'axle', decoupler: false });
      expect(encodeDriveline(d)).toBe(link);
      const { link: made } = designToDriveline(d);
      expect(made).not.toHaveProperty('decoupler');
    }
  });

  it('is of the same car when nothing names one', () => {
    expect(resolveDriveline({}).donor).toBe('civic-type-r-fk8');
    expect(DONOR_IDS.slice(-3)).toEqual(['audi-q5-8r', 'audi-q5-fy', 'porsche-macan-95b']);
  });
});

describe('the coupling behind the gearbox and the axle it cuts off', () => {
  const Q5 = 'audi-q5-fy';
  const MACAN = 'porsche-macan-95b';
  const linkOf = (d: DrivelineDesign) => {
    const { link } = designToDriveline(d);
    if (link?.kind !== 'coupling') throw new Error('a coupling');
    return link;
  };

  it('are read from the records: both of them in the Q5 of 2019, the place alone in the Macan', () => {
    expect(factoryDesign(Q5)).toMatchObject({ cls: 'coupling', primary: 'front', couplingPlace: 'gearbox', decoupler: true });
    expect(factoryDesign(MACAN)).toMatchObject({ cls: 'coupling', primary: 'rear', couplingPlace: 'gearbox', decoupler: false });
    expect(factoryDesign('audi-q5-8r')).toMatchObject({ cls: 'permanent', centreDevice: 'self-locking', centreSplit: 0.4 });
  });

  it('go to the driveline: the place as set, the halfshaft with its rule, and a whole one with the axle still let go', () => {
    expect(linkOf(design(Q5, { couplingPlace: 'axle' }))).not.toHaveProperty('place');
    const whole = linkOf(design(Q5, { decoupler: false }));
    expect(whole).not.toHaveProperty('decoupler');
    expect(whole.coupling).not.toHaveProperty('decouple');
    expect(whole.coupling.letGo).toBeDefined();
    const cut = linkOf(design(MACAN, { decoupler: true }));
    expect(cut).toMatchObject({ decoupler: 'right', place: 'gearbox' });
    expect(cut.coupling.decouple).toBeDefined();
    expect(cut.coupling).not.toHaveProperty('letGo');
  });

  it('are offered only where they can be: no place across the car, over the gearbox or in a fluid, no cut beside a lock, hub gears or a lead', () => {
    const has = (d: DrivelineDesign, key: DesignKey): boolean => controlsOf(d).some((c) => c.key === key);
    const yaris = design('toyota-gr-yaris', { deviceR: 'open', overspeed: 0 });
    expect(has(yaris, 'couplingPlace')).toBe(false);
    expect(design('toyota-gr-yaris', { couplingPlace: 'gearbox' })).toEqual(factoryDesign('toyota-gr-yaris'));
    expect(has(yaris, 'decoupler')).toBe(true);
    expect(has(factoryDesign(Q5), 'couplingPlace')).toBe(true);
    // The Macan's front axle, and the front one of a Q5 with its rear wheels first, stand at the gearbox itself.
    for (const d of [factoryDesign(MACAN), design(Q5, { primary: 'rear' })]) {
      expect(has(d, 'couplingPlace')).toBe(false);
      expect(linkOf(d).place).toBe('gearbox');
    }
    for (const patch of [{ deviceR: 'helical' }, { hub: 1.5 }, { overspeed: 0.01 }, { couplingMode: 'viscous' }, { cls: 'permanent' }] as const) expect(has(design(Q5, patch), 'decoupler'), JSON.stringify(patch)).toBe(false);
    for (const patch of [{ deviceR: 'helical' }, { hub: 1.5 }, { overspeed: 0.01 }] as const) expect(linkOf(design(Q5, patch)), JSON.stringify(patch)).not.toHaveProperty('decoupler');
  });

  it('build in the core with every engine, whichever axle comes first', () => {
    for (const id of DONOR_IDS) {
      const donor = donorOf(id);
      if (donor.kind !== 'engine') continue;
      for (const primary of ['front', 'rear'] as const) for (const couplingPlace of ['gearbox', 'axle'] as const) {
        const d = design(id, { driven: 'both', cls: 'coupling', primary, couplingMode: 'predictive', overspeed: 0, hub: 1, deviceF: 'open', deviceR: 'open', couplingPlace, decoupler: true });
        expect(d.decoupler, id).toBe(true);
        const awd = twoAxleDrive({ car: donor.car, driveline: designToDriveline(d), gearbox: donor.gearbox, map: donor.map });
        expect(awd[otherAxle(d.primary)].decoupler, id).toBeTruthy();
      }
    }
  });

  it('change the figures by the cut alone: a shaft that stands loses nothing and has to be brought back', () => {
    const own = evaluateDriveline(factoryDesign(Q5));
    const whole = evaluateDriveline(design(Q5, { decoupler: false }));
    expect(own.efficiency).toBeGreaterThan(whole.efficiency + 0.005);
    expect(own.car.massKg).toBeGreaterThan(whole.car.massKg);
    // tests/driveline-longitudinal.test.ts has the core's own: nine tenths of the capacity 0.21 s after a call at 100 km/h.
    expect(own.clutch!.readyS!).toBeGreaterThan(whole.clutch!.readyS! + 0.02);
    expect(own.clutch!.readyS!).toBeLessThan(0.21);
    const { design: _, car: { driveline: __, ...car }, ...figures } = own;
    const { design: _d, car: { driveline: _l, ...carThere }, ...there } = evaluateDriveline(design(Q5, { couplingPlace: 'axle' }));
    expect(there).toEqual(figures);
    expect(carThere).toEqual(car);
  });
});

describe('the engine turned', () => {
  const builds = (d: DrivelineDesign): void => {
    expect(resolveDriveline(d)).toEqual(d);
    expect(designToDriveline(d).driven).toBe(d.driven);
    expect(diagnoseDriveline(evaluateDriveline(d)).map((f) => f.severity)).not.toContain('fatal');
  };

  it('stands so in another car, with a drive that builds, there and back again', () => {
    const random = seeded(4);
    for (const d of [...DONOR_IDS.map(factoryDesign), ...DRIVELINE_PRESETS.map((p) => p.design()), ...Array.from({ length: 60 }, () => randomDesign(random))]) {
      const was = engineAxisOf(d);
      for (const axis of ENGINE_AXES) {
        const turned = turnEngine(d, axis);
        if (was === null || was === axis) {
          expect(turned).toBe(d);
          continue;
        }
        builds(turned);
        expect(engineAxisOf(turned)).toBe(axis);
        const back = turnEngine(turned, was);
        builds(back);
        expect(engineAxisOf(back)).toBe(was);
        // The number of driven axles and what joins them are the design's, not the car's.
        expect([turned.driven === 'both', back.driven === 'both'], JSON.stringify(d)).toEqual([d.driven === 'both', d.driven === 'both']);
        if (d.driven === 'both') expect([turned.cls, back.cls], JSON.stringify(d)).toEqual([d.cls, d.cls]);
      }
    }
  }, 60_000);

  it('finds the car whose drive is the nearest', () => {
    const to = (id: BodyCarId, axis: (typeof ENGINE_AXES)[number]): string => turnEngine(factoryDesign(id), axis).donor;
    expect(to('audi-q5-fy', 'transverse')).toBe('toyota-gr-yaris');
    expect(to('toyota-gr-yaris', 'longitudinal')).toBe('audi-q5-fy');
    expect(to('bmw-m3-e30', 'transverse')).toBe('civic-type-r-fk8');
    expect(turnEngine(factoryDesign('tesla-model-3-lr-awd'), 'transverse')).toEqual(factoryDesign('tesla-model-3-lr-awd'));
  });

  it('gives the front axle the drive a gearbox across the car cannot leave out, and says which way', () => {
    const forced = (d: DrivelineDesign) => forcedAxle(d, turnEngine(d, 'transverse'));
    expect(forced(factoryDesign('bmw-m3-e30'))).toEqual({ axle: 'front', as: 'driven' });
    expect(forced(factoryDesign('porsche-macan-95b'))).toEqual({ axle: 'front', as: 'primary' });
    expect(forced(factoryDesign('audi-q5-fy'))).toBeNull();
    expect(forced(factoryDesign('audi-q5-8r'))).toBeNull();
  });

  it('takes the settings along and leaves the body its own height', () => {
    const d = design('audi-q5-fy', { couplingNm: NewtonMetres(900), couplingLagS: Seconds(0.2), deviceF: 'helical', cgHeightM: Metres(0.8) });
    const turned = turnEngine(d, 'transverse');
    expect(turned).toMatchObject({ couplingNm: 900, couplingLagS: 0.2, deviceF: 'helical', decoupler: true });
    expect(turned.cgHeightM).toBe(factoryDesign(turned.donor).cgHeightM);
  });
});

describe('the quick figures', () => {
  /** The run that answers for a car: on four wheels where it has a chassis there, else on the longitudinal one. */
  const runOf = (id: BodyCarId, surface: SurfaceId): number | null =>
    hasK2Run(id) ? anyK2RunOf({ car: id, lane: 'own', surfaceMu: wheels(surface) }).finish().to100KmhS : awdDynamicRun(fourWheelDrive(id)!, { surfaceMu: SURFACE_MU[surface] }).zeroTo100S;

  it('launch every car as made within 5 % of its run', () => {
    for (const id of DONOR_IDS) {
      if (id === LUAZ) continue;
      const p = evaluateDriveline(factoryDesign(id));
      expect(share(p.dry.toHundredS!, runOf(id, 'dry')!), `${id} dry`).toBeLessThan(0.05);
      expect(share(p.snow.toHundredS!, runOf(id, 'snow')!), `${id} snow`).toBeLessThan(0.05);
    }
  }, 300_000);

  it('are the gearbox section\'s own quasi-static run on one driven axle', () => {
    // The two differ in the step and the tyre's table, and by the height of the centre of mass each section takes.
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992'] as const) {
      expect(share(evaluateDriveline(factoryDesign(id)).dry.toHundredS!, siteZeroTo100(id)!), id).toBeLessThan(0.02);
    }
  }, 60_000);

  it('do so for the LuAZ by its speed at 5 s, for it never sees 100', () => {
    const p = evaluateDriveline(factoryDesign(LUAZ));
    expect(p.dry.toHundredS).toBeNull();
    for (const surface of ['dry', 'snow'] as const) {
      const run = awdDynamicRun(fourWheelDrive(LUAZ)!, { surfaceMu: SURFACE_MU[surface], maxS: Seconds(6) });
      expect(share(p[surface].at5sKmh, run.speeds[Math.round(5 / run.sampleS)]! * 3.6), surface).toBeLessThan(0.05);
    }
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
    for (const id of ['civic-type-r-fk8', STI, 'tesla-model-3-lr-awd'] as const) {
      const site = siteZeroTo100(id)!;
      const own = evaluateDriveline(factoryDesign(id), { siteTo100S: Seconds(site) });
      expect(own.dry.toHundredS).toBeCloseTo(site, 9);
      expect(own.dry.anchored).toBe(true);
      expect(own.snow.anchored).toBe(false);
    }
    const d = design(STI, { driven: 'front' });
    const [free, tied] = [evaluateDriveline(d), evaluateDriveline(d, { siteTo100S: Seconds(5) })];
    expect(free.dry.anchored).toBe(false);
    expect(tied.dry.toHundredS! / 5).toBeCloseTo(free.dry.toHundredS! / evaluateDriveline(factoryDesign(STI)).dry.toHundredS!, 9);
    expect(siteZeroTo100(LUAZ)).toBeNull();
  }, 60_000);

  it('wind tied axles up at 6 m as the tight-turn run does', () => {
    const cars = [LC100, STI] as const;
    for (const id of cars) {
      const run = k2RunOf({ car: id, lane: 'own', lockCentre: true, surfaceMu: wheels('dry'), figures: { cgHeightM: factoryDesign(id).cgHeightM }, run: { kind: 'tight-turn', maxS: Seconds(11) } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) {
        sampleK2(run, Seconds(9 + i / 50), m);
        sum += Math.abs(m.windupNm) / 100;
      }
      expect(share(evaluateDriveline(factoryDesign(id)).windup.shaftNm, sum), id).toBeLessThan(0.08);
    }
    expect(evaluateDriveline(design(STI, { centreLock: false })).windup).toMatchObject({ shaftNm: 0, by: 'none' });
    expect(evaluateDriveline(design(LUAZ, { cls: 'permanent', centreLock: false })).windup.by).toBe('none');
  }, 60_000);

  it('wind clutches up at 6 m as the run does: a parked coupling hardly, a fluid by the part of the gap it takes from the tyres', () => {
    const steady = (car: BodyCarId, centre: Partial<CentreDef>): number => {
      const run = k2RunOf({ car, lane: 'own', devices: { centre }, surfaceMu: wheels('dry'), figures: { cgHeightM: factoryDesign(car).cgHeightM }, run: { kind: 'tight-turn', maxS: Seconds(11) } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) sum += Math.abs(sampleK2(run, Seconds(9 + i / 50), m).windupNm) / 100;
      return sum;
    };
    const fluid = (nmPerRadS: NewtonMetreSecondsPerRad, more: Partial<CentreDef>): Partial<CentreDef> => ({ device: { kind: 'viscous', nmPerRadS }, lock: false, ...more });
    const hung = { frontShare: 1, overspeed: undefined };
    const cases: Array<[string, Partial<DrivelineDesign>, Partial<CentreDef>]> = [
      [YARIS, {}, {}],
      [YARIS, { couplingMode: 'viscous', centreViscous: NewtonMetreSecondsPerRad(100) }, fluid(NewtonMetreSecondsPerRad(100), hung)],
      [STI, { centreDevice: 'viscous', centreLock: false, centreViscous: NewtonMetreSecondsPerRad(100) }, fluid(NewtonMetreSecondsPerRad(100), {})],
    ];
    for (const [car, patch, centre] of cases) {
      const { windup } = evaluateDriveline(design(car, patch));
      expect(share(windup.shaftNm, steady(car as BodyCarId, centre)), `${car} ${JSON.stringify(patch)}`).toBeLessThan(0.08);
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
      [YARIS, { overspeed: 0.1, couplingNm: NewtonMetres(1500) }],
      // Geared a tenth ahead, the front shaft lags the rear one even in the turn: there is no lead of the turn's to take off.
      [STI, { cls: 'coupling', primary: 'rear', couplingMode: 'slip', couplingNm: NewtonMetres(1500), overspeed: 0.1 }],
    ];
    const both = (car: BodyCarId, patch: Partial<DrivelineDesign>): [number, number] => {
      const d = design(car, patch);
      const { centre } = awdCarOf(designToDriveline(d));
      // Said also when it is 0: the record would put its own back.
      const run = k2RunOf({ car, lane: 'own', devices: { centre: { ...centre, overspeed: d.overspeed } }, surfaceMu: wheels('dry'), figures: { cgHeightM: d.cgHeightM }, run: { kind: 'tight-turn', maxS: Seconds(11) } }).finish();
      const m = newK2Moment();
      let sum = 0;
      for (let i = 0; i < 100; i++) sum += Math.abs(sampleK2(run, Seconds(9 + i / 50), m).windupNm) / 100;
      return [evaluateDriveline(d).windup.shaftNm, sum];
    };
    for (const [car, patch] of cases) expect(share(...both(car as BodyCarId, patch)), `${car} ${JSON.stringify(patch)}`).toBeLessThan(0.1);
    // A coupling that only answers to slip finds none in the turn and lets the axles go.
    for (const nm of both(YARIS, { couplingMode: 'slip', overspeed: 0 })) expect(nm).toBeLessThan(1);
  }, 60_000);

  it('push the car out of its circle, or its tail, the way the run does', () => {
    const understeer = (run: K2Record): number => {
      const m = newK2Moment();
      const before = sampleK2(run, Seconds(1), m).understeer;
      return (sampleK2(run, Seconds(1.5), m).understeer - before) * DEG_PER_RAD;
    };
    let off = 0;
    let n = 0;
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', LC100, STI] as const) {
      for (const [lane, patch] of [['fwd', { driven: 'front' }], ['rwd', { driven: 'rear' }], ['split', { driven: 'both', cls: 'permanent' }]] as const) {
        const d = design(id, patch);
        if (d.driven !== patch.driven) continue;
        const run = understeer(k2RunOf({ car: id, lane, splitFront: d.centreSplit, surfaceMu: wheels('dry'), run: { kind: 'circle', maxS: Seconds(1.6) } }).finish());
        const quick = evaluateDriveline(d).gas.understeerRad * DEG_PER_RAD;
        // A quarter of a degree is neither out nor in.
        if (Math.abs(run) > 0.25) expect(Math.sign(quick), `${id} ${lane}: ${quick} for ${run}`).toBe(Math.sign(run));
        expect(Math.abs(quick - run), `${id} ${lane}`).toBeLessThan(1.6);
        off += Math.abs(quick - run);
        n++;
      }
    }
    expect(off / n).toBeLessThan(0.6);
  }, 300_000);

  it('climb with a wheel on ice by what the axles and the link can do', () => {
    const grade = (id: BodyCarId, patch: Partial<DrivelineDesign> = {}): number => evaluateDriveline(design(id, patch)).ice.grade;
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
    const at = (id: BodyCarId, patch: Partial<DrivelineDesign>) => evaluateDriveline(design(id, { cgHeightM: cgHeightM(carById(id)!), ...patch })).ice;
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
    const iceN = SURFACE_MU.ice * car.table.peakN(Newtons(load / 2));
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
      rig.advance(Seconds(8));
      const { v } = rig.chassis;
      rig.advance(Seconds(1));
      return rig.chassis.v > 0.05 ? rig.chassis.v - v : -1;
    };
    expect(gains(0.9 * ice.grade)).toBeGreaterThan(-1e-3);
    expect(gains(1.1 * ice.grade)).toBeLessThan(-1e-3);
  }, 60_000);

  it('give an axle no more than its own motor has', () => {
    const tesla = 'tesla-model-3-lr-awd';
    const weak = evaluateDriveline(design(tesla, { motorNmR: NewtonMetres(50), motorKwR: Kilowatts(30) }));
    // With a front wheel on ice the rear motor's 50 N·m through 9:1 and what the ice holds twice are all there is.
    const rearN = (50 * 9) / weak.car.radii.rear;
    const { massKg, frontShare, table } = weak.car;
    const most = (rearN + 2 * SURFACE_MU.ice * table.peakN(Newtons((massKg * 9.81 * frontShare) / 2))) / (massKg * 9.81);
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
      const p = evaluateDriveline(design(focus, { clutchNmR: NewtonMetres(clutchNmR) }));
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
    const ad = buildAwdDrive(YARIS, { centre: { ...own, device: { ...own.device, maxNm: NewtonMetres(maxNm) }, overspeed } });
    const veh = awdVehicle(ad);
    const { solver: s, bus } = veh;
    const [crank, front, rear] = ([CRANK, CENTRE_FRONT, CENTRE_REAR] as const).map((id) => memberIndex(s.core, id)) as [number, number, number];
    const control = new CouplingControl(s, { ...own.device, maxNm: NewtonMetres(maxNm) }, couplingIds(ad));
    const gear = ad.gears.at(-1)!;
    const omega = (130 / 3.6 / ad.radius[0]!) * gear.ratio * ad.front.ratio;
    s.command[elementIndex(s.core, gear.element)] = 600;
    s.command[elementIndex(s.core, CLUTCH)] = 1;
    const shafts = ([FRONT_SHAFT, REAR_SHAFT] as const).map((id) => s.core.springs.ids.indexOf(id));
    const h = 1 / 3000;
    const full = fullLoadTorque(ad.map, CrankRadPerS(omega)) * gear.ratio;
    let pedal = 0.2;
    let [clutchW, tyreW, n] = [0, 0, 0];
    while (veh.time < 22) {
      s.drive[crank] = omega * Math.min(1, veh.time / 15);
      control.step(s, Seconds(h), pedal, 0, (veh.chassis as LongitudinalChassis).v);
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
      const clutch = evaluateDriveline(design(YARIS, { couplingNm: NewtonMetres(couplingNm), overspeed })).clutch!;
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
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30', STI] as const) {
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
    expect(codes(design(STI, { preloadF: NewtonMetres(100), preloadR: NewtonMetres(100) }))).not.toContain('lifted-wheel');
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
    expect(severity(design(yaris, { couplingNm: NewtonMetres(200) }), 'clutch-short')).toBe('warning');
    expect(codes(design(yaris))).not.toContain('clutch-short');
    // Discs that hold leave a big lead to the tyres; weak ones slip under it and burn.
    expect(severity(design(yaris, { overspeed: 0.05 }), 'lead-scrub')).toBe('warning');
    expect(codes(design(yaris, { overspeed: 0.05 }))).not.toContain('coupling-heat');
    expect(severity(design(yaris, { overspeed: 0.05, couplingNm: NewtonMetres(100) }), 'coupling-heat')).toBe('warning');
  });

  it('name a clutch that resists a tight turn only where nothing lets it go', () => {
    expect(codes(design(YARIS))).not.toContain('windup-clutch');
    expect(codes(design(C4))).not.toContain('windup-clutch');
    expect(codes(design(YARIS, { couplingMode: 'viscous', centreViscous: NewtonMetreSecondsPerRad(100) }))).toContain('windup-clutch');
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
    // The 911 has the most of its weight behind; on semi-slicks the 718 GT4 starts on its engine and loses less.
    const [gt4, carrera] = ['porsche-718-cayman-gt4', 'porsche-911-carrera-t-992'] as const;
    expect(severity(design(carrera, { driven: 'both', cls: 'permanent', centreSplit: 0.6 }), 'split-far')).toBe('warning');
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

  it('presets are every car of the pages, those no page stands for, and three questions', () => {
    expect(DRIVELINE_PRESETS.filter((p) => p.factory).map((p) => p.id)).toEqual([...DONOR_IDS]);
    expect(presetById('gt4-fwd')!.design()).toMatchObject({ donor: 'porsche-718-cayman-gt4', driven: 'front' });
    expect(presetById('civic-awd-30-70')!.design()).toMatchObject({ donor: 'civic-type-r-fk8', driven: 'both', cls: 'permanent', centreSplit: 0.3 });
    expect(presetById('luaz-full-time')!.design()).toMatchObject({ donor: LUAZ, driven: 'both', cls: 'permanent' });
    for (const id of DONOR_IDS) expect(donorOf(id).kind === 'motors' || carById(id), id).toBeTruthy();
  });
});
