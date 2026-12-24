// What the page of the power-split hybrid says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carById } from '../../../data/cars.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { hybridCarById } from '../../../data/hybrid-cars.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { splitKinematics } from '../../../drivetrain/layouts/power-split.ts';
import { mg1StillKmh } from '../../../drivetrain/power-split-view.ts';
import { buildGearbox } from '../../../drivetrain/topology.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { CrankRpm } from '../../../shared/units.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { drivenTyreRadiusM } from '../../../vehicle/car.ts';
import { engineRef } from '../engine-ref.ts';
import { gearboxSubHtml } from '../page-frame.ts';
import { powerSplitArticleHtml } from './article.ts';

/** The page's car. */
export const SPLIT_CAR = 'toyota-prius-xw30';
const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

export function powerSplitWords(): { title: string; sub: string; html: string } {
  const page = GEARBOX_PAGES.find((p) => p.id === 'power-split')!;
  const { layout, name } = page.base;
  if (layout.kind !== 'power-split') throw new Error('power-split: not a power-split box');
  const car = carById(SPLIT_CAR)!;
  const { battery, control } = hybridCarById(SPLIT_CAR)!;
  const kin = splitKinematics(buildGearbox(gearboxSpec(page.base)));
  const radius = drivenTyreRadiusM(car);
  const carName = `${car.name} (XW30)`;
  const engine = engineRef(car.engine);
  return {
    title: t('Гібрид із розподілом потужності'),
    sub: gearboxSubHtml(name, carName, engine, num),
    html: powerSplitArticleHtml({
      page,
      desc: layout.desc,
      ringToDiff: kin.ring,
      mg2Reduction: Math.abs(kin.mg2 / kin.ring),
      stillKmh: [mg1StillKmh(kin, CrankRpm(1000), radius), mg1StillKmh(kin, CrankRpm(2000), radius)],
      battery,
      systemKw: control.systemKw,
      evMaxKmh: control.evMaxKmh,
      car: { name: carName, years: car.years.replace('-', '–') },
      engine,
    }),
  };
}

export function firstText(_route: Route): FirstText {
  const { title, sub, html } = powerSplitWords();
  return { title, sub, panel: { heading: t('Про коробку'), tabs: false, note: modelNoteHtml(), html } };
}
