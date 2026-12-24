// The laps of the scene 'Heat' lap by lap: how long each took, what it lost against the first, how hot it left the disc and
// how hard the foot pressed; and at which corners the seconds went. All of it is read from the record (LapFigures), so a
// set of brakes that loses nothing says so by itself.

import type { HeatRecord, LapFigures } from '../../brakes/runs/heat-record.ts';
import { PEDAL_MAX } from '../../brakes/pedal.ts';
import { sectorName } from '../../data/vehicle-names.ts';
import { t } from '../../i18n/t.ts';
import type { Track } from '../../vehicle/track.ts';
import type { HeatSetup } from './heat-setup.ts';
import { esc, num } from './words.ts';

/** Less than the last digit of the table is no loss, s. */
export const LOST_SHOWN = 0.005;

/** A lap time as m:ss,ss: what hot brakes cost is hundredths. */
export function lapTime(seconds: number): string {
  const hundredths = Math.round(100 * seconds);
  const rest = (hundredths % 6000) / 100;
  return `${Math.floor(hundredths / 6000)}:${rest < 10 ? '0' : ''}${num(rest, 2)}`;
}

const more = (seconds: number): string => (seconds < LOST_SHOWN ? '0' : `+${num(seconds, 2)}`);

/** The laps at the driver's pace, without the slow one. */
export const fastLaps = (r: HeatRecord): LapFigures[] => r.result.laps.filter((lap) => !lap.cool);

/** What the last fast lap lost against the first, s. */
export function lostSeconds(r: HeatRecord): number {
  const laps = fastLaps(r);
  return laps.length ? laps.at(-1)!.seconds - laps[0]!.seconds : 0;
}

export interface CornerLoss {
  /** Id of the track's sector. */
  sector: string;
  seconds: number;
}

/** Where the last fast lap lost its time, the most first: a second belongs to the corner that the car was on its way to or in. */
export function cornerLosses(r: HeatRecord, sectors: Track['sectors']): CornerLoss[] {
  const laps = fastLaps(r);
  const [first, last] = [laps[0], laps.at(-1)];
  if (!first || !last) return [];
  return sectors
    .map(({ id }, k) => ({ sector: id, seconds: last.corners[k]! - first.corners[k]! }))
    .filter((loss) => loss.seconds >= LOST_SHOWN)
    .sort((a, b) => b.seconds - a.seconds);
}

/** The table of the laps; the remembered brakes' beside them. `end`: 0 the front disc, 1 the rear. */
export function lapsTableHtml(now: HeatRecord, a: HeatRecord | null, end: 0 | 1): string {
  const start = (r: HeatRecord): number => r.result.laps[0]!.seconds;
  const cells = (r: HeatRecord, lap: LapFigures | undefined, brief: boolean): string => {
    if (!lap) return `<td></td><td></td>${brief ? '' : '<td></td><td></td>'}`;
    const lost = lap.cool ? '' : more(lap.seconds - start(r));
    const disc = `<td>${num(lap.hottest[end])}</td>`;
    // Beside another set there is no room for the time itself: the first lap's of both stands among the figures of the run (heatFigures).
    return brief ? `<td>${lost}</td>${disc}` : `<td>${lapTime(lap.seconds)}</td><td>${lost}</td>${disc}<td>${num(lap.pedalN)}</td>`;
  };
  const rows = Array.from({ length: Math.max(now.result.laps.length, a?.result.laps.length ?? 0) }, (_, i) => {
    const lap = now.result.laps[i];
    const name = (lap ?? a!.result.laps[i]!).cool ? t('повільне') : String(i + 1);
    return `<tr><th scope="row">${name}</th>${a ? cells(a, a.result.laps[i], true) : ''}${cells(now, lap, a !== null)}</tr>`;
  });
  const two = `<th scope="col">${t('втрата, с')}</th><th scope="col">${t('диск, °C')}</th>`;
  const head = a
    ? `<tr><td></td><th scope="colgroup" colspan="2">A</th><th scope="colgroup" colspan="2">${t('Зараз')}</th></tr><tr><th scope="col">${t('Коло')}</th>${two}${two}</tr>`
    : `<tr><th scope="col">${t('Коло')}</th><th scope="col">${t('час')}</th>${two}<th scope="col">${t('педаль, Н')}</th></tr>`;
  return `<table class="brk-h-table brk-h-laps${a ? ' both' : ''}"><thead>${head}</thead><tbody>${rows.join('')}</tbody></table>`;
}

/** Where the seconds went, or why there are none. */
export function lapsLossHtml(r: HeatRecord, sectors: Track['sectors'], setup: Pick<HeatSetup, 'tyre' | 'pace' | 'laps'>): string {
  const lost = lostSeconds(r);
  const last = fastLaps(r).at(-1)!;
  if (lost < LOST_SHOWN) {
    // One lap has nothing to be compared with, and a shortage on the last lap is paid for only on the next.
    if (setup.laps < 2) return `<p class="brk-note">${t('Щоб побачити, чи забирає нагрів час, треба хоча б два кола.')}</p>`;
    const why =
      last.pedalN < PEDAL_MAX - 1
        ? t('Час кола не росте. На останньому колі нога тисне щонайбільше {n} Н із {max}, тож сили ще є, і час кола визначають шини й темп водія, а не гальма.', { n: num(last.pedalN), max: num(PEDAL_MAX) })
        : t('Час кола ще не виріс, але на останньому колі нога вже тисне на всі {max} Н: далі водій гальмуватиме раніше.', { max: num(PEDAL_MAX) });
    const harder = setup.tyre === 'slick' && setup.pace >= 1 ? '' : `<button type="button" class="btn" id="brk-h-harder">${t('Сліки й темп 100 %')}</button>`;
    return `<p class="brk-note">${why}</p>${harder}`;
  }
  const losses = cornerLosses(r, sectors);
  const most = Math.max(...losses.map((loss) => loss.seconds), LOST_SHOWN);
  const rows = losses.map(
    ({ sector, seconds }) => `<li><span>${esc(sectorName(sector))}</span><i style="--share:${(seconds / most).toFixed(3)}" aria-hidden="true"></i><b>${t('+{s} с', { s: num(seconds, 2) })}</b></li>`,
  );
  return `<h4>${t('Де губляться ці {s} с', { s: num(lost, 2) })}</h4>
    <ul class="brk-h-losses">${rows.join('')}</ul>
    <p class="brk-note">${t('Гарячим колодкам бракує тертя, а сильніше натиснути нога не може. Тому водій гальмує раніше й до повороту їде повільніше. Втрачені секунди записано на поворот, перед яким він гальмує.')}</p>`;
}
