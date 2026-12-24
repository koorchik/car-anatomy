import type { Dictionary } from '../english.ts';

/** The sequential page: its dash with the lever, the ride's chart and figures, demonstration 15 and the part cards. */
export const GEARBOX_SEQUENTIAL_UI_EN: Dictionary = {
  // Part cards (src/scene/gearbox/sequential-parts.ts).
  'Вал за зчепленням. Шестерні закріплені на ньому й завжди зачеплені з шестернями вторинного вала.':
    'The shaft behind the clutch. Its gears are fixed to it and always in mesh with the gears on the output shaft.',
  'Вал із ведучою зірочкою ланцюга. Шестерні на ньому крутяться вільно, доки кулачкове кільце не з’єднає одну з них із валом.':
    'The shaft with the chain’s front sprocket. Its gears spin freely until a dog ring locks one of them to the shaft.',
  'Шестерня первинного вала': 'Input shaft gear',
  'Шестерня, зроблена разом із валом або посаджена на шліци. У коробках мотоциклів шестерні зазвичай прямозубі: осьової сили немає, а їхнього шуму за гулом двигуна не чути.':
    'A gear cut on the shaft or fitted on its splines. Motorcycle gearboxes usually have spur gears: there is no axial force, and their noise is drowned out by the engine.',
  'Вільна шестерня': 'Loose gear',
  'Крутиться на валу, доки в її вікна не зайдуть кулачки кільця. Без синхронізатора: швидкості вирівнює сам удар кулачків.':
    'It spins on the shaft until the ring’s dogs drop into its windows. No synchronizer: the dogs’ impact itself matches the speeds.',
  'Кулачкове кільце': 'Dog ring',
  'Сидить на шліцах вторинного вала й ковзає вздовж нього. Кілька великих кулачків із кожного боку з широким зазором: вони встигають зайти у вікна, навіть коли оберти трохи різні.':
    'It sits on the output shaft’s splines and slides along it. A few big dogs on each side with wide clearance: they find their windows even when the speeds differ a little.',
  'Охоплює кільце й ковзає по своєму стрижню. Палець вилки сидить у доріжці барабана, тож вилка стоїть там, де доріжка.':
    'It straddles the ring and slides on its rail. The fork’s pin sits in a track of the drum, so the fork goes wherever the track leads it.',
  'Барабан перемикання': 'Shift drum',
  'Циліндр із зігнутими доріжками. Кожне натискання важеля повертає його на одну позицію, і доріжки переводять вилки: лише на сусідню передачу, вгору чи вниз.':
    'A cylinder with curved tracks. Each press of the lever turns it one detent, and the tracks move the forks: only to the next gear, up or down.',
  'Первинна передача': 'Primary drive',
  'Пара шестерень від колінвала до кошика зчеплення, перед зчепленням. Зменшує оберти в кілька разів, тож зчеплення крутиться повільніше за колінвал.':
    'The gear pair from the crankshaft to the clutch basket, ahead of the clutch. It cuts the speed severalfold, so the clutch turns slower than the crankshaft.',
  'Колінвал': 'Crankshaft',
  'Його шестерня крутить кошик зчеплення.': 'Its gear turns the clutch basket.',
  'Кошик зчеплення': 'Clutch basket',
  'Мокре багатодискове зчеплення в оливі двигуна. Потрібне, щоб рушити й увімкнути першу; на ходу передачі вгору перемикають і без нього, з відсічкою запалювання.':
    'A wet multi-plate clutch running in the engine’s oil. It is needed to pull away and to select first; on the move a motorcycle can also shift up without it, using an ignition cut.',
  'Ведуча зірочка': 'Front sprocket',
  'На кінці вторинного вала. Ланцюг від неї до зірочки заднього колеса — ще одна знижувальна передача.':
    'On the end of the output shaft. The chain from it to the rear sprocket is one more reduction.',
  'Ланцюг': 'Chain',
  'Роликовий ланцюг до заднього колеса. Він не змінює напряму обертання, тож зірочки крутяться в один бік.':
    'A roller chain to the rear wheel. It does not reverse the rotation, so both sprockets turn the same way.',
  'Картер двигуна й коробки': 'Engine and gearbox crankcase',
  'Коробка мотоцикла сидить у картері двигуна й змащується тією самою оливою.': 'A motorcycle’s gearbox sits in the engine’s crankcase and runs in the same oil.',
  'Виходить із картера назад, до карданного вала. Шестерні на ньому крутяться вільно, доки кулачкове кільце не з’єднає одну з них із валом.':
    'It leaves the case at the back for the driveshaft. Its gears turn freely until a dog ring locks one of them to the shaft.',
  'В авто кулачкова коробка стоїть за зчепленням у власному картері й має власну оливу, а не спільну з двигуном, як у мотоцикла.':
    'In a car a dog box sits behind the clutch in a case of its own with its own oil, rather than sharing the engine’s oil as on a motorcycle.',

  // Article (src/ui/gearboxes/sequential/article.ts).
  'Передачі': 'Gears',
  'Порядок на барабані': 'Order on the drum',
  '{ratio} (зубців на зірочках: {front} і {rear}, ланцюг {pitch})': '{ratio} ({front}- and {rear}-tooth sprockets, {pitch} chain)',
  'Від колінвала до колеса': 'Crankshaft to wheel',
  'Швидкість на межі {rpm} об/хв, км/год': 'Speed at the {rpm} rpm limit, km/h',
  '{n} на кожному боці кільця, зазор {deg}°': '{n} on each side of the ring, {deg}° of free play',
  'Мотоцикл': 'Motorcycle',
  'Кулачки кілець': 'Dogs on the rings',
  '{kg} кг у спорядженому стані, база {mm} мм': '{kg} kg ready to ride, {mm} mm wheelbase',
  'Показати: кулачки й барабан': 'Show: the dogs and the drum',
  'Масу мотоцикліста (75 кг), опір повітря й кочення, інерцію коліс, гумові демпфери маточини, зчеплення й час перемикання (барабан — 30 мс, відсічка — 50 мс) ми оцінили: Honda цих даних не публікує.':
    'The 75 kg rider, the air and rolling resistance, the wheels’ inertia, the cush drive, the clutch and the shift times (30 ms for the drum, 50 ms for the ignition cut) are our estimates: Honda does not publish them.',
  'Мотоцикл їде просто зараз: справжній двигун CG125 з каталогу, первинна передача, зчеплення, коробка, ланцюг і заднє колесо, а в сідлі мотоцикліст. Тисни на газ, перемикай передачі клавішами E і Q, а час сповільнюй кнопками внизу, щоб побачити, як повертається барабан.':
    'The motorcycle is riding right now: the catalog’s real CG125 engine, the primary drive, the clutch, the gearbox, the chain and the rear wheel, with a rider aboard. Use the gas, E and Q, and slow time with the buttons below to see the drum turn.',
  'Опублікована найбільша швидкість {kmh} км/год.': 'The published top speed is {kmh} km/h.',
  'Опублікована найбільша швидкість {kmh} км/год; модель на четвертій доходить до {model} км/год, майже на межі обертів, тож із цими зірочками й первинною передачею більше не вийде. Чи були в тих замірах інші зірочки, ми не знаємо.':
    'The published top speed is {kmh} km/h; in fourth the model reaches {model} km/h, close to the rev limit, so with these sprockets and this primary drive it cannot go faster. Whether that measurement used other sprockets, we do not know.',

  // Chart (src/ui/gearboxes/sequential/chart.ts), the same words as the CVT page's.
  'Оберти й швидкість у часі': 'Revs and speed over time',
  '×1000 об/хв': '×1000 rpm',

  // Demonstration 15 (src/ui/gearboxes/sequential/demo.ts).
  'Кулачки зайшли на {gear}-й': 'The dogs have engaged gear {gear}',
  'Різниця швидкостей кулачка й шестерні була {rpm} об/хв. Удар забрав ½·J·Δω² = {j} Дж: швидкості стали однакові за мить, і цей стук чути. Що більша Δω, то він гучніший.':
    'The dog and the gear differed by {rpm} rpm. The impact absorbed ½·J·Δω² = {j} J: the speeds matched in an instant, and you hear that clunk. The bigger Δω, the louder it is.',
  '{from}→{to}: відсічка запалювання': '{from}→{to}: ignition cut',
  'Зчеплення не чіпаємо. Запалювання вимкнено на 50 мс: момент спадає, кулачки виходять із вікон, а барабан за 30 мс повертається на одну позицію. Його доріжки ведуть пальці вилок: одне кільце йде в середину, інше — на нову передачу.':
    'The clutch is left alone. The ignition is off for 50 ms: the torque falls away, the dogs slip out of their windows, and in 30 ms the drum turns one detent. Its tracks lead the forks’ pins: one ring goes to the middle, the other into the new gear.',
  '{from}→{to}: зчеплення вичавлене': '{from}→{to}: clutch pulled in',
  'З нейтралі першу вмикають, вичавивши зчеплення. Первинний вал ще крутиться, тож кулачки першої все одно клацають, але тихо: маса, що крутиться разом із валом, мала.':
    'First is selected from neutral with the clutch pulled in. The input shaft is still spinning, so first’s dogs clunk anyway, but softly: there is little mass behind it.',
  'Рушання на першій': 'Pulling away in first',
  'Зчеплення ковзає й тримає двигун на {rpm} об/хв, доки мотоцикл не набере швидкість. Далі воно замикається й більше не знадобиться: вгору перемикаємо без нього.':
    'The clutch slips and holds the engine at {rpm} rpm until the motorcycle gathers speed. Then it locks, and the clutch is not needed again: we shift up without it.',
  'Четверта, остання на барабані': 'Fourth, the last on the drum',
  'Далі барабан не провернеться: доріжки скінчилися. {kmh} км/год на {rpm} об/хв. Щоб повернутися на першу, треба пройти всі передачі по черзі.':
    'The drum turns no further: the tracks end here. {kmh} km/h at {rpm} rpm. To get back to first you have to go through every gear in turn.',
  'Розгін на {gear}-й': 'Accelerating in gear {gear}',
  'Повний газ: {kmh} км/год, {rpm} об/хв. На {shift} об/хв мотоцикліст штовхне важіль угору, і барабан переведе вилки лише на сусідню передачу.':
    'Full throttle: {kmh} km/h, {rpm} rpm. At {shift} rpm the rider lifts the lever, and the drum moves only to the next gear.',

  // Page and dash (src/ui/gearboxes/sequential/markup.ts, section.ts).
  'Мотоцикл на дорозі': 'Motorcycle on the road',
  'E — передача вгору, Q — вниз, пробіл — газ': 'E shifts up, Q down, space is the gas',
  'Графік': 'Chart',
  'Розгін з відсічками': 'Flat-shift run',
  'Зупинити мотоцикл': 'Stop the motorcycle',
  'Повний газ із місця, перемикання вгору на {rpm} об/хв без зчеплення, щоразу з відсічкою запалювання.':
    'Full throttle from a standstill, shifting up at {rpm} rpm without the clutch: an ignition cut on every shift.',
  'оберти двигуна': 'engine revs',
  'відсічка запалювання': 'ignition cut',
  'понад межу: {rpm} об/хв': 'over the limit: {rpm} rpm',
  'На {gear}-й двигун мав би {rpm} об/хв, а його межа — {limit}. Справжній барабан таке перемикання пропустив би, але двигун його не витримав би.':
    'In gear {gear} the engine would turn at {rpm} rpm, and its limit is {limit}. A real drum would let the shift through, but the engine would not survive it.',
  'Модель не дозволяє перемикатися вниз, якщо від цього двигун розкрутився б понад межу обертів: справжній барабан таке перемикання пропустив би, але двигун його не витримав би.':
    'The model refuses a downshift that would spin the engine past its rev limit: a real drum would let it through, but the engine would not survive it.',
  'Барабан': 'Drum',
  'Останній стук кулачків': 'Last dog clunk',
  'Останнє перемикання вгору': 'Last upshift',
  'Передача вниз': 'Shift down',
  'Передача вгору': 'Shift up',
  'Кулачкова коробка': 'Dog box',
  '{gearbox} · мотоцикл {bike} · {engine}': '{gearbox} · {bike} motorcycle · {engine}',
  '{from}→{to}: відсічка {ms} мс, {before} → {after} об/хв': '{from}→{to}: {ms} ms cut, {before} → {after} rpm',
  '{name}, поворот {deg}°': '{name}, turned {deg}°',
  'тримає': 'holding',
  'вичавлене': 'pulled in',
  'ковзає, {rpm} об/хв': 'slipping, {rpm} rpm',
  'Передача {gear}: Δω {rpm} об/хв, {j} Дж': 'gear {gear}: Δω {rpm} rpm, {j} J',
  'уповільнено ×{k}': 'slowed ×{k}',
};
