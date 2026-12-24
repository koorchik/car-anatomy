// What a tyre's size, kind and age do to a car, and how its brakes are shared (stage P2 of the audit of 2026-12-23):
// src/vehicle/tyre-rating.ts, tyre-data.ts, brake-share.ts, the page cars' tyres. And what another size or pressure does
// next to the car's factory tyre (stage T1b of the tyres section): src/tyres/size.ts, the lap's grip on such tyres.

import { describe, expect, it } from 'vitest';
import { carById, CARS } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { brakeTorques } from '../src/drivetrain/car-load.ts';
import {
  BarGauge, Degrees, Inches, Kilograms, Metres, MetresPerS, Millimetres, Newtons, NewtonsPerMm, Radians, Seconds, SlipRatio, WheelRadPerS,
} from '../src/shared/units.ts';
import { BrakeTurnRun, BRAKE_FLOORED } from '../src/suspension/brake-turn.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { gripChassisFor, gripChassisOf, steadyLimits } from '../src/suspension/lap.ts';
import { peaksLimit } from '../src/suspension/limit-breakdown.ts';
import { runSkidpad } from '../src/suspension/skidpad.ts';
import { catalogueChassis, CHASSIS_CATALOGUE } from '../src/suspension-designer/catalogue.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { CLASSIC_UNTIL } from '../src/suspension-designer/page-cars.ts';
import { CHASSIS_PRESETS, chassisPreset } from '../src/suspension-designer/presets.ts';
import { fitTyre, sizeFactors } from '../src/tyres/size.ts';
import { brakeFrontShare } from '../src/vehicle/brake-share.ts';
import { cgHeightM, type CarBody } from '../src/vehicle/car.ts';
import { carTyre, onChassis } from '../src/vehicle/car-tyre.ts';
import { brakingSet, lateralPeakN, longitudinalPeakN, mfForces, newMfForces, newTyreForces, newTyreState, saturationAlpha, saturationKappa, stepTyre, tyreAt } from '../src/vehicle/tyre.ts';
import { TYRE_MU, TYRE_SETS, tyreVertical, type TyreChoice } from '../src/vehicle/tyre-data.ts';
import { FILE_SIZE, loadRatio, nominalLoadN, rhyneStiffnessNm, sizedVertical, type TyreDims } from '../src/vehicle/tyre-rating.ts';
import { CROSS_PLY_ASPECT, parseTyreSize } from '../src/vehicle/tyre-size.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const G = 9.80665;
const KINDS: readonly TyreChoice[] = ['classic', 'street', 'semi', 'slick'];
const size = (widthMm: number, aspect: number, rimIn: number): TyreDims => ({ widthMm: Millimetres(widthMm), aspect, rimIn: Inches(rimIn) });
const both = (s: TyreDims) => ({ tyreWidthMmF: s.widthMm, tyreAspectF: s.aspect, rimInF: s.rimIn, tyreWidthMmR: s.widthMm, tyreAspectR: s.aspect, rimInR: s.rimIn });
const estimate = (d: ChassisDesign) => evaluateChassis(catalogueChassis(d));
const PAGE_CARS = SUSPENSION_PAGES.flatMap((p) => p.cars);

describe('the size of a tyre', () => {
  it('moves the limit the way Car and Driver measured on one Golf and one tyre model (May 2010)', () => {
    // 195/65 R15 0.83 g, 205/55 R16 0.85 g, 225/45 R17 0.85 g: 1–4 % from the narrowest to the widest, as rounded. The
    // model may say up to twice that (tyre-rating.ts), not more.
    const held = [size(195, 65, 15), size(205, 55, 16), size(225, 45, 17)].map((s) => estimate(editChassis(DEFAULT_CHASSIS, both(s))).skidpadAcc);
    expect(held[1]!).toBeGreaterThan(held[0]!);
    expect(held[2]!).toBeGreaterThan(held[1]!);
    expect(held[2]! / held[0]! - 1).toBeGreaterThan(0.01);
    expect(held[2]! / held[0]! - 1).toBeLessThan(0.06);
  });

  it('stiffens it as three measured tyres are stiff', () => {
    // The third is the Magic Formula 6.1 example file of a 255/55 R20 at 2.6 bar (mfeval).
    const measured: Array<[TyreDims, number, number]> = [
      [FILE_SIZE['sedan-pac02'], tyreVertical('street').nominalBar, tyreVertical('street').ktNm],
      [FILE_SIZE['mf-185-80r14'], tyreVertical('classic').nominalBar, tyreVertical('classic').ktNm],
      [size(255, 55, 20), 2.6, 314931],
    ];
    for (const [s, bar, kt] of measured) expect(Math.abs(rhyneStiffnessNm(s, BarGauge(bar)) / kt - 1), JSON.stringify(s)).toBeLessThan(0.08);
  });

  it('leaves the measured tyres what they were', () => {
    for (const id of KINDS) {
      const own = FILE_SIZE[tyreVertical(id).file];
      expect(sizedVertical(id, own)).toBe(tyreVertical(id));
      expect(sizedVertical(id, null)).toBe(tyreVertical(id));
      expect(nominalLoadN(id, own)).toBe(TYRE_SETS[id].LFZO * TYRE_SETS[id].FNOMIN);
    }
    expect(loadRatio(size(285, 30, 20), size(285, 30, 20))).toBe(1);
  });

  it('works on the balance: wider rear tyres steady the car, wider front ones sharpen it', () => {
    const at = (patch: Parameters<typeof editChassis>[1]) => estimate(editChassis(DEFAULT_CHASSIS, patch)).understeerPerG;
    expect(at({ tyreWidthMmR: Millimetres(285) })).toBeGreaterThan(at({}));
    expect(at({ tyreWidthMmF: Millimetres(285) })).toBeLessThan(at({}));
  });

  it('a heavier car on the same tyres holds less', () => {
    const at = (massKg: number) => estimate(editChassis(DEFAULT_CHASSIS, { massKg: Kilograms(massKg) }));
    for (const [light, heavy] of [[900, 1400], [1400, 2000], [2000, 3000]] as const) {
      expect(at(heavy).skidpadAcc).toBeLessThan(at(light).skidpadAcc);
      expect(at(heavy).brakingM).toBeGreaterThan(at(light).brakingM);
    }
  });

  it('small tyres under a heavy car hold little but never let go: every figure stays a number', () => {
    // The tyres keep most of their friction; the car turns on less, as its light inner driven wheel runs out of pull.
    for (const tyre of KINDS) {
      let last = Infinity;
      for (const massKg of [800, 1400, 2200, 3500]) {
        const spec = catalogueChassis(editChassis(DEFAULT_CHASSIS, { tyre, massKg: Kilograms(massKg), tyreWidthMmF: Millimetres(135), tyreWidthMmR: Millimetres(135) }));
        const p = evaluateChassis(spec);
        const chassis = buildChassis(spec);
        expect(p.skidpadAcc, `${tyre} ${massKg} kg`).toBeLessThan(last);
        expect(peaksLimit(chassis, chassisTyres(chassis)), `${tyre} ${massKg} kg`).toBeGreaterThan(0.6 * TYRE_MU[tyre] * G);
        expect(Math.abs(p.skidpadAcc / runSkidpad(chassis).result.limitAy - 1), `${tyre} ${massKg} kg`).toBeLessThan(0.07);
        expect(Number.isFinite(p.understeerPerG), `${tyre} ${massKg} kg`).toBe(true);
        last = p.skidpadAcc;
      }
    }
  });

  it('keeps the drivetrain’s traction to the newton in the live drive', () => {
    for (const id of KINDS) {
      const drive = tyreAt(id, Newtons(3700));
      const [front, rear] = onChassis(drive, [size(195, 65, 15), size(305, 30, 20)]);
      // Up to twice the weight on the wheel; further on each tyre reaches the end of its own range (tyre.ts, loadChange).
      for (const fz of [1500, 3700, 6000, 7400]) {
        const peak = longitudinalPeakN(drive.set, Newtons(fz));
        expect(longitudinalPeakN(front.set, Newtons(fz)), id).toBeCloseTo(peak, 6);
        expect(longitudinalPeakN(rear.set, Newtons(fz)), id).toBeCloseTo(peak, 6);
      }
    }
  });

  it('brakes the live drive on the car’s own tyre, and drives it on the drivetrain’s, without a step between them', () => {
    const dims = size(225, 45, 16);
    for (const id of KINDS) {
      const [t] = onChassis(tyreAt(id, Newtons(3700)), [dims, dims]);
      const own = carTyre(id, nominalLoadN(id, dims));
      for (const fz of [1500, 3700, 6000]) expect(longitudinalPeakN(brakingSet(t), Newtons(fz)), id).toBeCloseTo(longitudinalPeakN(own.set, Newtons(fz)), 6);
      // A wheel held for long at a speed a little under or over the road's, forwards and backwards.
      const held = (v: number, slip: number): number => {
        const s = newTyreState();
        const f = newTyreForces();
        for (let i = 0; i < 2000; i++) stepTyre(t, 'left', s, WheelRadPerS((v * (1 + slip)) / 0.3), Metres(0.3), MetresPerS(v), MetresPerS(0), Newtons(3700), Radians(0), 1, Seconds(1e-3), f);
        return f.fx;
      };
      // The peak is somewhere within the first quarter of slip.
      const top = (v: number, sign: 1 | -1): number => Math.max(...Array.from({ length: 50 }, (_, i) => Math.abs(held(v, (sign * (i + 1)) / 200))));
      for (const v of [20, -20]) {
        expect(top(v, 1) / longitudinalPeakN(t.set, Newtons(3700)), `${id} drives at ${v}`).toBeCloseTo(1, 1);
        expect(top(v, -1) / longitudinalPeakN(own.set, Newtons(3700)), `${id} brakes at ${v}`).toBeCloseTo(1, 1);
      }
      expect(top(20, -1), id).toBeGreaterThan(1.02 * top(20, 1));
      // The least slip either way gives the least force: the two sets meet at none.
      expect(Math.abs(held(20, 1e-5) - held(20, -1e-5)), id).toBeLessThan(0.001 * longitudinalPeakN(t.set, Newtons(3700)));
    }
  });
});

describe('the kind of a tyre', () => {
  it('no tyre gives less force under more load, however small it is for the car', () => {
    // At 0.65 of the grip it has at its own load a pressed road tyre still holds the car: μ falls with load, not to nothing.
    for (const id of KINDS) {
      const t = tyreAt(id, Newtons(3500));
      for (const peak of [lateralPeakN, longitudinalPeakN]) {
        expect(peak(t.set, Newtons(28_000)) / 28_000 / (peak(t.set, Newtons(3500)) / 3500), id).toBeGreaterThan(0.65);
        for (let fz = 500; fz < 28_000; fz += 250) expect(peak(t.set, Newtons(fz + 250)), `${id} at ${fz} N`).toBeGreaterThan(peak(t.set, Newtons(fz)));
      }
    }
  });

  it('holds more from classic to street, semi-slick and slick on every car', () => {
    const tip: string[] = [];
    const cars = [DEFAULT_CHASSIS, ...CHASSIS_PRESETS.map((p) => p.design()), ...PAGE_CARS.map((c) => c.design)];
    for (const d of cars) {
      const [classic, street, semi, slick] = KINDS.map((tyre) => estimate({ ...d, tyre }));
      const name = `${d.car ?? '-'} ${d.massKg} kg`;
      expect(street!.skidpadAcc, name).toBeGreaterThan(classic!.skidpadAcc);
      expect(semi!.skidpadAcc, name).toBeGreaterThan(street!.skidpadAcc);
      // Lap tests put 8 % of friction between the two, at the same load. The car gets less of it, as its outer tyres
      // carry more the harder it turns and its inner driven one less, and one that tips over gets none.
      const [semiPeak, slickPeak] = (['semi', 'slick'] as const).map((tyre) => {
        const chassis = buildChassis(catalogueChassis({ ...d, tyre }));
        const [front, rear] = chassisTyres(chassis);
        return lateralPeakN(front.set, chassis.corners[0].staticN) + lateralPeakN(rear.set, chassis.corners[2].staticN);
      });
      expect(slickPeak! / semiPeak!, name).toBeGreaterThan(1.04);
      if (slick!.limitEnds === 'tips') tip.push(name);
      else expect(slick!.skidpadAcc, name).toBeGreaterThan(semi!.skidpadAcc);
      expect(street!.brakingM, name).toBeLessThan(classic!.brakingM);
      expect(semi!.brakingM, name).toBeLessThan(street!.brakingM);
      expect(slick!.brakingM, name).toBeLessThan(semi!.brakingM);
    }
    // The tall and the narrow: the off-roader and the preset like it, and the smart.
    expect(tip).toHaveLength(3);
  }, 120_000);

  it('a straight rolling wheel pulls by the tens of newtons its file has, no harder for a stiffer compound', () => {
    const f = newMfForces();
    const rest = (id: TyreChoice): number => {
      mfForces(tyreAt(id, Newtons(4000)).set, 'left', SlipRatio(0), Radians(0), Radians(0), Newtons(4000), 1, f);
      return Math.abs(f.fy);
    };
    for (const id of ['semi', 'slick'] as const) expect(rest(id), id).toBeLessThan(2 * rest('street'));
  });

  it('street tyres stop a car as fast as they do in tests next to its cornering', () => {
    // Braking over cornering of five cars tested by one magazine each: 1.02–1.15 (docs/suspension-model.md). The street
    // tyre's friction comes from laps, which brake and turn, so it is one along and across (BRAKING_OVER_CORNERING), and a
    // car whose suspension keeps its tyres upright corners a little harder than it brakes: the model stands lower here.
    for (const id of ['civic-type-r-fk8', 'porsche-718-cayman-gt4', 'subaru-wrx-sti-va'] as const) {
      const p = estimate(CHASSIS_CATALOGUE.find((e) => e.id === id)!.design);
      expect(p.brakingAcc / p.skidpadAcc, id).toBeGreaterThan(0.95);
      expect(p.brakingAcc / p.skidpadAcc, id).toBeLessThan(1.2);
    }
  });
});

describe('a car’s tyres are of its time', () => {
  it('a page car first made before the modern summer tyre rides on the classic one, a later car does not', () => {
    // The everyday cars among the later ones ride on an everyday summer tyre, not a sports one.
    const everyday = ['smart-fortwo-451', 'vw-golf-7', 'vw-golf-7-12-tsi', 'mazda-mx5-nd'];
    for (const c of PAGE_CARS) {
      if (c.design.tyre === 'slick') continue;
      const first = Number(/\d{4}/.exec(c.link.years)![0]);
      const record = carById(c.link.car);
      expect(c.design.tyre, `${c.link.car} ${c.link.years}`).toBe(record ? record.tyre.id : first < CLASSIC_UNTIL ? 'classic' : everyday.includes(c.link.car) ? 'touring' : 'street');
    }
  });

  it('a page car and the preset of the same car agree', () => {
    const page = PAGE_CARS.find((c) => c.link.car === 'chevrolet-corvair')!.design;
    const preset = chassisPreset('corvair-swing-axle')!.design();
    expect(page.tyre).toBe(preset.tyre);
    expect(Math.abs(estimate(page).skidpadAcc / estimate(preset).skidpadAcc - 1)).toBeLessThan(0.03);
    expect(Math.abs(estimate(page).brakingM / estimate(preset).brakingM - 1)).toBeLessThan(0.03);
  });

  it('the designer holds the oldest cars’ own tyres, printed in inches or narrow, not the nearest modern size', () => {
    // Chevrolet's 1961 shop manual, Volkswagen's 1963 owner's manual, THauto 06/2017, Autocar 1975.
    const printed = { 'chevrolet-corvair': [6.5, 13], 'vw-beetle': [5.6, 15], 'tatra-11': [4, 18] } as const;
    for (const [id, [inches, rim]] of Object.entries(printed)) {
      const d = PAGE_CARS.find((c) => c.link.car === id)!.design;
      expect([d.tyreWidthMmF, d.rimInF, d.tyreWidthMmR, d.rimInR], id).toEqual([inches * 25.4, rim, inches * 25.4, rim]);
      expect([d.tyreAspectF, d.tyreAspectR], id).toEqual([CROSS_PLY_ASPECT, CROSS_PLY_ASPECT]);
    }
    const duck = PAGE_CARS.find((c) => c.link.car === 'citroen-2cv')!.design;
    expect([duck.tyreWidthMmF, duck.tyreWidthMmR, duck.rimInR]).toEqual([125, 125, 15]);
  });

  it('so no car of the 1950s out-brakes a modern hot hatch', () => {
    const civic = estimate(CHASSIS_CATALOGUE.find((e) => e.id === 'civic-type-r-fk8')!.design);
    for (const id of ['vw-beetle', 'citroen-2cv', 'tatra-11', 'chevrolet-corvair']) {
      const old = estimate(PAGE_CARS.find((c) => c.link.car === id)!.design);
      expect(old.brakingM, id).toBeGreaterThan(1.1 * civic.brakingM);
      expect(old.skidpadAcc, id).toBeLessThan(0.9 * civic.skidpadAcc);
    }
  });
});

describe('the brakes', () => {
  it('no car locks its rear wheels first below 0.8 g (UN R13-H, Annex 5)', () => {
    for (const d of [DEFAULT_CHASSIS, ...CHASSIS_PRESETS.map((p) => p.design()), ...PAGE_CARS.map((c) => c.design)]) {
      const p = estimate(d);
      if (p.firstLock === 1) expect(p.lockAcc / G, `${d.car ?? '-'} ${d.massKg} kg`).toBeGreaterThan(0.8);
      expect(diagnoseChassis(d, p).map((x) => x.id)).not.toContain('rear-lock');
    }
    const early = editChassis(DEFAULT_CHASSIS, { brakeFront: 0.5 });
    expect(diagnoseChassis(early, estimate(early)).map((x) => x.id)).toContain('rear-lock');
  });

  it('a car has one share in the designer and at the gearbox pages’ pedal', () => {
    for (const { id, design } of CHASSIS_CATALOGUE) {
      const car = CARS[id];
      const share = brakeFrontShare(car.body.frontShare, cgHeightM(car), car.body.wheelbaseM);
      expect(design.brakeFront, id).toBeCloseTo(share, 3);
      if (!DRIVE_CARS[id]) continue;
      const torque = brakeTorques({ car, radius: [1, 1, 1, 1] } as never);
      const [f, r] = [torque[0]!, torque[2]!];
      expect(f / (f + r), id).toBeCloseTo(share, 9);
    }
  });

  it('the pedal to the floor finds the limit of every tyre', () => {
    const d = CHASSIS_CATALOGUE.find((e) => e.id === 'porsche-718-cayman-gt4')!.design;
    let last = 0;
    for (const tyre of KINDS) {
      const chassis = estimate({ ...d, tyre }).chassis;
      const r = new BrakeTurnRun(chassis, { decelG: BRAKE_FLOORED }).finish();
      expect(r.absActive, tyre).toBe(true);
      expect(r.decel, tyre).toBeGreaterThan(last);
      last = r.decel;
    }
    // Slicks brake harder than the 1.2 g the button used to ask.
    expect(last / G).toBeGreaterThan(1.25);
  }, 60_000);
});

describe('the camber of ordinary cars', () => {
  it('modern road cars get no «shoulder» warning; a soft car on upright wheels does', () => {
    for (const c of PAGE_CARS) {
      if (c.design.tyre !== 'street') continue;
      expect(diagnoseChassis(c.design, estimate(c.design)).map((x) => x.id), c.link.car).not.toContain('shoulder');
    }
    const soft = editChassis(DEFAULT_CHASSIS, { springNmmF: NewtonsPerMm(12), springNmmR: NewtonsPerMm(12), barMmF: Millimetres(0), barMmR: Millimetres(0), camberDegF: Degrees(0), camberDegR: Degrees(0) });
    expect(diagnoseChassis(soft, estimate(soft)).map((x) => x.id)).toContain('shoulder');
  });

  it('nor does their typical camber make the steering tug on bumps', () => {
    for (const { id, design } of CHASSIS_CATALOGUE) expect(diagnoseChassis(design, estimate(design)).map((x) => x.id), id).not.toContain('bump-steer');
  });
});

describe('another size or pressure next to the factory tyre', () => {
  const bar = BarGauge(2.3);
  const factory = size(225, 45, 17);
  const wider = (share: number): TyreDims => ({ ...factory, widthMm: Millimetres(factory.widthMm * share) });
  const IDS = Object.keys(TYRES) as TyreId[];
  const LOADS = [500, 1500, 3500, 6000, 9000, 14_000];

  it('is exactly nothing for the factory size and pressure: the same tyre comes back', () => {
    for (const own of [factory, size(245, 35, 20), size(185, 80, 14)]) {
      for (const p of [bar, BarGauge(1.9), BarGauge(2.37)]) {
        const factors = sizeFactors(own, { ...own }, p, p);
        expect(Object.values(factors)).toEqual([1, 1, 1, 1, 1]);
        const tyre = tyreAt('street', Newtons(3500));
        expect(fitTyre(tyre, factors)).toBe(tyre);
      }
    }
  });

  it('leaves the area of the patch alone at one pressure, so a wider patch is a shorter one', () => {
    for (const share of [0.7, 0.9, 1.13, 1.27, 1.5]) {
      const f = sizeFactors(wider(share), factory, bar, bar);
      expect(Math.abs(f.patchLength * f.patchWidth - 1)).toBeLessThan(1e-9);
      expect(f.patchLength).toBeCloseTo(1 / share, 12);
    }
    // More air carries the same load on less road.
    const pumped = sizeFactors(factory, factory, BarGauge(2.3 * 1.25), bar);
    expect(pumped.patchLength * pumped.patchWidth).toBeCloseTo(1 / 1.25, 12);
  });

  it('gives a tyre 13 % wider 0.5–4 % more dry friction, of every type', () => {
    for (const id of IDS) {
      const tyre = tyreAt(id, Newtons(3500));
      const wide = fitTyre(tyre, sizeFactors(wider(1.13), factory, bar, bar));
      for (const peak of [lateralPeakN, longitudinalPeakN]) {
        const gain = peak(wide.set, Newtons(3500)) / peak(tyre.set, Newtons(3500)) - 1;
        expect(gain, id).toBeGreaterThan(0.005);
        expect(gain, id).toBeLessThan(0.04);
      }
      expect(wide.mu, id).toBeCloseTo(lateralPeakN(wide.set, Newtons(3500)) / 3500, 12);
    }
  });

  it('holds any load with the friction the factory width has at the load per millimetre', () => {
    for (const share of [0.8, 1.13, 1.3]) {
      const tyre = tyreAt('street', Newtons(3500));
      const other = fitTyre(tyre, sizeFactors(wider(share), factory, bar, bar));
      for (const peak of [lateralPeakN, longitudinalPeakN]) for (const fz of LOADS) expect(peak(other.set, Newtons(fz)) / fz, `${share} at ${fz} N`).toBeCloseTo(peak(tyre.set, Newtons(fz / share)) / (fz / share), 9);
    }
  });

  it('corners stiffer by the width and by the root of the pressure, and holds no more for the pressure', () => {
    const tyre = tyreAt('street', Newtons(3500));
    const f = newMfForces();
    const stiffness = (t: typeof tyre, fz: number): number => {
      mfForces(t.set, 'left', SlipRatio(0), Radians(0), Radians(0), Newtons(fz), 1, f);
      return f.ky;
    };
    const wide = fitTyre(tyre, sizeFactors(wider(1.2), factory, bar, bar));
    const pumped = fitTyre(tyre, sizeFactors(factory, factory, BarGauge(2.3 * 1.2), bar));
    for (const fz of LOADS) {
      expect(stiffness(wide, fz) / stiffness(tyre, fz)).toBeCloseTo(1.2, 9);
      // Flat-Trac of a road tyre: 10 % more stiffness for 20 % more pressure, on a large load.
      expect(Math.abs(stiffness(pumped, fz) / stiffness(tyre, fz) - 1.1)).toBeLessThan(0.01);
      expect(lateralPeakN(pumped.set, Newtons(fz))).toBe(lateralPeakN(tyre.set, Newtons(fz)));
    }
  });

  it('keeps the straight rolling wheel and the shape of combined slip', () => {
    const tyre = tyreAt('semi', Newtons(3500));
    const other = fitTyre(tyre, sizeFactors(wider(1.3), factory, BarGauge(2), bar));
    expect(other.set.PKY1 * other.set.PHY1).toBeCloseTo(tyre.set.PKY1 * tyre.set.PHY1, 9);
    expect(other.set.RBX1 * saturationAlpha(other.set)).toBeCloseTo(tyre.set.RBX1 * saturationAlpha(tyre.set), 9);
    expect(other.set.RBY1 * saturationKappa(other.set)).toBeCloseTo(tyre.set.RBY1 * saturationKappa(tyre.set), 9);
  });

  it('is springy as Rhyne has it, which puts the two measured tyres within 8 % of their files', () => {
    // The factor is the sizes' ratio at one pressure: the pressure is verticalStiffness's.
    const [wide, narrow] = [FILE_SIZE['sedan-pac02'], FILE_SIZE['mf-185-80r14']];
    expect(Math.abs(rhyneStiffnessNm(wide, BarGauge(2.3)) / 280835 - 1)).toBeLessThan(0.08);
    expect(Math.abs(rhyneStiffnessNm(narrow, BarGauge(1.9)) / 175000 - 1)).toBeLessThan(0.08);
    const f = sizeFactors(wide, narrow, BarGauge(2.3), BarGauge(1.9));
    expect(f.verticalStiffness).toBeCloseTo(rhyneStiffnessNm(wide, BarGauge(1.9)) / rhyneStiffnessNm(narrow, BarGauge(1.9)), 12);
    expect(f.verticalStiffness).toBeGreaterThan(1.1);
  });

  it('by either wording of Rhyne’s formula: the ratio of two sizes is the same', () => {
    // The research of the section quotes it as 0.0274·p·√(W·D) + 3.38, the site had 0.028 and 3.45, both from memory.
    const quoted = (s: TyreDims, p: number): number => 0.0274 * p * Math.sqrt((1.03 - 0.004 * s.aspect) * s.widthMm * (s.rimIn * 25.4 + (2 * s.widthMm * s.aspect) / 100)) + 3.38;
    for (const own of [factory, size(135, 80, 13), size(295, 30, 20)]) for (const other of [size(245, 40, 18), size(185, 80, 14)]) {
      expect(sizeFactors(other, own, bar, bar).verticalStiffness / (quoted(other, bar) / quoted(own, bar))).toBeCloseTo(1, 3);
    }
  });
});

describe('the lap on tyres of another size', () => {
  const car = CARS['porsche-718-cayman-gt4'];
  const front = parseTyreSize(car.tyre.size);
  const rear = parseTyreSize(car.tyre.sizeRear!);
  const wide = (s: TyreDims, by: number): TyreDims => ({ ...s, widthMm: Millimetres(s.widthMm + by) });

  it('is the lap as it was on the car’s own sizes, front and rear apart', () => {
    for (const tyre of [TYRES.street, TYRES.semi, TYRES.slick]) {
      const own = gripChassisFor(car, tyre);
      expect(gripChassisFor(car, tyre, car, [front, rear])).toEqual(own);
      expect(gripChassisFor(car, tyre, car, [null, null])).toEqual(own);
    }
    const chassis = buildChassis(catalogueChassis(CHASSIS_CATALOGUE.find((e) => e.id === car.id)!.design));
    expect(gripChassisOf(chassis, undefined, [chassis.spec.front.tyreSize!, chassis.spec.rear.tyreSize!])).toEqual(gripChassisOf(chassis));
  });

  it('changes one axle at a time, and the car holds more once the axle at its limit is wider', () => {
    const own = gripChassisFor(car);
    const wideFront = gripChassisFor(car, undefined, undefined, [wide(front, 20), null]);
    expect(wideFront.tyres[1]).toEqual(own.tyres[1]);
    expect(wideFront.tyres[0].mu).toBeGreaterThan(own.tyres[0].mu);
    const skidpad = (sizes: [TyreDims | null, TyreDims | null]): number => steadyLimits(gripChassisFor(car, undefined, undefined, sizes)).skidpad;
    const both = skidpad([wide(front, 20), wide(rear, 20)]);
    expect(both).toBeGreaterThan(skidpad([null, null]));
    expect(both).toBeLessThan(1.04 * skidpad([null, null]));
    expect(skidpad([wide(front, -20), wide(rear, -20)])).toBeLessThan(skidpad([null, null]));
  });

  it('agrees with the car designer’s build where the wheel keeps its height', () => {
    // The build moves the load a size is made for by width times diameter (tyre-rating.ts), the lap by width alone.
    const aspect = (front.aspect * front.widthMm) / 275;
    const size275 = { ...front, widthMm: Millimetres(275), aspect };
    const build = { ...car, tyre: { ...car.tyre, size: '275/31 R20' } } as CarBody;
    const [a] = gripChassisFor(build, TYRES.street, car).tyres;
    const [b] = gripChassisFor(car, TYRES.street, car, [size275, null]).tyres;
    for (const fz of [2000, 3500, 6000]) expect(lateralPeakN(a.set, Newtons(fz)) / lateralPeakN(b.set, Newtons(fz))).toBeCloseTo(1, 3);
  });
});
