// The engineering level of the car builder (whole-car plan, constraints and diagnoses): nothing is forbidden, only
// explained. A factory build of every donor has no fatal diagnosis (tests/car-build). Each diagnosis reads a figure of
// a section's model (evaluate.ts); the thresholds are ours and named below.

import { factoryBrakes } from '../brake-designer/defaults.ts';
import { diagnoseBrakes, type BrakeDiagnosis } from '../brake-designer/diagnostics.ts';
import { SUMP_NAMES } from '../designer/lubrication.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { treadMarks } from '../tyres/warmth.ts';
import { TYRE_GROUPS, type TyreId } from '../vehicle/vehicle.ts';
import { donorName, FINDINGS } from '../data/brake-finding-words.ts';
import { brakesOfBuild, brakesOverRimMm } from './brakes.ts';
import type { CarPerformance } from './evaluate.ts';
import type { ResolveNote } from './resolve.ts';
import type { DiameterBound } from './tyres.ts';
import { archTrouble } from './wheel-arch.ts';
import type { CarId } from '../data/ids.ts';

export type Severity = 'fatal' | 'warning' | 'note';

export interface CarDiagnostic {
  id: string;
  severity: Severity;
  title: string;
  text: string;
  fix?: string;
  /** Where the site shows it: the timed laps on these tyres. */
  link?: { to: 'attack'; type: TyreId; car: CarId };
}

/** Thresholds [ours]. @source vehicle/build-thresholds */
export const CAR_LIMITS = {
  /** Peak torque over the donor engine's that its gearbox stops being "made for". */
  torqueRatio: 1.3,
  /** Driven wheels spinning at full throttle past this speed in the low gears, km/h, are worth a word. */
  spinKmh: 40,
  /** ... and past the donor's own by this much, a warning. */
  spinWorseKmh: 20,
  /** Body ride frequency off the donor's by this share. */
  rideShare: 0.1,
  /** Weight on the front axle moved by this many points. */
  frontShare: 0.04,
};

const n0 = (v: number): string => Math.round(v).toLocaleString(numberLocale);
const n1 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const n2 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 2, minimumFractionDigits: 2 });

const GEARBOX_ORDER = { solid: 0, rated: 1, short: 2, doomed: 3 } as const;
const ENGINE_ORDER = { solid: 0, sport: 1, race: 2, oneshot: 3, doomed: 4 } as const;

/** Why the diameters of the two axles may part by this much and no further, by what stands between them. */
export const DIAMETER_WHY: Record<DiameterBound['by'], (percent: string) => string> = {
  'centre-gears': (n) => t('Між осями стоять шестерні, тож діаметри передніх і задніх шин мають збігатися з точністю до {n} %: інакше міжосьовий диференціал крутився б увесь час.', { n }),
  dog: (n) => t('Осі з’єднує кулачкова муфта, тож діаметри передніх і задніх шин мають збігатися з точністю до {n} %: інакше вали приводу закручувало б.', { n }),
  decoupler: (n) => t('Другу вісь від’єднує муфта, тож діаметри передніх і задніх шин мають збігатися з точністю до {n} %: інакше вона не ввімкнулася б на ходу.', { n }),
  clutch: (n) => t('Осі з’єднує муфта, тож діаметри передніх і задніх шин мають збігатися з точністю до {n} %: інакше вона ковзала б і грілася.', { n }),
};

/** What resolveBuild had to change, in words. */
export function noteText(n: ResolveNote): { title: string; text: string } {
  switch (n.id) {
    case 'donor':
      return { title: t('Такого авто немає'), text: t('У посиланні вказано авто «{id}», якого немає серед донорів. Збірка починається з Civic Type R.', { id: n.asked }) };
    case 'engine':
      return { title: t('Такого двигуна немає'), text: t('Двигуна «{id}» немає в каталозі, тож в авто стоїть його заводський.', { id: n.asked }) };
    case 'gearbox':
      return { title: t('Такої коробки немає'), text: t('Коробки «{id}» немає серед тих, що пасують цьому авто, тож стоїть його заводська.', { id: n.asked }) };
    case 'gearbox-type':
      // Only one pair of kinds has a reason that short: the others differ in more than where the final drive sits.
      return n.asked === 'transaxle' && n.donor === 'layshaft'
        ? { title: t('Коробку замінено'), text: t('Двовальна коробка з головною передачею в картері не підходить до поздовжнього двигуна спереду: лишається заводська.') }
        : { title: t('Коробку замінено'), text: t('Коробка такої будови цьому авто не підходить: лишається заводська.') };
    case 'gearbox-axis':
      return n.donor === 'transverse'
        ? { title: t('Коробку замінено'), text: t('Коробка для поздовжнього двигуна не підходить до поперечного: лишається заводська.') }
        : { title: t('Коробку замінено'), text: t('Коробка для поперечного двигуна не підходить до поздовжнього: лишається заводська.') };
    case 'suspension':
      return { title: t('Такої підвіски немає'), text: t('Підвіски «{id}» немає в каталозі, тож стоїть заводська підвіска авто.', { id: n.asked }) };
    case 'tyre':
      return { title: t('Шини не прочитано'), text: t('Розмір шин у посиланні не вдалося прочитати, тож стоять шини авто.') };
    case 'tyre-diameter': {
      const share = (n.share * 100).toLocaleString(numberLocale, { maximumFractionDigits: 2 });
      return { title: t('Шини двох осей не підходять одна до одної'), text: DIAMETER_WHY[n.by](share) };
    }
    case 'driveline':
      return { title: t('Привід не прочитано'), text: t('Привід у посиланні не вдалося прочитати, тож авто їде зі своїм.') };
    case 'driveline-donor':
      return { title: t('Привід не підійшов'), text: t('Привід із посилання зроблено для іншого авто, тож це авто лишається зі своїм.') };
    case 'brakes':
      return { title: t('Гальма не прочитано'), text: t('Не вдалося прочитати гальма з посилання, тож в авто лишилися його власні.') };
    case 'brakes-donor':
      return { title: t('Гальма іншого авто'), text: t('Гальма зроблено для {car}, тож їх підігнано під ободи цього авто.', { car: donorName(n.made) }) };
    case 'lubrication-rotary':
      return { title: t('Картер не змінюється'), text: t('Модель картера охоплює лише поршневі двигуни, тож роторний лишається зі своїм мащенням.') };
  }
}

const RANK: Record<Severity, number> = { fatal: 0, warning: 1, note: 2 };

/**
 * By how much more of its own figure a finding that the donor has too becomes news [ours]: a part of it, or so many g of
 * the critical deceleration, which may stand near 0.
 * @source brakes/worse-finding
 */
const WORSE_BY = 0.2;
/** @source brakes/worse-finding */
const REAR_FIRST_WORSE_G = 0.1;

/** Whether the build's brakes do the same wrong no worse than the donor's: as severe, and by a figure near the donor's. */
function asBefore(now: BrakeDiagnosis, was: BrakeDiagnosis): boolean {
  if (was.id !== now.id || was.values.axle !== now.values.axle || was.values.circuit !== now.values.circuit || RANK[was.severity] > RANK[now.severity]) return false;
  const grows = (key: string): boolean => now.values[key]! <= was.values[key]! * (1 + WORSE_BY);
  const falls = (key: string): boolean => now.values[key]! >= was.values[key]! * (1 - WORSE_BY);
  switch (now.id) {
    case 'rear-first':
      return now.values.z! >= was.values.z! - REAR_FIRST_WORSE_G;
    case 'weak':
    case 'no-booster':
    case 'one-circuit':
      return grows('metres');
    case 'pedal-heavy':
    case 'axle-weak':
      return falls('g');
    case 'fade':
    case 'pedal-fade':
      return grows('times');
    case 'disc-hot':
    case 'track-hot':
      return grows('temp');
    case 'descent-lost':
      return falls('after');
    case 'parking':
    case 'parking-tyres':
      return falls('grade');
    case 'pedal-long':
    case 'fluid-boils':
    case 'self-lock':
      return true;
  }
}

/** What the brake designer finds in the build's brakes and does not find, or finds clearly milder, in the donor's own on the donor as made. */
export function newFindings({ build, donor, brakes, donorBrakes }: Pick<CarPerformance, 'build' | 'donor' | 'brakes' | 'donorBrakes'>): BrakeDiagnosis[] {
  if (brakes === donorBrakes) return [];
  const known = diagnoseBrakes(factoryBrakes(donor.id), donorBrakes);
  const found = diagnoseBrakes(brakesOfBuild(build), brakes);
  return found.filter((f) => !known.some((k) => asBefore(f, k)));
}

export function diagnoseBuild(p: CarPerformance): CarDiagnostic[] {
  const out: CarDiagnostic[] = [];
  const add = (id: string, severity: Severity, title: string, text: string, fix?: string, link?: CarDiagnostic['link']): void => {
    out.push({ id, severity, title, text, fix, ...(link ? { link } : {}) });
  };

  for (const n of p.notes) {
    const { title, text } = noteText(n);
    add(`resolve-${n.id}`, 'note', title, text);
  }

  // The engine itself, as the engine designer judges it.
  const engineVerdict = p.engine.reliability.verdict;
  if (engineVerdict === 'doomed') {
    add('engine-doomed', 'fatal', t('Двигун не переживе першого повного газу'), t('Конструктор двигуна виносить йому вирок «{verdict}»: {part}.', { verdict: p.engine.reliability.verdictName, part: p.engine.reliability.worst.name }), t('Виправ двигун у конструкторі двигуна.'));
  } else if (ENGINE_ORDER[engineVerdict] >= ENGINE_ORDER.oneshot) {
    add('engine-oneshot', 'warning', t('Двигун витримає лише кілька хвилин повного газу'), t('Конструктор двигуна виносить йому вирок «{verdict}»: {part}.', { verdict: p.engine.reliability.verdictName, part: p.engine.reliability.worst.name }));
  }

  // Does it fit the bay.
  const over = p.fit.overMm;
  const sides: Array<[number, (mm: string) => string]> = [
    [Math.max(over.front, over.rear), (mm) => t('Двигун на {mm} мм довший за моторний відсік уздовж авто.', { mm })],
    [Math.max(over.left, over.right), (mm) => t('Двигун на {mm} мм ширший за моторний відсік.', { mm })],
    [over.top, (mm) => t('Двигун на {mm} мм вищий за моторний відсік: він стирчить крізь капот.', { mm })],
    [over.bottom, (mm) => t('Двигун на {mm} мм опускається нижче моторного відсіку.', { mm })],
  ];
  const worst = sides.reduce((a, b) => (b[0] > a[0] ? b : a));
  if (worst[0] > 0) {
    add('fit', 'warning', t('Двигун не вміщується'), `${worst[1](n0(worst[0]))} ${t('Габарит без колекторів і навісного обладнання, тож насправді місця треба ще більше.')}`, t('Інше авто-донор або менший двигун.'));
  }
  if (p.fit.clearanceMm < 0) {
    add('clearance', 'warning', t('Піддон нижче за просвіт'), t('Найнижча точка двигуна на {mm} мм нижче за дорожній просвіт авто.', { mm: n0(-p.fit.clearanceMm) }), t('Сухий картер, у нього мілкий піддон.'));
  }

  // The gearbox behind it.
  const gr = p.gearboxReliability;
  if (gr.verdict === 'doomed') {
    add('gearbox-doomed', 'fatal', t('Коробка не витримає цього двигуна'), t('Конструктор коробки виносить їй вирок «{verdict}»: {part}.', { verdict: gr.verdictName, part: gr.worst.name }), t('Міцніша коробка або двигун з меншим моментом.'));
  } else if (GEARBOX_ORDER[gr.verdict] > GEARBOX_ORDER[p.donorGearboxVerdict]) {
    add('gearbox-worse', 'warning', t('Коробці важче, ніж із заводським двигуном'), t('Конструктор коробки виносить їй вирок «{verdict}»: {part}.', { verdict: gr.verdictName, part: gr.worst.name }));
  }
  const ratio = p.engine.peakNm / p.engine.donorPeakNm;
  if (p.gearboxKind === 'donor' && ratio > CAR_LIMITS.torqueRatio) {
    add('torque', 'warning', t('Момент вищий за той, під який зроблено коробку'), t('Момент двигуна {nm} Н·м у {k} раза вищий, ніж у заводського двигуна цього авто ({donor} Н·м).', { nm: n0(p.engine.peakNm), k: n1(ratio), donor: n0(p.engine.donorPeakNm) }));
  }
  if (p.gearbox.clutch.margin < 1) {
    add('clutch', 'warning', t('Зчеплення ковзатиме на повному газі'), t('Зчеплення тримає {cap} Н·м, а двигун дає {nm} Н·м.', { cap: n0(p.gearbox.clutch.staticNm), nm: n0(p.engine.peakNm) }), t('Більше зусилля притискання або більший диск у конструкторі коробки.'));
  }

  // Grip at the launch.
  const spin = p.spinKmh;
  if (spin > CAR_LIMITS.spinKmh) {
    const axle = p.car.drive === 'fwd' ? t('Передні колеса') : p.car.drive === 'rwd' ? t('Задні колеса') : t('Усі колеса');
    const donorSpin = p.donorSpinKmh;
    add('wheelspin', spin > donorSpin + CAR_LIMITS.spinWorseKmh ? 'warning' : 'note', t('Колеса буксують'), t('{axle} буксують на першій передачі на повному газі до {kmh} км/год.', { axle, kmh: n0(spin) }), t('Ширші або липкіші шини, довша перша передача.'));
  }

  // The body on its springs.
  if (p.chassis && p.donorChassis) {
    const names = [t('Передня'), t('Задня')];
    p.chassis.axles.forEach((a, k) => {
      const before = p.donorChassis!.axles[k]!.rideHz;
      if (Math.abs(a.rideHz / before - 1) > CAR_LIMITS.rideShare) {
        const title = a.rideHz < before ? t('Пружини підібрано під легше авто') : t('Пружини підібрано під важче авто');
        add(`ride-${k}`, 'note', title, t('{axle} вісь: кузов коливається з частотою {hz} Гц замість {was} Гц.', { axle: names[k]!, hz: n1(a.rideHz), was: n1(before) }), t('Підбери пружини в конструкторі підвіски.'));
      }
    });
  } else if (!p.chassis) {
    add('no-chassis', 'note', t('Немає моделі підвіски'), t('Для цієї підвіски ще немає моделі, тож гальмування й поворот не пораховано.'));
  }
  if (Math.abs(p.frontShare - p.donor.body.frontShare) > CAR_LIMITS.frontShare) {
    add('balance', 'note', t('Розподіл маси змінився'), t('На передню вісь припадає {now} % ваги замість {was} %.', { now: n0(p.frontShare * 100), was: n0(p.donor.body.frontShare * 100) }));
  }

  // The tyres.
  for (const { axle, where, by } of archTrouble(p.donor, p.car.tyre)) {
    const front = axle === 'front';
    const mm = n0(by);
    const text = where === 'outside'
      ? front ? t('Передня шина на {mm} мм виступає за бік кузова.', { mm }) : t('Задня шина на {mm} мм виступає за бік кузова.', { mm })
      : front ? t('Передній шині бракує в арці {mm} мм, коли підвіска стискається або кермо вивернуто до упору.', { mm }) : t('Задній шині бракує в арці {mm} мм, коли підвіска стискається.', { mm });
    add(`arch-${axle}`, 'warning', t('Шина не вміщується в арку'), `${text} ${t('У 3D арку вирізано під нову шину, а в справжньому кузові її довелося б розширювати. Геометрія підвіски типова, тож це оцінка.')}`, where === 'outside' ? t('Вужча шина.') : t('Вужча шина або нижчий профіль.'));
  }
  if ((TYRE_GROUPS.winter as readonly TyreId[]).includes(p.car.tyre.id)) {
    const { id } = p.car.tyre;
    add('tyre-heat', 'note', t('Зимові шини на колі перегріваються'), t('У теплий день їхня гума вже на першому колі нагрівається понад {to} °C, верхню межу найкращого зчеплення, і кожне наступне коло повільніше. Це оцінка моделі нагріву, а час кола тут пораховано без нагріву.', { to: n0(treadMarks(id).to) }), undefined, { to: 'attack', type: id, car: p.donor.id });
  }

  // The brakes, as the brake designer judges them, but for what it says of the donor as made.
  for (const f of newFindings(p)) {
    const { title, text, fix } = FINDINGS[f.id];
    add(['brakes', f.id, ...(f.values.axle === undefined ? [] : [f.values.axle])].join('-'), f.severity, title(f.values), text(f.values), fix?.(f.values));
  }
  brakesOverRimMm(p.build, p.car).forEach((over, k) => {
    if (over > 0) add(`brakes-rim-${k}`, 'warning', k ? t('Заднє гальмо не вміщується в обід') : t('Переднє гальмо не вміщується в обід'), t('Воно на {mm} мм більше, ніж уміщується в обід вибраних шин.', { mm: n0(Math.ceil(over)) }), t('Більший обід або менший диск чи барабан.'));
  });

  // Gearing.
  // An ideal box puts v_max at the engine's peak power: where that is the rev limit, the limiter is the best there is.
  // The advice is the gearbox model's own (vmax-cure.ts); one the car cannot go faster by is none, and then the limiter
  // costs nothing either.
  const cure = p.gearbox.vmaxCure;
  if (cure && p.gearboxKind !== 'ideal') {
    const { final, ratio } = cure;
    const fix = final
      ? t('Головна передача {ratio} дасть близько {kmh} км/год.', { ratio: n2(final.value), kmh: n0(final.kmh) })
      : t('Передатне число {ratio} на {gear}-й передачі дасть близько {kmh} км/год: змінити його можна в конструкторі коробки.', { ratio: n2(ratio!.value), gear: ratio!.gear, kmh: n0(ratio!.kmh) });
    const values = { kmh: n0(p.vmaxKmh), gear: p.vmaxGear, next: p.vmaxGear + 1 };
    if (p.vmaxGear < p.gearbox.gears.length) add('gap', 'note', t('Вища передача задовга для двигуна'), t('На {gear}-й передачі двигун упирається у відсічку на {kmh} км/год, а на {next}-й йому не вистачає тяги, щоб їхати швидше.', values), fix);
    else add('limiter', 'note', t('Найвища передача впирається у відсічку'), t('На {kmh} км/год двигун доходить до межі обертів раніше, ніж опір повітря зупиняє розгін.', values), fix);
  }
  if (p.donorLimitKmh !== null) {
    add('donor-limit', 'note', t('Обмежувач швидкості не перенесено'), t('Заводське авто обмежене на {kmh} км/год електронікою; збірка показує, скільки дозволяє сам опір повітря.', { kmh: n0(p.donorLimitKmh) }));
  }
  if (p.build.lubrication) {
    const sump = SUMP_NAMES[p.build.lubrication.sump];
    const where =
      p.fit.crankDropMm > 0
        ? t('У двигуні {sump}: піддон мілкіший, тож двигун сидить на {mm} мм нижче.', { sump, mm: n0(p.fit.crankDropMm) })
        : t('У двигуні {sump}.', { sump });
    const cg = p.cgShiftMm;
    const height = cg < 0 ? t('Центр мас опустився на {mm} мм.', { mm: n0(-cg) }) : cg > 0 ? t('Центр мас піднявся на {mm} мм.', { mm: n0(cg) }) : '';
    add('sump', 'note', t('Інший картер'), height ? `${where} ${height}` : where);
  }

  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
