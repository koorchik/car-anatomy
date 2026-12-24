// What the page of the dual-clutch box says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carById } from '../../../data/cars.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { DCT_CARS } from '../../../data/gearboxes/dct.ts';
import type { GearboxRecord } from '../../../drivetrain/catalogue.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { engineRef } from '../engine-ref.ts';
import { gearboxSubHtml } from '../page-frame.ts';
import { dctArticleHtml } from './article.ts';

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });
const page = () => GEARBOX_PAGES.find((p) => p.id === 'dct')!;

/** The box an address asks for: the page's own, or the variant it names. */
export function dctRecord(route: Route): GearboxRecord {
  const { base, variants } = page();
  return variants.find((r) => r.id === `dct/${route.path[1] ?? ''}`) ?? base;
}

export function dctWords(record: GearboxRecord): { title: string; sub: string; html: string } {
  if (record.layout.kind !== 'dct') throw new Error(`${record.id}: not a dual-clutch box`);
  const car = DCT_CARS[record.id]!;
  const engine = engineRef(car.engine);
  const shared = car.car ? carById(car.car) : undefined;
  return {
    title: t('Коробка з двома зчепленнями'),
    sub: gearboxSubHtml(record.name, car.name, engine, num),
    html: dctArticleHtml({ page: page(), record, desc: record.layout.desc, car: { name: car.name, href: shared ? `#/car/${shared.id}` : null }, engine, clutchMm: car.clutchMm }),
  };
}

export function firstText(route: Route): FirstText {
  const { title, sub, html } = dctWords(dctRecord(route));
  return { title, sub, panel: { heading: t('Про коробку'), tabs: false, note: modelNoteHtml(), html } };
}
