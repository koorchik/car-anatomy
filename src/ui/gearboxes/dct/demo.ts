// Demonstration 11, "the next gear is already turning" (gearbox plan): three steps over the lab's runs, every figure
// from the run itself. The odd side is blue, the even amber. And the dash's line, which follows the run's phase.

import type { DctLabResult } from '../../../drivetrain/lab/dct-shift.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { Scene } from './markup.ts';

type Run = DctLabResult['run'];

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** A step: the run it plays, the part of it (before the request only, or the whole shift), and its words. */
export interface DemoStep {
  scene: Scene;
  /** Only the time before the shift is asked for: the box as it drives. */
  before: boolean;
  title: string;
  text: string;
}

/** The waiting shaft's speed, rpm, at frame k: the next gear's synchronous speed while its sleeve is in. */
const waitingRpm = (run: Run, k: number): number => run.newSyncRpm[k]!;

export function demoSteps(runs: { up: Run; ready: Run; cold: Run }): DemoStep[] {
  const { up, ready, cold } = runs;
  const k0 = Math.max(0, Math.round(up.requestS / up.frameS) - 2);
  const before = up.outputNm[k0]!;
  let min = Infinity;
  for (let k = k0; k <= Math.round(up.endS / up.frameS); k++) min = Math.min(min, up.outputNm[k]!);
  const i0 = up.inertiaPhase ? Math.round(up.inertiaPhase[0] / up.frameS) : k0;
  const i1 = up.inertiaPhase ? Math.round(up.inertiaPhase[1] / up.frameS) : k0;
  return [
    {
      scene: 'up-2-3',
      before: true,
      title: t('На другій уже ввімкнено третю'),
      text: t(
        'K2 замкнене й везе авто на 2-й: парний бік бурштиновий і світиться. На непарному, синьому боці муфта 3-ї вже ввімкнена, а K1 відкрите, тож внутрішній вал вільно крутиться з обертами 3-ї, {waiting} об/хв, хоча двигун крутиться на {engine}. Блок керування вгадав наступну передачу й приготував її заздалегідь.',
        { waiting: num(waitingRpm(up, k0)), engine: num(up.engineRpm[k0]!) },
      ),
    },
    {
      scene: 'up-2-3',
      before: false,
      title: t('Зчеплення обмінюються моментом'),
      text: t(
        'K1 стискається й перебирає момент, K2 відпускає саме тоді, коли його момент доходить до нуля. Тяга не зникає: момент на виході падає лише з {before} до {min} Н·м, бо оберти ще ті, що на 2-й. Далі K1 ковзає й знижує оберти двигуна з {from} до {to} об/хв, а двигун на цей час дає менший момент: у вихлопі це чути як «брап». Усе перемикання триває {s} с.',
        { before: num(before), min: num(min), from: num(up.engineRpm[i0]!), to: num(up.engineRpm[i1]!), s: num(up.figures.timeS, 2) },
      ),
    },
    {
      scene: 'kick-cold',
      before: false,
      title: t('Несподіваний кікдаун'),
      text: t(
        'На 4-й блок керування чекав 5-ї. Водій тисне газ у підлогу, і потрібна 3-тя, а вона на тому самому непарному валу, де стоїть 5-та. Спершу муфта 5-ї виходить із зачеплення, синхронізатор 3-ї доводить вал до її обертів, і лише тоді зчеплення обмінюються моментом. Це {cold} с замість {ready} с, коли 3-тя вже чекала.',
        { cold: num(cold.figures.timeS, 2), ready: num(ready.figures.timeS, 2) },
      ),
    },
  ];
}

/** The dash's line for frame k of a run. */
export function phaseNote(run: Run, k: number, t1: number): string {
  const gear = run.gear[k]!;
  const waiting = run.waiting[k]!;
  const inSpan = (span: [number, number] | null) => span !== null && t1 >= span[0] && t1 < span[1];
  if (inSpan(run.selectPhase)) return t('Муфта на вільному боці розмикається, синхронізатор {to}-ї вирівнює оберти вала', { to: run.to });
  if (inSpan(run.torquePhase)) return t('Фаза моменту: {on} бере момент, {off} відпускає', { on: run.onElement, off: run.offElement });
  if (inSpan(run.inertiaPhase)) {
    return Number(run.to) > Number(run.from)
      ? t('Інерційна фаза: {on} ковзає, двигун скидає оберти', { on: run.onElement })
      : t('{off} ковзає, двигун сам набирає оберти {to}-ї', { off: run.offElement, to: run.to });
  }
  if (gear < 0) return '';
  return waiting >= 0 ? t('Везе передача {gear}, чекає {next}', { gear: gear + 1, next: waiting + 1 }) : t('Везе передача {gear}', { gear: gear + 1 });
}
