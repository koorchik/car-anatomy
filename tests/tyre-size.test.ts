// What a tyre's size, kind and age do to a car, and how its brakes are shared (stage P2 of the audit of 2026-12-23):
// src/vehicle/tyre-rating.ts, tyre-data.ts, brake-share.ts, the page cars' tyres.

import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { brakeTorques } from '../src/drivetrain/car-load.ts';
import { BrakeTurnRun, BRAKE_FLOORED } from '../src/suspension/brake-turn.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { catalogueChassis, CHASSIS_CATALOGUE } from '../src/suspension-designer/catalogue.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { CLASSIC_UNTIL } from '../src/suspension-designer/page-cars.ts';
import { CHASSIS_PRESETS, chassisPreset } from '../src/suspension-designer/presets.ts';
import { brakeFrontShare } from '../src/vehicle/brake-share.ts';
import { cgHeightM } from '../src/vehicle/car.ts';
import { carTyre, onChassis } from '../src/vehicle/car-tyre.ts';
import { brakingSet, lateralPeakN, longitudinalPeakN, mfForces, newMfForces, newTyreForces, newTyreState, stepTyre, tyreAt } from '../src/vehicle/tyre.ts';
import { TYRE_MU, TYRE_SETS, tyreVertical, type TyreChoice } from '../src/vehicle/tyre-data.ts';
import { FILE_SIZE, loadRatio, nominalLoadN, rhyneStiffnessNm, sizedVertical, type TyreDims } from '../src/vehicle/tyre-rating.ts';
import { CROSS_PLY_ASPECT } from '../src/vehicle/tyre-size.ts';

const G = 9.80665;
const KINDS: readonly TyreChoice[] = ['classic', 'street', 'semi', 'slick'];
const size = (widthMm: number, aspect: number, rimIn: number): TyreDims => ({ widthMm, aspect, rimIn });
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
    for (const [s, bar, kt] of measured) expect(Math.abs(rhyneStiffnessNm(s, bar) / kt - 1), JSON.stringify(s)).toBeLessThan(0.08);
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
    expect(at({ tyreWidthMmR: 285 })).toBeGreaterThan(at({}));
    expect(at({ tyreWidthMmF: 285 })).toBeLessThan(at({}));
  });

  it('a heavier car on the same tyres holds less', () => {
    const at = (massKg: number) => estimate(editChassis(DEFAULT_CHASSIS, { massKg }));
    for (const [light, heavy] of [[900, 1400], [1400, 2000], [2000, 3000]] as const) {
      expect(at(heavy).skidpadAcc).toBeLessThan(at(light).skidpadAcc);
      expect(at(heavy).brakingM).toBeGreaterThan(at(light).brakingM);
    }
  });

  it('small tyres under a heavy car hold little but never let go: every figure stays a number', () => {
    for (const tyre of KINDS) {
      let last = Infinity;
      for (const massKg of [800, 1400, 2200, 3500]) {
        const p = estimate(editChassis(DEFAULT_CHASSIS, { tyre, massKg, tyreWidthMmF: 135, tyreWidthMmR: 135 }));
        expect(p.skidpadAcc, `${tyre} ${massKg} kg`).toBeLessThan(last);
        expect(p.skidpadAcc, `${tyre} ${massKg} kg`).toBeGreaterThan(0.6 * TYRE_MU[tyre] * G);
        expect(Number.isFinite(p.understeerPerG), `${tyre} ${massKg} kg`).toBe(true);
        last = p.skidpadAcc;
      }
    }
  });

  it('keeps the drivetrain’s traction to the newton in the live drive', () => {
    for (const id of KINDS) {
      const drive = tyreAt(id, 3700);
      const [front, rear] = onChassis(drive, [size(195, 65, 15), size(305, 30, 20)]);
      // Up to twice the weight on the wheel; further on each tyre reaches the end of its own range (tyre.ts, loadChange).
      for (const fz of [1500, 3700, 6000, 7400]) {
        const peak = longitudinalPeakN(drive.set, fz);
        expect(longitudinalPeakN(front.set, fz), id).toBeCloseTo(peak, 6);
        expect(longitudinalPeakN(rear.set, fz), id).toBeCloseTo(peak, 6);
      }
    }
  });

  it('brakes the live drive on the car’s own tyre, and drives it on the drivetrain’s, without a step between them', () => {
    const dims = size(225, 45, 16);
    for (const id of KINDS) {
      const [t] = onChassis(tyreAt(id, 3700), [dims, dims]);
      const own = carTyre(id, nominalLoadN(id, dims));
      for (const fz of [1500, 3700, 6000]) expect(longitudinalPeakN(brakingSet(t), fz), id).toBeCloseTo(longitudinalPeakN(own.set, fz), 6);
      // A wheel held for long at a speed a little under or over the road's, forwards and backwards.
      const held = (v: number, slip: number): number => {
        const s = newTyreState();
        const f = newTyreForces();
        for (let i = 0; i < 2000; i++) stepTyre(t, 'left', s, (v * (1 + slip)) / 0.3, 0.3, v, 0, 3700, 0, 1, 1e-3, f);
        return f.fx;
      };
      // The peak is somewhere within the first quarter of slip.
      const top = (v: number, sign: 1 | -1): number => Math.max(...Array.from({ length: 50 }, (_, i) => Math.abs(held(v, (sign * (i + 1)) / 200))));
      for (const v of [20, -20]) {
        expect(top(v, 1) / longitudinalPeakN(t.set, 3700), `${id} drives at ${v}`).toBeCloseTo(1, 1);
        expect(top(v, -1) / longitudinalPeakN(own.set, 3700), `${id} brakes at ${v}`).toBeCloseTo(1, 1);
      }
      expect(top(20, -1), id).toBeGreaterThan(1.03 * top(20, 1));
      // The least slip either way gives the least force: the two sets meet at none.
      expect(Math.abs(held(20, 1e-5) - held(20, -1e-5)), id).toBeLessThan(0.001 * longitudinalPeakN(t.set, 3700));
    }
  });
});

describe('the kind of a tyre', () => {
  it('no tyre gives less force under more load, however small it is for the car', () => {
    // At 0.65 of the grip it has at its own load a pressed road tyre still holds the car: μ falls with load, not to nothing.
    for (const id of KINDS) {
      const t = tyreAt(id, 3500);
      for (const peak of [lateralPeakN, longitudinalPeakN]) {
        expect(peak(t.set, 28_000) / 28_000 / (peak(t.set, 3500) / 3500), id).toBeGreaterThan(0.65);
        for (let fz = 500; fz < 28_000; fz += 250) expect(peak(t.set, fz + 250), `${id} at ${fz} N`).toBeGreaterThan(peak(t.set, fz));
      }
    }
  });

  it('holds more from classic to street, semi-slick and slick on every car', () => {
    const cars = [DEFAULT_CHASSIS, ...CHASSIS_PRESETS.map((p) => p.design()), ...PAGE_CARS.map((c) => c.design)];
    for (const d of cars) {
      const [classic, street, semi, slick] = KINDS.map((tyre) => estimate({ ...d, tyre }));
      const name = `${d.car ?? '-'} ${d.massKg} kg`;
      expect(street!.skidpadAcc, name).toBeGreaterThan(classic!.skidpadAcc);
      expect(semi!.skidpadAcc, name).toBeGreaterThan(street!.skidpadAcc);
      expect(slick!.skidpadAcc / semi!.skidpadAcc, name).toBeGreaterThan(1.1);
      expect(street!.brakingM, name).toBeLessThan(classic!.brakingM);
      expect(semi!.brakingM, name).toBeLessThan(street!.brakingM);
      expect(slick!.brakingM, name).toBeLessThan(semi!.brakingM);
    }
  }, 120_000);

  it('a straight rolling wheel pulls by the tens of newtons its file has, no harder for a stiffer compound', () => {
    const f = newMfForces();
    const rest = (id: TyreChoice): number => {
      mfForces(tyreAt(id, 4000).set, 'left', 0, 0, 0, 4000, 1, f);
      return Math.abs(f.fy);
    };
    for (const id of ['semi', 'slick'] as const) expect(rest(id), id).toBeLessThan(2 * rest('street'));
  });

  it('street tyres stop a car as fast as they do in tests next to its cornering', () => {
    // Braking over cornering of five cars tested by one magazine each: 1.02–1.15 (docs/suspension-model.md).
    for (const id of ['civic-type-r-fk8', 'porsche-718-cayman-gt4', 'subaru-wrx-sti-va']) {
      const p = estimate(CHASSIS_CATALOGUE.find((e) => e.id === id)!.design);
      expect(p.brakingAcc / p.skidpadAcc, id).toBeGreaterThan(1);
      expect(p.brakingAcc / p.skidpadAcc, id).toBeLessThan(1.2);
    }
  });
});

describe('a car’s tyres are of its time', () => {
  it('a page car first made before the modern summer tyre rides on the classic one, a later car does not', () => {
    for (const c of PAGE_CARS) {
      if (c.design.tyre === 'slick') continue;
      const first = Number(/\d{4}/.exec(c.link.years)![0]);
      const record = CARS[c.link.car];
      expect(c.design.tyre, `${c.link.car} ${c.link.years}`).toBe(record ? record.tyre.id : first < CLASSIC_UNTIL ? 'classic' : 'street');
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
      const car = CARS[id]!;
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
    const soft = editChassis(DEFAULT_CHASSIS, { springNmmF: 12, springNmmR: 12, barMmF: 0, barMmR: 0, camberDegF: 0, camberDegR: 0 });
    expect(diagnoseChassis(soft, estimate(soft)).map((x) => x.id)).toContain('shoulder');
  });

  it('nor does their typical camber make the steering tug on bumps', () => {
    for (const { id, design } of CHASSIS_CATALOGUE) expect(diagnoseChassis(design, estimate(design)).map((x) => x.id), id).not.toContain('bump-steer');
  });
});
