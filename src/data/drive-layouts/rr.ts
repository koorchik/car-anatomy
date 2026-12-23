// The article of the page «Rear engine» (#/drivetrains/rr), on the Porsche 911 Carrera T (992) with the manual gearbox.
// Its sources, read for docs/research/drivetrains.md §5.2 and §7.4: Porsche's October 2022 release for Porsche Torque
// Vectoring «with a mechanical rear differential lock» and the tyres, its US technical specifications for the figures of
// the record; the locking values are a secondary source's and the text says so. Porsche gives no weight split; 38 : 62 is in the
// table of measurements of AUTO BILD's test of the car, manual, 1518 kg. What a
// rear engine does in a turn, under braking and to the cooling is Wikipedia's article on the layout.
//
// The ZAZ: the plant's owner's manual of the 968M (1984, pp. 11-13) for the masses on the axles and the gears, which are
// those of the LuAZ-969M's repair manual (1983). English: src/i18n/en/drivetrains-rr.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const RR_ARTICLE: LayoutArticle = {
  lead: () => t('Двигун висить за задньою віссю, коробка лежить перед нею, а диференціал стоїть між ними, просто на осі коліс. Під час розгону жодна інша компоновка з одним ведучим мостом не притискає ведучі колеса дужче.'),
  how: () =>
    t('Двигун повернутий маховиком уперед. Первинний вал коробки проходить над диференціалом усередину бази, пара ввімкненої передачі передає момент на нижній вал, а той повертається назад, до конічної пари. Вона повертає обертання на прямий кут, і з корпусу диференціала в обидва боки виходять піввісі. Кардана немає: момент робить петлю, але вся вона вміщується між двигуном і колесами.'),
  why: () =>
    t('Що дужче колесо притиснуте, то більшу силу тримає його шина. Тут понад 60 % ваги лежить на ведучій осі ще до старту, а розгін додає туди ще, тому з місця таке авто рушає найкраще з усіх, що тягнуть двома колесами. За це є ціна: важкий двигун стоїть далеко від середини, і коли авто вже почало крутитися, спинити його нелегко.'),
  car: () =>
    t('911 Carrera T віддає 385 к.с. лише на задні колеса. Porsche ставить сюди систему Porsche Torque Vectoring із механічним блокуванням заднього диференціала. У моделі це дисковий самоблок: 22 % блокування під тягою й 27 % під гальмуванням двигуном, тож колесо, що тримає, отримує до 1,56 раза більший момент, ніж те, що буксує. Задні шини ширші за передні, 305 мм проти 245: ззаду і ваги більше, і вся тяга.'),
  verify: () =>
    t('Не звірено з першоджерелом: блокування 22 і 27 % (зі стороннього джерела, Porsche для цього авто їх не дає) і те, що самоблок саме дисковий. Поділ ваги 38:62 наміряла редакція AUTO BILD на такому самому авто, і стільки ж вийшло в NHTSA на звичайному 911 Carrera з PDK. Porsche його не публікує. Висота центра мас 0,47 м — оцінка. Оцінені також розміри піввісей, інерція коліс і те, як стоять вали в коробці. Модель бере одну шину для обох осей, а в справжнього авто задні ширші. Момент інерції рискання теж оцінено, з маси й бази за середнім відношенням авто, які виміряла NHTSA: ваги двигуна далеко за віссю в ньому не видно, тож сцени цього ефекту не показують.'),
  pros: [
    () => t('Під час розгону на ведучих колесах найбільше ваги: найкращий старт з одним ведучим мостом'),
    () => t('На гальмуванні вага переходить уперед, осі навантажені рівніше, і гальмують усі чотири колеса'),
    () => t('Без кардана, а спереду лишається місце для багажу'),
    () => t('Передні колеса лише повертають, тяга не смикає кермо'),
  ],
  cons: [
    () => t('Відпущений у повороті газ переносить вагу вперед, задні шини втрачають притиск, і корму заносить'),
    () => t('Важке лежить далеко від середини: коли авто вже крутиться, спинити його важко'),
    () => t('Під час розгону передок легшає, і на виході з повороту авто їде ширше'),
    () => t('Рідинному охолодженню потрібні радіатори спереду й довгі труби до них'),
  ],
  others: [
    () => t('ЗАЗ-968М, український седан із V4 повітряного охолодження за задньою віссю. За заводським посібником з експлуатації (1984), споряджене авто важить 840 кг: 320 кг на передніх колесах і 520 на задніх, тобто 38 % і 62 %. Числа передач 3,8 / 2,12 / 1,409 / 0,964 ті самі, що в ЛуАЗ-969М: один набір шестерень працює в одному авто ззаду, а в іншому спереду'),
    () => t('Volkswagen Beetle: опозитна четвірка повітряного охолодження ззаду, місце для багажу спереду'),
    () => t('Tatra 77 1934 року, одне з перших серійних авто з двигуном ззаду'),
  ],
  seeAlso: ['mr', 'fr', 'hang-on-rear'],
  sources: [
    'https://www.autobild.de/artikel/porsche-911-carrera-t-28462099.html',
    'https://newsroom.porsche.com/en/2022/products/porsche-new-911-carrera-t-touring-world-premiere-30087.html',
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://drives.today/posts/525/tech/technology-explained-porsche-torque-vectoring/wilhelm-lutjeharms.html',
    'https://ride-classic.com/sites/default/files/books/2020-09/3a3968m.pdf',
    'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
    'https://en.wikipedia.org/wiki/Rear-engine,_rear-wheel-drive_layout',
  ],
};
