// What the self-servo scene tells beside its picture: the left panel, the names of the two shoes and what the drum does
// to each. Every number comes from the result of the setup (servo-setup.ts); only the words are written here.

import { C_STAR_MAX, clampArea } from '../../brakes/friction.ts';
import { SERVO_KINDS, type ServoKind } from '../../brakes/servo.ts';
import type { SlopeOutcome } from '../../brakes/slope.ts';
import { t } from '../../i18n/t.ts';
import { TRAVEL_SCALE } from '../../scene/brakes/drum-layout.ts';
import { SHOE_FORCE } from '../../scene/palette.ts';
import type { SceneHost } from './scene.ts';
import { GRAB, GRAB_PCT, muOf, type ServoResult, type ServoRig, type ServoSetup } from './servo-setup.ts';
import { num } from './words.ts';

/** The layouts of a drum's shoes, and the disc they are set against. */
export const servoName = (id: ServoKind): string =>
  ({
    simplex: () => t('Симплекс'),
    duplex: () => t('Дуплекс'),
    'duo-servo': () => t('Duo-servo'),
    disc: () => t('Диск'),
  })[id]();

/** What the drum does to a shoe: pulls it on, throws it off, or neither, as a disc. */
export type Pull = 'on' | 'off' | 'none';

export function pullOf(kind: ServoKind, forward: boolean, shoe: 0 | 1): Pull {
  if (kind === 'disc') return 'none';
  if (kind === 'duo-servo') return 'on';
  if (kind === 'duplex') return forward ? 'on' : 'off';
  return (shoe === 0) === forward ? 'on' : 'off';
}

/** The two shoes, or the disc's pads, as the dash names them. */
export function shoeNames(kind: ServoKind, forward: boolean): readonly [string, string] {
  if (kind === 'disc') return [t('Внутрішня колодка'), t('Зовнішня колодка')];
  if (kind === 'duo-servo') return forward ? [t('Передня, перша'), t('Задня, друга')] : [t('Передня, друга'), t('Задня, перша')];
  const word = (shoe: 0 | 1): string => (pullOf(kind, forward, shoe) === 'on' ? (shoe === 0 ? t('Передня, набіжна') : t('Задня, набіжна')) : shoe === 0 ? t('Передня, збіжна') : t('Задня, збіжна'));
  return [word(0), word(1)];
}

const swatch = (color: string, text: string): string => `<li><i class="brk-key" data-shape="line" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export const servoFiguresHtml = (): string => `<h3>${t('Що тут відбувається')}</h3>
    <p id="brk-s-story"></p>
    <p class="brk-note">${t('Барабан 230 мм і колісні циліндри 25 мм — із заводського посібника з ремонту ЛуАЗ-969М (1983), а розміри накладок — оцінка. Диск — передній у BMW M3 E30: 280 × 25 мм за омологаційною формою FISA. Радіус, на якому тисне колодка, оцінено.')}</p>
    <h3>${t('Якщо тертя зросте на {n} %', { n: GRAB_PCT })}</h3>
    <table class="brk-now-table brk-s-table">
      <thead><tr><td></td><th scope="col" id="brk-s-mu-now"></th><th scope="col" id="brk-s-mu-then"></th><th scope="col">${t('Сила')}</th></tr></thead>
      <tbody>${SERVO_KINDS.map((kind) => `<tr id="brk-s-row-${kind}"><th scope="row">${servoName(kind)}</th><td id="brk-s-now-${kind}"></td><td id="brk-s-then-${kind}"></td><td id="brk-s-grow-${kind}"></td></tr>`).join('')}</tbody>
    </table>
    <p class="brk-note">${t('Число в стовпчиках показує, скільки ньютонів тертя дає кожен ньютон, яким тиснуть на колодку.')}</p>
    <h3>${t('Чому диск переміг')}</h3>
    <p id="brk-s-disc"></p>
    <h3>${t('Стрілки')}</h3>
    <ul class="brk-legend">
      ${swatch(SHOE_FORCE.dragOn, t('барабан затягує колодку: притискає її дужче'))}
      ${swatch(SHOE_FORCE.dragOff, t('барабан виштовхує колодку: відпускає її'))}
      ${swatch(SHOE_FORCE.pressure, t('як тисне накладка вздовж дуги'))}
      ${swatch(SHOE_FORCE.push, t('чим притискають колодку: циліндр, трос або сусідня колодка'))}
      ${swatch(SHOE_FORCE.dragPlain, t('тертя диска: колодки не притискає й не відпускає'))}
    </ul>
    <p class="brk-note">${t('Доки тисне те саме, педаль чи ручник, стрілки всіх чотирьох гальм намальовано в одному масштабі. Хід колодок барабана збільшено: ×{n}.', { n: TRAVEL_SCALE })}</p>`;

/** What holds the car on its slope, in a line. */
export const servoLimits = (outcome: SlopeOutcome): string =>
  ({
    holds: () => t('Авто стоїть'),
    rolls: () => t('Авто котиться'),
    slides: () => t('Шини ковзають'),
  })[outcome]();

function story(setup: ServoSetup, { brakes, now, hold }: ServoResult): string {
  const { kind, back } = setup;
  const forward = !back;
  const mu = muOf(setup);
  const [one, two] = now.shoes;
  const share = (part: number): string => num((100 * part) / now.cStar);
  if (now.locks) return t('Момент тертя переважив момент від циліндра: барабан сам затягує колодку, і циліндр їй уже не потрібен. Таке гальмо не відпустити плавно, тому справжні барабани проєктують із запасом до цієї межі.');
  if (!Number.isFinite(now.cStar)) return t('До самоклинення лишився крок: сила вже така велика, що модель її не рахує. Ще трохи тертя — і барабан триматиме колодку сам.');
  // How many times weaker a duplex is backwards; Infinity where its shoes would lock themselves forwards.
  const factor = brakes.at('duplex', mu, true).cStar / brakes.at('duplex', mu, false).cStar;
  if (kind === 'duplex' && back && !Number.isFinite(factor)) return t('Коли колесо крутиться назад, барабан відштовхує обидві колодки. Уперед із таким тертям він, навпаки, затиснув би їх сам.');
  if (setup.by === 'hand') {
    const limit = num(Math.floor(100 * hold.steepest));
    if (kind === 'disc') return t('Той самий трос притискає колодки диска так само, але диск їм не допомагає, і авто втримається лише на схилі до {n} %. Тому біля задніх дискових гальм для ручника часто ставлять окремий невеликий барабан або мотор.', { n: limit });
    if (kind === 'duplex') return t('Носом угору авто тягне назад, а тоді барабан відштовхує обидві колодки дуплекса, і гальмо тримає у {f} раза слабше. {way} авто втримається на схилі до {n} %. Тому ззаду, де ручник, ставлять симплекс.', { f: num(factor, 1), way: forward ? t('Зараз, носом униз,') : t('Зараз, носом угору,'), n: limit });
    return t('Гальмо тримає однаково в обидва боки. Коли авто стоїть носом униз, на задні колеса припадає менше ваги, тож шини там ковзають раніше, ніж носом угору. Зараз авто втримається на схилі до {n} %.', { n: limit });
  }
  if (kind === 'disc') return t('Диск проходить повз колодки й не тягне їх ані до себе, ані від себе. Обидві працюють однаково, і напрям нічого не змінює.');
  if (kind === 'simplex') {
    const n = share(Math.max(one, two));
    return forward
      ? t('Барабан тягне передню колодку на опору й так сам притискає її. Задню він, навпаки, відштовхує. Тому передня робить {n} % роботи, хоча циліндр тисне на обидві однаково.', { n })
      : t('Колесо крутиться назад, і колодки помінялися ролями: тепер барабан затягує задню, і вона робить {n} % роботи. Сила гальма та сама.', { n });
  }
  if (kind === 'duplex') {
    const n = num(factor, 1);
    return forward
      ? t('У кожної колодки свій циліндр, і барабан затягує обидві. Разом вони дають більше, ніж одна набіжна й одна збіжна, але назад таке гальмо слабше у {n} раза.', { n })
      : t('Коли колесо крутиться назад, барабан відштовхує обидві колодки, і гальмо слабше у {n} раза, ніж уперед. Тому дуплекс ставили спереду, а назад авто їздить повільно й недовго.', { n });
  }
  return t('Опори внизу немає: барабан тягне першу колодку, вона через розпірку штовхає другу, і та робить {n} % роботи. Гальмо дуже сильне в обидва боки, але найчутливіше до тертя.', { n: share(Math.max(one, two)) });
}

/** Writes the left panel for a setup. */
export function servoStory(host: Pick<SceneHost, 'put' | 'el'>, rig: ServoRig, setup: ServoSetup, result: ServoResult): void {
  const { put } = host;
  const { brakes } = result;
  const forward = !setup.back;
  const then = setup.mu * (1 + GRAB);
  put('brk-s-story', story(setup, result));
  put('brk-s-mu-now', `μ ${num(setup.mu, 2)}`);
  put('brk-s-mu-then', `μ ${num(then, 2)}`);
  for (const kind of SERVO_KINDS) {
    const [a, b] = [brakes.at(kind, setup.mu, forward), brakes.at(kind, then, forward)];
    put(`brk-s-now-${kind}`, cStarText(a.cStar, a.locks));
    put(`brk-s-then-${kind}`, cStarText(b.cStar, b.locks));
    put(`brk-s-grow-${kind}`, growthText(result, setup, kind));
  }
  for (const kind of SERVO_KINDS) host.el(`brk-s-row-${kind}`).classList.toggle('shown', kind === setup.kind);
  const area = clampArea(rig.disc.calliper) / ((Math.PI * rig.drum.cylinderM ** 2) / 4);
  put(
    'brk-s-disc',
    t('Собі він не допомагає, тож тиснути на нього треба значно дужче: поршень цього диска має площу у {n} раза більшу, ніж циліндр барабана, а нозі допомагає підсилювач. Зате сила росте рівно настільки, наскільки тертя, і гальма ліворуч і праворуч гальмують однаково.', { n: num(area, 1) }),
  );
}

/** C* as the page writes it: a shoe that holds itself has none. */
export const cStarText = (cStar: number, locks: boolean): string => (locks ? t('клин') : Number.isFinite(cStar) ? num(cStar, 2) : t('понад {n}', { n: C_STAR_MAX }));

/** How much the brake gains from the better grip, in percent, or that a shoe locks; past the model's bound, at least how much. */
export function growthText({ brakes }: ServoResult, { mu, back }: ServoSetup, kind: ServoKind): string {
  const { cStar, locks } = brakes.at(kind, mu * (1 + GRAB), !back);
  if (locks) return t('клин');
  const before = brakes.at(kind, mu, !back).cStar;
  if (!Number.isFinite(before)) return '—';
  if (!Number.isFinite(cStar)) return t('понад {n} %', { n: num(Math.floor(100 * (C_STAR_MAX / before - 1))) });
  return t('+{n} %', { n: num(100 * (brakes.growth(kind, mu, !back, GRAB) - 1)) });
}
