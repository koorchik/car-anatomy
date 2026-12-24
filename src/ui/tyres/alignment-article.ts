// «Is there any point to camber and toe», under the article of every type of tyre: what the two angles do to a tyre, with
// this type's own numbers, and what is known about them on real cars. It came from the suspensions' scene «Tyre» (stage
// T3b), and its evidence is docs/research/suspensions.md §4.2 and §7 with docs/suspension-research/alignment_evidence.md:
// what the text calls measured was read in the source it links, and all the rest says that it is a calculation, an
// estimate or our judgement. A lap time there that only an excerpt of a magazine gives stays out of the text.

import { t } from '../../i18n/t.ts';
import { Metres, Millimetres, Newtons } from '../../shared/units.ts';
import { evenSided } from '../../tyres/alone.ts';
import { ROLLING_RESISTANCE, TYRE_TYPES } from '../../tyres/types.ts';
import { tyreAt } from '../../vehicle/tyre.ts';
import { camberNumbers, lateralPeak, toeNumbers } from '../../vehicle/tyre-curves.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { num, signed } from './words.ts';

/** The load of the numbers: a wheel of a car of about 1630 kg. */
export const ALIGNMENT_LOAD = Newtons(4000);
/** The tyre the toe is measured across, 245/40 R18. */
const TOE_DIAMETER = Metres(0.653);
const TOTAL_TOE_MM = [1, 5, 10] as const;

const source = (href: string, text: string): string => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const CHALMERS = source('https://research.chalmers.se/publication/513850/file/513850_Fulltext.pdf', 'Chalmers, Vehicle Dynamics Compendium');
const KIT = source('https://www.fast.kit.edu/download/DownloadsFahrzeugtechnik/ATZ_2006_10_Kraftschlussverhalten.pdf', 'KIT, ATZ 10/2006');
const HOLLOWAY = source('https://saemobilus.sae.org/papers/experimental-investigation-passenger-car-tire-properties-high-slip-camber-angles-910233', 'SAE 910233');
const VOLVO = source('https://www.volvogroup.com/en/news-and-media/news/2010/sep/news-87944.html', 'Volvo Group, 2010');

export function alignmentHtml(id: TyreId): string {
  const { set } = evenSided(tyreAt(id, ALIGNMENT_LOAD));
  const lean = camberNumbers(set, ALIGNMENT_LOAD, 2);
  const peak = lateralPeak(set, ALIGNMENT_LOAD);
  const toe = TOTAL_TOE_MM.map((mm) => toeNumbers(set, ALIGNMENT_LOAD, Millimetres(mm), TOE_DIAMETER));
  const rolling = ROLLING_RESISTANCE[TYRE_TYPES[id].rolling.value] * ALIGNMENT_LOAD;
  const drag = Object.fromEntries(toe.flatMap(({ dragN }, i) => [[`d${TOTAL_TOE_MM[i]}`, num(dragN, 2 - Math.min(i, 1))], [`s${TOTAL_TOE_MM[i]}`, num((100 * dragN) / rolling, 1)]]));
  return `<details class="ty-curves">
      <summary>${t('Чи є користь від розвалу й сходження')}</summary>
      <p>${t('Розвал — це нахил колеса до кузова чи від нього. Сходження — це поворот коліс передніми краями одне до одного. Обидва кути малі й змінюють лише те, як шина лежить на дорозі. Тому відповідь дає сама шина.')}</p>
      <h4>${t('Що розвал робить із шиною')}</h4>
      <p>${t('Нахилене колесо тягне вбік навіть тоді, коли котиться прямо. У моделі цього типу 1° розвалу дає стільки ж бічної сили, скільки {slip}° кута відведення. Підручник для справжніх шин називає від 0,05 до 0,1° ({link}).', { slip: num(lean.slipPerCamber, 2), link: CHALMERS })}</p>
      <p>${t('На межі зчеплення розвал змінює найбільшу бічну силу. За навантаження 4 кН вона тут {peak} кН, за кута відведення {angle}°. Нахил на 2° у бік сили, як у зовнішнього колеса з від’ємним розвалом, змінює її на {gain} %, а в протилежний бік, як у внутрішнього, — на {loss} %. Це наш розрахунок. Знак такий самий, як у вимірах ({link}), а опублікованого числа для дорожньої шини ми не знайшли.', { peak: num(peak.fy / 1000, 1), angle: num(peak.alphaDeg, 1), gain: signed(lean.gainPct, 1), loss: signed(lean.lossPct, 1), link: KIT })} ${t('Випробування шести легкових шин показало, що на межі нахил у бік сили мало її змінює ({link}).', { link: HOLLOWAY })}</p>
      <p>${t('Якби колесо було жорстко прикручене до кузова, з кожним градусом крену воно втрачало б градус розвалу. Стійка Макферсон компенсує лише малу частину цього, тож від’ємний розвал на стоянці найбільше потрібен саме їй. А нерозрізний міст у чистому крені не нахиляє колеса відносно дороги.')}</p>
      <p>${t('За розвал платять гальмуванням і зносом. Нахилене колесо тисне одним краєм, і той край стирається швидше. Виміряних чисел, наскільки швидше, ми не знайшли.')}</p>
      <h4>${t('Що робить сходження')}</h4>
      <p>${t('Колесо зі сходженням весь час котиться трохи боком. 1 мм сумарного сходження на колесах діаметром 653 мм — це {deg}° на кожне. Якби протектор не гнувся, колесо сповзало б убік на {scrub} мм за кілометр. Насправді він гнеться, і гума майже не ковзає. Але шина від сходження таки стирається, і саме тому його регулюють.', { deg: num(toe[0]!.perWheelDeg, 3), scrub: num(Math.round(toe[0]!.scrubMmPerKm / 10) * 10) })}</p>
      <p>${t('Опір від сходження росте пропорційно до квадрата кута. За навантаження 4 кН одне колесо гальмує із силою {d1} Н за 1 мм сходження, {d5} Н за 5 мм і {d10} Н за 10 мм. Опір кочення цього колеса — близько {rolling} Н (оцінка), тож сходження додає до нього {s1}, {s5} і {s10} %. Тому не буває однакової ціни «за кожен міліметр»: десятий коштує набагато дорожче за перший.', { ...drag, rolling: num(rolling) })}</p>
      <p>${t('Найкращий справжній вимір зробили на вантажівках: правильні кути заощадили до 2,5 % пального, але наскільки збитими вони були до того, не сказано ({link}).', { link: VOLVO })}</p>
      <h4>${t('Висновок')}</h4>
      <p>${t('Сходження варто виправити, коли воно справді збилося: інакше стирається шина, а пального йде майже стільки ж. Великий від’ємний розвал має сенс лише на треку, і найбільше зі стійками Макферсон. На дорозі він трохи додає зчеплення на межі, але трохи погіршує гальмування й швидше зношує шину, тож звичайному авто досить заводських кутів. Це наше судження, а не вимір.')}</p>
    </details>`;
}
