// The drive of a build (stage C6a, the owner's amendment of 2026-11-13): #/car/<car>?m=drive and
// #/car/designer/<code>?m=drive open the same drive, and a build from a link gives the drive the mass, the gears and
// the torque the car builder computed for it, with its sump, tyres and final drive.

import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { peakTorque } from '../src/engine/torque-map.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { engineById } from '../src/data/engines.ts';

const KMH_PER_MS = 3.6;

/** Builds as links carry them: a swap, a designer engine with another sump, new tyres and a final drive. */
const BUILDS = {
  'the Civic as made': factoryBuild('civic-type-r-fk8'),
  'the 911 with the Civic\'s engine': resolveBuild({ donor: 'porsche-911-carrera-t-992', engine: { catalogue: 'i4/civic-type-r-k20c1' } }),
  'the Civic on slicks with a dry sump and a short final drive': resolveBuild({
    donor: 'civic-type-r-fk8', tyre: { id: 'slick', size: '245/30 R20' }, lubrication: { sump: 'dry', oilL: 7 }, finalDrive: 4.6,
  }),
  'the Civic with an engine from the engine designer': resolveBuild({
    donor: 'civic-type-r-fk8', engine: { design: { ...designFromSpec(engineById('i4/civic-type-r-k20c1')!), factory: null, boostBar: 1.2 } },
  }),
};

describe.each(Object.entries(BUILDS))('the drive of %s from a link', (_name, build) => {
  const linked = decodeBuild(encodeBuild(build))!;
  const designer = evaluateBuild(linked);
  const drive = driveOf(linked);
  const road = drive.spec.chassis.kind === 'road' ? drive.spec.chassis.core : null;

  it('is the same build the designer evaluated', () => {
    expect(drive.build).toEqual(designer.build);
  });

  it('has the designer\'s mass and road load on its chassis', () => {
    expect(road).not.toBeNull();
    expect(road!.chassis.massKg).toBeCloseTo(designer.massKg, 6);
    expect(road!.chassis.spec.longitudinal.roadLoad).toEqual(designer.vehicle.roadLoad);
    expect(road!.chassis.frontShare).toBeCloseTo(designer.frontShare, 6);
  });

  it('has the designer\'s gears and final drive: the same speed per 1000 rpm in every gear', () => {
    const gears = drive.cd.gears;
    expect(gears.length).toBe(designer.gearbox.gears.length);
    gears.forEach((g, k) => {
      const kmhPer1000 = ((1000 * Math.PI) / 30 / (g.ratio * drive.cd.axle.ratio)) * drive.cd.radius[drive.cd.driven[0]]! * KMH_PER_MS;
      expect(kmhPer1000, `gear ${g.name}`).toBeCloseTo(designer.gearbox.gears[k]!.kmhPer1000, 6);
    });
  });

  it('has the designer\'s engine torque and its sump', () => {
    expect(peakTorque(drive.map).nm).toBeCloseTo(designer.engine.peakNm, 6);
    expect(drive.engine.spec.systems?.sump ?? null).toEqual(designer.engine.spec.systems?.sump ?? null);
  });
});
