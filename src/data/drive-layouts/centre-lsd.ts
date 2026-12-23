// The article of the page «Full-time four-wheel drive with a limited-slip centre» (#/drivetrains/centre-lsd), on the
// Subaru WRX STI. Its sources, read for docs/research/drivetrains.md §3.2, §6.4, §6.5 and §7.7 and for the car's
// records: Subaru of America's press kits of 2015 and 2018 (41:59, the mechanical limited slip, the DCCD with six
// manual levels "up to 50:50 maximum", the helical front and the Torsen rear unit, the finals 3.90); Audi's Technology
// Portal for the Torsen, the planetary and the crown-gear centres. That a locked centre levels the speeds and leaves
// the split to the tyres is derived there. English: src/i18n/en/drivetrains-centre-lsd.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const CENTRE_LSD_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Між осями стоїть диференціал, який сам стримує різницю їхніх швидкостей. Вісь, що буксує, вже не залишає другу без тяги.'),
  how: () =>
    t('Планетарні шестерні ділять момент у сталій пропорції, тут 41:59 на користь задньої осі. Поруч із ними стоїть муфта. Коли вали осей крутяться з різною швидкістю, диски труться й передають момент від швидшого вала до повільнішого. Що дужче стиснуто диски, то більше отримує вісь, яка тримає. Стиснуті до кінця, вони з’єднують вали, і ті крутяться як один.'),
  why: () =>
    t('Під час сильного розгону на сухому вага йде назад, і поділ 41:59 майже точно повторює навантаження осей: обидві доходять до межі разом. На снігу розгін слабкий, вага лишається спереду, і сталий поділ стає невигідним. Тоді муфту блокують. Заблокований міжосьовий не ділить момент навпіл: він лише вирівнює швидкості, а поділ складається сам, за тим, що тримають шини.'),
  car: () =>
    t('У WRX STI міжосьовий має механічний самоблок і електронно керовану муфту DCCD. У ручному режимі водій вибирає один із шести рівнів, і про верхній Subaru пише «до 50:50». Тут рівні можна перебрати повзунком: шостий блокує міжосьовий зовсім. Між передніми колесами гвинтовий самоблок, між задніми Torsen, обидві головні передачі 3,90.'),
  verify: () =>
    t('Subaru не публікує, який момент тримає муфта DCCD, тож рівні з першого по п’ятий тут оцінка: рівними частками 500 Н·м, як і в «Їзді» цього авто. Механічного самоблока в міжосьовому модель не має, бо його цифри теж невідомі, і автоматичного режиму DCCD поки теж немає. Оцінено коефіцієнти блокування мостових самоблоків, розміри валів і зчеплення, інерцію коліс. Висоту центра мас 0,53 м пораховано з коефіцієнта NHTSA для WRX 2020 року з тим самим кузовом.'),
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
  others: [
    () => t('Audi 80 quattro 1986 року: міжосьовий Torsen, 50:50, до 75 % моменту на одну вісь'),
    () => t('Audi RS 4 2005 року: планетарний самоблок 40:60, до 60 % вперед і до 80 % назад'),
    () => t('Audi RS 5 2010 року: міжосьовий із коронними шестернями, до 70 % вперед і до 85 % назад'),
  ],
  seeAlso: ['full-time', 'hang-on', 'vectoring'],
  sources: [
    'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    'https://media.subaru.com/pressrelease/1169/1/2018-subaru-wrx-sti-press-kit',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    'https://www.audi-technology-portal.de/en/download?file=672',
    'https://www.audi-technology-portal.de/en/download?file=670',
    'https://www.audi-technology-portal.de/en/download?file=668',
    'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_333_4Motion_With_Haldex.pdf',
  ],
};
