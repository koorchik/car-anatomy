import { describe, expect, it } from 'vitest';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { CATALOGUE, engineById } from '../src/data/engines.ts';
import { DCT_CARS } from '../src/data/gearboxes/dct.ts';
import { shortfalls } from '../src/designer/anchor.ts';
import { catalogueDesign, catalogueSpec, type EngineFacts } from '../src/designer/catalogue.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { camAt } from '../src/designer/valvetrain.ts';
import { DEFAULT_DESIGN, displacementL, exhaustGroups, isRotary, type Design } from '../src/designer/design.ts';
import { ALL_LAYERS, atRpm, BalanceForces, massesOf } from '../src/engine/balance-forces.ts';
import { balance, buildEngine, vibrationTable } from '../src/engine/kinematics.ts';
import { balanceLeft, shakeTable } from '../src/engine/vibration.ts';
import type { EngineSpec } from '../src/engine/spec.ts';
import { numberLocale } from '../src/i18n/locale.ts';
import { t } from '../src/i18n/t.ts';
import { KW_PER_HP } from '../src/shared/units.ts';
import { articleHtml, figures } from '../src/ui/article.ts';

// What the published sources and plain geometry say about the catalogue's engines, whatever the model makes of them.

interface Row { id: string; facts: EngineFacts; design: Design; spec: EngineSpec }

const ROWS: Row[] = CATALOGUE.flatMap((entry) => {
  const page = ENGINE_VARIANTS[entry.id]!;
  return [
    { id: entry.id, facts: page.base, design: catalogueDesign(entry, undefined, page.base), spec: catalogueSpec(entry) },
    ...page.variants.map((v) => ({ id: `${entry.id}/${v.id}`, facts: v as EngineFacts, design: catalogueDesign(entry, v), spec: catalogueSpec(entry, v) })),
  ];
});
const num = (v: number): string => v.toLocaleString(numberLocale);
const row = (id: string): Row => ROWS.find((r) => r.id === id)!;

describe('exhaust collectors by bank', () => {
  const banksOf = (spec: EngineSpec): number[][] => {
    const e = buildEngine(spec);
    return [0, 1].map((bank) => e.cylinders.filter((c) => c.bank === bank).map((c) => c.n).sort((a, b) => a - b));
  };

  it('join the cylinders of one bank, however the maker numbers them', () => {
    const banked = ROWS.filter((r) => ['vee', 'flatvee', 'boxer', 'w'].includes(r.design.layout) && r.design.collector === 'bybank' && !r.design.collectorOf);
    expect(banked.length).toBeGreaterThan(20);
    for (const r of banked) expect(exhaustGroups(r.design), r.id).toEqual(banksOf(r.spec));
  });

  it('do so for a V8 numbered along its banks', () => {
    const d = resolveDesign({ ...DEFAULT_DESIGN, layout: 'vee', cylinders: 8, veeAngle: 90, collector: 'bybank', numbering: 'sequential' });
    expect(exhaustGroups(d)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8]]);
  });
});

describe('published power', () => {
  // Makers' own figures in kilowatts: one metric horsepower is 0.7355 kW, and the dyno's help says so too.
  const KW: Record<string, number> = {
    'v10': 412, // Toyota, LFA
    'v8-flat/ferrari-488-gtb-f154': 492, // ferrari.com
    'v12/ferrari-812-superfast-f140': 588, // ferrari.com
    'v12/aventador-lp700-4-l539': 515,
    'v10/huracan-lp610-4': 449,
    'v10/gallardo-50-even-fire': 368,
    'v10/audi-r8-52-fsi': 386,
    'v10/bmw-m5-e60-s85': 373,
    'v8-cross/bmw-m5-f90-s63': 441,
    'v8-cross/amg-c63s-m177': 375,
    'v12': 461, // BMW S70/2
    'v2/hd-pan-america-revolution-max': 112,
    'i4/prius-2zr-fxe': 73,
    'b6': 368,
    'w16': 736,
  };
  // SAE horsepower, 0.7457 kW, as the US market states it.
  const SAE: Record<string, number> = {
    'v8-cross': 430, 'v8-cross/camaro-ss-lt1': 455, 'v8-cross/mustang-gt-coyote-50': 460, 'v8-cross/challenger-srt-392': 485,
    'v8-flat/mustang-gt350-voodoo-52': 526, 'v8-flat/corvette-z06-c8-lt6': 670, 'v10/dodge-viper-84': 640,
    'v6-60/nissan-gtr-vr38dett': 565, 'v6-60': 287, 'v6-60/nissan-370z-vq37vhr': 332, 'v6-60/camry-2gr-fe': 268,
    'b4': 305, 'i6d': 215, 'v6-90/jeep-cj5-dauntless-225': 160, 'v6-90/buick-special-198': 135,
  };

  it('is metric horsepower for every maker', () => {
    for (const [id, kw] of Object.entries(KW)) expect(Math.abs(row(id).facts.powerHp * KW_PER_HP - kw), id).toBeLessThan(0.9);
    for (const [id, hp] of Object.entries(SAE)) expect(Math.abs(row(id).facts.powerHp - hp * 1.01387), id).toBeLessThan(0.6);
  });

  it('agrees with the names that carry it', () => {
    expect(row('v10/huracan-lp610-4').facts.powerHp).toBe(610);
    expect(row('v12/aventador-lp700-4-l539').facts.powerHp).toBe(700);
    expect(row('v8-flat/mclaren-720s-m840t').facts.powerHp).toBe(720);
  });
});

describe('rev limits', () => {
  // Limits a source states, though they happen to stand a tenth above the power peak.
  const SOURCED = new Set(['v8-flat/mustang-gt350-voodoo-52', 'i4/corolla-18-2zr-fe', 'f12/ferrari-512bb']);

  it('says a limit is an estimate where it was only drawn a tenth above the power peak', () => {
    for (const r of ROWS) {
      if (r.facts.powerRpm === null || SOURCED.has(r.id)) continue;
      if (Math.abs(r.design.rpmLimit - 1.1 * r.facts.powerRpm) <= 50) expect(r.facts.unverified, r.id).toContain('redline');
    }
  });

  it('keeps to the makers’ figures', () => {
    expect(row('v6-60/nissan-gtr-vr38dett').design.rpmLimit).toBe(7100);
    expect(row('v12/ferrari-812-superfast-f140').design.rpmLimit).toBe(8900);
    expect(row('i4/corolla-18-2zr-fe').design.rpmLimit).toBe(6600);
  });

  it('never stands under the speed of the published power', () => {
    for (const r of ROWS) if (r.facts.powerRpm !== null) expect(r.design.rpmLimit, r.id).toBeGreaterThanOrEqual(r.facts.powerRpm);
  });

  it('is marked in the article’s own row', () => {
    const rowText = (id: string) => figures(buildEngine(row(id).spec)).find(([k]) => k === t('Межа обертів'))![1];
    expect(rowText('v12/aventador-lp700-4-l539')).toBe(t('{rpm} об/хв, оцінка', { rpm: num(8500) }));
    expect(rowText('v6-60/nissan-gtr-vr38dett')).toBe(t('{rpm} об/хв', { rpm: num(7100) }));
  });
});

describe('balance shafts', () => {
  const built = (id: string) => buildEngine(row(id).spec);

  it('stand in the engines whose makers fit them, and only there', () => {
    expect(ROWS.filter((r) => r.design.balanceShafts > 0).map((r) => r.id).sort()).toEqual(['i2', 'i2/tata-nano', 'i3', 'i3/bmw-i8-15', 'i4d/bmw-320d-n47', 'v2/hd-pan-america-revolution-max', 'v6-90/audi-30-tdi-ea897']);
  });

  it('take the first order out of the article’s chart', () => {
    // A twin whose pistons move together shakes with one whole piston's first order; a triple rocks by 0.87 of it.
    expect(balance(built('i2')).force1).toBeCloseTo(1, 6);
    expect(balanceLeft(built('i2')).force1).toBeCloseTo(0, 6);
    expect(balance(built('i3')).couple1).toBeCloseTo(0.866, 3);
    expect(balanceLeft(built('i3')).couple1).toBeCloseTo(0, 6);
    expect(balanceLeft(built('i2/fiat-500-f')).force1).toBeCloseTo(1, 6);
    // BMW's pair at twice the crank speed: a four shakes with the second order alone, and they take all of it.
    expect(balance(built('i4d/bmw-320d-n47')).force2).toBeGreaterThan(1);
    expect(balanceLeft(built('i4d/bmw-320d-n47')).force2).toBeCloseTo(0, 6);
  });

  it('move the 3D model by the forces they leave, not by a share of them', () => {
    const shaken = (shafts: 0 | 1 | 2, cylinders: number) => {
      const spec = row(cylinders === 4 ? 'i4' : 'i1').spec;
      const e = buildEngine({ ...spec, tuning: { ...spec.tuning, balanceShafts: shafts } });
      const bf = new BalanceForces(e, massesOf(e.spec));
      const table = shakeTable(e);
      let peak = 0;
      for (let i = 0; i < table.fx.length; i++) peak = Math.max(peak, Math.hypot(table.fx[i]!, table.fy[i]!));
      // The table is in units of one piston's first order, so it must agree with the arrows of the balance card.
      expect(peak * bf.primary).toBeCloseTo(bf.peaks(ALL_LAYERS).force, 5);
      return atRpm(peak * bf.primary, spec.redlineRpm);
    };
    // One first-order shaft does nothing for a four: its forces are second-order.
    expect(shaken(1, 4) / shaken(0, 4)).toBeCloseTo(1, 3);
    expect(shaken(2, 4) / shaken(0, 4)).toBeLessThan(0.05);
    expect(shaken(1, 1) / shaken(0, 1)).toBeLessThan(0.5);
    const plain = buildEngine(row('i4').spec);
    expect(shakeTable(plain)).toEqual(vibrationTable(plain));
  });

  it('are named where the model leaves one out', () => {
    for (const id of ['v2', 'b2/bmw-r1250']) expect(articleHtml(built(id)), id).toContain(t('Справжній двигун має ще балансирний вал, якого тут не враховано, тож трусить він менше.'));
    expect(articleHtml(built('i2'))).toContain(t('Балансирний вал тут теж враховано.'));
  });
});

describe('Harley-Davidson Revolution Max', () => {
  it('has its two pins 30° apart, so that 60° of vee balance as 90° do', () => {
    const e = buildEngine(row('v2/hd-pan-america-revolution-max').spec);
    const [a, b] = e.cylinders.map((c) => c.pin);
    expect(Math.abs(((a! - b! + 540) % 360) - 180)).toBeCloseTo(30, 6);
    expect(balance(e).force1).toBeCloseTo(0.26, 2);
  });
});

describe('crankshafts by the makers’ firing orders', () => {
  const pins = (id: string) => buildEngine(row(id).spec).cylinders.slice().sort((a, b) => a.n - b.n).map((c) => c.pin);
  const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

  it('pairs throws 1,3 and 2,4 in each half of the Bugatti, a quarter turn apart, and so it rocks', () => {
    // Four in a row firing 1-2-3-4 half a turn apart have throws up, down, up, down: no force is left over, but a couple is.
    // The Bugatti Trust bears it out with the Type 39A, 1-6-2-7-3-8-4-5, «achieved by turning one half of the crankshaft
    // through 180 degrees»: that order comes of these pairs, and of no crank with 1,4 and 2,3 together.
    const p = pins('i8/bugatti-type-35');
    for (const [a, b] of [[1, 3], [2, 4], [5, 7], [6, 8]]) expect(apart(p[a! - 1]!, p[b! - 1]!), `${a}-${b}`).toBeCloseTo(0, 6);
    expect(apart(p[0]!, p[1]!)).toBeCloseTo(180, 6);
    expect(apart(p[0]!, p[4]!)).toBeCloseTo(90, 6);
    const b = balance(buildEngine(row('i8/bugatti-type-35').spec));
    expect(b.force1).toBeCloseTo(0, 6);
    expect(b.couple1).toBeGreaterThan(1);
    expect(balance(buildEngine(row('i8').spec)).couple1).toBeCloseTo(0, 6);
  });

  it('gives the 1HD-FTE the mirror image of the usual straight-six crank', () => {
    const toyota = pins('i6d/toyota-1hd-fte');
    const usual = pins('i6d');
    toyota.forEach((pin, i) => expect(apart(pin, -usual[i]!), `${i + 1}`).toBeCloseTo(0, 6));
    expect(apart(toyota[1]!, usual[1]!)).toBeGreaterThan(100);
  });

  it('keeps the shared throws of the M 275 V12 with the order Mercedes prints', () => {
    const e = buildEngine(row('v12/mercedes-s600-m275').spec);
    expect(e.spec.firingOrder).toEqual([1, 12, 5, 8, 3, 10, 6, 7, 2, 11, 4, 9]);
    expect(e.throws).toHaveLength(6);
    expect(balance(e).couple1).toBeCloseTo(0, 6);
  });
});

describe('rotary engines', () => {
  it('state a chamber the rotor’s own size makes', () => {
    for (const r of ROWS.filter((x) => isRotary(x.design))) {
      const chamber = (displacementL(r.design) * 1000) / r.design.cylinders;
      if (r.facts.chamberCc !== undefined) expect(Math.abs(chamber - r.facts.chamberCc), r.id).toBeLessThan(1);
      const text = figures(buildEngine(r.spec)).find(([k]) => k === t('Секцій'))![1];
      expect(text, r.id).toContain(num(Math.round(r.facts.chamberCc ?? chamber)));
    }
  });

  it('of Mercedes has 600 cm³ a rotor, one plug and a wet sump', () => {
    const c111 = row('r4/mercedes-c111-ii');
    expect((displacementL(c111.design) * 1000) / 4).toBeCloseTo(602, 0);
    expect(c111.spec.systems).toMatchObject({ sparkPlugs: 1, sump: 'wet' });
    expect(row('r4').spec.systems!.sparkPlugs).toBe(2);
  });
});

describe('valve timing', () => {
  it('moves both cams where the maker says so', () => {
    for (const id of ['i3', 'i4/civic-type-r-k20c1', 'v10', 'v10/audi-r8-52-fsi', 'v10/huracan-lp610-4', 'v8-cross/amg-c63s-m177', 'v8-flat/ferrari-488-gtb-f154', 'vr6', 'vr6/passat-r36', 'v2/hd-pan-america-revolution-max', 'b4', 'b4/porsche-718-2-0', 'b4/porsche-718-2-5', 'v8-flat/corvette-z06-c8-lt6']) {
      expect(row(id).design.camPhaser, id).toBe('dual');
    }
    for (const id of ['v6-60/nissan-gtr-vr38dett', 'b6/subaru-ez30-30r']) expect(row(id).design.camPhaser, id).toBe('intake');
  });

  it('opens the low exhaust cam as long and as far as Audi’s training programmes say', () => {
    const low = (id: string) => camAt(row(id).design);
    const span = (id: string) => low(id).events.exhaustClose - low(id).events.exhaustOpen;
    // SSP 920273 for the 2.5 TFSI, SSP 436 for the 155 kW 2.0 TFSI.
    expect([span('i5'), low('i5').exhaustLift]).toEqual([200, 10]);
    expect([span('i4/audi-20-tfsi-155'), low('i4/audi-20-tfsi-155').exhaustLift]).toEqual([180, 6.35]);
  });

  it('is named in the article where the real engine has it and the model does not', () => {
    const says = (id: string) => articleHtml(buildEngine(row(id).spec)).includes(t('Керування клапанами'));
    for (const r of ROWS.filter((x) => x.facts.variableValves)) {
      expect(r.spec.vvt, r.id).toBeUndefined();
      expect(says(r.id), r.id).toBe(true);
    }
    for (const id of ['v8-flat', 'v12']) expect(says(id), id).toBe(true);
    expect(says('i2/tata-nano')).toBe(false);
  });
});

describe('catalysts', () => {
  const span = (years: string): [number, number] | null => {
    const m = /^(\d{4})/.exec(years);
    if (!m) return null;
    return [Number(m[1]), Number(/-(\d{4})/.exec(years)?.[1] ?? m[1])];
  };

  it('came to production cars in 1975, so no engine begun earlier has one', () => {
    for (const r of ROWS) {
      const s = span(r.facts.years);
      if (s && s[0] < 1975) expect(r.design.catalyst, r.id).toBe(false);
    }
  });

  it('are left out of the versions sold without one', () => {
    // The M3 E30's 200 hp and the Quattro's WR code are the versions without a catalyst; with one they gave 195 and 162.
    for (const id of ['i4/bmw-m3-e30-s14', 'i5/audi-quattro-wr', 'r2/rx7-sa22-12a']) expect(row(id).design.catalyst, id).toBe(false);
  });

  it('stand on every European and American road petrol car begun after 1993', () => {
    for (const r of ROWS) {
      const s = span(r.facts.years);
      if (s && s[0] >= 1993 && r.design.fuel !== 'race') expect(r.design.catalyst, r.id).toBe(true);
    }
  });
});

describe('sourced parts', () => {
  it('has the published connecting rods', () => {
    expect(row('i6/bmw-m3-e46-s54').design.rodLength).toBe(139);
    expect(row('b4/beetle-1600').design.rodLength).toBe(137);
    expect(row('vr6/passat-vr6-2-8').design.rodLength).toBe(164);
    const estimate = t('Довжину шатуна оцінено за типовим для цієї компоновки відношенням до ходу.');
    const says = (id: string) => articleHtml(buildEngine(row(id).spec)).includes(estimate);
    expect(says('i6/bmw-m3-e46-s54')).toBe(false);
    expect(says('i6/skyline-gtr-rb26dett')).toBe(true);
    expect(says('r2')).toBe(false);
  });

  it('has GM’s 2.165 in intake valve in the LS3', () => {
    expect(CATALOGUE.find((e) => e.id === 'v8-cross')!.design.intakeValve).toBe(55);
  });

  it('blows the old diesels as hard as their manuals say', () => {
    // Toyota's RM617E gives 50 to 70 kPa for the 1HD-FTE, RM896E 30 to 50 for Europe; Mercedes about 0.7 bar.
    expect(row('i6d/toyota-1hd-fte').design.boostBar).toBeCloseTo(0.5, 6);
    expect(row('i5/mercedes-300d-om617').design.boostBar).toBeCloseTo(0.7, 6);
  });

  it('meters race fuel by shots, not in a stream', () => {
    for (const id of ['f12/ferrari-312t', 'f12/porsche-917-912', 'f12/alfa-115-12']) expect(row(id).spec.systems, id).toMatchObject({ fuelSystem: 'mechanical-timed', ignition: 'distributor' });
    expect(row('f12').spec.systems!.fuelSystem).toBe('mechanical');
  });

  it('forges the pistons of the Viper and the Voodoo', () => {
    for (const id of ['v10/dodge-viper-84', 'v8-flat/mustang-gt350-voodoo-52']) expect(row(id).design.pistonMaterial, id).toBe('forged');
  });

  it('puts the Packard’s valves beside its cylinders', () => {
    const e = buildEngine(row('i8/packard-one-sixty').spec);
    expect(figures(e).find(([k]) => k === t('Клапани'))![1]).toBe(`16, ${t('у блоці збоку від циліндрів')}`);
    expect(e.spec.valvetrain).toBe('ohv');
  });
});

describe('the 718 Cayman GT4', () => {
  it('has 420 N·m with the manual gearbox and 430 with the PDK its car record carries', () => {
    const manual = row('b6/porsche-718-gt4-4-0');
    const car = carById('porsche-718-cayman-gt4')!;
    const pdk = row(car.engine);
    expect([manual.facts.torqueNm, manual.facts.torqueRpm]).toEqual([420, 5000]);
    expect([pdk.facts.torqueNm, pdk.facts.torqueRpm]).toEqual([430, 5500]);
    expect(pdk.design).toEqual({ ...manual.design, name: pdk.design.name, factory: pdk.design.factory });
    expect(DCT_CARS['dct/porsche-718-cayman-gt4']!.engine).toBe(car.engine);
    expect(Math.max(...catalogueTorqueMap(engineById(car.engine)!).wotNm)).toBeCloseTo(430, 0);
  });
});

describe('the M3 E46 final drive', () => {
  it('is the 3.62 its differential is sold with', () => {
    expect(driveCarById('bmw-m3-e46')!.finalDrive.ratio).toBe(3.62);
  });
});

describe('dyno curves', () => {
  it('name the speed at which they miss the article', () => {
    const at = (id: string) => shortfalls(catalogueTorqueMap(engineById(id)!));
    // Bugatti's turbos come in two by two, which the model does not do.
    const chiron = at('w16/chiron').torque!;
    expect(chiron.rpm).toBe(2000);
    expect(chiron.want).toBe(1600);
    expect(chiron.got).toBeLessThan(0.85 * chiron.want);
    expect(at('i4')).toEqual({ torque: null, power: null });
    for (const r of ROWS.filter((x) => x.facts.stagedTurbos)) expect(at(r.id).torque, r.id).not.toBeNull();
  });
});
