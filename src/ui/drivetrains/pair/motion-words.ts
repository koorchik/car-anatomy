// What the pair page's scenes on the move say (stage W8). No sentence is written for a car: every one is chosen by rules
// from the figures of the runs the picture plays (pair-motion.ts) or from the records, and a difference under the stated
// threshold is said to be none. Pure, so tests/drivetrains-pair-motion.test.ts reads the same words in Node.

import { LAYOUT_CARS } from '../../../data/drive-layouts.ts';
import { drivelineById } from '../../../data/drivelines.ts';
import { engineFacts } from '../../../data/engines.ts';
import { PAIR_EXTRAS } from '../../../data/pair-extras.ts';
import { sourcesOf } from '../../../shared/stated.ts';
import { numberedSources } from '../../source-links.ts';
import { circleStart, GAS_S, lateralG } from '../../../drive-layout/corner.ts';
import { newK2Moment, sampleK2, type K2Record } from '../../../drive-layout/k2-record.ts';
import { idleAxle, EVEN_DEG, EVEN_S, gasVerdict, HARDLY_PULLS, sharedEndS, START_M, startVerdict, tyrePart, type GasResult, type StartResult, type TyrePart } from '../../../drive-layout/pair-motion.ts';
import type { AxleName } from '../../../drivetrain/driveline-record.ts';
import { t } from '../../../i18n/t.ts';
import type { DemoStep } from '../../../shell/section.ts';
import { drivingMassKg } from '../../../vehicle/car.ts';
import { esc, num, pct, signed, surfaceName, weightPct } from '../words.ts';
import { gasOf, playedRuns, recordOf, startOf, tyreSwap, type MotionRuns, type MotionScene, type MotionSetup, type PairIds, type StartSurface } from './motion-race.ts';
import { shortName } from './words.ts';
import type { CarId } from '../../../data/ids.ts';

const waiting = (): string => t('Рахую обидва авто…');

export const carName = (id: CarId): string => shortName(recordOf(id).name);

/** A difference that hundredths would call nothing, s. */
const READS_S = 0.005;

/** A time difference to the hundredth, or that it is under one. */
const seconds = (s: number): string => (s < READS_S ? t('менше за 0,01 с') : t('{n} с', { n: num(s, 2) }));

/** The axle a car always drives, when the other one only joins it; null for a car that always drives both or only ever one. */
function alwaysDriven(id: CarId): AxleName | null {
  const { link } = drivelineById(id)!;
  return link?.kind === 'coupling' || link?.kind === 'dog' ? link.primary : null;
}

// ---- The slippery start ----

/** A first slip shorter than this is a moment as the clutch bites, and no spinning wheel, s [our choice]. */
const BRIEF_S = 0.2;

/** Which axle of a car lets go first, whether for a moment only, and when the other one does. */
export function slipLine(id: CarId, { slips, lasts, first }: StartResult): string {
  const car = carName(id);
  const at = (s: number): string => num(s, 2);
  if (first === 'none') return t('{car}: жодна вісь не зривається.', { car });
  if (first === 'both') return t('{car}: обидві осі зриваються разом, через {s} с.', { car, s: at(Math.min(slips[0]!, slips[1]!)) });
  const [sooner, later] = first === 'front' ? slips : [slips[1], slips[0]];
  const said = first === 'front' ? t('{car}: першою зривається передня вісь, через {s} с.', { car, s: at(sooner!) }) : t('{car}: першою зривається задня вісь, через {s} с.', { car, s: at(sooner!) });
  const held = lasts[first === 'front' ? 0 : 1]!;
  const brief = held < BRIEF_S ? ` ${t('Лише на мить: через {s} с вона знову котиться.', { s: at(held) })}` : '';
  const other = later === null ? (first === 'front' ? t('Задня не зривається.') : t('Передня не зривається.')) : first === 'front' ? t('Задня — через {s} с.', { s: at(later) }) : t('Передня — через {s} с.', { s: at(later) });
  // Right after the axle it speaks of: past the other one's it would read as said of that.
  const direct = alwaysDriven(id) === first ? ` ${t('Саме її коробка крутить безпосередньо.')}` : '';
  return `${said}${direct}${brief} ${other}`;
}

/** When a car's second axle is really joined to the first, counted from the start or from the gas. */
export function clampLine(id: CarId, halfS: StartResult['halfS'], from: 'start' | 'gas' = 'start'): string {
  const car = carName(id);
  const { link } = drivelineById(id)!;
  if (halfS === undefined) return link?.kind === 'centre' && link.centre.device.kind !== 'locked' ? t('{car}: муфти немає, обидві осі завжди з’єднує міжосьовий диференціал.', { car }) : t('{car}: муфти між осями немає.', { car });
  if (halfS === null) return t('{car}: муфта так і не набирає половини свого найбільшого моменту.', { car });
  if (halfS > 0) return t('{car}: муфта набирає половину свого найбільшого моменту за {s} с.', { car, s: num(halfS, 2) });
  return from === 'gas' ? t('{car}: муфта тримає половину свого найбільшого моменту ще до газу.', { car }) : t('{car}: муфта тримає половину свого найбільшого моменту ще до руху.', { car });
}

/** Said once under the clamps when either coupling is pressed by the pedal. */
const pedalLine = (ids: PairIds): string =>
  ids.some((id) => {
    const { link } = drivelineById(id)!;
    return link?.kind === 'coupling' && link.coupling.control === 'predictive';
  })
    ? t('У моделі муфту стискає вже сама педаль газу: вона не чекає, доки колеса зірвуться.')
    : '';

const bothPull = ({ frontShare }: { frontShare: number }): boolean => frontShare > HARDLY_PULLS && frontShare < 1 - HARDLY_PULLS;

/** Who is ahead at the end of the way, or that nobody clearly is. */
export function startVerdictLine(ids: PairIds, runs: readonly [K2Record, K2Record]): string {
  const v = startVerdict(runs);
  if (!v) return t('{m} м проїхали не обидва авто, тож порівняти час не можна.', { m: START_M });
  if (v.ahead === null) return t('Різниця на {m} м: {d}. Різницю, меншу за {limit} с, ми не враховуємо, тож тут обидва авто рівні.', { m: START_M, d: seconds(v.gapS), limit: num(EVEN_S, 1) });
  return t('{car} проїжджає {m} м на {d} раніше, а другому тоді лишається ще {gap} м.', { car: carName(ids[v.ahead]), m: START_M, d: seconds(v.gapS), gap: num(v.gapM, 1) });
}

/** A car whose plain gears between the axles have a lock that the run leaves off: a self-locking one works by itself. */
const lockIsOff = (id: CarId): boolean => {
  const { link } = drivelineById(id)!;
  return link?.kind === 'centre' && link.centre.device.kind === 'open' && link.centre.lock;
};
const lockOffLine = (cars: readonly string[]): string => t('Блокування між осями {cars} у заїзді вимкнено, працюють лише шестерні. З блокуванням справжнє авто на слизькому тягнуло б краще.', { cars: cars.join(', ') });

/** A car that leaves grip unused on one axle while the other is at its limit: that is what holds it back. */
export function idleLine(id: CarId, result: StartResult): string | null {
  const idle = idleAxle(result);
  if (!idle || !bothPull(result)) return null;
  const said = { car: carName(id), n: pct(result.use[idle === 'front' ? 0 : 1]) };
  return `${idle === 'front' ? t('{car}: задня вісь тягне на межі зчеплення, а передня використовує лише {n} % свого, тож водій дозує газ за задньою.', said) : t('{car}: передня вісь тягне на межі зчеплення, а задня використовує лише {n} % свого, тож водій дозує газ за передньою.', said)}${lockIsOff(id) ? ` ${lockOffLine([carName(id)])}` : ''}`;
}

export function startWhyLine(ids: PairIds, runs: readonly [K2Record, K2Record], surface: StartSurface): string {
  const [a, b] = [startOf(ids[0], runs[0], surface), startOf(ids[1], runs[1], surface)];
  const shares = t('За час заїзду передня вісь дає {a} % тяги {carA} і {b} % тяги {carB}.', { a: pct(a.frontShare), b: pct(b.frontShare), carA: carName(ids[0]), carB: carName(ids[1]) });
  const even = startVerdict(runs)?.ahead === null;
  const idle = ids.flatMap((id, i) => idleLine(id, i ? b : a) ?? []);
  return [shares, ...idle, ...(even && !idle.length && bothPull(a) && bothPull(b) ? [t('Обидва тягнуть усіма чотирма колесами, тож за часом майже не видно, яка вісь ведуча завжди.')] : [])].join(' ');
}

// ---- The gas in a turn ----

/** Why a car's run says nothing about the gas; null for one that went round steadily. */
export function unsteadyLine(id: CarId, record: K2Record): string | null {
  const car = carName(id);
  return {
    steady: () => null,
    left: () => t('{car}: на такій швидкості це коло не втримати, авто зійшло з нього ще до газу.', { car }),
    uneven: () => t('{car}: на такій швидкості рівного кола не вийшло, тож порівнювати дію газу немає з чим.', { car }),
  }[circleStart(record)]();
}

export function answerLine(id: CarId, record: K2Record, { changeDeg }: GasResult): string {
  const unsteady = unsteadyLine(id, record);
  if (unsteady) return unsteady;
  const said = { car: carName(id), n: num(Math.abs(changeDeg), 1) };
  if (Math.abs(changeDeg) < EVEN_DEG) return t('{car}: за пів секунди після газу поворот майже не змінився, різниця {n}°.', said);
  return changeDeg > 0 ? t('{car}: за пів секунди газ виносить авто назовні на {n}°.', said) : t('{car}: за пів секунди газ закручує авто всередину на {n}°.', said);
}

export function gasVerdictLine(ids: PairIds, runs: readonly [K2Record, K2Record]): string {
  if (runs.some((r) => !r.steady)) return t('Порівнювати немає чого: до газу обидва авто мають рівно їхати колом.');
  const v = gasVerdict(gasOf(ids, runs));
  if (v.wider === null) return t('Різниця між ними {d}°. Різницю, меншу за {limit}°, ми не враховуємо, тож на цей газ авто реагують однаково.', { d: num(v.gapDeg, 2), limit: num(EVEN_DEG, 1) });
  return t('{car} повертає слабше, ніж {other}: різниця {d}°.', { car: carName(ids[v.wider]), other: carName(ids[1 - v.wider]!), d: num(v.gapDeg, 1) });
}

/** Which axle carried a car round before the gas, where one of them only joins the other; null where both pull or neither has a say. */
export function beforeLine(id: CarId, { before: { frontShare, apart } }: Pick<GasResult, 'before'>): string | null {
  if (alwaysDriven(id) === null || (frontShare > HARDLY_PULLS && frontShare < 1 - HARDLY_PULLS)) return null;
  const car = carName(id);
  const said = frontShare > 0.5 ? t('{car}: до газу тягне лише передня вісь.', { car }) : t('{car}: до газу тягне лише задня вісь.', { car });
  return apart ? `${said} ${t('Другу від’єднано, і її кардан стоїть.')}` : said;
}

/** Why it came out so; empty when a car did not go round steadily, for then the gas explains nothing. */
export function gasWhyLine(ids: PairIds, runs: readonly [K2Record, K2Record]): string {
  if (runs.some((r) => !r.steady)) return '';
  const [a, b] = gasOf(ids, runs);
  const shares = t('Через пів секунди передня вісь дає {a} % тяги {carA} і {b} % тяги {carB}.', { a: pct(a.frontShare), b: pct(b.frontShare), carA: carName(ids[0]), carB: carName(ids[1]) });
  const clamps = ids.flatMap((id, i) => {
    const { halfS } = i ? b : a;
    return halfS === undefined ? [] : [clampLine(id, halfS, 'gas')];
  });
  const before = ids.flatMap((id, i) => beforeLine(id, i ? b : a) ?? []);
  const even = gasVerdict([a, b]).wider === null;
  const both = [a, b].every((r) => r.changeDeg >= EVEN_DEG && r.frontLostN > 0);
  return [...before, ...clamps, shares, ...(both ? [t('Розгін зняв із передніх осей {a} і {b} кН ваги, і передні шини слабше тримають на повороті, тому обидва авто виносить.', { a: num(a.frontLostN / 1000, 1), b: num(b.frontLostN / 1000, 1) })] : []), ...(even && bothPull(a) && bothPull(b) ? [t('Обидва вже тягнуть двома осями, тому майже не важить, яка з них ведуча завжди.')] : [])].join(' ');
}

/** Where the trails end: how far each car left its circle and how fast it goes by then; empty when one was not on it before the gas. */
export function trailLine(ids: PairIds, runs: readonly [K2Record, K2Record]): string {
  if (runs.some((r) => !r.steady)) return '';
  const end = sharedEndS(runs);
  const [a, b] = gasOf(ids, runs);
  const speed = (r: K2Record): string => num(3.6 * sampleK2(r, end, newK2Moment()).v);
  return t('Через {s} с після газу {carA} відходить від кола на {a} м, {carB} — на {b} м (плюс — назовні). Швидкість тоді {va} і {vb} км/год.', {
    s: num(end - GAS_S, 1), carA: carName(ids[0]), carB: carName(ids[1]), a: signed(a.offsetM, 1), b: signed(b.offsetM, 1), va: speed(runs[0]), vb: speed(runs[1]),
  });
}

export const turnLine = ({ corner }: MotionSetup): string =>
  t('Обидва їдуть однаковим колом: радіус {r} м, {v} км/год, {g} g убік. На позначці водій натискає газ на {p} %, а кермо тримає нерухомо.', { r: num(corner.radiusM), v: num(corner.speedKmh), g: num(lateralG(corner), 2), p: pct(corner.pedal) });

// ---- What the drive alone gives ----

function partLine({ kind, partDeg }: TyrePart): string {
  const n = num(Math.abs(partDeg), 2);
  return {
    none: () => t('Обидві різниці менші за {limit}°: ні ширші задні шини, ні привід помітної різниці тут не дають.', { limit: num(EVEN_DEG, 1) }),
    hidden: () => t('Через власні шини різниці не видно: на однакових вона вже помітна.'),
    share: () => t('Шини дають {n}° цієї різниці, а решту — привід, момент двигуна й маса.', { n }),
    less: () => t('Власні шини зменшують цю різницю на {n}°: на однакових вона більша.', { n }),
    all: () => t('Цю різницю дають самі шини: на однакових помітної вже немає.'),
    turned: () => t('Цю різницю дають самі шини: на однакових слабше повертає вже інше авто.'),
  }[kind]();
}

/** The car with two tyre sizes once more on the other car's one: how much of the difference its tyres make. Null for a pair without such a car. */
export function tyresLine(scene: MotionScene, ids: PairIds, runs: MotionRuns): string | null {
  const swap = tyreSwap(ids);
  if (!swap || !runs.swapped) return null;
  const car = carName(ids[swap.side]);
  const put = t('{car} тут на шинах {size}, однакових спереду й ззаду, як в іншого авто.', { car, size: recordOf(swap.from).tyre.size });
  const alike = playedRuns(ids, runs, true);
  if (scene === 'launch') {
    const [own, on] = [runs.made[swap.side].to100MS, runs.swapped.to100MS];
    const by = own == null || on == null ? null : Math.abs(on - own);
    const change = by === null ? '' : by < READS_S ? t('Час на {m} м від цього змінюється менше ніж на 0,01 с.', { m: START_M }) : t('Час на {m} м від цього змінюється на {d}.', { m: START_M, d: seconds(by) });
    return [put, change, t('Уздовж дороги модель дає шинам різної ширини однакове зчеплення, тож на прямій різниця між авто не через ширину шин.'), startVerdictLine(ids, alike)].filter(Boolean).join(' ');
  }
  if ([...runs.made, runs.swapped].some((r) => !r.steady)) return `${put} ${gasVerdictLine(ids, alike)}`;
  const [made, swapped] = [gasOf(ids, runs.made), gasOf(ids, alike)];
  const [d0, d1] = [gasVerdict(made), gasVerdict(swapped)];
  const figures = t('Газ змінює поворот на {on}°, а на власних шинах — на {own}°. Різниця між авто {d1}° замість {d0}°.', { on: signed(swapped[swap.side].changeDeg, 2), own: signed(made[swap.side].changeDeg, 2), d1: num(d1.gapDeg, 2), d0: num(d0.gapDeg, 2) });
  return `${put} ${figures} ${partLine(tyrePart(made[swap.side].changeDeg, swapped[swap.side].changeDeg, made[1 - swap.side]!.changeDeg))}`;
}

// ---- What else sets them apart ----

const tyresOf = (id: CarId): string => {
  const { size, sizeRear } = recordOf(id).tyre;
  return sizeRear && sizeRear !== size ? t('{car} спереду {front}, ззаду {rear}', { car: carName(id), front: size, rear: sizeRear }) : t('{car} {size} на всіх колесах', { car: carName(id), size });
};

/** Two shares of the weight nearer than this are the same, as a share. */
const SAME_WEIGHT = 0.02;

/** The lines of «what else», from the records: each is there only when it says something of these two. */
export function otherLines(ids: PairIds): string[] {
  const [a, b] = ids;
  const [A, B] = [carName(a), carName(b)];
  const [ea, eb] = [PAIR_EXTRAS[a], PAIR_EXTRAS[b]];
  const nm = ids.map((id) => engineFacts(recordOf(id).engine)?.torqueNm);
  const kg = ids.map((id) => num(drivingMassKg(recordOf(id))));
  const front = ids.map((id) => recordOf(id).body.frontShare);
  const guessed = ids.filter((id) => recordOf(id).body.frontShare !== undefined && recordOf(id).unverified.includes('body.frontShare') && !LAYOUT_CARS[id]?.weighedBy).map(carName);
  const second = ids.filter((id) => PAIR_EXTRAS[id]?.sources.length === 0).map(carName);
  return [
    t('Шини: {a}; {b}.', { a: tyresOf(a), b: tyresOf(b) }),
    ...(ea && eb
      ? [
          `${t('Передатне число керма: {A} {a}:1, {B} {b}:1. Що менше число, то гостріше кермо. На ці заїзди воно не впливає: колеса тут одразу повернуто на потрібний кут.', { A, B, a: num(ea.steeringRatio, 1), b: num(eb.steeringRatio, 1) })}${second.length ? ` ${t('Число для {cars} не від виробника.', { cars: second.join(', ') })}` : ''}`,
        ]
      : []),
    ...ids.flatMap((id) => {
      const lock = PAIR_EXTRAS[id]?.rearLockOption;
      return lock ? [t('Задній самоблок {car} був опцією ({name}). Тут диференціал вільний.', { car: carName(id), name: lock })] : [];
    }),
    ...(nm[0] && nm[1] ? [t('Момент двигуна: {A} {a} Н·м, {B} {b} Н·м. Маса з водієм: {ka} і {kb} кг.', { A, B, a: num(nm[0]), b: num(nm[1]), ka: kg[0]!, kb: kg[1]! })] : []),
    `${
      Math.abs(front[0]! - front[1]!) <= SAME_WEIGHT
        ? t('Частка ваги спереду майже однакова: {a} і {b} %, тож причина не в ній.', { a: weightPct(front[0]!), b: weightPct(front[1]!) })
        : t('Частка ваги спереду різна: {a} і {b} %.', { a: weightPct(front[0]!), b: weightPct(front[1]!) })
    }${guessed.length ? ` ${t('Для {cars} це оцінка.', { cars: guessed.join(', ') })}` : ''}`,
  ];
}

/** What of the runs is our own estimate. */
export function estimateLines(ids: PairIds): string[] {
  const clutches = ids.filter((id) => drivelineById(id)!.link?.kind === 'coupling').map(carName);
  const locks = ids.filter(lockIsOff).map(carName);
  const typical = ids.filter((id) => LAYOUT_CARS[id]?.standInChassis).map(carName);
  return [
    ...(clutches.length ? [t('Коли й наскільки блок керування стискає муфту, виробники не публікують. Найбільший момент муфти, запізнення й правила її роботи тут — наша оцінка: {cars}.', { cars: clutches.join(', ') })] : []),
    ...(locks.length ? [lockOffLine(locks)] : []),
    ...(typical.length ? [t('Підвіска в моделі типова для такої схеми, а не заводська: {cars}.', { cars: typical.join(', ') })] : []),
    t('Ширина шини в моделі впливає лише на запас бічної сили, і це теж оцінка.'),
    t('Протибуксувальної системи й електронної стабілізації немає: у справжньому авто електроніка прибрала б газ або пригальмувала колесо.'),
  ];
}

// ---- The result, whole ----

export function resultLines(scene: MotionScene, ids: PairIds, setup: MotionSetup, runs: MotionRuns): string[] {
  const played = playedRuns(ids, runs, setup.alike);
  if (scene === 'launch') {
    const results = ids.map((id, i) => startOf(id, played[i]!, setup.surface));
    return [startVerdictLine(ids, played), ...ids.map((id, i) => slipLine(id, results[i]!)), [...ids.map((id, i) => clampLine(id, results[i]!.halfS)), pedalLine(ids)].filter(Boolean).join(' '), startWhyLine(ids, played, setup.surface)];
  }
  const results = gasOf(ids, played);
  return [gasVerdictLine(ids, played), ...ids.map((id, i) => answerLine(id, played[i]!, results[i]!)), gasWhyLine(ids, played), trailLine(ids, played)].filter(Boolean);
}

/** The one line the dash has room for. */
export const verdictLine = (scene: MotionScene, ids: PairIds, setup: MotionSetup, runs: MotionRuns): string => (scene === 'launch' ? startVerdictLine : gasVerdictLine)(ids, playedRuns(ids, runs, setup.alike));

/** The right panel: the result in full, what the drive alone gives, what else sets the two apart, and what is a guess. */
export function aboutHtml(scene: MotionScene, ids: PairIds, setup: MotionSetup, runs: MotionRuns | null): string {
  const p = (text: string): string => `<p>${esc(text)}</p>`;
  const list = (lines: readonly string[]): string => `<ul class="dlx-links">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  const tyres = runs ? tyresLine(scene, ids, runs) : null;
  const sources = sourcesOf(...ids.flatMap((id) => PAIR_EXTRAS[id] ?? []));
  return `<h3>${t('Що вийшло')}</h3>
    ${scene === 'corner' ? p(turnLine(setup)) : ''}
    ${runs ? resultLines(scene, ids, setup, runs).map((l, i) => (i === 0 ? `<p class="dlx-lead">${esc(l)}</p>` : p(l))).join('') : p(waiting())}
    ${tyres ? `<h3>${t('Що дає сам привід')}</h3>${p(tyres)}` : ''}
    <h3>${t('Чим іще вони різняться')}</h3>
    ${list(otherLines(ids))}
    <h3>${t('Чого модель не знає')}</h3>
    ${list(estimateLines(ids))}
    ${sources.length ? `<p class="note small">${t('Джерела: {links}', { links: numberedSources(sources) })}</p>` : ''}`;
}

// ---- The steps ----

export interface MotionStep {
  readonly id: 'slip' | 'clamp' | 'turn' | 'answer' | 'trails' | 'verdict' | 'tyres' | 'others';
  /** The run of the swap is played in this step. */
  readonly alike: boolean;
  words(ids: PairIds, setup: MotionSetup, runs: MotionRuns | null): DemoStep;
}

const step = (id: MotionStep['id'], title: () => string, text: (ids: PairIds, setup: MotionSetup, runs: MotionRuns) => string, alike = false): MotionStep => ({
  id, alike,
  words: (ids, setup, runs) => ({ title: title(), text: runs ? text(ids, setup, runs) : waiting() }),
});

const tyresStep = (scene: MotionScene): MotionStep => step('tyres', () => t('Що дає сам привід'), (ids, _, runs) => tyresLine(scene, ids, runs) ?? '', true);
const othersStep = step('others', () => t('Чим іще вони різняться'), (ids) => otherLines(ids).join(' '));

/** The steps of a scene for a pair: that of the tyres only where one of the two cars has two sizes. */
export function motionSteps(scene: MotionScene, ids: PairIds): readonly MotionStep[] {
  const last = [...(tyreSwap(ids) ? [tyresStep(scene)] : []), othersStep];
  if (scene === 'launch') {
    return [
      step('slip', () => t('Яка вісь зривається першою'), (pair, { surface }, { made }) => `${t('Дорога: {road}. Педаль і водій в обох однакові.', { road: surfaceName(surface).toLowerCase() })} ${pair.map((id, i) => slipLine(id, startOf(id, made[i]!, surface))).join(' ')}`),
      step('clamp', () => t('Коли підключається друга вісь'), (pair, { surface }, { made }) => [...pair.map((id, i) => clampLine(id, startOf(id, made[i]!, surface).halfS)), pedalLine(pair)].filter(Boolean).join(' ')),
      step('verdict', () => t('Хто попереду'), (pair, { surface }, { made }) => `${startVerdictLine(pair, made)} ${startWhyLine(pair, made, surface)}`),
      ...last,
    ];
  }
  return [
    step('answer', () => t('Куди веде газ'), (pair, setup, { made }) => `${turnLine(setup)} ${pair.map((id, i) => answerLine(id, made[i]!, gasOf(pair, made)[i]!)).join(' ')}`),
    step('verdict', () => t('Чи є різниця'), (pair, _, { made }) => `${gasVerdictLine(pair, made)} ${gasWhyLine(pair, made)}`.trimEnd()),
    step('trails', () => t('Сліди з однієї точки'), (pair, _, { made }) => trailLine(pair, made) || gasVerdictLine(pair, made)),
    ...last,
  ];
}
