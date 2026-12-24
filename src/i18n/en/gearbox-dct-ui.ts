// The dual-clutch page (stage K13): its dash, scenes and chart, demonstration 11, the shift lab's cases of the box and
// the part cards of its model. The shared shift-quality lab's card and the box's cases in it come from
// gearbox-shift-lab.ts; the record and the article about the layout from gearbox-dct.ts.

import type { Dictionary } from '../english.ts';

export const GEARBOX_DCT_UI_EN: Dictionary = {
  'Графік': 'Chart',
  'с': 's',
  'оберти двигуна': 'engine revs',
  'ковзання зчеплення {id}': 'slip of clutch {id}',
  'Перемикання': 'Shift',
  'Передачі': 'Gears',
  // The title, the scenes and the dash (src/ui/gearboxes/dct/markup.ts).
  'Коробка з двома зчепленнями': 'Dual-clutch transmission',
  'модель порахувала перемикання наперед, сторінка його відтворює': 'the model computes the shift in advance, and the page plays it back',
  'Що показати': 'What to show',
  'Угору 2 → 3': 'Upshift 2 → 3',
  'Кікдаун 4 → 3, третя чекає': 'Kickdown 4 → 3, third waiting',
  'Кікдаун 4 → 3, чекає п’ята': 'Kickdown 4 → 3, fifth waiting',
  'оберти старої й нової передачі': 'speeds of the old and new gear',
  'Найменший момент на виході': 'Lowest output torque',
  'Тепло в зчепленнях': 'Heat in the clutches',
  'Авто в лабораторії — модель KAIST: 1600 кг, шина 0,312 м, без опору руху. Двигун — справжній, з каталогу.':
    'The car in the lab is KAIST’s model: 1600 kg, a 0.312 m tire, no road load. The engine is the real one, from the catalog.',
  'Момент на виході': 'Output torque',
  'чекає {g}': '{g} waiting',
  'Третя вже ввімкнена на непарному валу: перемикання — лише обмін зчеплень.': 'Third is already engaged on the odd shaft: the shift is only a swap from one clutch to the other.',
  'Авто сповільнювалося, і блок керування приготував третю: кікдаун — знову лише обмін зчеплень.':
    'The car was slowing down, and the control unit got third ready: the kickdown is again only a swap from one clutch to the other.',
  'Блок керування чекав п’ятої: спершу перемикаються муфти на непарному валу, і лише тоді зчеплення.':
    'The control unit expected fifth: first the sleeves on the odd shaft change over, and only then the clutches.',
  // The chart (chart.ts).
  'Моменти зчеплень і оберти двигуна під час перемикання': 'Clutch torques and engine speed during the shift',
  'момент зчеплень, Н·м': 'clutch torque, N·m',
  'оберти, об/хв': 'speed, rpm',
  // Demonstration 11 and the dash's line (demo.ts).
  'На другій уже ввімкнено третю': 'In second, third is already engaged',
  'K2 замкнене й везе авто на 2-й: парний бік бурштиновий і світиться. На непарному, синьому боці муфта 3-ї вже ввімкнена, а K1 відкрите, тож внутрішній вал вільно крутиться з обертами 3-ї, {waiting} об/хв, хоча двигун крутиться на {engine}. Блок керування вгадав наступну передачу й приготував її заздалегідь.':
    'K2 is closed and drives the car in 2nd: the even side is amber and glows. On the odd, blue side the sleeve for 3rd is already engaged while K1 is open, so the inner shaft turns freely at 3rd’s speed, {waiting} rpm, although the engine turns at {engine}. The control unit guessed the next gear and got it ready in advance.',
  'Зчеплення обмінюються моментом': 'The clutches hand over the torque',
  'K1 стискається й перебирає момент, K2 відпускає саме тоді, коли його момент доходить до нуля. Тяга не зникає: момент на виході падає лише з {before} до {min} Н·м, бо оберти ще ті, що на 2-й. Далі K1 ковзає й знижує оберти двигуна з {from} до {to} об/хв, а двигун на цей час дає менший момент: у вихлопі це чути як «брап». Усе перемикання триває {s} с.':
    'K1 clamps and takes over the torque, K2 lets go just as its torque reaches zero. The pull does not vanish: the output torque only falls from {before} to {min} N·m, because the speeds are still those of 2nd. Then K1 slips and pulls the engine from {from} down to {to} rpm, and the engine delivers less torque in the meantime — that is the “brap” in the exhaust. The whole shift takes {s} s.',
  'Несподіваний кікдаун': 'An unexpected kickdown',
  'На 4-й блок керування чекав 5-ї. Водій тисне газ у підлогу, і потрібна 3-тя, а вона на тому самому непарному валу, де стоїть 5-та. Спершу муфта 5-ї виходить із зачеплення, синхронізатор 3-ї доводить вал до її обертів, і лише тоді зчеплення обмінюються моментом. Це {cold} с замість {ready} с, коли 3-тя вже чекала.':
    'In 4th the control unit expected 5th. The driver floors the pedal, and 3rd is needed, which sits on the same odd shaft as the engaged 5th. First the sleeve for 5th comes out, then the synchronizer for 3rd brings the shaft to the speed of 3rd, and only then do the clutches swap. That takes {cold} s instead of {ready} s when 3rd was already waiting.',
  'Муфта на вільному боці розмикається, синхронізатор {to}-ї вирівнює оберти вала': 'The sleeve on the free side comes out, the synchronizer of gear {to} brings the shaft up to speed',
  'Фаза моменту: {on} бере момент, {off} відпускає': 'Torque phase: {on} takes the torque, {off} lets go',
  'Інерційна фаза: {on} ковзає, двигун скидає оберти': 'Inertia phase: {on} slips, the engine sheds revs',
  '{off} ковзає, двигун сам набирає оберти {to}-ї': '{off} slips, the engine revs up to the speed of gear {to} by itself',
  'Везе передача {gear}, чекає {next}': 'Gear {gear} drives, {next} waits',
  'Везе передача {gear}': 'Gear {gear} drives',
  // The article (article.ts).
  '{gears} і задній хід': '{gears} and reverse',
  '{a} для передач першого вторинного вала, {b} для другого': '{a} for the gears of the first output shaft, {b} for the second',
  'Непарний бік (K1)': 'Odd side (K1)',
  'Парний бік (K2)': 'Even side (K2)',
  'Вторинних валів': 'Output shafts',
  'Спільні шестерні': 'Shared gears',
  'Діаметри зчеплень': 'Clutch diameters',
  '{a} і {b} мм': '{a} and {b} mm',
  'Опубліковано: {ratios}{reverse}{final}. Зубці моделі дають кожне число з точністю до останнього опублікованого знака.':
    'Published: {ratios}{reverse}{final}. The model’s teeth match every figure to the last published digit.',
  ', задній {r}': ', reverse {r}',
  ', головна {f}': ', final drive {f}',
  'Передатні числа не звірено з першоджерелом.': 'The ratios have not been verified against a primary source.',
  'Показати: наступна передача вже крутиться': 'Show: the next gear is already turning',
  'Показати: якість перемикання': 'Show: shift quality',
  'Непарний бік — синій, парний — бурштиновий. Сторінка відтворює перемикання, які модель порахувала наперед: справжній двигун із каталогу, двомасовий маховик, обидва мокрі зчеплення, синхронізатори, піввісі й саме авто. Вибери сцену праворуч, а час сповільнюй кнопками внизу.':
    'The odd side is blue, the even amber. The page plays shifts the model computed in advance: the real engine from the catalog, the dual-mass flywheel, both wet clutches, the synchronizers and the car beyond the halfshafts. Pick a scene on the right and slow time down with the buttons at the bottom.',
  // Part cards (src/scene/gearbox/dct-parts.ts).
  'Кошик зчеплень': 'Clutch basket',
  'Його крутить двигун через двомасовий маховик. У кошику сидять сталеві диски обох зчеплень, тож він завжди крутиться з обертами двигуна.':
    'The engine turns it through the dual-mass flywheel. The steel plates of both clutches sit in the basket, so it always turns at the engine’s speed.',
  'Зчеплення K1, непарні передачі': 'Clutch K1, odd gears',
  'Пакет мокрих дисків, які стискає гідравлічний поршень. Він з’єднує кошик із внутрішнім первинним валом, на якому шестерні непарних передач і заднього ходу. Пружина розмикає його, коли тиску немає.':
    'A pack of wet plates that a hydraulic piston clamps. It joins the basket to the inner input shaft, which carries the odd gears and reverse. A spring opens it when there is no pressure.',
  'Зчеплення K2, парні передачі': 'Clutch K2, even gears',
  'Другий пакет дисків, ближче до осі. Він з’єднує кошик із порожнистим первинним валом парних передач. Під час перемикання K1 і K2 обмінюються моментом: одне стискається, друге відпускає.':
    'The second pack of plates, nearer the axis. It joins the basket to the hollow input shaft of the even gears. In a shift K1 hands the torque over to K2 or back: one clamps, the other lets go.',
  'Внутрішній первинний вал': 'Inner input shaft',
  'Суцільний вал непарних передач. Він проходить крізь порожнистий вал і виступає за ним, тож його шестерні стоять далі від двигуна. Коли K1 відкрите, вал вільний і крутиться з обертами передачі, що чекає.':
    'The solid shaft of the odd gears. It runs through the hollow shaft and out behind it, so its gears sit further from the engine. With K1 open the shaft is free and turns at the speed of the gear that waits.',
  'Порожнистий первинний вал': 'Hollow input shaft',
  'Труба довкола внутрішнього вала, з шестернями парних передач. Два вали крутяться незалежно, кожен зі своїм зчепленням.':
    'A tube around the inner shaft, carrying the even gears. The two shafts turn independently, each with its own clutch.',
  'На ньому вільні шестерні передач і муфти синхронізаторів, а спереду — шестерня, що крутить головну передачу. Щоб коробка була коротшою, передачі розподілено між двома вторинними валами.':
    'It carries the loose gears and the synchronizer sleeves, and at its front the gear that turns the final drive. To keep the transmission short, the gears are split between two output shafts.',
  'Шестерня первинного вала': 'Input shaft gear',
  'Нарізана на валу або напресована на нього. Спільна шестерня крутить одразу дві передачі: дві вільні шестерні на різних вторинних валах або вільну шестерню й вал заднього ходу.':
    'Cut on the shaft or pressed onto it. A shared gear serves two ratios at once: two loose gears on different output shafts, or a loose gear and the reverse shaft.',
  'Вільна шестерня': 'Loose gear',
  'Крутиться на голчастому підшипнику на вторинному валу, доки муфта синхронізатора не з’єднає її з валом. Колір каже, з якого боку вона: синій — непарний, бурштиновий — парний.':
    'It turns on a needle bearing on the output shaft until a synchronizer sleeve locks it to the shaft. The color tells its side: blue odd, amber even.',
  'Вал заднього ходу': 'Reverse shaft',
  'Одна його шестерня зачеплена з шестернею першої передачі, друга крутить вільну шестерню заднього ходу. Додаткове зачеплення змінює напрям обертання, тож задній хід працює через те саме зчеплення, що й перша.':
    'One of its gears meshes with the input shaft gear for first, the other turns the loose reverse gear. The extra mesh reverses the direction, so reverse sits on the same clutch as first.',
  'Постійна пара': 'Constant pair',
  'Шестерні обох вторинних валів крутять одне колесо на валу конічної шестерні. Porsche публікує число цієї пари окремо від головної передачі.':
    'The gears of both output shafts turn a single gear on the pinion shaft. Porsche publishes this pair’s ratio separately from the final drive.',
};
