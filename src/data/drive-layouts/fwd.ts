// The article of the page «Front-wheel drive» (#/drivetrains/fwd), on the Honda Civic Type R FK8. Its sources, read for
// docs/research/drivetrains.md §5.1 and §7.1 and again for this page: Honda Europe's 2017 release for the helical
// differential and the dual-axis strut with 19 mm less centre offset; Stadtfeld (Gear Technology, November 2020) for the
// east-west engine with a helical final drive, the two joints of a halfshaft, the one advantage on snow and the wear of
// the front tyres; Honda R&D (Technical Review, April 2019) for what tugs at the steering wheel. Honda US gives
// the weight split, 61.8 : 38.2 of the 2017 car and 61.9 : 38.1 of the 2021 one (Touring); nobody the differential's bias
// ratio. The Tavria's final drive is the engine plant's own page; that its differential is open is a guess from no
// document naming a locking one, and the text says so. The Mini and the Autobianchi are Wikipedia's. English: src/i18n/en/drivetrains-fwd.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const FWD_ARTICLE: LayoutArticle = {
  lead: () => t('Двигун, коробка, головна передача й диференціал зібрані попереду в один вузол. Він крутить ті самі колеса, що й повертають, а до задніх не йде жодного вала.'),
  how: () =>
    t('Двигун стоїть упоперек авто, а коробка прикручена до нього збоку. Її вали паралельні піввісям, тож повертати обертання на прямий кут не треба: шестерня на кінці вторинного вала крутить велике косозубе колесо головної передачі разом із корпусом диференціала. З диференціала виходять дві піввісі, і в кожної по два шарніри рівних кутових швидкостей. Внутрішній стежить за ходом підвіски, а зовнішній ще й дає колесу повертати.'),
  why: () =>
    t('Найважче лежить просто над ведучими колесами, і на рівному вони притиснуті дужче за задні. На снігу шини тримають мало, вага майже не зсувається, і цей притиск вирішує все: рушити тут легше, ніж задньопривідному авто з двигуном спереду. На сухому ця перевага тане: що сильніше авто прискорюється, то більше ваги переходить назад, із ведучих коліс. Тому стовпчики передньої осі під час розгону коротшають, а в решти авто з одним ведучим мостом стовпчики ведучої осі ростуть.'),
  car: () =>
    t('Civic Type R віддає на передні колеса 320 к.с. Між ними стоїть гвинтовий самоблок: під навантаженням його косозубі шестерні труться об корпус, і колесо, що тримає, отримує більший момент, ніж те, що буксує. Тяга на керованих колесах смикає й кермо, тому Honda поставила спереду стійки з двома осями: колесо повертається на власній осі, ближчій до його середини. Від цієї осі до середини колеса на 19 мм менше, ніж у звичайного Civic.'),
  verify: () =>
    t('Поділ ваги 62:38 Honda дає для американського Civic Type R (61,8:38,2 у 2017 році й 61,9:38,1 у 2021-му), а ми беремо його й для європейського. Не звірено з першоджерелом: висота центра мас 0,52 м (Honda її не публікує), відношення моментів самоблока (Honda його не дає, у моделі 2,5), розміри піввісей та інерція коліс. Оцінка й те, що піввісі в цього авто однаково довгі, бо до правої йде проміжний вал. Зубці коробки й головної передачі дібрано під опубліковані числа.'),
  pros: [
    () => t('Ведучі колеса притиснуті ще до старту: легше рушити на снігу й льоду'),
    () => t('Увесь привід в одному вузлі, без кардана й заднього моста'),
    () => t('Під підлогою не треба тунелю для вала, тож у салоні більше місця'),
    () => t('Коли газу в повороті забагато, авто просто їде ширше: це легко передбачити'),
  ],
  cons: [
    () => t('Під час розгону вага тікає з ведучих коліс'),
    () => t('Передні шини тягнуть, повертають і беруть на себе більшу частину гальмування, тож швидше зношуються'),
    () => t('Сильна тяга смикає кермо, коли шарніри лівої й правої піввісі стоять під різними кутами або самоблок ділить момент нерівно'),
    () => t('Що більше шина витрачає на тягу, то менше лишається, щоб повертати'),
  ],
  others: [
    () => t('ЗАЗ-1102 «Таврія», український хетчбек із Запоріжжя: поперечний двигун МеМЗ-245 на 51 к.с., головна передача 3,875. Диференціал, найімовірніше, вільний: згадки про самоблок ми не знайшли'),
    () => t('Mini 1959 року: двигун теж упоперек, але коробка лежить під колінвалом, у піддоні'),
    () => t('Autobianchi Primula 1964 року: коробку поставили збоку від двигуна, і тепер так будують більшість передньопривідних авто'),
  ],
  seeAlso: ['fr', 'mr', 'hang-on'],
  sources: [
    'https://hondanews.com/en-US/honda-automobiles/releases/2017-civic-type-r-specifications-features',
    'https://hondanews.com/en-US/honda-automobiles/releases/2021-civic-type-r-specifications-features',
    'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
    'https://ik.imagekit.io/agmamedia/gt/issues/1120x/automotive-drive-concepts.pdf',
    'https://global.honda/en/technical-review/PDF/031-1/31-1_69e.pdf',
    'https://web.archive.org/web/20051224015449/http://www.memz.com.ua:80/html/memz-245.htm',
    'https://uk.wikipedia.org/wiki/%D0%97%D0%90%D0%97-1102',
    'https://en.wikipedia.org/wiki/Front-engine,_front-wheel-drive_layout',
  ],
};
