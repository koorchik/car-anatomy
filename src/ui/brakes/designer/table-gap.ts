// Why the stop of the whole car is not the first stop of the table. The two answer different questions: the table's car
// is one mass whose tyres always give all the driver can take of them (src/brakes/runs/quasi.ts), the run's car has
// wheels, valves and a foot that goes to the floor.

import { newStopMoment, sampleStop, type StopRecord } from '../../../brakes/runs/stop-record.ts';
import { t } from '../../../i18n/t.ts';
import type { SurfaceId } from '../../../vehicle/surface.ts';
import { num } from '../words.ts';

/** Ways this close are the same for a reader, of the whole [chosen]. */
const SAME = 0.03;
/** Past this slip a wheel stands. */
const STANDS = -0.95;

/** Whether a wheel stands for most of the stop. */
function slides(record: StopRecord): boolean {
  const m = newStopMoment();
  let stands = 0;
  for (let k = 0; k < record.samples; k++) stands += Math.min(...sampleStop(record, k * record.sampleS, m).slip) < STANDS ? 1 : 0;
  return stands > record.samples / 2;
}

/** The table's figure beside the way of a run, and what makes the difference. Nothing for a car that did not stop. */
export function tableText(record: StopRecord, tableM: number, abs: boolean, surface: SurfaceId): string {
  if (record.result.end !== 'stopped') return '';
  const more = record.result.brakingM / tableM - 1;
  const m = num(tableM, 1);
  if (Math.abs(more) < SAME) return t('У таблиці майже стільки ж: {m} м.', { m });
  return [t('У таблиці {m} м.', { m }), ...reasons(more, abs, surface, slides(record))].join(' ');
}

function reasons(more: number, abs: boolean, surface: SurfaceId, sliding: boolean): string[] {
  const oneMass = t('Там авто — одна маса без підвіски, а водій використовує все зчеплення шин.');
  if (more > 0) {
    if (abs) return [t('Там шини весь час працюють на межі, ніби блок ABS ідеальний. Тут клапани то відпускають гальма, то знову притискають, і шлях від цього на {n} % довший.', { n: num(100 * more) })];
    return [sliding ? t('Там водій тримає педаль на самій межі блокування. Тут він тисне щосили, колеса не крутяться, а шина, що ковзає, тримає гірше.') : oneMass];
  }
  const out: string[] = [];
  if (surface === 'gravel') out.push(t('Там не враховано, що колеса нагортають перед собою гравій, який теж гальмує авто.'));
  if (!abs && sliding) out.push(t('Там водій перестає додавати силу, коли перша вісь ось-ось заблокується. Тут він тисне далі, і друга вісь гальмує сильніше.'));
  if (abs && surface !== 'gravel') out.push(t('Передні гальма слабкі, а задні там не використовують більшої частки зчеплення своїх шин, ніж передні. Тут блок ABS дозволяє їм трохи більше.'));
  return out.length ? out : [oneMass];
}
