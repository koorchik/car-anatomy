// What the drivetrain designer's page (stage V9b) needs beside the model of V9a: the K2 run of a design, its picture and
// the replay that turns the one into the other.

import { describe, expect, it, vi } from 'vitest';
import { anyK2RunOf } from '../src/data/k2-electric.ts';
import type { K2Request } from '../src/data/k2-car.ts';
import { aheadRatio, centreHeatW, frontDriveShare, replayFrame, replayOverlay, replayWay, restFrame, wayAt, type ReplayCar } from '../src/drive-layout/design-replay.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { DESIGN_KEYS, factoryDesign, isFlag, optionsOf, rangeOf, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { drives, onAxle, type DrivelineDesign, type NumberKey } from '../src/drive-layout/designer/design.ts';
import { DONOR_IDS, donorOf } from '../src/drive-layout/designer/donors.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import { DRIVELINE_PRESETS, presetById } from '../src/drive-layout/designer/presets.ts';
import { DESIGN_RUNS, runProblem } from '../src/drive-layout/designer/runnable.ts';
import { designToDriveline } from '../src/drive-layout/designer/to-driveline.ts';
import { newOverlayFrame, PeakSlip } from '../src/drive-layout/overlay-frame.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { drivelineDrive } from '../src/drivetrain/driveline.ts';
import { awdRunMasses } from '../src/drivetrain/launch-spec.ts';
import type { AwdDrive } from '../src/drivetrain/awd.ts';
import { designInputs, designModelKey } from '../src/scene/driveline/design-inputs.ts';
import { DrivelineModel } from '../src/scene/driveline/model.ts';
import { Metres, NewtonMetres, Radians, Seconds } from '../src/shared/units.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const DRY: K2Request['surfaceMu'] = [1, 1, 1, 1];
const request = (d: DrivelineDesign, run: K2Request['run'] = {}): K2Request => ({ car: d.donor, lane: 'own', design: encodeDriveline(d), surfaceMu: DRY, run });
const motors = (d: DrivelineDesign): boolean => donorOf(d.donor).kind === 'motors';

/** Designs all over the space, the same ones every time. */
function* anyDesigns(count: number): Generator<DrivelineDesign> {
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    let d = factoryDesign(DONOR_IDS[i % DONOR_IDS.length]!);
    for (const key of DESIGN_KEYS) {
      if (key === 'donor' || random() < 0.4) continue;
      const options = optionsOf(d, key);
      const range = options || isFlag(key) ? null : rangeOf(d, key as NumberKey);
      const value = options ? options[Math.floor(random() * options.length)] : range ? range.min + (range.max - range.min) * random() : random() < 0.5;
      d = editDesign(d, { [key]: value } as Partial<DrivelineDesign>);
    }
    yield d;
  }
}

const finish = (d: DrivelineDesign, run?: K2Request['run']): K2Record => anyK2RunOf(request(d, run)).finish();

describe('The picture of a design', () => {
  // A whole model of the car for each of seventeen.
  it('draws every preset and names what the donor never had', { timeout: 60_000 }, () => {
    for (const p of DRIVELINE_PRESETS) {
      const made = designInputs(p.design());
      const model = new DrivelineModel(made.inputs, { quality: 'low' });
      for (const axle of ['front', 'rear'] as const) expect(!!model.plan[axle].drive, `${p.id} ${axle}`).toBe(drives(p.design(), axle));
      model.dispose();
      if (p.factory) expect(made.added, p.id).toEqual([]);
    }
    expect(designInputs(presetById('gt4-fwd')!.design()).added).toEqual(['front-axle', 'shaft']);
    expect(designInputs(presetById('civic-awd-30-70')!.design()).added).toEqual(['rear-axle', 'shaft']);
  });

  // Three designs of every donor, each a whole model of the car: some seconds of work, not one.
  it('draws any design the panel can make', { timeout: 60_000 }, () => {
    for (const d of anyDesigns(3 * DONOR_IDS.length)) expect(() => new DrivelineModel(designInputs(d).inputs, { quality: 'low' }).dispose(), JSON.stringify(d)).not.toThrow();
  });

  it('stands the coupling where the design has it, and cuts the halfshaft of its axle', { timeout: 60_000 }, () => {
    for (const id of ['audi-q5-fy', 'porsche-macan-95b', 'bmw-m3-e30', 'porsche-911-carrera-4-992', 'toyota-gr-yaris']) {
      const { car } = donorOf(id);
      for (const primary of ['front', 'rear'] as const) for (const couplingPlace of ['gearbox', 'axle'] as const) {
        const d = editDesign(factoryDesign(id), { driven: 'both', cls: 'coupling', primary, couplingMode: 'predictive', overspeed: 0, hub: 1, deviceF: 'open', deviceR: 'open', couplingPlace, decoupler: true });
        const { inputs, mode } = designInputs(d);
        const model = new DrivelineModel(inputs, { quality: 'low' });
        const name = `${id} ${d.primary} ${couplingPlace}`;
        const hung = d.primary === 'front' ? 'rear' : 'front';
        const centre = model.plan.centre!;
        // The plan's own coupling, or the one a frame asks for in the place of the centre gears.
        expect(centre.kind === 'coupling' || mode === 'coupling', name).toBe(true);
        expect(model.plan[hung].drive!.cut, name).toBe('right');
        expect(model.plan[d.primary].drive!.cut, name).toBeUndefined();
        const at = centre.coupling ?? centre.at;
        const axleX = hung === 'front' ? 0 : -car.body.wheelbaseM;
        const nearAxle = Math.abs(at[0] - axleX) < 0.35;
        const place = designToDriveline(d).link as { place?: string };
        expect(nearAxle, name).toBe(place.place !== 'gearbox');
        model.dispose();
      }
    }
  });

  it('is built anew for another layout and not for another setting', () => {
    const d = factoryDesign('civic-type-r-fk8');
    const key = (patch: Partial<DrivelineDesign>): string => designModelKey(designInputs(editDesign(d, patch)));
    expect(key({ cgHeightM: Metres(0.6) })).toBe(key({}));
    expect(key({ driven: 'both' })).not.toBe(key({}));
    expect(key({ deviceF: 'open' })).not.toBe(key({}));
  });
});

describe('The run of a design', () => {
  // The start of a whole car's run for each of seventeen, twice.
  it('says beforehand what cannot run, and only that throws', { timeout: 60_000 }, () => {
    for (const p of DRIVELINE_PRESETS) {
      const d = p.design();
      for (const run of DESIGN_RUNS) {
        const start = (): unknown => anyK2RunOf(request(d, run === 'circle' ? { kind: 'circle' } : {}));
        if (runProblem(run, motors(d))) expect(start, `${p.id} ${run}`).toThrow();
        else expect(start, `${p.id} ${run}`).not.toThrow();
      }
    }
    // A clutch for each wheel, the Focus RS's, runs as any other axle.
    for (const run of DESIGN_RUNS) expect(runProblem(run, false)).toBeNull();
    expect(runProblem('circle', true)).toBe('motors');
  });

  it('launches a design as the quasi-static figure says', { timeout: 60_000 }, () => {
    for (const id of ['gt4-fwd', 'civic-awd-30-70']) {
      const d = presetById(id)!.design();
      const s = finish(d).to100KmhS!;
      const quick = evaluateDriveline(d).dry.toHundredS!;
      expect(Math.abs(s / quick - 1), `${id}: ${s} against ${quick}`).toBeLessThan(0.05);
    }
  });

  it('counts the masses of a centre that locks by another share each way', () => {
    // Both of its bias plates hold in a launch: left free, they were motions of their own and the masses had no answer.
    const donor = donorOf('subaru-wrx-sti-va');
    if (donor.kind !== 'engine') throw new Error('an engine is expected');
    const d = resolveDriveline({ ...factoryDesign(donor.id), centreDevice: 'self-locking', lockPlus: 0.25, lockMinus: 0.4 });
    const drive = drivelineDrive({ car: donor.car, driveline: designToDriveline(d), gearbox: donor.gearbox, map: donor.map }) as AwdDrive;
    for (const kg of awdRunMasses(drive).locked) expect(kg).toBeGreaterThan(donor.car.massKg);
  });

  it('is another run in the kept ones for another design, and the race keeps its keys', () => {
    const plain: K2Request = { car: 'bmw-m3-e30', lane: 'own', surfaceMu: DRY };
    expect(k2Key(plain)).not.toContain('design');
    expect(JSON.parse(k2Key(plain))).toHaveLength(11);
    const [a, b] = ['gt4-fwd', 'civic-awd-30-70'].map((id) => k2Key(request(presetById(id)!.design())));
    expect(a).not.toBe(b);
  });
});

describe('The replay of a run', () => {
  const d = editDesign(factoryDesign('civic-type-r-fk8'), { driven: 'both' });
  const donor = donorOf(d.donor);
  const own = designToDriveline(d);
  const car: ReplayCar = {
    axles: [{ ratio: own.front!.finalDrive.ratio, hub: 1 }, { ratio: own.rear!.finalDrive.ratio, hub: 1 }],
    tracksM: [donor.car.body.trackFrontM, donor.car.body.trackRearM],
    tyre: donor.tyre.set, peak: new PeakSlip(donor.tyre.set), surfaceMu: 1,
    fullNm: { half: NewtonMetres(3000), prop: NewtonMetres(2000) }, hung: 'rear', couplingNm: NewtonMetres(1000), ahead: own.rear!.finalDrive.ratio, locked: false, motorKw: null,
  };

  it('turns the shafts with the wheels and lights them by their torque', { timeout: 60_000 }, () => {
    const record = finish(d);
    const { turn, way } = replayWay(record);
    const m = newK2Moment();
    const frame = newDrivelineFrame();
    const overlay = newOverlayFrame({ shafts: ['front-left', 'front-right', 'rear-left', 'rear-right', 'prop-rear'] as never, clutches: ['clutch', 'device'] as never });
    let lit = 0;
    for (let t = 0; t <= k2Duration(record); t += 0.25) {
      sampleK2(record, Seconds(t), m);
      replayFrame(m, car, Radians(wayAt(turn, record.sampleS, Seconds(t))), Metres(wayAt(way, record.sampleS, Seconds(t))), frame);
      replayOverlay(m, car, ['front-left', 'front-right', 'rear-left', 'rear-right', 'prop-rear'], ['clutch', 'device'], { half: 1e4, prop: 1e4 }, overlay);
      for (const a of [0, 1] as const) {
        const { sides, diffCase, prop } = frame.angles.axles[a]!;
        expect(sides[0] + sides[1]).toBeCloseTo(2 * diffCase, 9);
        // The rear shaft stands ahead of its clutch and turns with the front axle.
        expect(prop).toBeCloseTo((a === 1 ? frame.angles.axles[0]!.diffCase : diffCase) * car.axles[a]!.ratio, 6);
      }
      for (const g of [...frame.glowWheels, frame.glowFront, frame.glowRear, frame.coupling]) {
        expect(g).toBeGreaterThanOrEqual(0);
        expect(g).toBeLessThanOrEqual(1);
        lit = Math.max(lit, g);
      }
      // The shaft to an axle carries what its two halfshafts do.
      expect(overlay.shaftNm[4]! * car.axles[1]!.ratio).toBeCloseTo(overlay.shaftNm[2]! + overlay.shaftNm[3]!, 6);
      expect(centreHeatW(m, car)).toBeGreaterThanOrEqual(0);
    }
    expect(lit).toBeGreaterThan(0.2);
    // A car that has reached 100 km/h has gone some way and its engine has turned.
    const [from, to] = [0, 1e3].map((t) => sampleK2(record, Seconds(t), newK2Moment()).x);
    expect(wayAt(way, record.sampleS, Seconds(1e3))).toBeCloseTo(to! - from!, 1);
    expect(wayAt(turn, record.sampleS, Seconds(1e3))).toBeGreaterThan(100);
  });

  it('shows a clutch slip as the car’s own shafts do, also behind a dual-clutch box', { timeout: 60_000 }, () => {
    // A clutch far too small for the GT4's front axle, on snow: the rear wheels spin and the front ones lag.
    const small = resolveDriveline({ ...factoryDesign('porsche-718-cayman-gt4'), driven: 'both', cls: 'coupling', primary: 'rear', couplingNm: 300 });
    const { front, rear, link } = designToDriveline(small);
    if (link?.kind !== 'coupling') throw new Error('a coupling is expected');
    // Behind this box the core's shafts turn at wheel speed, the drawn ones through a final drive.
    const drawn = 3.89;
    expect(front!.finalDrive.ratio).toBeLessThan(1.1);
    const gt4: ReplayCar = {
      ...car, axles: [{ ratio: drawn, hub: 1 }, { ratio: drawn, hub: 1 }], hung: 'front', couplingNm: link.coupling.maxNm,
      ahead: aheadRatio([rear!.finalDrive.ratio, front!.finalDrive.ratio], link.overspeed, drawn),
    };
    const record = anyK2RunOf({ ...request(small, { maxS: Seconds(4) }), surfaceMu: [0.3, 0.3, 0.3, 0.3] }).finish();
    const m = newK2Moment();
    const frame = newDrivelineFrame();
    const at = (t: number): { ahead: number; behind: number } => {
      replayFrame(sampleK2(record, Seconds(t), m), gt4, Radians(0), Metres(0), frame);
      return { ahead: frame.angles.axles[0]!.prop, behind: frame.angles.axles[0]!.diffCase * drawn };
    };
    // The core's own two shafts, summed over the same second, say how far one ran ahead of the other.
    const [from, to] = [at(1), at(3)];
    let [first, hung] = [0, 0];
    for (let t = 1; t < 3; t += record.sampleS) {
      sampleK2(record, Seconds(t + record.sampleS / 2), m);
      first += m.shaftRearRad;
      hung += m.shaftFrontRad;
    }
    expect(first / hung).toBeGreaterThan(1.05);
    expect((to.ahead - from.ahead) / (to.behind - from.behind)).toBeCloseTo(first / hung, 2);
    // It slips at its capacity, and lights up as such.
    expect(frame.coupling).toBeGreaterThan(0.95);
  });

  it('goes dark when the run is gone', () => {
    const frame = newDrivelineFrame();
    Object.assign(frame, { glowWheels: [0.2, 0.3, 0.4, 0.5], glowFront: 0.6, glowRear: 0.7, coupling: 0.8, motors: [0.9, 1] });
    restFrame(frame);
    expect([...frame.glowWheels, frame.glowFront, frame.glowRear, frame.coupling, ...frame.motors!]).toEqual(Array(9).fill(0));
  });

  it('drives with the centre’s lock open, which the page says', () => {
    const record = finish(presetById('luaz-full-time')!.design(), { maxS: Seconds(8) });
    // Tied, the two shafts could not part at all.
    const m = newK2Moment();
    let apart = 0;
    for (let t = 1; t < k2Duration(record); t += 0.1) {
      sampleK2(record, Seconds(t), m);
      apart = Math.max(apart, Math.abs(m.shaftFrontRad - m.shaftRearRad));
    }
    expect(apart).toBeGreaterThan(0.2);
  });

  it('gives the share of the drive in front only while the car is driven', () => {
    const m = newK2Moment();
    expect(frontDriveShare(m)).toBeNull();
    m.fx.set([1500, 1500, 500, 500]);
    expect(frontDriveShare(m)).toBe(0.75);
  });
});

it('tries most kinds of axle device in the random designs', () => {
  const kinds = new Set([...anyDesigns(66)].flatMap((d) => (['front', 'rear'] as const).filter((a) => drives(d, a)).map((a) => onAxle(d, 'device', a))));
  expect(kinds.size).toBeGreaterThanOrEqual(6);
});
