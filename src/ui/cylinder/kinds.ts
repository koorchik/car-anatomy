// The two kinds of cylinder the page shows (kind.ts), and which one an engine is.

import { FUELS } from '../../designer/fuels.ts';
import type { EngineSpec } from '../../engine/spec.ts';
import { t } from '../../i18n/t.ts';
import { CONTROLS } from './controls.ts';
import { CYLINDER_DEMOS } from './demos.ts';
import { DIESEL_CONTROLS } from './diesel-controls.ts';
import { DIESEL_DEMO } from './diesel-demos.ts';
import { dieselLine } from './diesel-figures.ts';
import { DieselRun } from './diesel-run.ts';
import type { DieselSetup } from './diesel-setup.ts';
import { resultLine } from './figures.ts';
import type { CylinderKind, KindId } from './kind.ts';
import { CylinderRun } from './run.ts';
import type { CylinderSetup } from './setup.ts';
import { bar, fmt } from './words.ts';

const petrol: CylinderKind<CylinderSetup, CylinderRun> = {
  id: 'petrol',
  controls: CONTROLS,
  phone: ['spark'],
  demos: CYLINDER_DEMOS,
  run: (engine, design) => new CylinderRun(engine, design),
  result: resultLine,
  aside: () => null,
  point: ({ boosted, setup: { fuel, lambda, rpm, throttle, boost } }) => {
    const revs = fmt(rpm);
    const pressed = boost === null || (boost === 0 && !boosted) ? null : boost > 0 ? t('наддув {p}', { p: bar(boost * 1e5, Math.round(boost * 100) % 10 === 0 ? 1 : 2) }) : t('без наддуву');
    // A boost of the visitor's says enough of an open throttle, and the line stays one.
    const at = throttle < 1 ? t('прикритий дросель, {rpm} об/хв', { rpm: revs }) : pressed ? t('{rpm} об/хв', { rpm: revs }) : t('повний газ, {rpm} об/хв', { rpm: revs });
    return `${FUELS[fuel].name}, ${t('λ {n}', { n: fmt(lambda, 2) })}; ${pressed ? `${pressed}, ` : ''}${at}`;
  },
};

const diesel: CylinderKind<DieselSetup, DieselRun> = {
  id: 'diesel',
  controls: DIESEL_CONTROLS,
  phone: ['start', 'lambda'],
  demos: [DIESEL_DEMO],
  run: (engine, design) => new DieselRun(engine, design),
  result: dieselLine,
  aside: (run) => (run.prechamber ? t('У справжньому двигуні паливо спершу горить у передкамері збоку від циліндра. Модель це враховує: вогонь триває довше, а стінки забирають більше тепла. Намальовано простіше: форсунка просто в циліндрі.') : null),
  point: ({ setup: { lambda, rpm } }) => t('дизельне паливо, λ {n}; {rpm} об/хв', { n: fmt(lambda, 2), rpm: fmt(rpm) }),
};

/** The page asks a kind only for what it got from the same kind, so it may forget which setup and run they are of. */
export const KINDS: Record<KindId, CylinderKind> = { petrol, diesel };
export const kindOf = (spec: EngineSpec): KindId => (spec.fuel === 'diesel' ? 'diesel' : 'petrol');
