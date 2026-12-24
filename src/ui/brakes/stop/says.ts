// What the left panel says of the four stops in words: what the reaction costs against the braking, how fast the last
// car still goes where the first one stands, what half the speed would save, and what the heat of the brakes changed or
// why it changed nothing. Pure, from the same results the picture is drawn of.

import type { Kmh } from '../../../brakes/units.ts';
import type { StopRecord } from '../../../brakes/runs/stop-record.ts';
import { tipsFromG } from '../../../data/brake-cars.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { t } from '../../../i18n/t.ts';
import { esc, everyTyreAlike, num } from '../words.ts';
import { roadIgnoresTyre, tailLimitOf } from './comparison.ts';
import { curveM, FOOT_N, heatEffect, isSlippery, roadLoadShare, speedAt, standings, totalM, type HeatEffect, type LaneResult } from './results.ts';
import { carName } from './words.ts';

/** Below this the shortest and the longest way are one, m. */
const TIE_M = 1;
/** Half of a lower speed than this is a walk: the rise of the pressure decides there, not the square. */
const HALVE_FROM_KMH = 60;
/** The air is worth a word from this share of the car's energy on. */
const AIR_SAYS = 0.25;

const name = (r: LaneResult): string => esc(carName(r.lane.car));

function heatLine(r: LaneResult, e: HeatEffect): string {
  const words = { car: name(r), front: num(e.bulk[0]), more: num(Math.abs(e.moreM), 1), pedal: num(e.pedalN), foot: num(FOOT_N) };
  switch (e.kind) {
    case 'spare':
      return t('{car}: передні гальма вже мають {front} °C, а шлях майже той самий. Педаль ще мала запас сили: в останній з десяти зупинок нога тиснула {pedal} Н із {foot}. Колодки тримають гірше, тож водій тисне сильніше, а спиняють авто ті самі шини.', words);
    case 'enough':
      return t('{car}: передні гальма вже мають {front} °C, а шлях майже той самий. На десятій зупинці водій тиснув уже щосили, але тут і цього вистачає, щоб довести колеса до межі шин.', words);
    case 'locks':
      return t('{car}: передні гальма вже мають {front} °C, а шлях майже той самий. Сили й досі вистачає, щоб заблокувати колеса, а тоді все вирішують шини, що ковзають, і дорога.', words);
    case 'edge':
      return t('{car}: передні гальма мають {front} °C, і нога тисне всі {foot} Н. Запасу вже немає, хоча шлях поки майже той самий.', words);
    case 'slower-abs':
      return e.pedalN < 0.98 * FOOT_N
        ? t('{car}: передні гальма мають {front} °C, і шлях довший на {more} м. Запас на педалі ще є, в останній з десяти зупинок нога тиснула {pedal} Н із {foot}, але слабші колодки довше повертають колесо до межі після кожного циклу ABS.', words)
        : t('{car}: передні гальма мають {front} °C, і шлях довший на {more} м. Нога тисне всі {foot} Н, а слабші колодки довше повертають колесо до межі після кожного циклу ABS.', words);
    case 'rolls':
      return t('{car}: передні гальма мають {front} °C і вже не можуть заблокувати колеса. Вони котяться, а шина, що котиться, тримає краще за ту, що ковзає, тож шлях коротший на {more} м. Це не порада: нога тисне вже щосили, і запасу в гальмах не лишилося.', words);
    case 'faded':
      return t('{car}: передні гальма мають {front} °C, і тепер межа — вони самі, а не шини. Нога тисне всі {foot} Н, а шлях довший на {more} м.', words);
  }
}

/** A car whose tail would lift before its wheels lock: why its driver does not press with all he has. */
const tailLine = (r: LaneResult): string =>
  t('У {car} коротка база й високий центр мас (його висота тут — оцінка). Задні колеса відірвалися б від дороги вже на {g} g, тому водій тисне не щосили, хоча шини тримають більше.', { car: name(r), g: num(tipsFromG(carBodyById(r.lane.car)!), 1) });

/** The cars asked to go faster than they can. */
export const tooFast = (cars: readonly string[], speedKmh: Kmh): string[] => [...new Set(cars)].filter((car) => speedKmh > carBodyById(car)!.published.vmaxKmh);

/**
 * The lines, most telling first. `colds` has the same stops on cold brakes, for the lanes with hot ones, as they come.
 */
export function saysOf(results: readonly LaneResult[], colds: ReadonlyArray<StopRecord | null>, speedKmh: Kmh): string[] {
  const out: string[] = [];
  const told = new Set<string>();
  const tell = (line: string): void => void (told.has(line) || out.push(line), told.add(line));
  const done = results.filter((r) => r.stop);
  if (!done.length) return out;
  const ready = results.every((r) => r.stop || r.failed);
  const order = standings(results).map((i) => results[i]!);
  const first = order[0]!;
  if (ready) {
    const braking = first.stop!.result.brakingM;
    const words = { m: num(first.reactionM), car: name(first), b: num(braking) };
    out.push(
      first.reactionM > 1.15 * braking
        ? t('Доки водій реагує, авто проїжджає {m} м. {car} гальмує потім лише {b} м, менше, ніж забрала реакція.', words)
        : first.reactionM > 0.85 * braking
          ? t('Доки водій реагує, авто проїжджає {m} м. Це стільки ж, скільки {car} потім гальмує: {b} м.', words)
          : t('Доки водій реагує, авто проїжджає {m} м, і лише тоді починаються {b} м гальмування ({car}).', words),
    );
    const last = order.filter((r) => r.stop).at(-1)!;
    const kmh = 3.6 * speedAt(last, totalM(first)!);
    if (totalM(last)! - totalM(first)! > TIE_M && kmh > 3) {
      out.push(
        last.lane.car === first.lane.car
          ? t('Там, де перше авто вже стоїть, останнє ще їде {v} км/год.', { v: num(kmh) })
          : t('Там, де {first} вже стоїть, {last} ще їде {v} км/год.', { first: name(first), last: name(last), v: num(kmh) }),
      );
    }
    if (speedKmh >= HALVE_FROM_KMH) {
      const half = speedKmh / 2;
      const slow = curveM({ ...first, reactionS: 0 as typeof first.reactionS }, half);
      out.push(t('З удвічі меншої швидкості, {v} км/год, гальмувати лишилося б близько {a} м замість {b}: енергія руху росте як квадрат швидкості. Реакція коротшає лише вдвічі.', { v: num(half), a: num(slow), b: num(braking) }));
    }
  }
  const airy = done.map((r) => ({ r, share: roadLoadShare(r.stop!) })).sort((a, b) => b.share - a.share)[0]!;
  if (ready && airy.share > AIR_SAYS) {
    const words = { car: name(airy.r), p: num(100 * airy.share) };
    out.push(
      !isSlippery(airy.r)
        ? t('З такої швидкості багато роботи робить повітря: {car} віддає йому й опору кочення {p} % енергії руху.', words)
        : airy.r === first
        ? t('На слизькому шини майже не тримають, тож багато роботи робить повітря: {car} віддає йому й опору кочення {p} % енергії руху. Через це найкоротший шлях тут не заслуга гальм.', words)
        : t('На слизькому шини майже не тримають, тож багато роботи робить повітря: {car} віддає йому й опору кочення {p} % енергії руху.', words),
    );
  }
  if (done.some((r) => roadIgnoresTyre(r.lane))) out.push(everyTyreAlike());
  if (done.some((r) => r.lane.surface === 'gravel' && r.lane.abs)) {
    out.push(t('На гравії ABS подовжує шлях: колесо, що котиться, не нагортає перед собою клину з камінців, а заблоковане нагортає, і той клин гальмує. Зате з ABS авто слухається керма.'));
  }
  results.forEach((r, i) => {
    const cold = colds[i];
    if (!r.lane.hot || !r.stop?.warm || cold?.result.end !== 'stopped') return;
    tell(heatLine(r, heatEffect(cold, r.stop)));
  });
  results.filter((r) => !r.lane.hot && tailLimitOf(r.lane) !== null).forEach((r) => tell(tailLine(r)));
  for (const car of tooFast(results.map((r) => r.lane.car), speedKmh)) {
    out.push(t('{car} так швидко не їде: найвища швидкість {v} км/год. Тут пораховано, як воно гальмувало б, якби могло.', { car: esc(carName(car)), v: num(carBodyById(car)!.published.vmaxKmh) }));
  }
  return out;
}
