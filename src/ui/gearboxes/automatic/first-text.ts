// What the page of the planetary automatic says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { AUTOMATIC_CAR } from '../../../data/gearboxes/automatic.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { buildGearbox } from '../../../drivetrain/topology.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { engineRef } from '../engine-ref.ts';
import { gearboxSubHtml } from '../page-frame.ts';
import { automaticArticleHtml } from './article.ts';

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

export function automaticWords(): { title: string; sub: string; html: string } {
  const page = GEARBOX_PAGES.find((p) => p.id === 'automatic')!;
  const { layout, name } = page.base;
  if (layout.kind !== 'planetary') throw new Error('automatic: not a planetary box');
  const gears = buildGearbox(gearboxSpec(page.base)).states.filter((s) => s.kind === 'gear');
  const engine = engineRef(AUTOMATIC_CAR.engine);
  return {
    title: t('Гідромеханічний автомат'),
    sub: gearboxSubHtml(name, AUTOMATIC_CAR.name, engine, num),
    html: automaticArticleHtml({
      page,
      desc: layout.desc,
      ratios: gears.filter((s) => s.name !== 'R').map((s) => s.ratio!),
      reverse: Math.abs(gears.find((s) => s.name === 'R')!.ratio!),
      car: AUTOMATIC_CAR,
      engine,
    }),
  };
}

export function firstText(_route: Route): FirstText {
  const { title, sub, html } = automaticWords();
  return { title, sub, panel: { heading: t('Про коробку'), tabs: false, note: modelNoteHtml(), html } };
}
