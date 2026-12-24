// What the scene 'ESP and traction' says: of the car at this moment, of how the run ended, of the two runs side by side,
// and of what the model's unit is and is not. The figures are the records' own.

import { sameDesign } from '../../brake-designer/design.ts';
import { roadShare } from '../../brakes/grip.ts';
import { DWELL_LIMITS } from '../../brakes/runs/sine-dwell.ts';
import { LATE_S } from '../../brakes/esp.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { startsOnMotors, type GasPlace } from '../../data/brake-esp-request.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { t } from '../../i18n/t.ts';
import { DRIVE_OVERLAY, ESP_COLOUR, SPLIT_TRACE } from '../../scene/palette.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { SURFACE_IDS } from '../../vehicle/surface.ts';
import { OFF_DEG_S, tipped, type EspPlayback } from './esp-playback.ts';
import { BEND_KMH, BEND_M, ESP_RANGES, type EspEvent, type EspSetup } from './esp-setup.ts';
import { num } from './words.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** A wheel this much faster than the road plainly spins, km/h. */
const SPINS_KMH = 5;

export const eventName = (event: EspEvent): string => ({ dwell: () => t('Різкий маневр'), moose: () => t('Лось'), gas: () => t('Газ на слизькому') })[event]();
export const placeName = (place: GasPlace): string => ({ start: () => t('Старт'), side: () => t('Різний ґрунт'), bend: () => t('У повороті') })[place]();

/** FL, FR, RL, RR (wheel-bus.ts). */
export const wheelName = (wheel: number): string => [t('ліве переднє'), t('праве переднє'), t('ліве заднє'), t('праве заднє')][wheel] ?? '';

const card = (tone: StatusCardContent['tone'], title: string, ...text: string[]): StatusCardContent => ({ tone, title, text: text.filter(Boolean).join(' ') });

/** The card at `at`, s of the record; the playback stands at that moment already. `spinKmh` is the fastest wheel's lead over the road now. */
export function espCard(play: EspPlayback, at: number, setup: EspSetup, spinKmh: number): StatusCardContent {
  if (at >= play.duration) return endCard(play, setup);
  const { wanted, turns, wheel, bar, held } = play.now;
  const pressed = wheel >= 0 ? t('{wheel} колесо гальмує під тиском {n} бар, а педалі ніхто не торкається.', { wheel: wheelName(wheel), n: num(bar) }) : '';
  const first = pressed && pressed[0]!.toUpperCase() + pressed.slice(1);
  if (setup.espEvent === 'gas') {
    if (wheel >= 0) {
      const back = held ? t('Електроніка ще й притримує двигун.') : '';
      // The unit brakes a wheel as hard as the drive's own control may, which does not always stop its spin.
      if (spinKmh > SPINS_KMH) return card('info', t('Гальмо переводить тягу на друге колесо'), first, t('Колесо ще буксує, на {n} км/год швидше за авто, але гальмо його стримує, тож друге тягне сильніше.', { n: num(spinKmh) }), back);
      return card('info', t('Гальмо тримає колесо, що буксує'), first, back);
    }
    if (held) return card('info', t('Електроніка притримує потужність'), t('Педаль у підлозі, а колеса отримують лише стільки тяги, скільки витримує дорога.'));
    if (spinKmh > SPINS_KMH) return card('warn', t('Колесо буксує'), t('Воно крутиться на {n} км/год швидше, ніж їде авто.', { n: num(spinKmh) }));
    return card('info', t('Газ у підлозі'), t('Ведучі колеса котяться майже без пробуксовки.'));
  }
  const says = t('Кермо просить {a}°/с, а авто повертає на {b}°/с.', { a: num(Math.abs(wanted)), b: num(Math.abs(turns)) });
  const sameWay = wanted * turns >= 0;
  const over = Math.abs(turns) > Math.abs(wanted) || !sameWay;
  const off = Math.abs(turns - wanted) > OFF_DEG_S;
  if (wheel >= 0) return card('info', over || !off ? t('ESP гальмує одне колесо') : t('ESP допомагає повернути'), first, off ? says : t('Авто вже майже слухається керма.'));
  if (off && over) return card('warn', t('Авто крутить більше, ніж просить кермо'), says, setup.brakes.esp ? '' : t('Без ESP цього ніщо не зупиняє.'));
  if (off) return card('warn', t('Авто повертає менше, ніж просить кермо'), says);
  return card('info', t('Авто слухається керма'), Math.abs(wanted) < 1 ? '' : t('Воно повертає майже так, як просить кермо.'));
}

const spun = ({ slipDeg }: EspPlayback): string => t('Ніс відвернувся від напрямку руху на {n}°.', { n: num(slipDeg) });
/** Further than this outside its circle a car has left the lane of the bend, m. */
const WIDE_M = 2;
/** Two ways alike, as a share of the longer. */
const SAME_WAY = 0.03;

/** Why traction control did not keep the car in the bend. */
const whyLost = (steady: boolean): string =>
  steady ? t('Протибуксувальна система зчеплення не додає, а на поворот і газ разом його тут не вистачило.') : t('На цій дорозі авто не змогло розігнатися в повороті навіть до {v} км/год: його знесло з дуги ще до того, як водій додав газу.', { v: num(BEND_KMH) });

function endCard(play: EspPlayback, setup: EspSetup): StatusCardContent {
  const { result: r } = play.record;
  const { fate } = play;
  if (tipped(r)) return card('bad', t('Авто перекинулося'), spun(play), t('Кузов нахилився більш ніж на 20°, а далі модель рух авто не рахує.'));
  if (r.event === 'gas') {
    const bend = setup.gasPlace === 'bend';
    const went = t('За {s} с воно проїхало {m} м і набрало {v} км/год.', { s: num(play.duration, 1), m: num(play.wayM), v: num(3.6 * r.speed) });
    if (fate === 'lost') return card('bad', t('Авто закрутило'), spun(play), bend && (setup.brakes.esp || !r.steady) ? whyLost(r.steady) : '');
    const wide = bend ? play.outsideM(BEND_M) : 0;
    if (wide > WIDE_M) return card('warn', t('Авто винесло назовні'), t('Його не закрутило, але воно розігналося до {v} км/год, а кермо не рухалося. Тож воно вже за {m} м від своєї дуги.', { v: num(3.6 * r.speed), m: num(wide) }));
    return card('info', bend ? t('Авто лишилося в повороті') : t('Авто рушило'), went);
  }
  if (r.event === 'moose') {
    if (fate === 'kept') return card('info', t('Авто пройшло між конусами'), t('Найбільший кут ковзання {n}°.', { n: num(play.slipDeg) }));
    const where = Number.isFinite(r.failX) ? t('Це сталося за {n} м від входу.', { n: num(Math.max(0, r.failX)) }) : '';
    return fate === 'lost' ? card('bad', t('Авто закрутило'), spun(play), where) : card('bad', t('Авто збило конус'), where);
  }
  if (fate === 'lost') return card('bad', t('Авто закрутило'), spun(play));
  const left = t('Через секунду після маневру авто зберегло {n} % швидкості повороту, а стандарт дозволяє {limit} %.', { n: num(100 * Math.abs(r.first)), limit: num(100 * DWELL_LIMITS.first) });
  return fate === 'kept' ? card('info', t('Авто вирівнялося разом із кермом'), left) : card('bad', t('Авто повертає далі, хоч кермо вже прямо'), left);
}

/** What the two runs say side by side. */
export function espCompare(now: EspPlayback, other: EspPlayback, setup: EspSetup): string {
  const [a, b] = [now.fate === 'kept', other.fate === 'kept'];
  if (setup.espEvent === 'gas') {
    if (a !== b) return a ? t('A закрутило, а теперішнє авто — ні.') : t('Теперішнє авто закрутило, а A — ні.');
    if (!a) {
      const r = now.record.result;
      if (setup.gasPlace !== 'bend') return t('Обидва авто закрутило.');
      return r.event === 'gas' && !r.steady ? t('Обидва авто закрутило: на такій дорозі вони не змогли розігнатися в повороті навіть до {v} км/год.', { v: num(BEND_KMH) }) : t('Обидва авто закрутило: на поворот і газ разом зчеплення тут не вистачило.');
    }
    const by = now.wayM - other.wayM;
    if (Math.abs(by) < SAME_WAY * Math.max(now.wayM, other.wayM)) return t('Обидва авто проїхали майже однаково.');
    return by > 0 ? t('За той самий час теперішнє авто проїхало на {n} м більше, ніж A.', { n: num(by) }) : t('За той самий час теперішнє авто проїхало на {n} м менше, ніж A.', { n: num(-by) });
  }
  if (setup.espEvent === 'moose') {
    if (a === b) {
      if (a) return t('На цій швидкості між конусами проходять обидва авто. Спробуй більшу.');
      const neither = t('На цій швидкості не проходить жодне авто: ESP зчеплення не додає.');
      return setup.mooseKmh > ESP_RANGES.mooseKmh.min ? `${neither} ${t('Спробуй меншу.')}` : neither;
    }
    return a ? t('Теперішнє авто проходить між конусами, а A — ні.') : t('A проходить між конусами, а теперішнє авто — ні.');
  }
  if (a === b) {
    if (!a) return t('Жодне авто не лишилося керованим.');
    return SURFACE_IDS.some((id) => roadShare(setup.tyre, id) < roadShare(setup.tyre, setup.surface)) ? t('Обидва авто лишилися керованими. Спробуй повернути кермо більше або вибери слизькішу дорогу.') : t('Обидва авто лишилися керованими. Спробуй повернути кермо більше.');
  }
  return a ? t('Теперішнє авто лишилося керованим, а A — ні.') : t('A лишилося керованим, а теперішнє авто — ні.');
}

/** How the car of A differs from the panel now. */
export function espDiffers(a: EspSetup, now: EspSetup): string {
  const out: string[] = [];
  if (a.brakes.esp !== now.brakes.esp) out.push(a.brakes.esp ? t('з ESP') : t('без ESP'));
  if (a.brakes.esp && now.brakes.esp && a.espLate !== now.espLate) out.push(a.espLate ? t('ESP запізнюється') : t('ESP без запізнення'));
  if (a.brakes.abs !== now.brakes.abs) out.push(a.brakes.abs ? t('з ABS') : t('без ABS'));
  if (a.tyre !== now.tyre) out.push(TYRE_NAMES[a.tyre]);
  if (!sameDesign({ ...a.brakes, esp: now.brakes.esp, abs: now.brakes.abs, selectLow: now.brakes.selectLow, yawDelay: now.brakes.yawDelay }, now.brakes)) out.push(t('інші гальма'));
  return out.length ? out.join(', ') : t('те саме, що й зараз');
}

const swatch = (color: string, text: string): string => `<li><i class="brk-key" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export function espNotesHtml(page: BrakePageId, car: BodyCarId): string {
  const motors = startsOnMotors(car);
  return `<h3>${t('Як одне гальмо повертає авто')}</h3>
    <p>${t('Датчик повороту показує, як швидко авто крутиться, а з кута керма й швидкості ESP рахує, як швидко воно мало б крутитися. Коли хвіст заносить, вона гальмує зовнішнє переднє колесо: воно тягне ніс назовні й зупиняє обертання. Коли ніс не слухається керма, вона гальмує внутрішнє заднє.')}</p>
    <p>${t('Зчеплення ESP не додає. На льоду чи на завеликій швидкості авто однаково з’їде з дороги, але носом уперед, а не боком.')}</p>
    <h3>${t('Ті самі клапани, що й в ABS')}</h3>
    <p>${motors
      ? t('ABS лише зменшує тиск, який створила нога. ESP бере ті самі клапани й той самий насос і сама піднімає тиск в одному колесі. На старті цього авто гальма не потрібні: мотори самі зменшують тягу, щойно колесо починає буксувати.')
      : t('ABS лише зменшує тиск, який створила нога. ESP бере ті самі клапани й той самий насос і сама піднімає тиск в одному колесі. Протибуксувальна система робить те саме з ведучим колесом, що буксує, і ще притримує двигун.')}</p>
    <h3>${t('Що намальовано')}</h3>
    <ul class="brk-legend">
      ${swatch(ESP_COLOUR.asked, t('куди дивитиметься ніс за секунду, якщо авто послухається керма, наскільки дозволяє дорога'))}
      ${swatch(ESP_COLOUR.turns, t('куди він дивитиметься насправді; тим самим кольором показано шлях авто'))}
      ${swatch(ESP_COLOUR.wheel, t('колесо, яке гальмує електроніка: що яскравіше, то більший тиск'))}
      ${swatch(DRIVE_OVERLAY.yaw, t('дуга показує, куди гальмо чи тяга розвертає авто'))}
      ${swatch(SPLIT_TRACE.other, t('шлях і контур авто A'))}
    </ul>
    <h3>${t('Звідки межі «Різкого маневру»')}</h3>
    <p>${t('Це випробування зі стандарту США FMVSS 126: кермом крутить автомат, однаково для всіх авто. Через 1 с після маневру швидкість повороту має бути не більшою за {a} % найбільшої, через 1,75 с — за {b} %. Стандарт випробовує авто на сухій дорозі й на 80 км/год, а решта доріг і швидкостей — наш дослід.', { a: num(100 * DWELL_LIMITS.first), b: num(100 * DWELL_LIMITS.second) })}</p>
    <h3>${t('Чого модель не знає')}</h3>
    <p>${t('Це спрощена ESP, а не система цього авто: своїх налаштувань виробник не публікує.')} ${t('«Із запізненням» означає, що ESP відповідає на {n} с пізніше. Це число вибрали ми, щоб показати, навіщо їй поспішати.', { n: num(LATE_S, 1) })}</p>
    <p>${t('Швидкість у лосиному тесті залежить не лише від авто, а й від нашого водія. Тому порівнюй її тільки з ESP і без неї, а не з цифрами журналів.')} ${t('«Найшвидше» — це остання швидкість перед першою невдачею, якщо щоразу їхати на 2 км/год швидше. На трохи більшій швидкості авто іноді знову проходить: усе залежить від миті, коли водій повернув кермо.')}</p>
    ${page === 'blended' ? `<p>${t('Рекуперацію на час цих заїздів вимкнено: колеса гальмують лише колодки. Як система ділить роботу між мотором і колодками під час заносу, виробник не публікує.')}</p>` : ''}
    <p>${t('На снігу й льоду авто тут їде на зимових шинах, доки не вибереш інші. Літні там майже не тримають, тож їм не допоможе й ESP: вона керує лише тим зчепленням, яке є. На «Різному ґрунті» ліві колеса лишаються на слизькому, навіть коли авто закрутило й винесло через межу.')}</p>`;
}
