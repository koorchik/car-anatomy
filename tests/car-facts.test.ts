// What the car records and the suspension pages' cars say against their sources, fact by fact: the masses, sizes and
// tyres an audit found wrong, one height of the centre of mass per car, and the words that go with them.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KG_PER_LB, Metres } from '../src/shared/units.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../src/vehicle/car-systems.ts';
import { CARS, carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { DEFAULT_GEARBOX_DESIGN } from '../src/gearbox-designer/design.ts';
import { catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { drivingMassKg } from '../src/vehicle/car.ts';
import { CG_CLASS_M, rolloverRisk, ssfHeightM } from '../src/vehicle/cg-height.ts';

const pageCar = (page: string, car: string) => SUSPENSION_PAGES.find((p) => p.id === page)!.cars.find((c) => c.link.car === car)!;
const BODIES = [...Object.values(CARS), carBodyById('tesla-model-3-lr-awd')!].map((car) => [car.id, car] as const);

describe('one height of the centre of mass per car', () => {
  it.each(BODIES)('%s: every section stands it at the record’s height, known the way the record says', (id, car) => {
    const { cgHeightM: h, cgKnown: known, trackFrontM, trackRearM } = car.body;
    expect(cgHeightOf(car)).toEqual({ m: h, ...known });
    const design = catalogueEntry(id)?.design ?? k2ChassisDesign(id);
    if (design) expect(design.cgHeightMm).toBeCloseTo(h * 1000, 6);
    for (const page of SUSPENSION_PAGES) for (const c of page.cars) if (c.link.car === id) expect(c.design.cgHeightMm, page.id).toBeCloseTo(h * 1000, 6);
    if (known!.method === 'class') expect(Object.values(CG_CLASS_M)).toContain(h);
    if (known!.method === 'ssf') expect(h).toBe(ssfHeightM(trackFrontM, trackRearM, known!.factor));
  });

  it('works the factors out of the rollover risks NHTSA publishes', () => {
    // Its factors and ratings of the same cars, which the curve goes through (docs/drivetrain-layout-model.md).
    expect(rolloverRisk(1.12)).toBeCloseTo(0.246, 3); // Toyota 4Runner 2010-2013
    expect(rolloverRisk(1.44)).toBeCloseTo(0.103, 3); // Subaru Impreza WRX/STI 2012-2014
    // NCAP's risk, thousandths, of the car each record names.
    const published = {
      'subaru-wrx-sti-va': 101, 'chevrolet-camaro-ss-gen6': 83, 'ford-focus-rs-mk3': 111, 'subaru-forester-sj': 169, 'toyota-prius-xw30': 121,
      'tesla-model-3-lr-awd': 66,
    };
    // Of the two bodies of the Audi Q5 it prints the factors themselves.
    const printed = { 'audi-q5-8r': 1.27, 'audi-q5-fy': 1.24 };
    expect(BODIES.filter(([, c]) => c.body.cgKnown!.method === 'ssf').map(([id]) => id).sort()).toEqual([...Object.keys(printed), ...Object.keys(published)].sort());
    for (const [id, factor] of Object.entries(printed)) expect(carBodyById(id)!.body.cgKnown, id).toMatchObject({ factor });
    for (const [id, risk] of Object.entries(published)) {
      const { body } = carBodyById(id)!;
      const fits = Array.from({ length: 100 }, (_, i) => (100 + i) / 100).filter((ssf) => Math.round(rolloverRisk(ssf) * 1000) === risk);
      expect(fits, id).toContain((body.cgKnown as { factor: number }).factor);
      // Where a risk leaves two factors (the Tesla's 1.71 and 1.72), they make one height.
      expect(new Set(fits.map((f) => ssfHeightM(body.trackFrontM, body.trackRearM, f))), id).toEqual(new Set([body.cgHeightM]));
    }
  });

  it('stands the cars of the suspension pages that NHTSA rated where its risk puts them', () => {
    // NCAP's rollover risk of the Mustang of 2011-2014, the fortwo of 2012 and the three-door Golf of 2015 and 2016.
    // Only the fortwo rated is the page's own car, so its height is worked out; the others' is a guess from a relative.
    for (const [page, id, risk, own] of [
      ['live-axle', 'ford-mustang-gt-s197', 87, false],
      ['de-dion', 'smart-fortwo-451', 212, true],
      ['multilink', 'vw-golf-7', 111, false],
      ['twist-beam', 'vw-golf-7-12-tsi', 111, false],
    ] as const) {
      const { design, unverified } = pageCar(page, id);
      const factor = Array.from({ length: 100 }, (_, i) => (100 + i) / 100).find((ssf) => Math.round(rolloverRisk(ssf) * 1000) === risk)!;
      // To the centimetre the two decimals of the factor allow.
      expect(Math.abs(design.cgHeightMm - (design.trackMmF + design.trackMmR) / 4 / factor), id).toBeLessThan(5.1);
      expect(unverified.includes('design.cgHeightMm'), id).toBe(!own);
    }
  });

  it('stands the low sports cars lower than a hatchback and the off-roader higher, as their stability factors have it', () => {
    const factor = (id: string) => {
      const b = carById(id)!.body;
      return (b.trackFrontM + b.trackRearM) / 4 / b.cgHeightM;
    };
    // One height for all made the Land Cruiser (1.56) harder to roll than the Civic (1.53). NHTSA's averages for model
    // year 2003 are 1.41 for cars and 1.17 for SUVs (DOT HS 809 868).
    for (const suv of ['toyota-land-cruiser-100', 'luaz-969m', 'subaru-forester-sj']) expect(factor(suv), suv).toBeLessThan(1.3);
    for (const car of ['civic-type-r-fk8', 'bmw-m3-e46', 'ford-focus-rs-mk3', 'toyota-prius-xw30']) {
      expect(factor(car), car).toBeGreaterThan(1.3);
      expect(factor(car), car).toBeLessThan(1.6);
    }
    for (const low of ['porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', 'porsche-911-gt3-991-2', 'porsche-cayman-s-981', 'chevrolet-corvette-z06-c8', 'toyota-gr-supra-a90'])
      expect(factor(low), low).toBeGreaterThan(1.6);
    // The class of low cars against the one NHTSA rated: the Subaru BRZ of 2014-2020, a risk of 0.071 on 1.52 and 1.54 m.
    expect(rolloverRisk(1.66)).toBeCloseTo(0.071, 3);
    expect(Math.abs(ssfHeightM(Metres(1.52), Metres(1.54), 1.66) - CG_CLASS_M.sports)).toBeLessThanOrEqual(0.011);
  });
});

describe('figures of the records against their sources', () => {
  it('weighs the Corvette Z06 ready to run, as Chevrolet Europe does, and not dry, as GM’s release gives it', () => {
    const z06 = carById('chevrolet-corvette-z06-c8')!;
    // 1789 kg in running order, a driver of 75 kg in it.
    expect(z06.massKg).toBe(1789 - 75);
    expect(z06.massKg - 3434 * KG_PER_LB).toBeGreaterThan(80);
    expect(z06.massBasis).toBe('kerb');
    expect(z06.unverified).not.toContain('massKg');
    expect(pageCar('double-wishbone', z06.id).design.massKg).toBe(drivingMassKg(z06));
  });

  it('gives the bars and the assist of a chassis the sizes and the kind of its documents', () => {
    const bars = (id: string) => (({ barMmF, barWallMmF, barMmR, barWallMmR, assistF }) => [barMmF, barWallMmF, barMmR, barWallMmR, assistF])(catalogueEntry(id)!.design);
    expect(bars('civic-type-r-fk8')).toEqual([29, 5, 20.5, 0, 'electric-pinion']);
    expect(bars('bmw-m3-e30')).toEqual([19, 0, 14.5, 0, 'hydraulic']);
    expect(bars('subaru-wrx-sti-va')).toEqual([24, 0, 20, 0, 'hydraulic']);
    const alfa = pageCar('de-dion', 'alfa-romeo-75').design;
    expect([alfa.barMmF, alfa.barArmMmF, alfa.barMmR, alfa.barArmMmR, alfa.assistF]).toEqual([22, 296, 21, 240, 'none']);
  });

  it('gives the Formula 1 car a rear tyre as wide as the rules ask', () => {
    const { tyreWidthMmF, tyreWidthMmR, tyreAspectR, rimInR } = pageCar('pushrod', 'formula-1-2022').design;
    expect(tyreWidthMmF).toBeGreaterThanOrEqual(345);
    expect(tyreWidthMmR).toBeGreaterThanOrEqual(440);
    expect(tyreWidthMmR).toBeLessThanOrEqual(470);
    expect(rimInR * 25.4 + 2 * tyreWidthMmR * (tyreAspectR / 100)).toBeLessThanOrEqual(725);
  });

  it('puts the M3 E30 on the 205/55 R15 of its data sheet, and the gearbox designer’s first car with it', () => {
    const m3 = carById('bmw-m3-e30')!;
    expect(m3.tyre).toEqual({ size: '205/55 R15', id: 'classic' });
    expect(DEFAULT_GEARBOX_DESIGN).toMatchObject({ car: m3.id, tyreSize: m3.tyre.size });
  });

  it('gives the 718 Cayman GT4 the millimetres of Porsche’s European sheet, not those of the US inches', () => {
    const gt4 = carById('porsche-718-cayman-gt4')!;
    expect(gt4.dimensions).toMatchObject({ lengthM: 4.456, widthM: 1.801, heightM: 1.269 });
    expect([gt4.body.wheelbaseM, gt4.body.trackFrontM, gt4.body.trackRearM]).toEqual([2.484, 1.538, 1.534]);
    expect(gt4.unverified).not.toContain('dimensions.widthM');
    // The sheet is the PDK car's own: 302 km/h, where the manual does 304.
    expect(gt4.published.vmaxKmh).toBe(302);
    expect(gt4.unverified).not.toContain('published.vmaxKmh');
  });

  it('gives the 911 GT3 (992) its own tracks, wider in front than the Carrera’s', () => {
    const gt3 = pageCar('double-wishbone', 'porsche-911-gt3-992');
    expect([gt3.design.trackMmF, gt3.design.trackMmR]).toEqual([1601, 1553]);
    // Car and Driver's scales give the split; nobody measured the height, and the mass has only an encyclopedia.
    for (const path of ['design.trackMmF', 'design.trackMmR', 'design.frontShare']) expect(gt3.unverified, path).not.toContain(path);
    for (const path of ['design.cgHeightMm', 'kerbMassKg']) expect(gt3.unverified, path).toContain(path);
  });

  it('gives a car of the suspension pages the figures of its record, when it has one', () => {
    // The Supra had 25 kg more on its page and its tracks and tyres unverified.
    let n = 0;
    for (const page of SUSPENSION_PAGES) {
      for (const c of page.cars) {
        const car = carById(c.link.car);
        if (!car) continue;
        n++;
        const { body } = car;
        const d = c.design;
        expect([d.massKg, d.frontShare, d.trackMmF, d.trackMmR, d.wheelbaseMm], `${page.id}/${car.id}`).toEqual(
          [drivingMassKg(car), body.frontShare, body.trackFrontM * 1000, body.trackRearM * 1000, body.wheelbaseM * 1000].map((x) => expect.closeTo(x, 6)),
        );
        expect(c.unverified.includes('design.trackMmF'), car.id).toBe(car.unverified.includes('body.trackFrontM'));
        expect(c.unverified.includes('kerbMassKg'), car.id).toBe(car.unverified.includes('massKg'));
      }
    }
    expect(n).toBeGreaterThanOrEqual(5);
  });

  it('knows the two locking values Porsche publishes for the GT4 with PDK', () => {
    const gt4 = driveCarById('porsche-718-cayman-gt4')!;
    expect(gt4.differential).toMatchObject({ lockDrive: 0.3, lockCoast: 0.37 });
    expect(gt4.differential).not.toHaveProperty('preloadNm');
    expect(gt4.unverified).not.toContain('differential.lockCoast');
    expect(driveCarById(DIFFERENTIAL_PAGE_CAR)!.unverified).toContain('differential.lockCoast');
  });
});

describe('the words that go with them', () => {
  it('names both minimum masses of a Formula 1 car shown up to 2025', () => {
    const f1 = pageCar('pushrod', 'formula-1-2022');
    expect(f1.link.years).toBe('2022–2025');
    expect(f1.design.massKg).toBe(798);
    expect(f1.facts.join(' ')).toMatch(/798 кг у 2022–2024 роках і 800 кг у 2025-му/);
  });

  it('leaves no editor’s note to check something in what a visitor reads', () => {
    const dir = new URL('../src/i18n/en/', import.meta.url);
    for (const file of readdirSync(dir)) expect(readFileSync(new URL(file, dir), 'utf8'), file).not.toMatch(/\(перевірити\)|\(to (verify|check|be checked)\)/i);
  });
});
