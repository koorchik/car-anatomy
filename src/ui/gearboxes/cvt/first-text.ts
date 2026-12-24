// What the page of the CVT says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carById } from '../../../data/cars.ts';
import { cvtCarById } from '../../../data/cvt-cars.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { CVT_PAGE_CAR } from '../../../data/gearboxes/cvt.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { reductionRatio } from '../../../drivetrain/layouts/cvt.ts';
import { ratioLimits, variatorLength } from '../../../drivetrain/variator.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { engineRef } from '../engine-ref.ts';
import { gearboxSubHtml } from '../page-frame.ts';
import { cvtArticleHtml } from './article.ts';

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

/** `zeroTo100S`: the model's own 0–100, once the page has run it. */
export function cvtWords(zeroTo100S: number | null = null): { title: string; sub: string; html: string } {
  const page = GEARBOX_PAGES.find((p) => p.id === 'cvt')!;
  const { layout, name } = page.base;
  const variator = gearboxSpec(page.base).variator;
  if (layout.kind !== 'cvt' || !variator) throw new Error('cvt: not a CVT');
  const car = carById(CVT_PAGE_CAR)!;
  const limits = ratioLimits(variator);
  const reduction = reductionRatio(layout.desc);
  const engine = engineRef(car.engine);
  return {
    title: t('Варіатор'),
    sub: gearboxSubHtml(name, car.name, engine, num),
    html: cvtArticleHtml({
      page,
      desc: layout.desc,
      low: limits.low * reduction,
      high: limits.high * reduction,
      lengthMm: variatorLength(variator),
      car: { name: car.name, years: car.years.replace('-', '–'), finalDrive: cvtCarById(CVT_PAGE_CAR)!.finalDrive.ratio, massKg: car.massKg, tyre: car.tyre.size, zeroTo100S: car.published.zeroTo100S, vmaxKmh: car.published.vmaxKmh },
      engine,
      modelZeroTo100S: zeroTo100S,
    }),
  };
}

export function firstText(_route: Route): FirstText {
  const { title, sub, html } = cvtWords();
  return { title, sub, panel: { heading: t('Про коробку'), tabs: false, note: modelNoteHtml(), html } };
}
