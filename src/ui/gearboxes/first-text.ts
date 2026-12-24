// What a manual gearbox's page says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes (section.ts). The pages with a section of their own have a first-text.ts each
// (own-pages.ts). A chunk of data and text without styles or Three.js, all of which the page needs anyway.

import { carById } from '../../data/cars.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { driveCarById } from '../../data/drive-cars.ts';
import { GEARBOX_PAGES } from '../../data/gearboxes.ts';
import type { GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { Metres } from '../../shared/units.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { drivenTyreRadiusM, type CarRecord } from '../../vehicle/car.ts';
import { gearboxArticleHtml } from './article.ts';
import { engineRef } from './engine-ref.ts';
import { GEARBOX_PAGES_SHOWN } from './load.ts';
import { gearboxSubHtml } from './page-frame.ts';
import { tableFacts } from './table-facts.ts';

/** The gearbox record an address asks for (page or page/variant), if its page is one built so far. */
export function tablePageId(route: Route): string | null {
  // The gearbox designer's address (#/gearboxes/designer) comes with its own stage.
  if (route.page !== 'catalogue') return null;
  const id = route.path[0] ?? GEARBOX_PAGES_SHOWN[0]!;
  // The planetary automatic has a page of its own (pages.ts).
  const page = GEARBOX_PAGES.find((p) => p.id === id && GEARBOX_PAGES_SHOWN.includes(p.id) && p.base.layout.kind !== 'planetary');
  if (!page) return null;
  const variant = route.path[1];
  if (variant === undefined) return page.id;
  return page.variants.some((v) => v.id === `${page.id}/${variant}`) ? `${page.id}/${variant}` : null;
}

export interface TableRecords {
  page: GearboxPage;
  record: GearboxRecord;
  car: CarRecord;
  /** The final drive of a car whose box has none; null for a car without a DriveCar. */
  axleFinalDrive: number | null;
  /** Reduction in the wheel hubs. */
  hubRatio: number;
  /** The driven wheels' tyre as printed, and its rolling radius, m. */
  tyre: string;
  radiusM: Metres;
}

export function tableRecords(id: string): TableRecords {
  const page = GEARBOX_PAGES.find((p) => p.id === id.split('/')[0])!;
  const record = [page.base, ...page.variants].find((r) => r.id === id)!;
  const car = record.car ? carById(record.car) : undefined;
  if (!car) throw new Error(`${id}: the page needs its car`);
  // A layshaft box needs its car's final drive; a transaxle has its own, in a car without a DriveCar too.
  const driveCar = driveCarById(car.id);
  return {
    page,
    record,
    car,
    axleFinalDrive: driveCar?.finalDrive.ratio ?? null,
    hubRatio: driveCar ? 1 : (drivelineById(car.id)?.front?.hubRatio ?? 1),
    // The driven wheels' tyre: the 911's rear ones are bigger than its front ones.
    tyre: car.drive === 'fwd' ? car.tyre.size : (car.tyre.sizeRear ?? car.tyre.size),
    radiusM: drivenTyreRadiusM(car),
  };
}

/** The page's name, the line under it and its article. */
export function tableWords(r: TableRecords): { title: string; sub: string; html: string } {
  const { page, record, car } = r;
  const engine = engineRef(car.engine);
  const { title, ...facts } = tableFacts(record, r.axleFinalDrive);
  return {
    title,
    sub: gearboxSubHtml(record.name, car.name, engine, (v) => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 })),
    html: gearboxArticleHtml({ page, record, car, ...facts, hubRatio: r.hubRatio, engine, tyre: r.tyre, rollingRadiusMm: r.radiusM * 1000 }),
  };
}

export function firstText(route: Route): FirstText | null {
  const id = tablePageId(route);
  if (id === null) return null;
  const { title, sub, html } = tableWords(tableRecords(id));
  return { title, sub, panel: { heading: t('Про коробку'), tabs: true, note: modelNoteHtml(), html } };
}
