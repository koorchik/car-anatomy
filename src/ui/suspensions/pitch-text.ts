// What the braking and acceleration scene says (suspensions plan, the pitch scene, steps 1–7): its numbers, the
// captions the model gives (anti-dive changes the pitch and not the transfer; where the inboard brakes react; what the
// propshaft's torque does on a live axle and on an independent rear), and the legends of the bars and the lines. Text
// only; every number comes from the scene's model.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { LOAD_SHARE } from '../../scene/palette.ts';
import { PITCH_COLORS } from '../../scene/suspension/pitch-model.ts';
import { DEG_PER_RAD, G } from '../../shared/units.ts';
import { rearSplitN, type PitchState } from '../../suspension/pitch.ts';
import type { RollRow } from './roll-text.ts';

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};
/** A percentage rounded to a whole number, with a true minus and never «−0». */
export const pct = (v: number): string => fmt(Math.round(v) + 0, 0);

/** The pedal as the tool's label says it: brake or throttle and the acceleration it gives. */
export function pedalLabel(ax: number): string {
  if (Math.abs(ax) < 0.005 * G) return t('відпущено');
  return ax < 0 ? t('гальмо, {value} g', { value: fmt(-ax / G, 2) }) : t('газ, {value} g', { value: fmt(ax / G, 2) });
}

/** What the numbers need besides the state. */
export interface PitchFacts {
  /** The textbook m·a_x·h/L at this acceleration, N. */
  textbookN: number;
  /** Anti percentages of the chassis shown (anti.ts): braking front and rear, drive front and rear. */
  braking: readonly [number, number];
  drive: readonly [number, number];
  driven: readonly [boolean, boolean];
}

/** The scene's numbers for one moment. */
export function pitchRows(s: PitchState, f: PitchFacts): RollRow[] {
  const braking = s.ax < -0.005 * G;
  const driving = s.ax > 0.005 * G;
  const rows: RollRow[] = [
    { id: 'ax', label: t('Поздовжнє прискорення'), value: t('{value} g', { value: signed(s.ax / G, 2) }) },
    {
      id: 'pitch',
      label: t('Тангаж кузова'),
      value: Math.abs(s.pitch * DEG_PER_RAD) < 0.005 ? '0°' : s.pitch > 0 ? t('{deg}°, ніс униз', { deg: fmt(s.pitch * DEG_PER_RAD, 2) }) : t('{deg}°, ніс угору', { deg: fmt(-s.pitch * DEG_PER_RAD, 2) }),
    },
    {
      id: 'transfer',
      label: t('Перенесення ваги'),
      value: t('{value} кН (m·a·h/L = {textbook} кН)', { value: fmt(Math.abs(s.transferN) / 1000, 2), textbook: fmt(Math.abs(f.textbookN) / 1000, 2) }),
    },
  ];
  if (!driving) {
    rows.push({ id: 'anti-dive', label: t('Антиклювання'), value: percentText(pct(f.braking[0])) });
    rows.push({ id: 'anti-lift', label: t('Антипідйом ззаду на гальмах'), value: percentText(pct(f.braking[1])) });
  }
  if (driving || !braking) {
    if (f.driven[1]) rows.push({ id: 'anti-squat', label: t('Антиприсідання'), value: percentText(pct(f.drive[1])) });
    if (f.driven[0]) rows.push({ id: 'anti-lift-front', label: t('Антипідйом спереду під газом'), value: percentText(pct(f.drive[0])) });
  }
  rows.push({
    id: 'axles',
    label: t('Колеса спереду / ззаду'),
    value: t('{front} / {rear} кН', { front: fmt((s.fz[0]! + s.fz[1]!) / 2000, 2), rear: fmt((s.fz[2]! + s.fz[3]!) / 2000, 2) }),
  });
  if (driving && f.driven[1]) {
    rows.push({
      id: 'rear-split',
      label: t('Заднє ліве / праве'),
      value: t('{left} / {right} кН', { left: fmt(s.fz[2]! / 1000, 2), right: fmt(s.fz[3]! / 1000, 2) }),
      alarm: Math.abs(rearSplitN(s)) > 100,
    });
  }
  if (s.shaftNm > 1) rows.push({ id: 'shaft', label: t('Момент карданного вала'), value: t('{value} Н·м', { value: fmt(s.shaftNm, 0) }) });
  return rows;
}

/** Step 3: what the anti-dive did, from the same car with none, at the same braking. */
export function antiCaption(a: { pct: number; pitch: number; pitchNone: number; transferN: number; transferNoneN: number }): string {
  return t('Антиклювання {pct} %: тангаж {p}°, без нього було б {p0}°. Перенесення ваги те саме, {tr} кН проти {tr0} кН: його задають маса, висота центра мас і база, а важелі лише вирішують, яку частину понесуть вони, а не пружини.', {
    pct: pct(a.pct),
    p: fmt(a.pitch * DEG_PER_RAD, 2),
    p0: fmt(a.pitchNone * DEG_PER_RAD, 2),
    tr: fmt(a.transferN / 1000, 2),
    tr0: fmt(a.transferNoneN / 1000, 2),
  });
}

/** Step 4: where the rear brakes' force reacts, with the anti-lift each way. */
export function inboardCaption(a: { live: boolean; inboard: boolean; outboardPct: number; inboardPct: number }): string {
  if (a.live) {
    return t('На нерозрізному мосту гальма біля диференціала крутяться разом із мостом, тож їхня сила, як і в колесах, іде від плями контакту: антипідйом той самий, {pct} %.', { pct: pct(a.outboardPct) });
  }
  if (Math.round(a.inboardPct) === Math.round(a.outboardPct)) {
    return t('Гальма біля диференціала віддають момент кузову через піввісі, і їхня сила йде від центра колеса, а гальма в колесах — від плями контакту. Тут це майже нічого не змінює, антипідйом ззаду {pct} % в обох випадках: важелі цієї осі в підйомі майже не повертають маточину, тож обидві лінії на вигляді збоку майже паралельні.', { pct: pct(a.inboard ? a.inboardPct : a.outboardPct) });
  }
  return a.inboard
    ? t('Гальма біля диференціала віддають момент кузову через піввісі, тож їхня сила йде від центра колеса: антипідйом ззаду {now} % замість {other} % з гальмами в колесах.', { now: pct(a.inboardPct), other: pct(a.outboardPct) })
    : t('Гальма в колесах тримає кулак, тож їхня сила йде від плями контакту: антипідйом ззаду {now} %. Біля диференціала було б {other} %.', { now: pct(a.outboardPct), other: pct(a.inboardPct) });
}

/** Steps 6 and 7: what the propshaft's torque does to the rear wheels of the car shown, under drive. `noShaft`: a
 *  rear-driven car with its engine by the driven axle, where no shaft runs along the car. */
export function shaftCaption(s: PitchState, noShaft = false): string {
  if (s.ax <= 0.005 * G) return '';
  if (noShaft) {
    return t('Двигун стоїть біля ведучих коліс, карданного вала вздовж авто немає: двигун і головна передача в одному агрегаті на кузові, і їхні реакції гасять одна одну там само. Ліве й праве заднє колесо навантажені однаково (різниця {n} Н).', {
      n: fmt(Math.abs(rearSplitN(s)), 0),
    });
  }
  if (s.shaftNm <= 1) return '';
  const split = rearSplitN(s);
  if (s.shaftOnAxle) {
    return t('Двигун крутить кардан за годинниковою стрілкою, якщо дивитися спереду. Його реакція ({nm} Н·м) кренить кузов в один бік, а шестерня головної передачі крутить балку моста в інший: праве заднє колесо навантажене на {n} Н менше за ліве. На мосту момент іде в балку.', {
      nm: fmt(s.shaftNm, 0),
      n: fmt(split, 0),
    });
  }
  return t('Реакція двигуна й реакція шестерні головної передачі ({nm} Н·м) обидві лягають на кузов і гасять одна одну: ліве й праве заднє колесо навантажені однаково (різниця {n} Н). Тут момент лишається в кузові.', {
    nm: fmt(s.shaftNm, 0),
    n: fmt(Math.abs(split), 0),
  });
}

/** The start's comparison (steps 6 and 7) at one acceleration: how much lighter the right rear is on each car. */
export function startLine(a: { g: number; live: string; liveN: number; independent: string; independentN: number }): string {
  return t('На старті з {g} g у {live} праве заднє колесо навантажене на {n} Н менше за ліве, у {ind} — на {m} Н.', {
    g: fmt(a.g, 1),
    live: a.live,
    n: fmt(a.liveN, 0),
    ind: a.independent,
    m: fmt(Math.abs(a.independentN), 0),
  });
}

/** The legend of the bars and of the side view's lines. */
export const pitchLegendHtml = (): string => `<ul class="susp-load-legend">
    <li><i style="--c: ${LOAD_SHARE.static}"></i>${t('навантаження в статиці')}</li>
    <li><i style="--c: ${LOAD_SHARE.geometric}"></i>${t('через важелі, миттєво (антигеометрія)')}</li>
    <li><i style="--c: ${LOAD_SHARE.elastic}"></i>${t('через пружини, лише коли є тангаж кузова')}</li>
    <li><i style="--c: ${LOAD_SHARE.unsprung}"></i>${t('непідресорені маси')}</li>
    <li><i style="--c: ${PITCH_COLORS.active}"></i>${t('лінія, вздовж якої зараз іде сила осі, і миттєвий центр на вигляді збоку')}</li>
    <li><i style="--c: ${PITCH_COLORS.passive}"></i>${t('друга лінія тієї самої осі')}</li>
    <li><i style="--c: ${PITCH_COLORS.full}"></i>${t('пунктир: куди мала б іти лінія для 100 % антигеометрії')}</li>
    <li><i style="--c: ${PITCH_COLORS.moment}"></i>${t('момент карданного вала: реакція на кузові й на балці моста')}</li>
  </ul>
  <p class="susp-note">${t('Стовпчик над колесом — навантаження шини: 1 кН = 40 мм. Лінії стоять збоку від лівих коліс. Сила від плями контакту йде вздовж першої лінії, коли її момент тримає кулак або балка моста (гальма в колесах, диференціал на мосту), а від центра колеса, коли момент іде в кузов (гальма біля диференціала, диференціал на кузові).')}</p>`;
