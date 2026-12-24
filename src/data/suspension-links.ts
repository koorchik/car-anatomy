// The real cars of the suspension pages as other sections link to them: which page shows which car, its name (the
// maker's, the same in every language; a Cyrillic one goes through t()), the axle the page shows and the catalogue
// engine the car has on this site. An engine article names its car's suspension from here (src/ui/article.ts), without
// loading the suspension data, its designs and its text; the pages' own records (src/data/suspensions/<page>.ts) take
// these lines, so the two cannot differ. One line per car, in the order of the page's list. Nothing here but plain data
// and t(): the shell's registry loads it.

import { t } from '../i18n/t.ts';
import type { BodyCarId, CatalogueEngineId } from './ids.ts';

/** The suspension pages, in the order of the catalogue. The shell's registry takes them from here: a link from another
 *  section may lead to these and no others. */
export const SUSPENSION_PAGE_IDS = ['macpherson', 'double-wishbone', 'multilink', 'trailing-arm', 'semi-trailing', 'swing-axle', 'twist-beam', 'live-axle', 'de-dion', 'pushrod'] as const;
export type SuspensionPageId = (typeof SUSPENSION_PAGE_IDS)[number];

interface CarLine {
  page: SuspensionPageId;
  /** Shared car id: the address is #/suspensions/<page>/<car>. */
  car: string;
  name: string;
  years: string;
  /** The axle the page shows: the one with the page's layout. */
  end: 'F' | 'R';
  /**
   * Both axles of the car are of the page's layout, so the page shows either: `end` opens first, and `axle=` in the
   * address asks for the other (axleOf, src/ui/suspensions/axle.ts). tests/suspension-axle.test.ts holds it to the designs.
   */
  both?: true;
  /** The car's engine on this site (page/variant), or null when the catalogue does not have it. */
  engine: CatalogueEngineId | null;
}

const LINES = [
  { page: 'macpherson', car: 'civic-type-r-fk8', name: 'Honda Civic Type R (FK8)', years: '2017–2021', end: 'F', engine: 'i4/civic-type-r-k20c1' },
  { page: 'macpherson', car: 'porsche-718-cayman-gt4', name: 'Porsche 718 Cayman GT4 (982)', years: '2020–2024', end: 'R', both: true, engine: 'b6/porsche-718-gt4-4-0-pdk' },
  { page: 'double-wishbone', car: 'mazda-mx5-nd', name: 'Mazda MX-5 (ND)', years: '2015–', end: 'F', engine: null },
  { page: 'double-wishbone', car: 'porsche-911-gt3-992', name: 'Porsche 911 GT3 (992)', years: '2021–', end: 'F', engine: null },
  { page: 'double-wishbone', car: 'chevrolet-corvette-z06-c8', name: 'Chevrolet Corvette Z06 (C8)', years: '2023–', end: 'F', both: true, engine: 'v8-flat/corvette-z06-c8-lt6' },
  { page: 'double-wishbone', car: 'subaru-brz-zd8', name: 'Subaru BRZ (ZD8)', years: '2021–', end: 'R', engine: 'b4/gr86-fa24' },
  { page: 'multilink', car: 'mercedes-190-w201', name: 'Mercedes-Benz 190 (W201)', years: '1982–1993', end: 'R', engine: null },
  { page: 'multilink', car: 'toyota-gr-supra-a90', name: 'Toyota GR Supra (A90)', years: '2019–', end: 'R', engine: 'i6/toyota-supra-b58' },
  { page: 'multilink', car: 'vw-golf-7', name: 'Volkswagen Golf 7 2.0 TDI', years: '2012–2020', end: 'R', engine: 'i4d/vw-20-tdi-ea288' },
  { page: 'multilink', car: 'civic-type-r-fk8', name: 'Honda Civic Type R (FK8)', years: '2017–2021', end: 'R', engine: 'i4/civic-type-r-k20c1' },
  { page: 'trailing-arm', car: 'citroen-2cv', name: 'Citroën 2CV', years: '1948–1990', end: 'R', engine: 'b2' },
  { page: 'semi-trailing', car: 'bmw-325i-e30', name: 'BMW 325i (E30)', years: '1985–1993', end: 'R', engine: null },
  { page: 'semi-trailing', car: 'porsche-944', name: 'Porsche 944', years: '1982–1991', end: 'R', engine: null },
  { page: 'swing-axle', car: 'chevrolet-corvair', name: 'Chevrolet Corvair', years: '1960–1963', end: 'R', engine: null },
  { page: 'swing-axle', car: 'vw-beetle', name: 'Volkswagen Beetle', years: '1945–1967', end: 'R', engine: null },
  { page: 'swing-axle', car: 'tatra-11', name: 'Tatra 11', years: '1923–1927', end: 'R', engine: 'b2/tatra-11' },
  { page: 'twist-beam', car: 'vw-golf-7-12-tsi', name: 'Volkswagen Golf 7 1.2 TSI', years: '2012–2020', end: 'R', engine: null },
  { page: 'twist-beam', car: 'vw-golf-3', name: 'Volkswagen Golf 3 1.4', years: '1991–1998', end: 'R', engine: null },
  { page: 'twist-beam', car: 'zaz-1102', name: t('ЗАЗ-1102 «Таврія»'), years: '1987–1997', end: 'R', engine: 'i4/zaz-1102-memz-245' },
  { page: 'live-axle', car: 'ford-mustang-gt-s197', name: 'Ford Mustang GT (S197)', years: '2005–2014', end: 'R', engine: null },
  { page: 'live-axle', car: 'jeep-wrangler-yj', name: 'Jeep Wrangler (YJ)', years: '1987–1995', end: 'R', both: true, engine: null },
  { page: 'de-dion', car: 'alfa-romeo-75', name: 'Alfa Romeo 75', years: '1985–1992', end: 'R', engine: null },
  { page: 'de-dion', car: 'smart-fortwo-451', name: 'Smart Fortwo (451)', years: '2006–2014', end: 'R', engine: null },
  { page: 'pushrod', car: 'formula-1-2022', name: 'Formula 1', years: '2022–2025', end: 'F', both: true, engine: null },
] as const satisfies readonly CarLine[];

/** A car of the suspension pages; not every one has a record in cars.ts (isCarId). */
export type SuspensionCarId = BodyCarId | (typeof LINES)[number]['car'];
export interface SuspensionCarLink extends CarLine {
  car: SuspensionCarId;
}
export const SUSPENSION_CAR_LINKS: readonly SuspensionCarLink[] = LINES;

/** The link line of a car on a page, or undefined. */
export const suspensionCarLink = (page: string, car: string): SuspensionCarLink | undefined =>
  SUSPENSION_CAR_LINKS.find((l) => l.page === page && l.car === car);
