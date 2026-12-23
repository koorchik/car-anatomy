// The card over the stage after "Put in the car" in a part's designer: what came, what it changed against the build as
// it was, what of the part's own design the car did not take, and the way back to that build.

import { leftOut, type LeftOut, type PutOutcome } from '../../car-designer/put.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { carMetrics } from '../../car-designer/metrics.ts';
import { engineSource } from '../../gearbox-designer/engine-source.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { compareMetrics } from '../../shared/sensitivity-core.ts';
import type { StatusCardContent } from '../../shell/section.ts';

const n0 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

const OUTCOMES: Record<PutOutcome, (car: string) => string> = {
  engine: () => t('В авто стоїть двигун із конструктора.'),
  gearbox: () => t('В авто стоїть коробка з конструктора.'),
  suspension: () => t('В авто стоїть підвіска з конструктора.'),
  driveline: () => t('В авто стоїть привід із конструктора.'),
  'driveline-car': () => t('Цей привід зроблено для іншого авто, тож збірка почалася з нього.'),
  'gearbox-car': (car) => t('Ця коробка не стане в авто попередньої збірки, тож почалася нова: {car}.', { car }),
  'gearbox-refused': (car) => t('Коробка не стала: {car} такої не приймає. Збірка лишилася, як була.', { car }),
};

export const putTitle = (outcome: PutOutcome, p: Pick<CarPerformance, 'donor'>): string => OUTCOMES[outcome](p.donor.name);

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
    case 'engine':
      return t('двигун: {car}, а не {part}', { car: p.engine.name || t('двигун із конструктора'), part: engineSource(item.part)?.name ?? item.part });
  }
}

/** What of the part's design stayed behind, in a sentence; empty when the car took all of it. */
export function leftOutLine(outcome: PutOutcome, p: Pick<CarPerformance, 'build' | 'chassisDesign' | 'engine'>): string {
  const items = leftOut(outcome, p).map((item) => leftOutText(item, p));
  return items.length ? t('Авто лишило своє: {items}.', { items: items.join('; ') }) : '';
}

/** Figures the card names: the few that moved most. */
const SHOWN = 4;

/** What the part changed: before and after, the most moved first; null while the build before is being worked out. */
export function putLines(p: CarPerformance, was: CarPerformance | null): string[] {
  if (!was) return [t('Рахую показники…')];
  const effects = compareMetrics(carMetrics(was), carMetrics(p)).slice(0, SHOWN);
  return effects.length ? effects.map((e) => `${e.name}: ${e.text}`) : [t('Показники майже не змінилися')];
}

export function putCard(outcome: PutOutcome, p: CarPerformance, was: CarPerformance | null, { back, close }: { back: (() => void) | null; close: () => void }): StatusCardContent {
  const refused = outcome === 'gearbox-refused';
  return {
    title: putTitle(outcome, p),
    lines: refused ? [] : [back ? t('Проти попередньої збірки:') : t('Проти заводського авто:'), ...putLines(p, was)],
    text: leftOutLine(outcome, p),
    tone: refused ? 'warn' : 'info',
    actions: [...(back && !refused ? [{ key: 'previous', label: t('Повернути попередню збірку'), run: back }] : []), { key: 'close', label: t('Закрити'), run: close }],
  };
}
