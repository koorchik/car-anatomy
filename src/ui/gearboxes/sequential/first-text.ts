// What the page of the dog box says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { bikeById } from '../../../data/bikes.ts';
import { engineById, engineFacts } from '../../../data/engines.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { designFromSpec } from '../../../designer/from-spec.ts';
import { chainRatio, inchTyreRadiusM } from '../../../drivetrain/bike.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { primaryRatio } from '../../../drivetrain/layouts/sequential.ts';
import { buildGearbox } from '../../../drivetrain/topology.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { sequentialArticleHtml } from './article.ts';

/** The page's motorcycle. */
export const PAGE_BIKE = 'honda-cg125';
const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** `vmaxKmh`: the model's own top speed, once the page has ridden it. */
export function sequentialWords(vmaxKmh: number | null = null): { title: string; sub: string; html: string } {
  const page = GEARBOX_PAGES.find((p) => p.id === 'sequential')!;
  const { layout, name: gearbox } = page.base;
  if (layout.kind !== 'sequential') throw new Error('sequential: not a sequential box');
  const { desc } = layout;
  const bike = bikeById(PAGE_BIKE)!;
  const facts = engineFacts(bike.engine);
  const spec = engineById(bike.engine)!;
  const engine = { href: `#/engines/${bike.engine}`, name: facts?.name ?? spec.example, powerHp: facts?.powerHp ?? null };
  const ratios = buildGearbox(gearboxSpec(page.base)).states.filter((s) => s.kind === 'gear').map((s) => Math.abs(s.ratio!));
  const limitRpm = designFromSpec(spec).rpmLimit;
  // Of the wheel at an engine speed, km/h, as kmhAt() of bike-runs.ts has it.
  const kmh = (ratio: number): number => (((limitRpm * Math.PI) / 30) * inchTyreRadiusM(bike.tyres.rear) * 3.6) / (primaryRatio(desc) * ratio * chainRatio(bike));
  return {
    title: t('Кулачкова коробка'),
    sub: t('{gearbox} · мотоцикл {bike} · {engine}', {
      gearbox,
      bike: bike.name,
      engine: `<a href="${engine.href}">${t('двигун {name}, {hp} к. с.', { name: engine.name, hp: num(engine.powerHp ?? 0, 1) })}</a>`,
    }),
    html: sequentialArticleHtml({ page, desc, bike, ratios, primary: primaryRatio(desc), chain: chainRatio(bike), kmhAtLimit: ratios.map(kmh), limitRpm, engine, modelVmaxKmh: vmaxKmh }),
  };
}

export function firstText(_route: Route): FirstText {
  const { title, sub, html } = sequentialWords();
  return { title, sub, panel: { heading: t('Про коробку'), tabs: false, note: modelNoteHtml(), html } };
}
