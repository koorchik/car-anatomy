// The card over the stage after "Put in the car" in a part's designer: what came, what it changed against the build as
// it was, what of the part's own design the car did not take, and the way back to that build.

import type { CarBuild } from '../../car-designer/build.ts';
import { noteText } from '../../car-designer/diagnostics.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { carMetrics } from '../../car-designer/metrics.ts';
import { leftOut, type LeftOut, type PutOutcome, type PutPerformance } from '../../car-designer/put.ts';
import { drivenTyreSize } from '../../car-designer/resolve.ts';
import type { CarUnit } from '../../car-designer/store.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { engineSource } from '../../gearbox-designer/engine-source.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { changesOf } from './figure-text.ts';

const n0 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

const OUTCOMES: Record<PutOutcome, (car: string) => string> = {
  engine: () => t('В авто стоїть двигун із конструктора.'),
  gearbox: () => t('В авто стоїть коробка з конструктора.'),
  suspension: () => t('В авто стоїть підвіска з конструктора.'),
  driveline: () => t('В авто стоїть привід із конструктора.'),
  brakes: () => t('В авто стоять гальма з конструктора.'),
  'driveline-car': () => t('Цей привід зроблено для іншого авто, тож збірка почалася з нього.'),
  'gearbox-car': (car) => t('Ця коробка не підходить авто з попередньої збірки, тож почалася нова: {car}.', { car }),
  'gearbox-refused': (car) => t('Коробка не підійшла: в {car} такий тип не встановити. Збірка лишилася, як була.', { car }),
};

/** What came, and the build it went into, or its donor as made where there was none (comparedWith). */
export interface PutIn {
  outcome: PutOutcome;
  unit: CarUnit;
}

/** The build's own word on a box it did not take, whatever the kinds of the two say. */
const refusal = (p: Pick<CarPerformance, 'notes'>, unit: CarUnit) => ('gearbox' in unit ? p.notes.find((n) => n.id === 'gearbox-type' || n.id === 'gearbox-axis' || n.id === 'gearbox') : undefined);

const held = (b: CarBuild, unit: CarUnit) => ('engine' in unit ? b.engine : 'gearbox' in unit ? b.gearbox : 'driveline' in unit ? b.driveline : 'brakes' in unit ? b.brakes : b.suspension);

export function putTitle({ outcome, unit }: PutIn, p: PutPerformance): string {
  const refused = outcome === 'gearbox-refused' ? undefined : refusal(p, unit);
  if (refused) return noteText(refused).text;
  const now = held(p.build, unit);
  if ((outcome === 'engine' || outcome === 'gearbox' || outcome === 'suspension' || outcome === 'driveline' || outcome === 'brakes') && !(now && 'design' in now)) return t('Вузол із конструктора такий самий, як у каталозі, тож в авто стоїть каталожний.');
  return OUTCOMES[outcome](p.donor.name);
}

const DRIVES: Record<Extract<LeftOut, { id: 'drive' }>['car'], () => string> = { fwd: () => t('передній привід'), rwd: () => t('задній привід'), awd: () => t('повний привід') };

function leftOutText(item: LeftOut, p: Pick<CarPerformance, 'engine'>): string {
  switch (item.id) {
    case 'drive':
      return t('{car}, а не {part}', { car: DRIVES[item.car](), part: DRIVES[item.part]() });
    case 'mass':
      return t('маса: {car} кг, а не {part} кг', { car: n0(item.car), part: n0(item.part) });
    case 'wheelbase':
      return t('колісна база: {car} мм, а не {part} мм', { car: n0(item.car), part: n0(item.part) });
    case 'split':
      return t('розподіл ваги');
    case 'cg':
      return t('висота центра мас');
    case 'tyres':
      return t('шини');
    case 'drag':
      return t('опір повітря');
    case 'engine':
      return t('двигун: {car}, а не {part}', { car: p.engine.name || t('двигун із конструктора'), part: engineSource(item.part)?.name ?? item.part });
  }
}

/** What of the part's design came along and what stayed behind; empty when the car took it as it was. */
export function putText({ outcome, unit }: PutIn, p: PutPerformance, before: CarBuild): string {
  if (outcome === 'gearbox-refused' || refusal(p, unit)) return '';
  const said: string[] = [];
  // The tyres came along with the unit, and they move the car's figures more than most units do.
  if (!('engine' in unit || 'driveline' in unit || 'brakes' in unit) && p.build.donor === before.donor && JSON.stringify(before.tyre) !== JSON.stringify(p.build.tyre)) {
    said.push(t('Шини взято з конструктора: {size}, {tyre}.', { size: drivenTyreSize(p.car), tyre: TYRE_NAMES[p.car.tyre.id].toLowerCase() }));
  }
  if ('brakes' in unit && unit.brakes.car !== p.donor.id) {
    said.push(t('Гальма зроблено для {car}, тож їх підігнано під ободи цього авто.', { car: carBodyById(unit.brakes.car)?.name ?? unit.brakes.car }));
  }
  const items = leftOut(p, unit).map((item) => leftOutText(item, p));
  if (items.length) said.push(t('В авто лишилося своє: {items}.', { items: items.join('; ') }));
  return said.join(' ');
}

/** Figures the card names: the few that moved most. */
const SHOWN = 4;

/** What the part changed: before and after, the most moved first; null while the build before is being worked out. */
export function putLines(p: CarPerformance, was: CarPerformance | null): string[] {
  if (!was) return [t('Рахую показники…')];
  const effects = changesOf(carMetrics(was), carMetrics(p)).slice(0, SHOWN);
  return effects.length ? effects.map((e) => `${e.name}: ${e.text}`) : [t('Показники майже не змінилися')];
}

/** `before`: the build the part went into; `was`: its figures, null until they are in. */
export function putCard(put: PutIn, p: CarPerformance, { build: before, was }: { build: CarBuild; was: CarPerformance | null }, { back, close }: { back: (() => void) | null; close: () => void }): StatusCardContent {
  const refused = put.outcome === 'gearbox-refused' || !!refusal(p, put.unit);
  return {
    title: putTitle(put, p),
    lines: refused ? [] : [back ? t('Порівняно з попередньою збіркою:') : t('Порівняно із заводським авто:'), ...putLines(p, was)],
    text: putText(put, p, before),
    tone: refused ? 'warn' : 'info',
    actions: [...(back && !refused ? [{ key: 'previous', label: t('Повернути попередню збірку'), run: back }] : []), { key: 'close', label: t('Закрити'), run: close }],
  };
}
