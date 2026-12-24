// What the engine designer's page says to the shell's TitleBlock (the plan of one layout): its name, the design's own
// name with its line, the few figures that say most, the modes 'Overview / On the dyno' and 'Put in the car'
// (src/ui/widgets/into-car.ts). The shell adds the Crumbs and 'All engines: N', and no neighbours: the
// designer is no item of the catalogue. Pure, so the tests read it in Node.

import type { Performance } from '../../designer/physics.ts';
import type { Reliability, VerdictId } from '../../designer/reliability.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { PageAction, PageMode, TitleFigure, TitleState } from '../../shell/title-block.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The designer's modes: the address of each says only the mode, the design stays the one on the page (DesignerHost.enter).
 * They make no history entry: the designer's edits make none, so an older entry would hold the design as it was before
 * them, and Back from the dyno would undo them.
 */
export function designerModes(onDyno: boolean): PageMode[] {
  return [
    { key: 'overview', label: t('Огляд'), href: '#/designer', current: !onDyno, replace: true },
    { key: 'dyno', label: t('На стенді'), href: '#/designer?m=dyno', current: onDyno, replace: true },
  ];
}

const VERDICT_TONE: Record<VerdictId, TitleFigure['tone']> = { solid: 'ok', sport: 'ok', race: 'warn', oneshot: 'bad', doomed: 'bad' };

/** The model's peak power and torque and the verdict on the engine's strength: 'Performance' opens with the same. */
export function designerFigures(perf: Pick<Performance, 'peakPower' | 'peakTorque'>, reliability: Pick<Reliability, 'verdict' | 'verdictName'>): TitleFigure[] {
  const whole = (v: number): string => Math.round(Math.max(0, v)).toLocaleString(numberLocale);
  const runs = perf.peakPower.powerHp > 0;
  return [
    { value: `${whole(perf.peakPower.powerHp)} ${t('к. с.')}` },
    { value: `${runs ? whole(perf.peakTorque.torqueNm) : 0} ${t('Н·м')}` },
    { value: reliability.verdictName, tone: VERDICT_TONE[reliability.verdict], opens: '.reliability' },
  ];
}

/** What the designer says of its page to the shell's TitleBlock: `name` is the design's own. */
export function designerTitle(name: string, summary: string, onDyno: boolean, figures: TitleFigure[] = [], actions: PageAction[] = []): TitleState {
  return { title: t('Конструктор двигуна'), sub: esc(`${name} · ${summary}`), figures, modes: designerModes(onDyno), actions };
}
