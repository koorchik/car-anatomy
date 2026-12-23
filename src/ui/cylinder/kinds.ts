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
import { fmt } from './words.ts';

const petrol: CylinderKind<CylinderSetup, CylinderRun> = {
  id: 'petrol',
  controls: CONTROLS,
  phone: ['spark'],
  demos: CYLINDER_DEMOS,
  run: (engine) => new CylinderRun(engine),
  result: resultLine,
  aside: () => null,
  point: ({ fuel, lambda, rpm }) => t('{fuel}, λ {n}; повний газ, {rpm} об/хв', { fuel: FUELS[fuel].name, n: fmt(lambda, 2), rpm: fmt(rpm) }),
};

const diesel: CylinderKind<DieselSetup, DieselRun> = {
  id: 'diesel',
  controls: DIESEL_CONTROLS,
  phone: ['start', 'lambda'],
  demos: [DIESEL_DEMO],
  run: (engine) => new DieselRun(engine),
  result: dieselLine,
  aside: (run) => (run.prechamber ? t('У справжньому двигуні паливо горить у передкамері збоку від циліндра. Модель упорскує його просто в циліндр.') : null),
  point: ({ lambda, rpm }) => t('дизельне паливо, λ {n}; {rpm} об/хв', { n: fmt(lambda, 2), rpm: fmt(rpm) }),
};

/** The page asks a kind only for what it got from the same kind, so it may forget which setup and run they are of. */
export const KINDS: Record<KindId, CylinderKind> = { petrol, diesel };
export const kindOf = (spec: EngineSpec): KindId => (spec.fuel === 'diesel' ? 'diesel' : 'petrol');
