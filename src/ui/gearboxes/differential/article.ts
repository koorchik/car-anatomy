// The article of the differential page: first the BMW M3 E30's rear axle and propshaft (figures from its records, what
// the parts catalogue confirms, what the model estimates, the sources), then differentials in general, as the other
// gearbox pages put their layout second.

import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface DiffArticleFacts {
  car: { name: string; years: string };
  finalDrive: { ratio: number; teeth: [number, number] | null };
  lockPct: number;
  helicalTbr: number;
  /** Limit grades with one wheel on ice, %. */
  limits: { open: number; plate: number; helical: number; locked: number };
  propAnglesDeg: [number, number];
  propSwingPct: number;
  sources: readonly string[];
}

export function differentialArticleHtml(f: DiffArticleFacts): string {
  const teeth = f.finalDrive.teeth;
  const rows: Array<[string, string]> = [
    [t('Головна передача'), teeth ? t('{crown}/{pinion} = {ratio}', { crown: teeth[1], pinion: teeth[0], ratio: num(f.finalDrive.ratio, 2) }) : num(f.finalDrive.ratio, 2)],
    [t('Диференціал'), t('пакетний самоблок, блокування {pct} %', { pct: num(f.lockPct) })],
    [t('Кардан'), t('еластична муфта, передня труба зі шліцами й проміжною опорою, два карданні шарніри')],
    [t('Піввісі'), t('по ШРУСу з кожного кінця')],
    [t('Автомобіль'), `${escapeHtml(f.car.name)}, ${escapeHtml(f.car.years)}`],
  ];
  const sources = `<p class="note small">${t('Джерела: {links}', { links: f.sources.map((url, i) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') })}</p>`;
  return `<h3>${t('Задній міст · {car}', { car: escapeHtml(f.car.name) })}</h3>
    <dl class="figures">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p class="note">${t('Каталог запчастин BMW для європейського M3 підтверджує головну передачу 39:12 = 3,25, самоблок «25 %», склад кардана (муфта з колом отворів 96 мм, підшипник проміжної опори 30 × 55 мм, два карданні шарніри, фланець моста на чотирьох болтах) і ШРУСи на обох кінцях піввісей.')}</p>
    <p class="verify">${t('Не звірено з першоджерелом: розміри труб кардана й піввісей, жорсткість муфти, точки кардана в авто й кути шарнірів (оцінки), коефіцієнт блокування на скиданні газу (узято таким самим, як на тязі), попереднє стиснення пакета (у моделі нуль). Гвинтовий самоблок із TBR {tbr} — оцінка для порівняння, на M3 E30 серійно його не ставили. Кількість зубців сателітів і напівосьових шестерень на кресленні умовна.', { tbr: num(f.helicalTbr, 1) })}</p>
    ${sources}
    <p class="note">${t('Двигун тут тримає 2000 об/хв на першій передачі, тож корпус диференціала після замикання зчеплення крутиться з постійною швидкістю, і все, що відбувається з колесами, — справа моста. На ухилі передні гальма тримають авто, доки зчеплення замикається.')}</p>
    <h3>${t('Межовий ухил')}</h3>
    <p>${t('З лівим колесом на льоду M3 E30 ще піднімається на ухил: з вільним диференціалом до {open} %, із заводським пакетним до {plate} %, з гвинтовим до {helical} %, із заблокованим до {locked} %. Ці числа рахує сцена з моделі шини й опору руху, а демонстрація перевіряє їх на ходу.', {
      open: num(f.limits.open, 1),
      plate: num(f.limits.plate, 1),
      helical: num(f.limits.helical, 1),
      locked: num(f.limits.locked, 1),
    })}</p>
    <p><button class="btn" type="button" data-demo="diff">${t('Показати: диференціал у повороті')}</button></p>
    <h3>${t('Кардан')}</h3>
    <p>${t('Карданний шарнір під кутом передає обертання нерівномірно. У M3 E30 два шарніри стоять на рівних кутах (за кресленням сцени {a}° і {b}°) з вилками задньої труби в одній площині, тож фланець моста крутиться рівно, а сама задня труба — нерівномірно на ±{swing} %. Еластична муфта на коробці гасить ривки, а проміжна опора тримає довгий вал посередині.', {
      a: num(f.propAnglesDeg[0], 1),
      b: num(f.propAnglesDeg[1], 1),
      swing: num(f.propSwingPct, 2),
    })}</p>
    <p><button class="btn" type="button" data-demo="cardan">${t('Показати: кардан і ШРУС')}</button></p>
    <h2 class="layout-general">${t('Про диференціали загалом')}</h2>
    <p class="lead">${t('У повороті зовнішнє колесо проходить довший шлях, ніж внутрішнє. Якби обидва сиділи на одному валу, одне з них мусило б проковзувати. Диференціал дає колесам крутитися з різною швидкістю й ділить між ними момент.')}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${t('Ведуча шестерня головної передачі крутить ведене колесо, прикручене до корпусу диференціала. У корпусі на осі сидять сателіти, а з ними зачеплені дві напівосьові шестерні, кожна на своїй піввісі. Сателіти тиснуть на обидві однаково, тому у вільному диференціалі моменти коліс рівні, а корпус крутиться із середньою швидкістю коліс.')}</p>
    <p>${t('Рівність моментів — і сила, і слабкість: колесо з меншим зчепленням задає момент обох. Самоблок додає тертя між напівосьовими шестернями й корпусом. Пакетний стискає диски рампами, тим сильніше, чим більший момент; гвинтовий (Torsen, Quaife) отримує тертя від осьових сил косих зубців. Обидва дають колесу з кращим зчепленням кілька моментів слабшого, але на колесі в повітрі без попереднього стиснення й вони безсилі. Заблокований диференціал з’єднує колеса жорстко.')}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>
        <li>${t('Вільний: тихий, простий, не заважає кермувати')}</li>
        <li>${t('Самоблок: тягне, коли одне колесо на льоду або розвантажене в повороті')}</li>
        <li>${t('Заблокований: тягне, навіть коли колесо в повітрі')}</li>
      </ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>
        <li>${t('Вільний: одне колесо на льоду — і авто ледве повзе')}</li>
        <li>${t('Самоблок: дорожчий, пакет зношується; без стиснення не допомагає колесу в повітрі')}</li>
        <li>${t('Заблокований: у повороті шини проковзують, авто важче повертає')}</li>
      </ul></div>
    </div>
    <h3>${t('Де трапляється')}</h3>
    <ul class="cars">
      <li>${t('Пакетний самоблок: BMW M3 E30 (ZF, 25 %)')}</li>
      <li>${t('Гвинтовий самоблок спереду: Honda Civic Type R FK8 (сторінка двовальної коробки)')}</li>
    </ul>
    <p>${t('Диференціал стоїть і між осями: <a href="#/drivetrains/full-time">постійний повний привід</a> із вільним, <a href="#/drivetrains/centre-lsd">самоблокувальний міжосьовий</a>. Усі компоновки приводу зібрано в розділі <a href="#/drivetrains">«Приводи»</a>.')}</p>`;
}
