// The drivetrain designer on a donor whose coupling cuts its axle off (stage W1). The site's own, the Audi Q5 of 2019, has
// its engine along the car (tests/drivetrain-designer.test.ts), so the GR Yaris stands in with a cut halfshaft on an open
// rear axle, geared like its front one rather than to lag it. Whatever the visitor sets, the design must build and its
// control must start: what the cut halfshaft cannot go with makes it a whole one.
import { describe, expect, it, vi } from 'vitest';
import { factoryDesign, RANGES } from '../src/drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../src/drive-layout/designer/design.ts';
import { donorOf, type GearedDonor } from '../src/drive-layout/designer/donors.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { designToDriveline } from '../src/drive-layout/designer/to-driveline.ts';
import { couplingIds } from '../src/drivetrain/awd.ts';
import { CouplingControl, DECOUPLE_ESTIMATE, type CouplingDef } from '../src/drivetrain/control/coupling.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { NewtonMetres, Seconds } from '../src/shared/units.ts';

const CAR = 'toyota-gr-yaris';

vi.mock('../src/drive-layout/designer/donors.ts', async (original) => {
  const real = await original<typeof import('../src/drive-layout/designer/donors.ts')>();
  const { DECOUPLE_ESTIMATE: decouple } = await import('../src/drivetrain/control/coupling.ts');
  const yaris = real.donorOf('toyota-gr-yaris') as GearedDonor;
  const { own } = yaris;
  if (own.link?.kind !== 'coupling') throw new Error('the GR Yaris has a coupling');
  const cut: GearedDonor = { ...yaris, own: { ...own, rear: { ...own.rear!, device: { kind: 'open' } }, link: { ...own.link, overspeed: 0, coupling: { ...own.link.coupling, decouple }, decoupler: 'left', place: 'gearbox' } } };
  return { ...real, donorOf: (id: string) => (id === yaris.id ? cut : real.donorOf(id)) };
});

/** The design's link, after its core is built and its coupling's control set on it. */
function linkOf(patch: Partial<DrivelineDesign>) {
  const donor = donorOf(CAR) as GearedDonor;
  const driveline = designToDriveline(editDesign(factoryDesign(CAR), patch));
  const d = twoAxleDrive({ car: donor.car, driveline, gearbox: donor.gearbox, map: donor.map });
  const { device } = d.centre;
  if (device.kind === 'coupling') new CouplingControl(new DrivetrainSolver(d.core), device as { kind: 'coupling' } & CouplingDef, couplingIds(d));
  if (driveline.link?.kind !== 'coupling') throw new Error('a coupling');
  return driveline.link;
}

describe('a donor that cuts its rear axle off', () => {
  it('keeps the cut halfshaft, its rule and the coupling\'s place while the axle still allows it', () => {
    expect(linkOf({})).toBe(donorOf(CAR).own.link);
    expect(linkOf({ couplingLagS: Seconds(0.2) })).toMatchObject({ decoupler: 'left', place: 'gearbox', coupling: { decouple: DECOUPLE_ESTIMATE } });
  });

  it('brings the shaft up with all a small coupling holds, never more', () => {
    const { min } = RANGES.couplingNm;
    expect(min).toBeLessThan(DECOUPLE_ESTIMATE.syncNm);
    expect(linkOf({ couplingNm: NewtonMetres(min) }).coupling.decouple!.syncNm).toBe(min);
  });

  it.each<[string, Partial<DrivelineDesign>]>([
    ['an axle geared ahead', { overspeed: 0.01 }], ['a dog between its wheels', { deviceR: 'dog' }], ['a self-locking differential', { deviceR: 'helical' }], ['hub reductions', { hub: 1.5 }],
  ])('%s makes the halfshaft whole', (_name, patch) => {
    const link = linkOf(patch);
    expect(link).not.toHaveProperty('decoupler');
    expect(link.coupling).not.toHaveProperty('decouple');
  });
});
