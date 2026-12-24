// What the variant manual-rwd/bmw-m3-e46 shows of its gearbox, pinned like its page's base (gearbox-snapshot-manual-rwd):
// the gears the 3D draws, the states the buttons select, the power path, the panel's figures, and the SMG II
// actuator's times. If this fails, visitors get another gearbox. Update the snapshot only for an intended change
// (vitest -u), and list it in the commit. A file of its own, so the base page's lane does not touch it.

import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { layshaftSpec, type LayshaftDesc } from '../src/drivetrain/layouts/layshaft.ts';
import { factorySetup, setupDesc, speedRatios } from '../src/drivetrain/layouts/layshaft-setup.ts';
import { roadSpeedKmh, shiftDrops } from '../src/drivetrain/table-figures.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { CrankRpm } from '../src/shared/units.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';

const record = gearboxById('manual-rwd/bmw-m3-e46')!;
const factory = record.layout.desc as LayshaftDesc;
const car = carById(record.car!)!;
const finalDrive = driveCarById(car.id)!.finalDrive.ratio;
const redline = engineById(car.engine)!.redlineRpm;
const radius = rollingRadiusM(parseTyreSize(car.tyre.sizeRear ?? car.tyre.size));
const round = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits;

describe('the gearbox variant manual-rwd/bmw-m3-e46', () => {
  it('shows the BMW M3 E46 Getrag S6S420G with SMG II as pinned', () => {
    const setup = factorySetup(factory, finalDrive);
    const desc = setupDesc(factory, setup);
    expect(desc).toEqual(factory);
    const box = buildGearbox(layshaftSpec(desc));
    const ratios = speedRatios(desc);
    expect({
      car: car.id,
      tyre: car.tyre.sizeRear,
      redline,
      radius: round(radius, 4),
      gears: box.spec.gears.map((g) => ({ id: g.id, member: g.member, teeth: g.teeth, module: g.module, helix: round(g.helix, 3), z: round(g.z, 2), faceWidth: g.faceWidth })),
      sleeves: box.spec.sleeves,
      states: box.states.map((s) => ({ name: s.name, ratio: s.ratio === null ? null : round(s.ratio), closed: s.closed, meshPower: s.meshLoads?.map((m) => round(m.power, 3)) ?? null })),
      table: ratios.map((r) => ({ ratio: round(r), per1000: round(roadSpeedKmh(CrankRpm(1000), r, finalDrive, radius), 2), atRedline: round(roadSpeedKmh(redline, r, finalDrive, radius), 1) })),
      drops: shiftDrops(ratios, redline).map((d) => round(d.after, 1)),
      finalDrive,
      amt: record.amt,
    }).toMatchSnapshot();
  });
});
