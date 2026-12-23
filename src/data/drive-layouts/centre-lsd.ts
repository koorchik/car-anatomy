// The article of the page «Full-time four-wheel drive with a limited-slip centre» (#/drivetrains/centre-lsd), on the
// Subaru WRX STI. Its sources, read for docs/research/drivetrains.md §3.2, §6.4, §6.5 and §7.7 and for the car's
// records: Subaru of America's press kits of 2015 and 2018 (41:59, the mechanical limited slip, the DCCD with six
// manual levels "up to 50:50 maximum", the helical front and the Torsen rear unit, the front final 3.90); its service manual of the 2008 STI (the two pairs to the rear axle); Audi's Technology
// Portal for the bevel, the Torsen, the planetary and the crown-gear centres, and Audi's page of the RS 6. That a locked
// centre levels the speeds and leaves the split to the tyres is derived there. English: src/i18n/en/drivetrains-centre-lsd.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const CENTRE_LSD_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Між осями стоїть диференціал, який сам стримує різницю їхніх швидкостей. Вісь, що буксує, вже не залишає другу без тяги.'),
  how: () =>
    t('Планетарні шестерні ділять момент у сталій пропорції, у WRX STI це 41:59 на користь задньої осі. Поруч із ними стоїть муфта. Коли вали осей крутяться з різною швидкістю, диски труться й передають момент від швидшого вала до повільнішого. Що дужче стиснуто диски, то більше отримує вісь, яка тримає. Стиснуті до кінця, вони з’єднують вали, і ті крутяться як один.'),
  why: () =>
    t('Під час сильного розгону на сухому вага йде назад, і поділ 41:59 майже точно повторює навантаження осей: обидві доходять до межі разом. На снігу розгін слабкий, вага лишається спереду, і сталий поділ стає невигідним. Тоді муфту блокують. Заблокований міжосьовий не ділить момент навпіл: він лише вирівнює швидкості, а поділ складається сам, за тим, що тримають шини.'),
  car: () =>
    t('У WRX STI міжосьовий має механічний самоблок і електронно керовану муфту DCCD. У ручному режимі водій вибирає один із шести рівнів, і про верхній Subaru пише «до 50:50». Тут рівні можна перебрати повзунком: шостий блокує міжосьовий зовсім. Між передніми колесами гвинтовий самоблок, між задніми Torsen. Передня головна передача 3,90. До задньої осі передач дві: пара 1,10 перед карданом і головна 3,55 в мосту, разом теж близько 3,9.'),
  verify: () =>
    t('Subaru не публікує, який момент тримає муфта DCCD, тож рівні з першого по п’ятий тут оцінка: рівними частками 500 Н·м, як і в «Їзді» цього авто. Механічного самоблока в міжосьовому модель не має, бо його цифри теж невідомі, і автоматичного режиму DCCD поки теж немає. Оцінено коефіцієнти блокування мостових самоблоків, розміри валів і зчеплення, інерцію коліс. Числа передач до задньої осі взято з сервісної книги STI 2008 року з коробкою тієї самої родини. У моделі ці дві пари зведено в одну, тож вал до задньої осі тут крутиться на десяту швидше, ніж у справжньому авто, і несе на стільки ж менший момент. Висоту центра мас 0,53 м пораховано з коефіцієнта NHTSA для WRX 2020 року з тим самим кузовом.'),
  pros: [
    () => t('Тяга переходить до осі, що тримає, без участі водія'),
    () => t('Нерівний поділ відповідає навантаженню осей під час розгону'),
    () => t('Блокування можна підібрати під дорогу'),
  ],
  cons: [
    () => t('Складніший і дорожчий за вільний диференціал, а диски зношуються'),
    () => t('Дуже стиснута муфта заважає осям крутитися по-різному, і в повороті авто впирається'),
    () => t('Два колеса в повітрі по діагоналі зупинять і його, якщо диференціали в мостах вільні'),
  ],
  timeline: {
    title: () => t('Покоління quattro'),
    steps: [
      { year: 1980, text: () => t('Audi quattro: конічний міжосьовий, 50:50, без самоблока. Його й задній міст блокує водій, а ABS, яку почали ставити 1983 року, із замкненим міжосьовим не працює.') },
      { year: 1986, text: () => t('Audi 80 quattro: Torsen, 50:50. Під навантаженням блокується сам і віддає до 75 % моменту осі, що тримає. Щойно водій відпускає газ, розмикається, тож ABS працює завжди.') },
      { year: 2005, text: () => t('Audi RS 4: планетарний самоблок, 40:60. Косі зубці притискають диски, і момент переходить: до 60 % вперед або до 80 % назад.') },
      { year: 2010, text: () => t('Audi RS 5: коронні шестерні, 40:60. До 70 % вперед або до 85 % назад, а сам вузол важить 4,8 кг, приблизно на 2 кг менше за попередній.') },
    ],
    note: () =>
      t('Три останні пристрої можна поставити на шасі STI в сцені {link}. Планетарний самоблок у власному авто показує перший Audi Q5: {car}.', {
        link: `<a href="#/drivetrains/centre-lsd?s=split">${t('«Чому 41:59»')}</a>`,
        car: `<a href="#/drivetrains/centre-lsd/audi-q5-8r">${t('відкрити')}</a>`,
      }),
  },
  others: [
    () => t('Audi Q7: той самий планетарний самоблок у власній роздавальній коробці, а вал до передньої осі крутить ланцюг'),
    () => t('Audi RS 6 (C8): міжосьовий 40:60, до 70 % вперед і до 85 % назад'),
  ],
  seeAlso: ['full-time', 'hang-on', 'vectoring'],
  variants: {
    // The record's own sources (src/data/drivelines/audi-q5-8r.ts) and docs/research/awd-layouts.md §1.1.
    'audi-q5-8r': {
      car: () =>
        t('Перший Q5 крутить обидві осі завжди. Двигун стоїть уздовж авто, а планетарний самоблок — одразу за коробкою. Від нього кардан іде до заднього моста, а бічний вал повертається вздовж коробки до переднього. Audi писала 2008 року: 40:60 у звичайному русі, а коли вісь втрачає зчеплення, до 65 % моменту вперед або до 85 % назад. Керувати тут нема чим: диски притискають косі зубці самих шестерень. Диференціали в мостах вільні.'),
      verify: () =>
        t('Текст Audi 2008 року ми читали лише в копії на сторонньому сайті. Технічний портал Audi для вузла станом на 2011 рік називає інші межі: 60 % вперед і 80 % назад. Головну передачу 4,66 узято з таблиці журналу auto motor und sport, одну для обох мостів. Маса 1730 кг теж із копії того тексту. Audi має гальмівне блокування коліс EDL, але цифр не дає, тож у сценах його закон ілюстративний. Висоту центра мас пораховано з коефіцієнта NHTSA для цього кузова. Оцінено розподіл ваги, положення й розміри валів, інерцію коліс.'),
      sources: ['https://www.audiblog.nl/2008/07/q5-in-detail', 'https://www.audi-technology-portal.de/en/download?file=670', 'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/', 'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv'],
    },
  },
  sources: [
    'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    'https://media.subaru.com/pressrelease/1169/1/2018-subaru-wrx-sti-press-kit',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    'https://www.voisin.ch/subaru/docs_techniques/2008_impreza_wrx_&_sti_manuel_atelier/sti/sti_transmission/6mt_manual_trans_&_diff.pdf',
    'https://www.audi-technology-portal.de/en/download?file=667',
    'https://www.audi-technology-portal.de/en/download?file=672',
    'https://www.audi-technology-portal.de/en/download?file=670',
    'https://www.audi-technology-portal.de/en/download?file=668',
    'https://www.audi.com/en/the-audi-rs-6-avant-and-the-new-audi-rs-6-avant-performance-12345/transmission-12349',
    'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_333_4Motion_With_Haldex.pdf',
  ],
};
