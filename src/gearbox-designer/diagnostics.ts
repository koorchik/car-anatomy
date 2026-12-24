// The gearbox designer's figures in plain words (gearbox plan, reliability and diagnoses; stage K9b): what goes
// wrong, why, and what would help. Nothing here forbids a design; a fatal one is only told so. The catalogue's
// factory boxes get no fatal diagnosis (tests/gearbox-designer 4).

import { helixForCentre } from '../drivetrain/gear-geometry.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { Degrees, Millimetres } from '../shared/units.ts';
import { CLUTCH_MARGIN } from './clutch.ts';
import type { GearboxDesign } from './design.ts';
import type { GearboxPerformance } from './evaluate.ts';
import { countedLoad, FATAL_STARTS, OVER_LOAD, RECONSTRUCTED_SPREAD, startsText, teethFix, worstGear, type GearboxReliability } from './reliability.ts';
import { startsAt } from './strength.ts';
import { SLOW_SYNC_S } from './synchro.ts';
import { whineDb } from './mesh-sound.ts';
import { undercutLimit } from './teeth.ts';
import { designBuild } from './to-spec.ts';

export type GearboxSeverity = 'fatal' | 'warning' | 'note';

export interface GearboxDiagnostic {
  id: string;
  severity: GearboxSeverity;
  title: string;
  text: string;
  fix?: string;
}

/** Under this many full-throttle starts the teeth «will break»; above it they last a limited time [estimate]. */
const FEW_STARTS = 1000;
/** Grade a first gear must pull away on, per cent (gearbox plan). @source gearboxes/start-grade */
export const START_GRADE_PCT = 15;
/** Top gear counts as an overdrive when its speed at the rev limit is this much above v_max [estimate]. @source gearboxes/verdicts */
const OVERDRIVE_SHARE = 1.1;
/** NASA's helical base pair (20°; ε_α 1.38 and ε_β 1.25 by TM-106647, table 1) by the overlap law, dB (research §18.1). @source gearboxes/helical-base-noise */
const HELICAL_BASE_DB = whineDb({ epsAlpha: 1.38, epsBeta: 1.25 });

const n0 = (v: number): string => Math.round(v).toLocaleString(numberLocale);
const n1 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const n2 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const pair = (teeth: readonly number[]): string => teeth.join('/');

/** @source gearboxes/verdicts */
export function diagnoseGearbox(d: GearboxDesign, perf: GearboxPerformance, rel: GearboxReliability): GearboxDiagnostic[] {
  const out: GearboxDiagnostic[] = [];
  const add = (id: string, severity: GearboxSeverity, title: string, text: string, fix?: string): void => {
    out.push({ id, severity, title, text, fix });
  };

  // Teeth.
  const guess = (gear: number): boolean => perf.reconstructed[gear - 1] ?? false;
  const weakest = perf.strength.find((g) => g.gear === rel.weakestGear);
  const flank = worstGear(perf, 'contact');
  // Teeth the site reconstructed for a real box: how long they would last says nothing about the box.
  if (weakest && weakest.weakest && guess(weakest.gear) && countedLoad(weakest.bending, true) > OVER_LOAD) {
    add(
      'teeth-break',
      rel.verdict === 'doomed' && rel.worst.id === 'teeth' ? 'fatal' : 'warning',
      t('Зубцям {gear}-ї передачі цього забагато', { gear: weakest.gear }),
      t('Пара {teeth} навантажена на {pct} % від межі. Розміри зубців реконструйовано, тож це лише приблизна оцінка, але запасу на таке перевантаження серійна коробка навряд чи має.', { teeth: pair(weakest.weakest.teeth), pct: n0(weakest.bending * 100) }),
      teethFix(perf, weakest.gear),
    );
  } else if (weakest && weakest.weakest && guess(weakest.gear) && Math.max(weakest.bending, flank.contact) > OVER_LOAD) {
    add('teeth-guess', 'note', t('Запас міцності зубців відомий лише приблизно'), t('Виробник не публікує всіх розмірів зубців цієї коробки, тож ми реконструювали їх під опубліковані числа. Найбільше навантаження тут {pct} %, але до {spread} % це може бути похибка реконструкції, а не слабка коробка.', {
      pct: n0(Math.max(weakest.bending, flank.contact) * 100), spread: n0(RECONSTRUCTED_SPREAD * 100),
    }));
  } else if (weakest && weakest.bending > OVER_LOAD && weakest.weakest) {
    const starts = startsAt(weakest.bending);
    const at = { teeth: pair(weakest.weakest.teeth), starts: startsText(starts), pct: n0(weakest.bending * 100) };
    add(
      'teeth-break',
      starts < FATAL_STARTS ? 'fatal' : 'warning',
      starts < FEW_STARTS ? t('Зубці {gear}-ї передачі зламаються', { gear: weakest.gear }) : t('Ресурс зубців {gear}-ї передачі обмежений', { gear: weakest.gear }),
      starts < 1.5
        ? t('На повному газі пара {teeth} зламається з першого ж старту: корінь зубця навантажено на {pct} % від межі.', at)
        : t('На повному газі пара {teeth} витримає близько {starts} стартів: корінь зубця навантажено на {pct} % від межі.', at),
      teethFix(perf, weakest.gear),
    );
  }
  if (countedLoad(flank.contact, guess(flank.gear)) > OVER_LOAD) {
    add('pitting', 'warning', t('Поверхня зубців викришиться'), t('На {gear}-й передачі тиск на робочій поверхні — {pct} % від межі: з часом на ній з’являться раковини.', { gear: flank.gear, pct: n0(flank.contact * 100) }), t('Ширший зубець або більша міжосьова відстань.'));
  }

  // Clutch.
  const c = perf.clutch;
  if (c.margin < 1) {
    add('clutch-slips', 'fatal', t('Зчеплення ковзає на піковому моменті'), t('Воно тримає {capacity} Н·м, а двигун дає {torque}: на повному газі диск проковзує й горить.', { capacity: n0(c.staticNm), torque: n0(perf.peakTorqueNm) }), t('Більший диск, сильніше притискання, другий диск або керамічна накладка.'));
  } else if (c.margin < CLUTCH_MARGIN) {
    add('clutch-margin', 'warning', t('Зчеплення без запасу'), t('Запас лише {margin} при звичних 1,2–1,5: зношений диск почне проковзувати.', { margin: n2(c.margin) }), t('Більший диск або сильніше притискання.'));
  }

  const heat = rel.items.find((i) => i.id === 'clutchHeat');
  if (heat && heat.load > 1 && c.margin >= 1) add('clutch-heat', 'warning', t('Зчеплення перегрівається під час рушання'), heat.detail, heat.fix);

  // Synchronisers.
  // A dual-clutch box pre-selects the next gear long before the shift: nobody waits for its synchroniser.
  const slow = (direction: 'up' | 'down') =>
    d.type === 'dct' ? null : perf.synchro.shifts.filter((s) => !s.fails && s.direction === direction && s.timeS > SLOW_SYNC_S[direction]).sort((a, b) => b.timeS - a.timeS)[0] ?? null;
  const up = slow('up');
  if (up) {
    add('sync-slow', 'warning', t('Синхронізатор {from}→{to} не встигає', { from: up.from, to: up.to }), t('На межі обертів він вирівнює швидкості {ms} мс: водієві доводиться тиснути на важіль і чекати.', { ms: n0(up.timeS * 1000) }), t('Більше конусів, матеріал із більшим тертям, менший кут конуса або більша сила на важелі.'));
  }
  const down = slow('down');
  if (down) {
    add('sync-slow-down', 'warning', t('Синхронізатор {from}→{to} не встигає', { from: down.from, to: down.to }), t('Під час перемикання вниз він розкручує вхідний вал {s} с, бо опір оливи йому заважає: водієві доводиться довго тиснути на важіль.', { s: n1(down.timeS) }), t('Підгазовка перед вмиканням, більше конусів, матеріал із більшим тертям або більша сила на важелі.'));
  }
  const stuck = perf.synchro.shifts.filter((s) => s.fails);
  if (stuck.length) {
    add('sync-drag', 'warning', t('Синхронізатор не розкручує вал'), t('Під час перемикання вниз {shifts} опір прокручування в коробці гальмує вхідний вал сильніше, ніж його розкручує конус: без підгазовки передача не ввімкнеться.', {
      shifts: stuck.map((s) => `${s.from}→${s.to}`).join(', '),
    }), t('Більше конусів, менший кут конуса або більша сила на важелі.'));
  }
  const hot = perf.synchro.shifts.filter((s) => !s.fails && s.load > 1);
  if (hot.length) {
    const s = hot.reduce((w, x) => (x.load > w.load ? x : w), hot[0]!);
    add('sync-hot', 'warning', t('Синхронізатор перегрівається'), t('Перемикання {from}→{to} дає на конусі {energy} Дж/мм² і {power} Вт/мм²: більше, ніж витримує така накладка.', { from: s.from, to: s.to, energy: n2(s.energyJPerMm2), power: n2(s.powerWPerMm2) }), d.synchroMaterial === 'carbon' ? t('Більше конусів або ближчі числа передач.') : t('Більше конусів, вуглецеве покриття або ближчі числа передач.'));
  }
  if (perf.synchro.blocking < 1) {
    add('sync-crunch', 'warning', t('Кільце не блокує муфту'), t('Фаски провертають кільце раніше, ніж швидкості зрівняються (запас блокування {margin}): передачі вмикаються з хрускотом.', { margin: n2(perf.synchro.blocking) }), t('Тупіший кут даху фасок, менший кут конуса або матеріал із більшим тертям.'));
  }
  if (perf.synchro.sticks) {
    add('sync-sticks', 'warning', t('Кільце прилипає до конуса'), t('Кут конуса замалий для такого тертя: після перемикання кільце не відходить і гальмує шестерню.'), t('Більший кут конуса.'));
  }

  // Ratios and the car.
  const out1 = perf.shifts.filter((s) => !s.inBand);
  if (out1.length) {
    add('band', 'note', t('Двигун випадає зі смуги потужності'), t('Після перемикання {shifts} оберти падають нижче {rpm} об/хв, де двигун ще дає 85 % піку.', {
      shifts: out1.map((s) => `${s.from}→${s.to}`).join(', '), rpm: n0(perf.powerBand[0]),
    }), t('Більше передач або ближчі числа нижчих передач.'));
  }
  if (perf.startGradePct < START_GRADE_PCT) {
    const cause = {
      ratio: { title: t('Перша задовга'), fix: t('Коротша перша або головна передача.') },
      clutch: { title: t('Зчеплення заслабке, щоб рушити на підйомі'), fix: t('Більший диск, сильніше притискання або накладка з більшим тертям.') },
      grip: { title: t('Шини не дають рушити на підйомі'), fix: t('Шини з більшим тертям або більше ваги на ведучій осі.') },
    }[perf.startGradeLimit];
    add('start-grade', 'warning', cause.title, t('Рушити вдасться на ухилі щонайбільше {pct} %, а не {need} %.', { pct: n0(perf.startGradePct), need: START_GRADE_PCT }), cause.fix);
  }
  const top = perf.gears[perf.gears.length - 1]!;
  // Where the gearing leaves speed on the table, the model names the number that takes it (vmax-cure.ts). On the limiter
  // with nothing to gain the car is as fast as its power, and the gears past that one are overdrives.
  const cure = perf.vmaxCure;
  const cured = cure && [
    cure.ratio && t('Число {ratio} на {gear}-й передачі дасть близько {kmh} км/год.', { ratio: n2(cure.ratio.value), gear: cure.ratio.gear, kmh: n0(cure.ratio.kmh) }),
    cure.final && t('Головна передача {ratio} дасть близько {kmh} км/год.', { ratio: n2(cure.final.value), kmh: n0(cure.final.kmh) }),
  ].filter(Boolean).join(' ');
  if (cured && perf.vmaxGear < perf.gears.length) {
    add('gap', 'note', t('Вищі передачі задовгі'), t('Найбільша швидкість {kmh} км/год — на {gear}-й, на відсічці. На вищих передачах двигуну не вистачає тяги, щоб їхати швидше.', { kmh: n0(perf.vmaxKmh), gear: perf.vmaxGear }), cured);
  } else if (cured) {
    add('limiter', 'note', t('Найвища передача впирається у відсічку'), t('На {kmh} км/год двигун уже на межі обертів, хоча опір ще дозволив би їхати швидше.', { kmh: n0(perf.vmaxKmh) }), cured);
  } else if (perf.vmaxGear < perf.gears.length || top.kmhAtLimit > perf.vmaxKmh * OVERDRIVE_SHARE) {
    add('overdrive', 'note', t('Найвища передача — овердрайв'), t('Найбільша швидкість {kmh} км/год на {gear}-й, а найвища передача до межі обертів не доходить: вона для тихої їзди на трасі.', { kmh: n0(perf.vmaxKmh), gear: perf.vmaxGear }));
  }

  // A dog box's drum.
  if (d.type === 'dog') {
    add('no-reverse', 'note', t('Заднього ходу немає'), t('Барабан цієї кулачкової коробки, як у мотоцикла, має лише нейтраль і передачі вперед.'));
  }

  // Teeth as cut.
  const { box, teeth } = designBuild(d);
  const forwardMeshes = new Set<number>();
  for (let k = 1; k <= d.gears; k++) for (const j of box.states.find((s) => s.name === String(k))?.loaded ?? []) forwardMeshes.add(j);
  const spur = [...forwardMeshes].filter((j) => !box.meshes[j]!.bevel && box.meshes[j]!.geometry.a.beta === 0);
  if (spur.length) {
    const loudest = Math.max(...perf.tones.flatMap((g) => g.meshes.map((m) => m.db)));
    add('spur-whine', 'note', t('Прямозубі шестерні завивають'), t('Зачеплення без нахилу зубців дзвенить на частоті зубців, на {db} дБ гучніше за звичайну косозубу пару.', { db: n1(loudest - HELICAL_BASE_DB) }));
  }
  const pairs = [teeth.main, ...teeth.speeds].filter((p) => p !== null);
  const shifted = pairs.filter((p) => {
    const small = p.teeth[0] <= p.teeth[1] ? 0 : 1;
    const helix = helixForCentre(Millimetres(d.centreMm), Millimetres(p.module), p.teeth[0], p.teeth[1], Degrees(d.pressureAngle), p.shift[0] + p.shift[1]);
    return p.shift[small] > 0 && undercutLimit(p.teeth[small], Number.isFinite(helix) ? helix : 0, d.pressureAngle) > 0;
  });
  if (shifted.length) {
    add('undercut', 'note', t('Підрізання виправлено зміщенням профілю'), t('У пар {pairs} інструмент підрізав би зубці малої шестерні біля основи, тому його відсунуто: зубець товщий біля кореня.', { pairs: shifted.map((p) => pair(p.teeth)).join(', ') }));
  }
  const shared = pairs.filter((p) => !p.coprime);
  if (shared.length) {
    add('hunting', 'note', t('Зубці пари мають спільний дільник'), t('У пар {pairs} кожен зубець зустрічає лише частину зубців другої шестерні, тому вони зношуються нерівномірно.', { pairs: shared.map((p) => pair(p.teeth)).join(', ') }), t('Змінити кількість зубців на одиницю.'));
  }

  const order: Record<GearboxSeverity, number> = { fatal: 0, warning: 1, note: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
