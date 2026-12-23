// What the overview's page says of itself while a build is on the road, for the shell's TitleBlock: «My build» with the
// car it is made of, its engine, gearbox and mass under the name, and the way back to the car builder. The other modes
// have only ready cars, so their tabs lead to the donor and say so. Loaded with the drive (drive-mode.ts); pure.

import { drivelineName } from '../../car-designer/driveline-words.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { carDesignerRoute, driveRoute } from '../../car-designer/routes.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { formatRoute } from '../../shell/routes.ts';
import type { PageMode, TitleState } from '../../shell/title-block.ts';
import { unitsOf, type TitlePerformance } from '../car-designer/title.ts';
import { escapeHtml } from './article.ts';

/** The units of a build in a line: the engine, the gearbox, and the drive when it is not the donor's. */
export const buildUnits = (p: TitlePerformance & Pick<CarPerformance, 'build'>): string =>
  unitsOf(p) + (p.build.driveline ? ` · ${drivelineName(p.build.driveline)}` : '');

/** The page's title for a build; `modes` are the donor's, `open` goes to the builder. */
export function buildTitle(p: TitlePerformance & Pick<CarPerformance, 'build'>, modes: PageMode[], open: (target: RouteTarget) => void): TitleState {
  const drive = driveRoute(p.build);
  return {
    title: t('Моя збірка: {car}', { car: p.donor.name }),
    // The factory car's own line gives the mass without a driver, so this one says which it is.
    // The span keeps the line on a phone, where the shell hides the others (car.css): it says which engine drives.
    sub: `<span class="car-build-sub">${escapeHtml(`${buildUnits(p)} · ${t('{value} кг із водієм', { value: Math.round(p.massKg).toLocaleString(numberLocale) })}`)}</span>`,
    modes: modes.map((mode) => {
      if (mode.key === 'drive') return { ...mode, href: formatRoute({ section: drive.section, page: drive.page, path: drive.path, query: { m: 'drive' } }) };
      return mode.disabled === undefined ? { ...mode, label: t('{mode}: заводське авто', { mode: mode.label }) } : mode;
    }),
    actions: [{ key: 'to-builder', label: t('← До конструктора авто'), run: () => open(carDesignerRoute(p.build)) }],
  };
}
