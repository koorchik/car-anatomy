// What the gearbox designer says of its page for the shell's TitleBlock (stage U6): the page's name, the line under it
// with the design's own, the few figures that say most, and 'Put in the car' among the page's actions when the visitor came from the car builder (ret=car). The
// Crumbs, 'All transmissions: N' and the way back come from the shell. Pure, so the tests read it without a page.

import { CARS } from '../../data/cars.ts';
import type { GearboxDesign } from '../../gearbox-designer/design.ts';
import type { GearboxPerformance } from '../../gearbox-designer/evaluate.ts';
import type { GearboxReliability } from '../../gearbox-designer/reliability.ts';
import { engineSource } from '../../gearbox-designer/engine-source.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { TitleFigure, TitleState } from '../../shell/title-block.ts';
import { DESIGNER_WORDS } from '../widgets/designer-actions.ts';

const TYPE_WORDS: Record<GearboxDesign['type'], () => string> = {
  layshaft: () => t('з проміжним валом'),
  transaxle: () => t('двовальна'),
  dct: () => t('з двома зчепленнями'),
  dog: () => t('кулачкова послідовна'),
};

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The design's name, or 'My transmission' while it has none. */
export const gearboxDesignTitle = (d: GearboxDesign): string => d.name || t('Своя коробка');

/** The line under the name: the gears and the type, the car and its engine. */
export function gearboxDesignSummary(d: GearboxDesign): string {
  const car = CARS[d.car]?.name ?? d.car;
  const engine = engineSource(d.engine)?.name ?? d.engine;
  return t('{gears} передач, {type} · {car} · двигун {engine}', { gears: d.gears, type: TYPE_WORDS[d.type](), car, engine });
}

const VERDICT_TONE: Record<GearboxReliability['verdict'], TitleFigure['tone']> = { solid: 'ok', rated: 'ok', short: 'warn', doomed: 'bad' };

/** The car's 0–100 and top speed with this gearbox and the verdict on its strength: 'Performance' says the same. */
export function gearboxDesignFigures(perf: Pick<GearboxPerformance, 'zeroTo100S' | 'vmaxKmh'>, rel: Pick<GearboxReliability, 'verdict' | 'verdictName'>): TitleFigure[] {
  const fixed = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return [
    { label: t('0–100'), value: perf.zeroTo100S === null ? '—' : `${fixed(perf.zeroTo100S, 1)} ${t('с')}` },
    { label: t('Макс.'), value: `${fixed(perf.vmaxKmh, 0)} ${t('км/год')}` },
    { value: rel.verdictName, tone: VERDICT_TONE[rel.verdict] },
  ];
}

/** The TitleBlock's state for a design; `putInCar` is offered when the visitor came from the car builder. */
export function gearboxDesignerTitle(d: GearboxDesign, putInCar: (() => void) | null, figures: TitleFigure[] = []): TitleState {
  return {
    title: t('Конструктор коробки'),
    sub: esc(d.name ? `${d.name} · ${gearboxDesignSummary(d)}` : gearboxDesignSummary(d)),
    figures,
    actions: putInCar ? [{ key: 'put-in-car', label: DESIGNER_WORDS.putInCar(), run: putInCar }] : undefined,
  };
}
