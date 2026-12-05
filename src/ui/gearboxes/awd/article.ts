// The article of the four-wheel-drive page: first the car shown (its gearbox, centre device, axles and what the model
// estimates, from its records, with the sources), then four-wheel drive in general, as the other gearbox pages put
// their layout second.

import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface AwdArticleFacts {
  carId: string;
  car: { name: string; years: string };
  gearbox: { name: string; ratios: number[]; reverse: number | null };
  finals: { front: number; rear: number };
  transfer: { high: number; low: number } | null;
  frontShare: number;
  /** Limit grades with the front axle on ice, %, for the devices this car has; null where none applies. */
  limits: { open: number | null; locked: number | null; torsen: number | null };
  sources: readonly string[];
}

const sourcesHtml = (urls: readonly string[]): string =>
  `<p class="note small">${t('Джерела: {links}', { links: urls.map((url, i) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') })}</p>`;

/** What is the car's own on this page, and what the model takes without a source. */
function carBlock(f: AwdArticleFacts): string {
  const ratios = f.gearbox.ratios.map((r) => num(r, 3)).join(' / ');
  const rows: Array<[string, string]> = [[t('Коробка'), `${escapeHtml(f.gearbox.name)}: ${ratios}${f.gearbox.reverse ? `, ${t('задній хід {r}', { r: num(f.gearbox.reverse, 3) })}` : ''}`]];
  let centre: string;
  let verify: string;
  let note = '';
  switch (f.carId) {
    case 'subaru-wrx-sti-va':
      centre = t('планетарний міжосьовий {shares}, механічний самоблок і DCCD із шістьма рівнями блокування «до 50:50»', { shares: `${num(100 * f.frontShare)}:${num(100 * (1 - f.frontShare))}` });
      rows.push([t('Міжосьовий'), centre], [t('Мости'), t('гвинтовий самоблок спереду, Torsen ззаду; головні {r}', { r: num(f.finals.front, 2) })]);
      verify = t('Не звірено з першоджерелом: числа коробки (Вікіпедія), коефіцієнти блокування мостових (оцінка TBR) і ємність DCCD (не опублікована: на сторінці блокування — це верхній рівень DCCD, проміжних рівнів модель не має), розміри валів, зчеплення й інерції коліс (оцінки). Torsen 50:50 і муфта в перемикачі — для порівняння, на STI їх немає.');
      break;
    case 'toyota-gr-yaris':
      centre = t('міжосьового диференціала немає: муфта перед заднім мостом, 60:40 у Normal, 30:70 у Sport, 50:50 у Track, «теоретично від 100:0 до 0:100»');
      rows.push([t('Міжосьовий'), centre], [t('Мости'), t('вільні диференціали (Torsen спереду й ззаду лише з пакетом Circuit Pack); головні {a} для 1–4 і 3,350 для 5, 6 і заднього ходу', { a: num(f.finals.front, 3) })]);
      verify = t('Не звірено з першоджерелом: числа коробки й головних передач узято з характеристик рестайлінгу 2024 року, бо реліз 2020 року їх не дає. У коробці два вторинні вали, кожен зі своєю ведучою шестернею; креслення й модель мають один, а п’яту, шосту й задній хід перераховано на спільну головну 3,941. Різницю чисел переднього й заднього мостів Toyota згадує, але не публікує: тут вони однакові. Ємність муфти 1300 Н·м і затримка 0,1 с — оцінки; муфту модель підтискає від газу. Cd 0,352 — рестайлінгу, площа — оцінка.');
      note = t('Режими Normal, Sport і Track керують муфтою за власними законами Toyota, яких не опубліковано, тож на сторінці муфта лише стискається від газу до повної ємності.');
      break;
    default:
      centre = t('міжосьовий диференціал із блокуванням у двоступеневій роздавальній коробці');
      rows.push(
        [t('Роздавальна коробка'), t('пряма {high}, знижена {low}', { high: num(f.transfer?.high ?? 1, 3), low: num(f.transfer?.low ?? 1, 3) })],
        [t('Міжосьовий'), centre],
        [t('Мости'), t('вільні диференціали; головні {r} спереду й ззаду', { r: num(f.finals.front, 3) })],
      );
      verify = t('Не звірено з першоджерелом: тип міжосьового (додаток Toyota його не називає; деякі вторинні джерела пишуть про Torsen) — модель бере конічний 50:50 із блокуванням; розмір шин (лише у виносці); розміри валів, зчеплення й інерції коліс (оцінки). Опір руху — рядок EPA того самого кузова з V8, бо дизель із механікою в США не продавали.');
  }
  rows.push([t('Автомобіль'), `${escapeHtml(f.car.name)}, ${escapeHtml(f.car.years)}`]);
  const limits: string[] = [];
  if (f.limits.open !== null) limits.push(t('з вільним міжосьовим до {v} %', { v: num(f.limits.open, 1) }));
  if (f.limits.locked !== null) limits.push(t('із заблокованим до {v} %', { v: num(f.limits.locked, 1) }));
  return `<h3>${t('Повний привід · {car}', { car: escapeHtml(f.car.name) })}</h3>
    <dl class="figures">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${note ? `<p class="note">${note}</p>` : ''}
    <p class="verify">${verify}</p>
    ${sourcesHtml(f.sources)}
    ${limits.length ? `<p>${t('З передньою віссю на льоду й задньою на сухому {car} піднімається на ухил {list}. Ці числа рахує сцена з моделі шини й опору руху.', { car: escapeHtml(f.car.name), list: limits.join(', ') })}</p>` : ''}
    <p class="note">${t('Двигун тут тримає 2000 об/хв на першій передачі, тож вихід коробки після замикання зчеплення крутиться рівно, і все, що відбувається з колесами, — справа трансмісії. На ухилі задні гальма тримають авто, доки зчеплення замикається.')}</p>
    <p><button class="btn" type="button" data-demo="ice">${t('Показати: повний привід на льоду')}</button></p>`;
}

export function awdArticleHtml(f: AwdArticleFacts): string {
  return `${carBlock(f)}
    <h2 class="layout-general">${t('Про повний привід загалом')}</h2>
    <p class="lead">${t('Повний привід крутить усі чотири колеса. Сила тяги ділиться на чотири шини, тож авто рушає на слизькому й тягне на підйомі там, де привід на одну вісь уже буксує.')}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${t('Між передньою й задньою віссю стоїть пристрій, який ділить момент. Міжосьовий диференціал працює як мостовий: дає валам крутитися з різною швидкістю (у повороті передня вісь проходить довший шлях) і ділить момент у сталій пропорції. Тому вісь із гіршим зчепленням задає момент обох. Блокування з’єднує вали жорстко, Torsen і пакетні самоблоки обмежують різницю тертям. Муфта підключення (Haldex, GR-Four) обходиться без шестерень: передня вісь ведеться завжди, задня отримує те, що тримає муфта.')}</p>
    <p>${t('Роздавальна коробка позашляховика має ще й знижену передачу: вона робить усі передачі «коротшими», тож на тих самих обертах двигуна сила на колесах більша, а швидкість менша. Це потрібно для повільного й керованого руху на крутих підйомах і спусках, а не для більшого зчеплення: що тримає лід, те й тримає.')}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>
        <li>${t('Тяга на слизькому й на підйомі')}</li>
        <li>${t('Стабільніший розгін потужного авто')}</li>
        <li>${t('Знижена передача: повільний рух без перегріву зчеплення')}</li>
      </ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>
        <li>${t('Більша маса, більше втрат на тертя')}</li>
        <li>${t('Вільний міжосьовий безсилий, коли одна вісь на льоду')}</li>
        <li>${t('Заблокований на сухому асфальті закручує вали в повороті')}</li>
      </ul></div>
    </div>
    <h3>${t('Де трапляється')}</h3>
    <ul class="cars">
      <li>${t('Планетарний міжосьовий із DCCD: Subaru WRX STI')}</li>
      <li>${t('Муфта підключення заднього моста: Toyota GR Yaris')}</li>
      <li>${t('Роздавальна коробка зі зниженою передачею: Toyota Land Cruiser 100')}</li>
    </ul>`;
}
