// What the marks of a tyre stand for, in the numbers of the rules that define them: the EU label's classes, the American
// grades (UTQG) and the example the article «What is written on a tyre» reads (src/ui/tyres/marks-article.ts). The
// article says it in words; every number here was read in the source beside it (2026-12-23).

import type { RollingClass } from '../tyres/types.ts';

/** Limits of a class: from and to, both within it; null where the class is open. */
export type ClassLimits = readonly [from: number | null, to: number | null];

export interface LabelClass {
  readonly id: RollingClass;
  /** Rolling resistance over the load, N/kN. */
  readonly rolling: ClassLimits;
  /** The wet grip index G; no unit. */
  readonly wetGrip: ClassLimits;
}

/** Regulation (EU) 2020/740, Annex I, parts A and B, tyres of class C1 (passenger cars). */
export const EU_LABEL: readonly LabelClass[] = [
  { id: 'A', rolling: [null, 6.5], wetGrip: [1.55, null] },
  { id: 'B', rolling: [6.6, 7.7], wetGrip: [1.4, 1.54] },
  { id: 'C', rolling: [7.8, 9], wetGrip: [1.25, 1.39] },
  { id: 'D', rolling: [9.1, 10.5], wetGrip: [1.1, 1.24] },
  { id: 'E', rolling: [10.6, null], wetGrip: [null, 1.09] },
];

/** 49 CFR 575.104: the friction of a locked wheel that each traction grade must be over on both wet surfaces; C is the rest. */
export const UTQG_TRACTION = { AA: { asphalt: 0.54, concrete: 0.38 }, A: { asphalt: 0.47, concrete: 0.35 }, B: { asphalt: 0.38, concrete: 0.26 } } as const;

/** Where the article read what it says. The indices' tables (src/vehicle/tyre-sidewall.ts) are the one secondary source: ETRTO's manual is not open. */
export const MARK_SOURCES = {
  indices: { title: 'Wikipedia, Tire code', url: 'https://en.wikipedia.org/wiki/Tire_code' },
  label: { title: 'Regulation (EU) 2020/740, Annex I', url: 'https://www.legislation.gov.uk/eur/2020/740/annex/I/adopted' },
  utqg: { title: '49 CFR 575.104', url: 'https://www.law.cornell.edu/cfr/text/49/575.104' },
  dot: { title: '49 CFR 574.5', url: 'https://www.law.cornell.edu/cfr/text/49/574.5' },
  winter: { title: 'TCS, Winterreifen-Ratgeber 2026', url: 'https://www.tcs.ch/mam/Digital-Media/PDF/Booklets/tcs-winterreifen-ratgeber-2026.pdf' },
  germany: { title: 'ADAC, Winterreifen aufbrauchen im Sommer', url: 'https://www.adac.de/rund-ums-fahrzeug/reifen/sicherheit/winterreifen-sommer/' },
  porsche: { title: 'Porsche, Tyres', url: 'https://porsche.com/uk/accessoriesandservice/porscheservice/parts/tyres' },
  gt4: { title: 'Porsche Newsroom, 718 Spyder, 718 Cayman GT4', url: 'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/fahrwerk-und-regelsysteme.html' },
} as const;

/** An all-season tyre nobody makes, chosen because every mark of the article can stand on such a one together. */
export const MARKED_TYRE = {
  code: '235/55 R19 105V XL',
  treadwear: 400,
  traction: 'A',
  temperature: 'A',
  /** The last four digits of the DOT code. */
  week: 23,
  year: 2025,
} as const;
