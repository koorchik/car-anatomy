// What the drivetrain designer's quick figures must keep for any setting of the panel (stage N4): a time is there while the
// engine can still pull, a clutch beside the centre gears works in the launch and not only in the grade, the grade on ice
// balances the forces it is made of, a slipping link winds the shafts up by what the tyres push with, the layout weighs what
// it is made of, and a split is judged by the launch it costs.
import { describe, expect, it } from 'vitest';
import { k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { anyK2RunOf } from '../src/data/k2-electric.ts';
import { encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { factoryDesign } from '../src/drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../src/drive-layout/designer/design.ts';
import { diagnoseDriveline } from '../src/drive-layout/designer/diagnostics.ts';
import { donorOf } from '../src/drive-layout/designer/donors.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import { gearedPower } from '../src/drive-layout/designer/power.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { G, Metres, NewtonMetres, NewtonMetreSecondsPerRad, Newtons, Seconds } from '../src/shared/units.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';

const [CIVIC, M3, GT4, T911] = ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992'];
const [STI, LC100, YARIS, C4] = ['subaru-wrx-sti-va', 'toyota-land-cruiser-100', 'toyota-gr-yaris', 'porsche-911-carrera-4-992'];

const design = (donor: string, patch: Partial<DrivelineDesign> = {}): DrivelineDesign => editDesign(factoryDesign(donor), patch);
const four = (donor: string, patch: Partial<DrivelineDesign> = {}): DrivelineDesign => design(donor, { driven: 'both', cls: 'permanent', centreLock: false, ...patch });
const wheels = (id: SurfaceId): K2Request['surfaceMu'] => [SURFACE_MU[id], SURFACE_MU[id], SURFACE_MU[id], SURFACE_MU[id]];
const share = (a: number, b: number): number => Math.abs(a / b - 1);
/** The page's own run of a design. */
const launch = (d: DrivelineDesign, surface: SurfaceId): number | null => anyK2RunOf({ car: d.donor, lane: 'own', design: encodeDriveline(d), surfaceMu: wheels(surface), run: {} }).finish().to100KmhS;

describe('the time to 100', () => {
  it('is there for every hub gear with which the engine still reaches 100 below its limiter', () => {
    for (const id of [M3, STI, LC100, CIVIC]) {
      const donor = donorOf(id);
      if (donor.kind !== 'engine') throw new Error('an engine turns these');
      for (let hub = 1; hub <= 2.001; hub += 0.05) {
        const d = design(id, { hub });
        const { dry, car } = evaluateDriveline(d);
        // The engine's speed in top at 100 km/h on wheels that roll without slip, over its limit.
        const { gears, outside, radiusM, map } = gearedPower(d, donor, car.massKg, car.frontShare);
        const revs = (((100 / 3.6 / radiusM) * Math.abs(gears.at(-1)!.ratio) * outside * 30) / Math.PI) / map.limitRpm;
        const at = `${id} ${hub.toFixed(2)}, at ${revs.toFixed(2)} of the limiter`;
        if (revs < 0.97) expect(dry.toHundredS, at).not.toBeNull();
        if (revs > 1.001) expect(dry.toHundredS, at).toBeNull();
      }
    }
  }, 120_000);

  it('agrees with the run where the car crosses 100 between two gears', () => {
    const d = design(M3, { hub: 1.9 });
    const p = evaluateDriveline(d);
    expect(share(p.dry.toHundredS!, launch(d, 'dry')!)).toBeLessThan(0.05);
    expect(share(p.snow.toHundredS!, launch(d, 'snow')!)).toBeLessThan(0.05);
  }, 120_000);

  it('counts the clutch beside the centre gears, and the run shuts it too', () => {
    for (const centreClutchNm of [300, 1500]) {
      const d = four(T911, { centreSplit: 0.6, centreClutchNm: NewtonMetres(centreClutchNm) });
      const p = evaluateDriveline(d);
      const open = evaluateDriveline(four(T911, { centreSplit: 0.6, centreClutchNm: NewtonMetres(0) }));
      expect(p.dry.toHundredS!, `${centreClutchNm}`).toBeLessThan(open.dry.toHundredS! - 0.5);
      expect(share(p.dry.toHundredS!, launch(d, 'dry')!), `${centreClutchNm} dry`).toBeLessThan(0.05);
      expect(share(p.snow.toHundredS!, launch(d, 'snow')!), `${centreClutchNm} snow`).toBeLessThan(0.05);
    }
  }, 120_000);
});

describe('the climb with a wheel on ice', () => {
  const HEIGHTS = [0.35, 0.47, 0.6, 0.7, 0.8, 0.85];

  it('stands where the forces along the slope balance, however high the car', () => {
    // Open differentials all round, the brake on the spinning wheel and gears that hand half to each axle: every side of
    // the icy axle carries the ice's force and the brake's, the other axle as much again (the rig's own case).
    for (const cgHeightM of HEIGHTS) {
      const d = four(STI, { deviceF: 'open', deviceR: 'open', centreSplit: 0.5, edl: true, cgHeightM: Metres(cgHeightM) });
      const { car, ice } = evaluateDriveline(d);
      const { massKg, frontShare } = car;
      const theta = Math.atan(ice.grade);
      const rear = (Math.cos(theta) * (1 - frontShare) + (Math.sin(theta) * d.cgHeightM) / car.body.body.wheelbaseM) * massKg * G;
      const [load, still] = ice.axle === 'rear' ? [rear, 1 - frontShare] : [massKg * G * Math.cos(theta) - rear, frontShare];
      const wheelN = car.table.peakN(Newtons(load / 2));
      const brakeN = Math.min((0.7 * massKg * G * still) / 2, wheelN * (1 - SURFACE_MU.ice));
      const has = 4 * SURFACE_MU.ice * wheelN + 3 * brakeN;
      expect(share(massKg * G * Math.sin(theta) + car.roadLoad.a, has), `${cgHeightM}`).toBeLessThan(0.02);
    }
  });

  it('never loses by the brakes that help a spinning wheel', () => {
    const at = (d: DrivelineDesign): number => evaluateDriveline(d).ice.grade;
    for (const cgHeightM of HEIGHTS) {
      for (const d of [
        four(T911, { centreSplit: 0.345, cgHeightM: Metres(cgHeightM) }),
        four(C4, { centreDevice: 'self-locking', cgHeightM: Metres(cgHeightM) }),
        four(STI, { deviceF: 'open', deviceR: 'open', cgHeightM: Metres(cgHeightM) }),
        design(M3, { deviceR: 'open', cgHeightM: Metres(cgHeightM) }),
        design(LC100, { cgHeightM: Metres(cgHeightM) }),
      ]) {
        expect(at(editDesign(d, { edl: true })), `${d.donor} ${cgHeightM}`).toBeGreaterThan(at(editDesign(d, { edl: false })) - 1e-4);
      }
    }
  });

  it('multiplies a preload by the hub gears, for the device stands before them', () => {
    const grade = (hub: number, preloadR: number): number => evaluateDriveline(design(M3, { deviceR: 'plate', lockDriveR: 0, lockCoastR: 0, preloadR: NewtonMetres(preloadR), hub })).ice.grade;
    const adds = (hub: number): number => Math.sin(Math.atan(grade(hub, 200))) - Math.sin(Math.atan(grade(hub, 0)));
    expect(adds(2) / adds(1)).toBeGreaterThan(1.9);
    expect(adds(2) / adds(1)).toBeLessThan(2.1);
  });
});

describe('the wind-up at 6 m', () => {
  const mean = (run: K2Record): number => {
    const m = newK2Moment();
    let sum = 0;
    for (let i = 0; i < 100; i++) {
      sampleK2(run, Seconds(9 + i / 50), m);
      sum += Math.abs(m.windupNm) / 100;
    }
    return sum;
  };

  it('of a link that slips is what the tyres push it with, as the tight-turn run has it', () => {
    const coupling = { centre: { device: { kind: 'coupling', maxNm: 300, lagS: 0.1, control: 'predictive' } } } as const;
    const viscous = { centre: { device: { kind: 'viscous', nmPerRadS: 100 }, lock: false } } as const;
    const cases = [
      [design(YARIS), {}],
      [design(YARIS, { couplingNm: NewtonMetres(300) }), { devices: coupling }],
      [four(STI, { centreDevice: 'viscous', centreViscous: NewtonMetreSecondsPerRad(100), centreSplit: 0.41 }), { devices: viscous }],
    ] as const;
    for (const [d, more] of cases) {
      const { windup, car } = evaluateDriveline(d);
      const { massKg, frontShare, cgHeightM } = car;
      const run = k2RunOf({ car: d.donor, lane: 'own', surfaceMu: wheels('dry'), figures: { massKg, frontShare, cgHeightM }, run: { kind: 'tight-turn', maxS: Seconds(11) }, ...more } as K2Request).finish();
      expect(windup.by).toBe('clutch');
      expect(share(windup.shaftNm, mean(run)), `${d.donor} ${JSON.stringify(more)}`).toBeLessThan(0.08);
    }
  }, 120_000);

  it('grows with the link and never beyond the shut one', () => {
    let last = 0;
    for (const centreClutchNm of [50, 100, 200, 400, 800, 1500]) {
      const nm = evaluateDriveline(four(STI, { centreClutchNm: NewtonMetres(centreClutchNm) })).windup.shaftNm;
      expect(nm).toBeGreaterThanOrEqual(last - 1);
      last = nm;
    }
    expect(last).toBeLessThanOrEqual(evaluateDriveline(four(STI, { centreLock: true })).windup.shaftNm * 1.01);
  });
});

describe('the way to the other end of the car', () => {
  it('weighs its shaft and costs its gears where the gearbox stands at one axle and the other is driven', () => {
    for (const [id, driven] of [[GT4, 'front'], [T911, 'front'], [STI, 'rear']] as const) {
      const far = evaluateDriveline(design(id, { driven }));
      const near = evaluateDriveline(design(id, { driven: driven === 'front' ? 'rear' : 'front', deviceF: 'open', deviceR: 'open' }));
      expect(far.car.massKg, id).toBeGreaterThan(near.car.massKg + 15);
      expect(far.efficiency, id).toBeLessThan(near.efficiency - 0.02);
      expect(far.efficiencyRank.place, id).toBeGreaterThan(1);
    }
  });

  it('is ranked against the other ways to drive, never against its own', () => {
    for (const id of [CIVIC, M3, STI, YARIS]) {
      const d = factoryDesign(id);
      const own = evaluateDriveline(d).efficiencyRank;
      // Across the car there is no rear drive alone; along it there are four ways.
      const ways = donorOf(id).kind === 'engine' && evaluateDriveline(design(id, { driven: 'rear' })).design.driven === 'rear' ? 4 : 3;
      expect(own.of, id).toBe(ways);
      expect(own.place, id).toBeLessThanOrEqual(own.of);
    }
    expect(evaluateDriveline(factoryDesign(CIVIC)).efficiencyRank.place).toBe(1);
  });
});

describe('a split far from the ideal one', () => {
  const found = (d: DrivelineDesign) => diagnoseDriveline(evaluateDriveline(d)).find((f) => f.code === 'split-far');

  it('is named by what the launch loses, and is silent once something holds the axles together', () => {
    const gears = found(four(T911, { centreSplit: 0.6 }));
    expect(gears?.severity).toBe('warning');
    // Dearer than a warning asks (a fifth of the launch); how much, hangs on the 911's torque low down.
    expect(gears!.values!.cost).toBeGreaterThan(0.28);
    expect(found(four(T911, { centreSplit: 0.6, centreClutchNm: NewtonMetres(1500) }))).toBeUndefined();
    expect(found(four(T911, { centreSplit: 0.6, centreDevice: 'viscous', centreViscous: NewtonMetreSecondsPerRad(100) }))).toBeUndefined();
    expect(found(four(T911, { centreSplit: 0.6, centreDevice: 'self-locking', lockPlus: 0.4, lockMinus: 0.4 }))).toBeUndefined();
    expect(found(four(M3, { centreSplit: 0.5 }))).toBeUndefined();
  });

  it('is as dear as the finding says: the launch against the one with the split the tyres like', () => {
    const at = (centreSplit: number) => evaluateDriveline(four(GT4, { centreSplit }));
    const best = Math.min(...[0.2, 0.25, 0.3, 0.35].map((s) => at(s).dry.toHundredS!));
    const p = at(0.6);
    expect(share(1 + p.splitCost, p.dry.toHundredS! / best)).toBeLessThan(0.03);
  });
});
