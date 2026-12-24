import type { Dictionary } from '../english.ts';

/** The CVT page: its dash, the run's chart and figures, demonstration 12 and the part cards of its model. */
export const GEARBOX_CVT_UI_EN: Dictionary = {
  // Part cards (src/scene/gearbox/cvt-parts.ts).
  'Первинний шків': 'Primary pulley',
  'Шків на вході варіатора: його крутить двигун через гідротрансформатор і муфту переднього ходу. Коли його щоки сходяться, ланцюг піднімається на більший радіус і число зменшується.':
    'The pulley at the CVT’s input: the engine turns it through the torque converter and the forward clutch. When its sheaves close in, the chain climbs to a larger radius and the ratio falls.',
  'Вторинний шків': 'Secondary pulley',
  'Шків на виході варіатора. Тиск оливи в його поршні притискає ланцюг так, щоб той не ковзав: із запасом понад момент, який передає ланцюг, але не більшим, ніж треба, бо на створення тиску йде паливо.':
    'The pulley at the CVT’s output. Oil pressure in its piston clamps the chain so that it does not slip: with a margin over the torque the chain carries, but no more, because pressure costs fuel.',
  'Нерухома щока': 'Fixed sheave',
  'Конічний диск на валу шківа. Кут конуса малий, близько 11°, тож ланцюг затискається між щоками клином і передає момент тертям.':
    'A cone-shaped disc on the pulley’s shaft. The cone angle is small, about 11°, so the chain is wedged between the sheaves and carries the torque by friction.',
  'Рухома щока з поршнем': 'Movable sheave with its piston',
  'Ковзає по шліцах вала. За нею поршень: тиск оливи зсуває щоку. Щоб ланцюг піднявся на Δr, щока проходить 2·Δr·tan λ: у нашій моделі близько 18 мм на весь діапазон.':
    'It slides on the shaft’s splines. Behind it is a piston: oil pressure moves the sheave. For the chain to climb by Δr, the sheave travels 2·Δr·tan λ: about 18 mm over the whole range in our model.',
  'Ланцюг': 'Chain',
  'Пластини, з’єднані пальцями; торці пальців спираються на щоки й передають момент тертям. Довжина ланцюга не змінюється, тож якщо він піднімається на одному шківі, то мусить опуститися на другому.':
    'Plates joined by pins; the ends of the pins bear on the sheaves and carry the torque by friction. The chain’s length is fixed, so if it climbs on one pulley it must drop on the other.',
  'Знижувальна пара': 'Reduction gears',
  'Косозуба пара за вторинним шківом: вона зсуває весь діапазон варіатора до потрібних чисел. Числа цієї пари Subaru не публікує, ми вивели їх з опублікованого діапазону.':
    'A helical pair behind the secondary pulley: it shifts the CVT’s whole range to the ratios needed. Subaru does not publish this pair’s ratio; we derived it from the published range.',
  'Вал переднього приводу': 'Front drive shaft',
  'Веде головну пару переднього диференціала, а через муфту повного приводу — карданний вал до задньої осі.':
    'It drives the front differential’s final drive gears and, through the all-wheel-drive clutch, the driveshaft to the rear axle.',
  'Картер варіатора': 'CVT case',
  'Литий алюміній. Усередині олива: вона змащує ланцюг і тисне на поршні щік, тож насос варіатора працює під великим тиском і забирає помітну частку потужності.':
    'Cast aluminum. Inside is oil: it lubricates the chain and pushes on the sheaves’ pistons, so the CVT’s pump works at high pressure and takes a noticeable share of the power.',

  // Article (src/ui/gearboxes/cvt/article.ts).
  'Діапазон варіатора': 'CVT range',
  'Шківи: радіуси ланцюга': 'Pulleys: chain radii',
  '{min}–{max} мм, міжосьова відстань {c} мм': '{min}–{max} mm, center distance {c} mm',
  'Довжина ланцюга': 'Chain length',
  'маса {kg} кг': '{kg} kg',
  'Опублікований діапазон {low}–{high}; модель дає {mlow}–{mhigh}.': 'Published range {low}–{high}; the model gives {mlow}–{mhigh}.',
  'Модель розганяється до 100 км/год за {model} с; опубліковано {published} с, але для європейського авто з іншою головною передачею.':
    'The model reaches 100 km/h in {model} s; the published {published} s is for the European car with a different final drive.',
  'Показати: ремінь без ступенів': 'Show: the belt without steps',
  'Сторінка показує заїзд, який модель порахувала наперед: справжній двигун на гідротрансформаторі, варіатор, повний привід, шини й опір руху за даними EPA. Вибери режим праворуч, а час сповільнюй кнопками внизу.':
    'The page shows a run the model computed in advance: the real engine on the torque converter, the CVT, all-wheel drive, the tires and the road load from the car’s row in the EPA data. Pick a mode on the right, and slow time down with the buttons below.',

  // Chart (src/ui/gearboxes/cvt/chart.ts).
  'Оберти й швидкість у часі': 'Revs and speed over time',
  '×1000 об/хв': '×1000 rpm',

  // Demonstration 12 (src/ui/gearboxes/cvt/demo.ts).
  'На гальмі': 'On the brake',
  'Двигун на холостому ходу, авто стоїть на гальмі. Варіатор чекає на найбільшому числі {ratio}: щоки первинного шківа розведені, ланцюг лежить на ньому на радіусі {rp} мм, а на вторинному — на радіусі {rs} мм.':
    'The engine idles and the car is held on the brake. The CVT waits at its shortest ratio, {ratio}: the primary pulley’s sheaves are apart, the chain runs on it at a radius of {rp} mm and on the secondary at {rs} mm.',
  'Рушання': 'Pulling away',
  'Повний газ. Поки гідротрансформатор ковзає, двигун швидко набирає оберти, а варіатор стоїть на найбільшому числі. Далі муфта блокування з’єднує двигун із варіатором, і оберти ростуть разом зі швидкістю, як на першій передачі: {rpm} об/хв на {kmh} км/год.':
    'Full throttle. While the torque converter slips, the engine quickly gains revs and the CVT stays at its shortest ratio. Then the lockup clutch joins the engine to the CVT, and the revs rise with the speed, as in first gear: {rpm} rpm at {kmh} km/h.',
  'Оберти стоять, авто розганяється': 'The revs hold steady, the car speeds up',
  'Двигун дійшов до обертів найбільшої потужності й тримає їх: {rpm} об/хв. Швидкість росте, бо число зменшується: щоки первинного шківа сходяться, ланцюг піднімається до {rp} мм, а на вторинному опускається до {rs} мм. Число {ratio}, довжина ланцюга та сама, {length} мм.':
    'The engine has reached its peak power and stays there: {rpm} rpm. The speed rises because the ratio falls: the primary pulley’s sheaves close in, the chain climbs to {rp} mm there and drops to {rs} mm on the secondary. The ratio is now {ratio}; the chain length is unchanged, {length} mm.',
  'Газ наполовину. Поки гідротрансформатор ковзає, варіатор стоїть на найбільшому числі. Далі муфта блокування з’єднує двигун із варіатором, і оберти ростуть разом зі швидкістю: {rpm} об/хв на {kmh} км/год.':
    'Half throttle. While the torque converter slips, the CVT stays at its shortest ratio. Then the lockup clutch joins the engine to the CVT, and the revs rise with the speed: {rpm} rpm at {kmh} km/h.',
  'Двигун тримає {rpm} об/хв, найнижчі оберти, на яких він дає потрібну потужність: навантажений майже повністю, він працює ощадніше. Швидкість росте, бо число зменшується: ланцюг піднімається на первинному шківі до {rp} мм. Число {ratio}.':
    'The engine holds {rpm} rpm, the lowest revs at which it gives the power needed: almost fully loaded, it runs more efficiently. The speed rises because the ratio falls: the chain climbs to {rp} mm on the primary pulley. The ratio is now {ratio}.',
  'Водій відпускає педаль': 'The driver eases off',
  'Щоб їхати зі сталою швидкістю, треба менше потужності, тож блок керування знижує оберти: {rpm} об/хв, число {ratio}. Ланцюг іде до краю первинного шківа, зараз радіус {rp} мм.':
    'A steady speed takes less power, so the control unit lowers the revs: {rpm} rpm, ratio {ratio}. The chain is moving toward the rim of the primary pulley and is now at a radius of {rp} mm.',
  'Верхня межа': 'Top of the range',
  'Ланцюг на найбільшому радіусі первинного шківа, {rp} мм: число {ratio}, далі варіатор не може. На {kmh} км/год двигун крутиться лише на {rpm} об/хв: саме для цього варіатору й потрібен широкий діапазон.':
    'The chain is at the primary pulley’s largest radius, {rp} mm: ratio {ratio}, and the CVT can go no further. At {kmh} km/h the engine turns at only {rpm} rpm; that is what the wide range is for.',
  'Ланцюг на найбільшому радіусі первинного шківа: число {ratio}, далі варіатор не може. Тепер оберти ростуть разом зі швидкістю, як на найвищій передачі.':
    'The chain is at the primary pulley’s largest radius: ratio {ratio}, and the CVT can go no further. Now the revs rise with the speed, as in top gear.',
  '7 ступенів': '7 steps',
  'Варіатор тримає сталі числа, як автомат — передачі: зараз ступінь {n} із 7, число {ratio}. Оберти ростуть зі швидкістю, а під час перемикання щоки за частку секунди переводять ланцюг на наступне число, і оберти падають.':
    'The CVT holds fixed ratios, as an automatic holds gears: now step {n} of 7, ratio {ratio}. The revs rise with the speed, and at a shift the sheaves move the chain to the next ratio in a fraction of a second, and the revs drop.',
  'Перемикання: щоки переводять ланцюг на наступне число, оберти падають. Ланцюг весь час передає момент, тож тяга не зникає, а лише зменшується.':
    'A shift: the sheaves move the chain to the next ratio and the revs drop. The chain never interrupts the drive, so the pull does not vanish, it only weakens.',

  // Page (src/ui/gearboxes/cvt/markup.ts, section.ts).
  'Повний газ з місця': 'Full throttle from rest',
  'Пів газу з місця, далі стала швидкість {kmh} км/год': 'Half throttle from rest, then a steady {kmh} km/h',
  'модель порахувала заїзд наперед, сторінка його відтворює': 'the model computed the run in advance, and the page plays it back',
  'Графік': 'Chart',
  'Режим варіатора': 'CVT mode',
  'Економ': 'Eco',
  'Спорт': 'Sport',
  'оберти двигуна': 'engine revs',
  'ціль': 'target',
  'Шківи, радіуси ланцюга': 'Pulleys, chain radii',
  'Хід рухомих щік': 'Movable sheave travel',
  'Ковзання гідротрансформатора': 'Torque converter slip',
  'Ланцюг передає / може передати': 'Chain carries / holds',
  'Час': 'Time',
  'Варіатор': 'CVT',
  'Економ: газ наполовину, а після {kmh} км/год — їзда зі сталою швидкістю. Блок керування сам відкриває дросель і тримає найнижчі оберти, на яких двигун дає потрібну потужність. Під час такої їзди ланцюг доходить до верхньої межі. На повному газі «Економ» дає те саме, що «Спорт».':
    'Eco, half throttle, then a steady {kmh} km/h. The control unit opens the throttle itself and holds the lowest revs at which the engine gives the power needed. At a steady speed the chain reaches the top of the range. At full throttle Eco gives the same result as Sport.',
  'Спорт: на повному газі двигун тримається на обертах найбільшої потужності, а число варіатора зменшується разом зі швидкістю.':
    'Sport: at full throttle the engine stays at the revs of peak power, and the CVT’s ratio falls as the speed rises.',
  '7 ступенів: варіатор тримає сім сталих чисел і перемикає їх, як автомат. Числа наші, рівномірно розподілені між краями діапазону.':
    '7 steps: the CVT holds seven fixed ratios and shifts between them like an automatic. The ratios are ours, spaced evenly between the ends of the range.',
  'первинний {rp} мм, вторинний {rs} мм': 'primary {rp} mm, secondary {rs} mm',
  'первинна {p} мм, вторинна {s} мм': 'primary {p} mm, secondary {s} mm',
  '{nm} / {cap} Н·м': '{nm} / {cap} N·m',
};
