// The way to a unit's designer and back into the car builder: what comes back unchanged is the car as it was, what
// comes back changed is in the car, tyres with it, and the note says what became of it and what the car kept.

import { describe, expect, it } from 'vitest';
import { DONORS, factoryBuild, type CarBuild } from '../src/car-designer/build.ts';
import { plainDesign } from '../src/car-designer/driveline.ts';
import { evaluateBuild, type CarPerformance } from '../src/car-designer/evaluate.ts';
import { comparedWith, planPut } from '../src/car-designer/put.ts';
import { gearboxChoices, resolveBuild } from '../src/car-designer/resolve.ts';
import { engineJump, gearboxJump, suspensionJump } from '../src/car-designer/routes.ts';
import { keepBuild, keptBuild, patchBuild, previousBuild, putInCar, resetBuildStore, takePut, type CarUnit } from '../src/car-designer/store.ts';
import { engineById } from '../src/data/engines.ts';
import { decodeDesign } from '../src/designer/codec.ts';
import { designFromSpec, editDesign } from '../src/designer/presets.ts';
import { decodeGearboxDesign } from '../src/gearbox-designer/codec.ts';
import { editGearboxDesign } from '../src/gearbox-designer/edit.ts';
import { designFromRecord, withGearboxType } from '../src/gearbox-designer/presets.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { Kilograms, Millimetres } from '../src/shared/units.ts';
import { catalogueEntry, CHASSIS_CATALOGUE } from '../src/suspension-designer/catalogue.ts';
import { decodeChassis } from '../src/suspension-designer/codec.ts';
import { axleOf } from '../src/suspension-designer/design.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { parseTyreSize } from '../src/vehicle/tyre-size.ts';
import { putText, putTitle } from '../src/ui/car-designer/put-note.ts';

/** The designs the three designers open with from a build, through their own links. */
function opened(p: CarPerformance): { engine: Extract<CarUnit, { engine: unknown }>; gearbox: Extract<CarUnit, { gearbox: unknown }>; suspension: Extract<CarUnit, { suspension: unknown }> } {
  const [first, ...rest] = engineJump(p).path!;
  return {
    engine: { engine: first === 'from' ? designFromSpec(engineById(rest.join('/'))!) : decodeDesign(first!)! },
    gearbox: { gearbox: decodeGearboxDesign(gearboxJump(p).path![0]!)! },
    suspension: { suspension: decodeChassis(suspensionJump(p)!.path![0]!)! },
  };
}

/** "Put in the car", and what the builder opens and says. */
function put(from: CarBuild, unit: CarUnit): { p: CarPerformance; note: string } {
  resetBuildStore(() => null);
  keepBuild(from);
  putInCar(unit);
  const { outcome, raw } = planPut(takePut()!.kind, keptBuild(), previousBuild());
  const p = evaluateBuild(raw);
  return { p, note: `${putTitle({ outcome, unit }, p)} ${putText({ outcome, unit }, p, comparedWith(previousBuild(), p.donor.id))}`.trim() };
}

describe('a unit put back from its designer', () => {
  it.each(DONORS.map((c) => c.id))('%s: unchanged, the build is what it was', (id) => {
    const made = factoryBuild(id);
    const other = CHASSIS_CATALOGUE.find((e) => e.id !== id)!;
    const box = gearboxChoices(DONORS.find((c) => c.id === id)!).find((g) => g !== DONORS.find((c) => c.id === id)!.gearbox);
    const builds: CarBuild[] = [
      made,
      { ...made, finalDrive: 4.5, differential: 'locked', tyre: { id: 'slick', size: '225/45 R16' }, lubrication: { sump: 'dry', oilL: 7 } },
      { ...made, engine: { catalogue: 'i4/civic-type-r-k20c1' }, suspension: { catalogue: other.id }, gearbox: box ? { catalogue: box } : null },
    ].map(resolveBuild);
    for (const build of builds) {
      const units = opened(evaluateBuild(build));
      for (const unit of Object.values(units)) {
        resetBuildStore(() => null);
        keepBuild(build);
        putInCar(unit);
        expect(resolveBuild(keptBuild()), Object.keys(unit)[0]).toEqual(build);
      }
    }
  });

  it('an ideal box opens in the designer as a box the car takes back', () => {
    for (const { id } of DONORS) {
      const build = resolveBuild({ ...factoryBuild(id), gearbox: { ideal: { gears: 6, spread: 4.3 } } });
      const { p, note } = put(build, opened(evaluateBuild(build)).gearbox);
      expect(p.gearboxKind, id).toBe('design');
      expect(p.gearboxDesign.gears, id).toBe(6);
      expect(note, id).toBe('В авто стоїть коробка з конструктора.');
    }
  });

  it('changed, it is in the car, and the note says so', () => {
    const made = factoryBuild('civic-type-r-fk8');
    const units = opened(evaluateBuild(made));
    const engine = put(made, { engine: editDesign(units.engine.engine, { bore: units.engine.engine.bore + 1 }) });
    expect('design' in engine.p.build.engine).toBe(true);
    expect(engine.note).toBe('В авто стоїть двигун із конструктора.');
    const gearbox = put(made, { gearbox: editGearboxDesign(units.gearbox.gearbox, { shiftForceN: 300 }) });
    expect(gearbox.p.gearboxKind).toBe('design');
    expect(gearbox.note).toBe('В авто стоїть коробка з конструктора.');
    const suspension = put(made, { suspension: editChassis(units.suspension.suspension, { barMmF: Millimetres(27) }) });
    expect(suspension.p.build.suspension && 'design' in suspension.p.build.suspension).toBe(true);
    expect(suspension.note).toBe('В авто стоїть підвіска з конструктора.');
  });

  it('brings the tyres it was tried on, and the note names what stays with the car', () => {
    const made = factoryBuild('civic-type-r-fk8');
    const units = opened(evaluateBuild(made));
    const wide = { tyreWidthMmF: Millimetres(305), tyreWidthMmR: Millimetres(305), tyreAspectF: 30, tyreAspectR: 30, tyre: 'slick' as const };
    const slicks = editChassis(units.suspension.suspension, { ...wide, massKg: Kilograms(1000) });
    const { p, note } = put(made, { suspension: slicks });
    expect(p.build.tyre).toEqual({ id: 'slick', size: '305/30 R20' });
    expect(p.car.tyre).toMatchObject({ id: 'slick', size: '305/30 R20' });
    // The car on the page stops as the one in the designer did, but for its mass and load.
    const alike = put(made, { suspension: editChassis(units.suspension.suspension, wide) });
    const designer = evaluateBuild({ ...made, tyre: { id: 'slick', size: '305/30 R20' } });
    expect(alike.p.chassis!.brakingM).toBeCloseTo(designer.chassis!.brakingM, 1);
    expect(note).toMatch(/В авто лишилося своє: маса: .* кг, а не 1\s000 кг/);
    expect(note).not.toContain('; шини');
    expect(note).toContain('Шини взято з конструктора: 305/30 R20, сліки.');
    // Only the tyres changed: the suspension is the catalogue's, and the note still says whose the tyres are.
    expect(alike.p.build.suspension).toBeNull();
    expect(alike.note).toContain('Шини взято з конструктора: 305/30 R20, сліки.');
    expect(put(alike.p.build, { suspension: editChassis(units.suspension.suspension, { ...wide, barMmF: Millimetres(27) }) }).note).toBe('В авто стоїть підвіска з конструктора.');
    const box = put(made, { gearbox: editGearboxDesign(units.gearbox.gearbox, { tyre: 'semi', massKg: 1000 }) });
    expect(box.p.build.tyre?.id).toBe('semi');
    expect(box.note).toMatch(/В авто лишилося своє: маса: .* кг, а не 1\s000 кг/);
    // A box looked up on another car does not bring that car's wheels.
    const stranger = put(made, { gearbox: designFromRecord(gearboxById('manual-transaxle/porsche-911-carrera-t-992')!) });
    expect(stranger.p.build.tyre).toBeNull();
    expect(stranger.note).toContain('шини');
  });

  it('refused, the note gives the reason and does not claim the box is in', () => {
    const made = factoryBuild('civic-type-r-fk8');
    const { gearbox } = opened(evaluateBuild(made)).gearbox;
    const { p, note } = put(made, { gearbox: withGearboxType(gearbox, 'dct') });
    expect(p.build.gearbox).toBeNull();
    expect(note).toMatch(/^Коробка не підійшла: в Honda Civic Type R.* такий тип не встановити\. Збірка лишилася, як була\.$/);
  });
});

describe('a drive put in the car', () => {
  it('is named, and one made on another car says that the build starts from that one', () => {
    const driveline = plainDesign('civic-type-r-fk8', 'both');
    expect(put(factoryBuild('civic-type-r-fk8'), { driveline }).note).toBe('В авто стоїть привід із конструктора.');
    const { p, note } = put(factoryBuild('bmw-m3-e30'), { driveline });
    expect(p.build.donor).toBe('civic-type-r-fk8');
    expect(note).toBe('Цей привід зроблено для іншого авто, тож збірка почалася з нього.');
  });
});

describe('another car\'s suspension', () => {
  it('stands on this car\'s tyres at both ends', () => {
    for (const car of DONORS) {
      for (const from of ['bmw-m3-e30', 'porsche-911-carrera-t-992']) {
        if (from === car.id || !catalogueEntry(from)) continue;
        for (const tyre of [null, { id: 'semi' as const, size: '255/35 R19' }]) {
          const p = evaluateBuild({ ...factoryBuild(car.id), suspension: { catalogue: from }, tyre });
          for (const [end, size] of [['F', p.car.tyre.size], ['R', p.car.tyre.sizeRear ?? p.car.tyre.size]] as const) {
            const a = axleOf(p.chassisDesign!, end);
            const s = parseTyreSize(size);
            expect([a.tyreWidthMm, a.tyreAspect, a.rimIn], `${car.id} on ${from}'s, ${end}`).toEqual([s.widthMm, s.aspect, s.rimIn]);
          }
        }
      }
    }
  });
});

describe('patchBuild', () => {
  it('keeps the tyres of a build when a unit comes without its own', () => {
    const b = resolveBuild({ ...factoryBuild('civic-type-r-fk8'), tyre: { id: 'semi', size: '255/35 R19' } });
    expect(patchBuild(b, { gearbox: { ideal: { gears: 6, spread: 4 } } }).tyre).toEqual(b.tyre);
  });
});
