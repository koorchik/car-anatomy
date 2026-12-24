// English for the car section: the overview's page and the cards of the car's own bodies and systems
// (src/scene/car/parts.ts). The section's chunk registers it before it loads (src/ui/car/load.ts).

export const CAR_EN: Record<string, string> = {
  // The page (src/ui/car/).
  'Авто цілком. Анатомія авто': 'The whole car. Car Anatomy',
  'Тривимірна модель авто. Перетягуй, щоб обертати, коліщатком наближай, клацни частину, щоб побачити її систему.':
    '3D model of the car. Drag to turn it, scroll to zoom, click a part to see its system.',
  'Про авто': 'About the car',
  'Задній привід': 'Rear-wheel drive',
  'двигун поперек спереду': 'transverse front engine',
  'двигун уздовж спереду': 'longitudinal front engine',
  'двигун поперек посередині': 'transverse mid engine',
  'двигун уздовж посередині': 'longitudinal mid engine',
  'двигун поперек ззаду': 'transverse rear engine',
  'двигун уздовж ззаду': 'longitudinal rear engine',

  // The overview (stage C1b): the chips, the cards of the systems, the article and the table "All cars".
  'Усі авто': 'All cars',
  'Попереднє': 'Previous',
  'Наступне': 'Next',
  'Попереднє авто': 'Previous car',
  'Наступне авто': 'Next car',
  'Попереднє або наступне авто': 'Previous or next car',
  'Ціле авто {n} з {of} · усього авто {all}': 'Whole car {n} of {of} · {all} cars in all',
  'інше авто': 'another car',
  'Цілком можна відкрити {whole} авто, ще для {parts} є окремі вузли. Цілком відкривається авто, для кожної системи якого вже є модель; картки решти ведуть до їхніх вузлів у розділах.':
    '{whole} cars open whole, {parts} more by their parts. A car opens whole once there is a model of every one of its systems; the cards of the rest lead to their parts in the sections.',
  'Відкриваються цілком': 'Open as whole cars',
  'Є окремі вузли': 'Separate parts only',
  'Двигун, модель конструктора': 'Engine, the designer’s model',
  'Збери своє авто': 'Build your own car',
  'Візьми готове авто за основу, зміни двигун, коробку чи підвіску й поїдь.': 'Take a ready car as the base, change its engine, transmission or suspension, and drive it.',
  'Маса за даними виробника; що саме до неї входить, кожен визначає по-своєму.': 'Weight as the manufacturer states it; makers differ on what exactly it includes.',
  'Двигун стоїть поперек над передніми колесами, коробка поруч із ним, а головна передача в тому самому картері, тож від коробки одразу йдуть піввісі. Увесь силовий агрегат уміщується між передніми колесами, тому салон виходить довгим при короткому кузові, а карданного вала й заднього моста немає зовсім. Плата за це — тіснота спереду: двигун із коробкою займають місце, куди мали б повертатися колеса, тож кут повороту коліс обмежений. Передні колеса водночас тягнуть і кермують, тож у потужному авто тяга відчувається на кермі.': 'The engine sits crosswise over the front wheels with the transmission beside it, and the final drive is in the same case, so the halfshafts come straight out of the transmission. The whole powertrain fits between the front wheels, which gives a long cabin in a short body, with no driveshaft and no rear axle at all. The price is a crowded front end: the engine and transmission take up the width the wheels would turn into, so the steering angle is limited. The front wheels both pull and steer, so in a powerful car you feel the pull through the steering wheel.',
  'Двигун стоїть уздовж спереду, коробка позаду нього, а кардан несе обертання до заднього моста. Так маса розподіляється між осями рівніше, а передні колеса лише кермують, але кардан забирає місце в салоні.': 'The engine sits lengthwise at the front, the transmission behind it, and a driveshaft carries the drive to the rear axle. The weight is split more evenly between the axles and the front wheels only steer, but the driveshaft takes room from the cabin.',
  'Двигун стоїть ззаду, за задньою віссю, а коробка перед ним. Вага над ведучими колесами дає добре зчеплення під час розгону, але перед легкий, і авто вимагає уважності на межі зчеплення з дорогою.': 'The engine sits at the back, behind the rear axle, with the transmission ahead of it. The weight over the driven wheels gives good traction when accelerating, but the front is light, and the car asks for care at the limit.',
  'Двигун стоїть між салоном і задньою віссю. Найважча частина авто ближче до центра мас, тож авто легко повертає, але місця для людей і багажу менше.': 'The engine sits between the cabin and the rear axle. The heaviest part of the car is close to its center of mass, so it turns in easily, but there is less room for people and luggage.',
  'Компоновка авто: де стоїть двигун і які колеса він крутить.': 'The car’s layout: where the engine sits and which wheels it drives.',
  'маса авто': 'the car’s weight',
  'ширина без дзеркал': 'the width without mirrors',
  'що саме входить до маси': 'what exactly the weight includes',
  'куди дивиться двигун': 'which way the engine faces',
  'Преса, каталоги й енциклопедії: {list}.': 'Press, catalogs and encyclopedias: {list}.',
  'звис спереду': 'front overhang',
  'звис ззаду': 'rear overhang',
  'дорожній просвіт': 'ground clearance',
  'профіль кузова': 'body profile',
  'розгін 0–100 км/год': '0–100 km/h time',
  'де стоїть двигун': 'where the engine sits',
  'межі моторного відсіку': 'the edges of the engine bay',
  'де зріз вихлопу': 'where the exhaust exits',
  'де бак': 'where the tank sits',
  'де радіатор': 'where the radiator sits',
  'де інтеркулер': 'where the intercooler sits',
  'Роки': 'Years',
  '{kg} кг, споряджена': '{kg} kg, curb',
  '{kg} кг': '{kg} kg',
  'Довжина, ширина, висота': 'Length, width, height',
  '{l} × {w} × {h} мм': '{l} × {w} × {h} mm',
  'Колісна база': 'Wheelbase',
  '{hp} к. с.': '{hp} hp',
  'Клацни систему на моделі або кнопку під назвою: камера наблизиться до неї, решта авто поблідне, а картка покаже її числа й поведе в її розділ саме з цим авто.': 'Click a system on the model or a button under the name: the camera moves up to it, the rest of the car fades, and the card shows its figures and leads into its section with this very car.',
  'Це авто в розділах': 'This car in the sections',
  'Точки компоновки (де стоять двигун, бак, радіатор, зріз вихлопу) і профіль кузова виробники здебільшого не публікують: їх оцінено за кресленнями й фотографіями.': 'Manufacturers mostly do not publish the layout points (where the engine, tank, radiator and tailpipe sit) or the body profile: they are estimated from drawings and photos.',
  'Зчеплення й коробка': 'Clutch and transmission',
  'дисковий самоблок': 'plate limited-slip',
  'самоблок Torsen': 'Torsen limited-slip',
  'гвинтовий самоблок': 'helical limited-slip',
  'в’язкісна муфта': 'viscous coupling',
  'керована муфта': 'electronically controlled coupling',
  'стійка Макферсон': 'MacPherson strut',
  'багатоважільна': 'multilink',
  'подвійні поперечні важелі': 'double wishbone',
  'картер з перегородками': 'baffled sump',
  'сухий картер з окремим баком': 'dry sump with a separate tank',
  'механічне впорскування': 'mechanical injection',
  '{hp} к. с. при {rpm} об/хв': '{hp} hp at {rpm} rpm',
  '{nm} Н·м при {rpm} об/хв': '{nm} N·m at {rpm} rpm',
  '{litres} л, циліндрів: {n}': '{litres} L, {n} cylinders',
  'Як стоїть': 'How it sits',
  'поперек, колінвал уздовж осі коліс': 'transverse, crankshaft parallel to the axles',
  'уздовж, колінвал уздовж авто': 'longitudinal, crankshaft along the car',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть поперек, тож коробка прикручена збоку, на одній лінії з колінвалом, і весь силовий агрегат уміщується між передніми колесами, звільняючи салон.': 'The same engine as on its own page, at the same scale. It sits crosswise, so the transmission bolts to its side, in line with the crankshaft, and the whole powertrain fits between the front wheels, freeing up the cabin.',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж, а коробка прикручена позаду нього, на одній лінії з колінвалом.': 'The same engine as on its own page, at the same scale. It sits lengthwise, with the transmission bolted behind it, in line with the crankshaft.',
  'механічна, {n}-ступенева': 'manual, {n}-speed',
  'автоматична, {n}-ступенева': 'automatic, {n}-speed',
  'Зчеплення сидить на маховику, за ним двовальна коробка: первинний вал від зчеплення, вторинний поруч. Головна пара й диференціал стоять у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.': 'The clutch sits on the flywheel, followed by a two-shaft transmission: the input shaft from the clutch, the output shaft beside it. The final drive and the differential sit in the same case, so the halfshafts come straight out of the transmission to the wheels.',
  'Зчеплення сидить на маховику, за ним коробка передач, від якої обертання йде далі до ведучих коліс.': 'The clutch sits on the flywheel, followed by the transmission, from which the drive goes on to the driven wheels.',
  'Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю на повороті. Гвинтовий самоблок тертям своїх косозубих сателітів передає більше моменту колесу, що тримає дорогу краще. Колесо в повітрі опору не чинить, і тоді його тримає лише попереднє стиснення самоблока.': 'The last pair of gears cuts the revs once more before the wheels, and the differential lets the wheels turn at different speeds in a corner. A helical limited-slip differential uses the friction of its helical pinions to send more torque to the wheel with the better grip. A wheel in the air offers no resistance, and then only the preload holds it.',
  'Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю на повороті.': 'The last pair of gears cuts the revs once more before the wheels, and the differential lets the wheels turn at different speeds in a corner.',
  'Коефіцієнт блокування й попереднє стиснення самоблока виробник не публікує.': 'The manufacturer does not publish the limited-slip differential’s torque bias ratio or preload.',
  'однакової довжини': 'equal length',
  'Вали від диференціала до коліс, з шарнірами рівних кутових швидкостей на обох кінцях: внутрішній дає валу ходити разом із підвіскою, зовнішній ще й повертатися з колесом. Диференціал стоїть не посередині, тож без проміжного вала піввісі були б різної довжини, а різні кути шарнірів смикали б кермо під газом.': 'Shafts from the differential to the wheels, with constant-velocity joints at both ends: the inner one lets the shaft move with the suspension, the outer one also lets the wheel steer. The differential is off center, so without an intermediate shaft the halfshafts would be of different lengths, and the different joint angles would tug at the steering wheel under power.',
  'Вали від диференціала до коліс, з шарнірами рівних кутових швидкостей на обох кінцях: вони дають валу ходити разом із підвіскою.': 'Shafts from the differential to the wheels, with constant-velocity joints at both ends: they let the shaft move with the suspension.',
  'Ліва, від шарніра до колеса': 'Left, from joint to wheel',
  'Права, від шарніра до колеса': 'Right, from joint to wheel',
  'Де саме стоять внутрішні шарніри, виробник не публікує: їх виведено з того, де стоїть коробка.': 'The manufacturer does not publish exactly where the inner joints sit: they are derived from where the transmission sits.',
  'стійка Макферсон з розщепленою віссю повороту': 'MacPherson strut with a split steering axis',
  'Плече осі повороту на висоті центра колеса': 'Steering-axis offset at wheel-center height',
  'звичайна стійка {plain} мм, розщеплені осі {split} мм': 'plain strut {plain} mm, split axis {split} mm',
  'У моделі': 'In the model',
  'є': 'yes',
  '{mm} мм, трубчастий': '{mm} mm, tubular',
  'У звичайної стійки колесо повертається разом з усією стійкою навколо лінії від верхньої опори до кульової опори, і ця лінія проходить далеко від колеса. Тут поворотний кулак крутиться на власній осі в носії, а стійка лишається нерухомою. Вісь повороту стоїть ближче до середини колеса, тож тяга під газом менше смикає кермо.': 'On a plain strut the wheel steers together with the whole strut, around a line from the top mount to the ball joint, and that line passes far from the wheel. Here the knuckle turns on its own axis in a carrier while the strut stays put. The steering axis sits closer to the middle of the wheel, so the pull under power tugs less at the steering wheel.',
  'Підвіска передніх коліс разом із піввісями: геометрія та сама, що на сторінці підвісок.': 'The front suspension together with the halfshafts: the same geometry as on the suspension page.',
  'Плече звичайної стійки взято з патенту Honda US8205900B1, розщеплених осей з того самого патенту (30–40 мм) і з даних Ford про RevoKnuckle (20–30 мм). Свого числа для Civic Type R Honda не публікує.': 'The plain strut’s offset is taken from Honda patent US8205900B1, the split axis’s from the same patent (30–40 mm) and from Ford’s data on RevoKnuckle (20–30 mm). Honda does not publish a figure of its own for the Civic Type R.',
  'Кожне колесо тримають кілька окремих тяг, і кожна задає свій рух: одні тримають розвал, інша сходження. Так можна налаштувати, як колесо повертається на ході підвіски й під бічною силою, окремо від того, як воно ходить угору й униз.': 'Each wheel is held by several separate links, and each one sets its own motion: some hold the camber, another the toe. This makes it possible to tune how the wheel steers over bumps and under side force separately from how it moves up and down.',
  'рейка': 'rack',
  'Рейка йде поперек авто, а рульові тяги з’єднують її кінці з поворотними кулаками обох коліс. Внутрішнє колесо на повороті повертається на більший кут, ніж зовнішнє, бо описує менше коло.': 'The rack runs across the car, and the tie rods connect its ends to the knuckles of both wheels. In a corner the inner wheel turns through a larger angle than the outer one, because it follows a smaller circle.',
  'Радіус розвороту': 'Turning radius',
  'Повний поворот зовнішнього колеса': 'Outer wheel at full lock',
  'Кут повного повороту виведено з опублікованого радіуса чи діаметра розвороту й колісної бази; рульові важелі типові.':
    'The full-lock angle is derived from the published turning circle and the wheelbase; the steering arms are typical.',
  'Колесо крутиться на маточині, у ній підшипник. Від розміру шини залежить радіус кочення, а з ним і те, скільки обертів двигуна припадає на кілометр за годину на кожній передачі.': 'The wheel turns on a hub with a bearing inside. The tire size sets the rolling radius, and with it how many engine revs go into each km/h in every gear.',
  'Шини спереду': 'Front tires',
  'Шини ззаду': 'Rear tires',
  'Посадковий діаметр дисків': 'Rim diameter',
  'Радіус кочення': 'Rolling radius',
  '{front} мм спереду, {rear} мм ззаду': '{front} mm front, {rear} mm rear',
  'дискові': 'disc',
  'Скоба стискає колодками диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Розміри дисків і скоб тут типові.': 'The caliper’s pads squeeze the rotor, which spins with the wheel, and the friction turns the car’s motion into heat. The rotor and caliper sizes here are typical.',
  'Даних про гальма цього авто на сайті ще немає. Які бувають гальма, показує розділ «Гальма».': 'The site has no figures for this car’s brakes yet. The Brakes section shows the kinds there are.',
  'Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами цього авто, скоби — за їхнім видом і поршнями, а решта форми типова.':
    'The caliper squeezes the rotor, which turns with the wheel, between its pads, and the friction turns the car’s motion into heat. The rotors are drawn to this car’s sizes and the calipers to their kind and pistons; the rest of the shape is typical.',
  'Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами збірки, скоби — за їхнім видом і поршнями, а решта форми типова.':
    'The caliper squeezes the rotor, which turns with the wheel, between its pads, and the friction turns the car’s motion into heat. The rotors are drawn to the build’s sizes and the calipers to their kind and pistons; the rest of the shape is typical.',
  'У колеса такого розміру власні гальма цього авто не вміщаються, тому тут намальовано типові.': 'This car’s own brakes do not fit inside wheels of this size, so typical ones are drawn here.',
  'У колеса такого розміру гальма збірки не вміщаються, тому тут намальовано типові.': 'The build’s brakes do not fit inside wheels of this size, so typical ones are drawn here.',
  'Робочий циліндр розводить колодки, вони тиснуть зсередини на барабан, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Барабани намальовано за їхнім діаметром і шириною накладок, а стінки й щит типові.':
    'The wheel cylinder spreads the shoes, they press from inside on the drum, which turns with the wheel, and the friction turns the car’s motion into heat. The drums are drawn to their diameter and the width of their linings; the walls and the backing plate are typical.',
  'На одній осі скоба стискає колодками диск, на другій колодки тиснуть зсередини на барабан. І диск, і барабан крутяться разом із колесом, а тертя перетворює рух авто на тепло. Розміри дисків, барабанів і накладок справжні, решта форми типова.':
    'On one axle the caliper squeezes a rotor between its pads; on the other the shoes press on a drum from inside. Rotor and drum both turn with the wheel, and the friction turns the car’s motion into heat. The sizes of the rotors, drums and linings are the real ones; the rest of the shape is typical.',
  'барабанні': 'drum',
  'барабани спереду, диски ззаду': 'drums front, discs rear',
  'диски спереду, барабани ззаду': 'discs front, drums rear',
  'Передні барабани': 'Front drums',
  'Задні барабани': 'Rear drums',
  'Передні колодки': 'Front shoes',
  'Задні колодки': 'Rear shoes',
  'одна колодка набіжна, друга збіжна': 'one shoe leads, the other trails',
  'обидві колодки набіжні': 'both shoes lead',
  'перша колодка притискає другу': 'the first shoe pushes the second',
  'Гальмівний барабан': 'Brake drum',
  'Внутрішній діаметр і ширина накладок: {size}.': 'Inner diameter and lining width: {size}.',
  'Чавунна чаша, що крутиться разом із колесом. Колодки розходяться всередині й притискаються до неї, а тепло виходить лише назовні, тож холоне барабан повільніше за диск.':
    'An iron bowl that turns with the wheel. The shoes spread inside and press against it, while the heat leaves only on the outside, so a drum cools more slowly than a rotor.',
  'Щит із колодками': 'Backing plate with the shoes',
  'Нерухомий щит закриває барабан із боку авто. На ньому закріплено колодки, їхню опору й робочий циліндр, {d} мм.':
    'The fixed plate closes the drum on the car’s side. It carries the shoes, their anchor and the wheel cylinder, {d} mm.',
  'Схема колодок: {shoes}.': 'Shoe layout: {shoes}.',
  'Трос ручного гальма розводить ті самі колодки.': 'The parking brake’s cable spreads the same shoes.',
  'дискові, нерухомі скоби': 'disc, fixed calipers',
  'дискові, плаваючі скоби': 'disc, floating calipers',
  '{n} лопатка': '{n} vane',
  '{n} лопатки': '{n} vanes',
  '{n} лопаток': '{n} vanes',
  'Диски тут керамічні, це опція. Стандартні чавунні: {front} спереду, {rear} ззаду.': 'The rotors here are ceramic, which is an option. The standard iron ones are {front} front, {rear} rear.',
  'Діаметр і товщина: {size}.': 'Diameter and thickness: {size}.',
  'Диск вентильований: між двома щоками {ribs}, і колесо, обертаючись, проганяє між ними повітря.': 'A vented rotor: there are {ribs} between its two plates, and the turning wheel pumps air between them.',
  'Диск суцільний, без каналів усередині.': 'A solid rotor, with no channels inside.',
  'Він із карбон-кераміки, з отворами, на алюмінієвій маточині.': 'It is carbon-ceramic and drilled, on an aluminum hat.',
  'Кераміка на цьому авто — опція: стандартні диски чавунні, {size}.': 'Ceramic is an option on this car: the standard rotors are iron, {size}.',
  'У маточині диска схований барабан стоянкового гальма.': 'The parking brake’s drum hides in the rotor’s hat.',
  'Обертається разом із колесом: колодки стискають його, і тертя перетворює рух на тепло.': 'It turns with the wheel: the pads squeeze it, and the friction turns motion into heat.',
  'Гальмівна скоба, або супорт': 'Brake caliper',
  'Нерухома скоба, {pistons}: порівну з обох боків диска. Вони тиснуть на обидві колодки одразу, а сама скоба прикручена до кулака й не рухається.':
    'A fixed caliper, {pistons}, as many on each side of the rotor. They press on both pads at once, and the caliper itself is bolted to the knuckle and does not move.',
  'Плаваюча скоба, {pistons} з внутрішнього боку. Звідти притискається перша колодка, а корпус скоби зсувається напрямними назустріч і притягує до диска другу.':
    'A floating caliper, {pistons} on the inboard side. The inner pad is pushed on from there, and the caliper’s body slides the other way on its pins and pulls the outer one onto the rotor.',
  'Гальма: нерухома скоба': 'Brakes: fixed caliper',
  'Гальма: плаваюча скоба': 'Brakes: floating caliper',
  'Сторінка гальм цього авто.': 'This car’s brakes page.',
  'від турбіни до зрізу': 'from the turbo to the tailpipe',
  'від турбін до зрізу': 'from the turbos to the tailpipe',
  'Двигун стоїть над самим зрізом, тож лінія коротка: від двигуна вниз, назад уздовж його боку, через каталізатор у глушник, що лежить поперек авто між двигуном і зрізом. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.':
    'The engine sits right over the tailpipe, so the line is short: down from the engine, back along its side, through the catalytic converter into a muffler lying across the car between the engine and the tailpipe. The pipe lengths in the sound synthesis are tuned to the engine’s sound, not to this car, so they differ from the line the layout sets.',
  'поперек авто за двигуном': 'across the car behind the engine',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж за задньою віссю, шківом назад, а коробка прикручена перед ним, між задніми колесами, на одній лінії з колінвалом.':
    'The same engine as on its page, at the same scale. It sits lengthwise behind the rear axle, pulley rearward, and the transmission is bolted ahead of it, between the rear wheels, in line with the crankshaft.',
  'Підвіска передніх коліс: геометрія та сама, що на сторінці підвісок. Колеса тут лише кермують, піввісей до них немає.':
    'The suspension of the front wheels: the same geometry as on the suspension page. These wheels only steer, and no halfshafts reach them.',
  'Радіатори стоять спереду, де повітря найбільше, а двигун ззаду, тож рідина йде до них і назад трубами під днищем через усе авто. Розмір радіаторів і те, як проходять труби, тут типові.':
    'The radiators sit in the nose, where there is the most air, and the engine is at the back, so the coolant goes to them and back through pipes under the floor along the whole car. The radiators’ size and the pipes’ path here are typical.',
  'Стиснене турбінами повітря гаряче. Інтеркулери лежать над двигуном під решіткою кришки моторного відсіку, і повітря крізь неї охолоджує їх, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулерів тут типовий, а патрубки до них ще не намальовано.':
    'Air compressed by the turbos is hot. The intercoolers lie over the engine under the grille of the engine lid, and air flowing through it cools them, so denser air with more oxygen goes into the cylinders. The intercoolers’ size here is typical, and their pipes are not drawn yet.',
  'Бак лежить спереду, між передніми колесами, перед салоном: двигун ззаду, тож тут є вільне місце. Насос у баку жене паливо магістраллю під днищем через усе авто до двигуна. Форма бака й шлях магістралі тут умовні.':
    'The tank lies at the front, between the front wheels ahead of the cabin: the engine is at the back, so the nose has room. The pump in the tank sends fuel through the fuel line under the floor along the whole car to the engine. The tank’s shape and the line’s path here are schematic.',
  'Оболонка за розмірами справжнього авто. Кришку двигуна ззаду побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.':
    'A shell with the real car’s dimensions. The engine lid at the back is built from the same engine bay the fit check uses, so the picture and the check always agree. There are no doors, handles or lights: the body here only shows where everything sits.',
  'від колектора до зрізу': 'from the manifold to the tailpipe',
  'Лінія від двигуна під днищем до зрізу ззаду: каталізатор одразу за двигуном, далі глушник. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.': 'The line from the engine under the floor to the tailpipe at the back: the catalytic converter right behind the engine, then the muffler. The pipe lengths in the sound synthesis are tuned to the engine’s sound, not to this car, so they differ from the line the layout sets.',
  'Лінія в авто': 'Line in the car',
  'До глушника в синтезі звуку': 'To the muffler in the sound synthesis',
  'там, де він стоїть у синтезі звуку': 'where the synthesis puts it',
  'на своєму місці під задньою частиною': 'in its place under the rear',
  'Як вихлоп формує звук, пояснює стаття двигуна.': 'The engine’s article explains how the exhaust shapes the sound.',
  'Олива стікає в піддон під колінвалом, а насос бере її звідти через забірник. На довгому повороті чи під час гальмування олива хлюпає до стінки піддона, і забірник може хапнути повітря: що з цього виходить на треку, показує сторінка оливи.': 'Oil drains into the pan under the crankshaft, and the pump draws it from there through the pickup. In a long corner or under braking the oil sloshes to the wall of the pan, and the pickup can suck in air: what that leads to on track is shown on the oil page.',
  'Олива стікає в піддон, а забірник стоїть у коробі з дверцятами, що відкриваються лише всередину, тож на повороті олива лишається біля нього. Як довго короб утримує оливу, показує сторінка оливи.': 'Oil drains into the pan, and the pickup sits in a box with trap doors that open only inward, so in a corner the oil stays by it. How long the box holds is shown on the oil page.',
  'Олива лишається в самому двигуні, але окремі ступені насоса відкачують її з головок і картера до камери, де з неї виходить повітря, і насос тиску бере її звідти. Що з нею відбувається на поворотах треку, показує сторінка оливи.': 'The oil stays in the engine itself, but separate pump stages scavenge it from the heads and the crankcase into a chamber where the air leaves it, and the pressure pump draws it from there. What happens to it in corners on track is shown on the oil page.',
  'Ступені відкачування одразу забирають оливу з мілкого піддона в окремий бак, а насос тиску бере її з дна бака, тож нахил йому не страшний. Що з нею відбувається на поворотах треку, показує сторінка оливи.': 'Scavenge stages pull the oil straight out of the shallow pan into a separate tank, and the pressure pump draws it from the bottom of the tank, so tilt does not trouble it. What happens to it in corners on track is shown on the oil page.',
  'Олива з фільтром': 'Oil with filter',
  'повітряне': 'air',
  'Радіатор стоїть спереду, де повітря найбільше. Гаряча рідина від двигуна йде верхнім патрубком у радіатор, а охолоджена нижнім повертається до насоса. Розмір радіатора тут типовий.': 'The radiator sits in the nose, where there is the most air. Hot coolant from the engine goes through the upper hose into the radiator, and the cooled coolant returns to the pump through the lower one. The radiator’s size here is typical.',
  'з інтеркулером': 'with intercooler',
  'Стиснене турбіною повітря гаряче. Інтеркулер перед радіатором охолоджує його зустрічним потоком, і в циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.': 'Air compressed by the turbo is hot. The intercooler in front of the radiator cools it with the oncoming airflow, so denser air, and with it more oxygen, goes into the cylinders. The intercooler’s size here is typical.',
  '{bar} бар': '{bar} bar',
  'Бак лежить під заднім сидінням, між колесами: там він найкраще захищений від удару і менше зсуває центр мас, коли порожніє. Насос у баку жене паливо магістраллю під днищем до двигуна. Форма бака й шлях магістралі тут умовні.': 'The tank lies under the rear seat, between the wheels: there it is best protected in a crash and shifts the center of mass less as it empties. The pump in the tank sends fuel through the fuel line under the floor to the engine. The tank’s shape and the line’s path here are schematic.',
  'Оболонка за розмірами справжнього авто. Капот побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.': 'A shell with the real car’s dimensions. The hood is built from the same engine bay the fit check uses, so the picture and the check always agree. There are no doors, handles or lights: the body here only shows where everything sits.',
  'Колія спереду, ззаду': 'Track front, rear',
  '{front} мм, {rear} мм': '{front} mm, {rear} mm',
  'Дорожній просвіт': 'Ground clearance',
  'Системи авто': 'Car systems',
  'Відкрити розділ': 'Open the section',
  'Назад до авто': 'Back to the car',
  'Сторінка «Олива на треку» з двигуном цього авто.': 'The “Oil on track” page with this car’s engine.',
  'Сторінка двигуна цього авто з увімкненим шаром системи.': 'This car’s engine page with the system’s layer on.',
  'Сторінка двигуна цього авто.': 'This car’s engine page.',
  'Сторінка коробки цього авто.': 'This car’s transmission page.',
  'Сторінка підвіски цього авто.': 'This car’s suspension page.',
  'Сторінка підвіски цього авто, передня вісь.': 'This car’s suspension page, the front axle.',
  'Сторінка підвіски цього авто, задня вісь.': 'This car’s suspension page, the rear axle.',
  'Сцена «Кермо» на сторінці підвіски цього авто.': 'The “Steering” scene on this car’s suspension page.',
  'Сторінка шини цього авто: її пляма контакту під склом.': 'The page of this car’s tire: its contact patch under glass.',
  'Торкнись ще раз, щоб наблизити систему й відкрити її картку.': 'Tap again to zoom in on the system and open its card.',
  'Сторінка цього типу підвіски: самого авто на ній ще немає.': 'The page of this type of suspension: the car itself is not on it yet.',
  // The centre differential's levels on the lift and in the drive (src/ui/car/centre-dash.ts, centre-keys.ts).
  'Блокування міжосьового диференціала: слабше або сильніше': 'Center lock weaker or stronger',
  'Вільний: момент ділять шестерні, {front}:{rear}': 'Open: the gears split the torque, {front}:{rear}',
  'Заблоковано: осі крутяться разом': 'Locked: the axles turn together',
  'Муфта тримає: осі крутяться разом': 'The clutch holds: the axles turn together',
  'Муфта ковзає й передає {nm} Н·м (оцінка)': 'The clutch slips and carries {nm} N·m (estimate)',
  'Момент на осях': 'Torque at the axles',
  'Рівень {name}': '{name} level',
  '{name}: {n} з {of}': '{name}: {n} of {of}',
  'Блокування слабше (−)': 'Weaker lock (−)',
  'Блокування сильніше (+)': 'Stronger lock (+)',
  'Блокування слабше': 'Weaker lock',
  'Блокування сильніше': 'Stronger lock',
  'Розподіл моменту шестернями: {front}:{rear}': 'The gears’ split: {front}:{rear}',
  '{n} ручний рівень': '{n} manual level',
  '{n} ручні рівні': '{n} manual levels',
  '{n} ручних рівнів': '{n} manual levels',
  '{name} має {levels} (− і +). Який момент тримає його муфта, не опубліковано; {nm} Н·м — наша оцінка. Автоматичного режиму й механічного самоблока, що стоїть поруч у міжосьовому диференціалі, у моделі немає.':
    'The {name} has {levels} (− and +). The capacity of its clutch is not published; {nm} N·m is our estimate. The model has neither the automatic mode nor the mechanical limited-slip that sits beside the clutch in the center differential.',
  'Пригальмувати одне колесо': 'Brake one wheel',
  'Гальмо колеса': 'Brake wheel',
  'Корпус заднього диференціала': 'Rear diff case',
  'Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал зберігає лише суму їхніх обертів, а міжосьовий — лише зважене середнє обертів осей, тож різниця зникає нескоро: на підйомнику, без опору дороги, вирівнювати оберти майже нічому.':
    'The rear wheels turn at different speeds: left {left} rpm, right {right} rpm. The rear differential fixes only the sum of their speeds, and the center one only the weighted mean of the axles, so the difference lasts a long time: on the lift, with no road to push against, there is next to nothing to even them out.',
  'Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. {name} зрівнює лише середні оберти осей, а між колесами кожної осі є ще її власний диференціал. Різниця зникає нескоро: на підйомнику, без опору дороги, вирівнювати оберти майже нічому.':
    'The rear wheels turn at different speeds: left {left} rpm, right {right} rpm. The {name} holds the axles together, but only their mean speeds, and the two wheels of each axle still have a differential between them. The difference lasts a long time: on the lift, with no road to push against, there is next to nothing to even them out.',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. {name} блокує міжосьовий диференціал, тож передня й задня осі крутяться разом. Пригальмуй одне колесо, а тоді зменш рівень {name} (−) до 0, і осі почнуть крутитися з різною швидкістю.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The {name} keeps the center differential locked, so the front and rear axles turn together. Brake one wheel, then take the {name} (−) down to 0, and the axles will turn at different speeds.',
  'Заднє ліве колесо стоїть, але {name} тримає осі разом: передня {front} об/хв, задня {rear} об/хв. Швидкість, яку воно втратило, дістається лише сусідньому: праве заднє крутиться вдвічі швидше за свою вісь, {right} об/хв.':
    'The rear left wheel stands still, but the {name} holds the axles together: front {front} rpm, rear {rear} rpm. The speed it does not take goes only to its neighbor: the rear right wheel turns twice as fast as its axle, {right} rpm.',
  'Заднє ліве колесо стоїть, і міжосьовий диференціал дає осям крутитися з різною швидкістю: передня {front} об/хв, задня {rear} об/хв. Його шестерні тримають лише зважене середнє, {sf}·ω_пер + {sr}·ω_зад = {mean} об/хв, тож швидкість, якої бракує ззаду, дістається передній осі. Підвищ рівень {name} (+), і оберти осей зрівняються.':
    'The rear left wheel stands still, and the center differential lets the axles turn at different speeds: front {front} rpm, rear {rear} rpm. Its gears fix only the weighted mean, {sf}·ω_front + {sr}·ω_rear = {mean} rpm, so the speed the rear lacks goes to the front axle. Raise the {name} level (+), and the axles will turn at the same speed again.',
  // «On the lift» (src/ui/car/lift-mode.ts, lift-keys.ts).
  'Цей привід на підйомнику ще не змодельовано': 'This drivetrain is not modeled on the lift yet',
  'На підйомнику оберти задають газ і колеса, тож тримати двигун на малих обертах тут не можна. Повільний рух дає «Наочно».': 'On the lift the gas and the wheels set the revs, so the engine cannot be held at low revs here. For slow motion use Visual.',
  'Двигун і колеса крутяться разом зі звуком, тому реальну фізику тут не сповільнити. Повільний рух дає «Наочно».': 'The engine and the wheels turn with the sound, so the real physics cannot be slowed down here. For slow motion use Visual.',
  'Авто, дорога й звук ідуть разом у реальному часі, тож сповільнити тут не можна нічого.': 'The car, the road and the sound run together in real time, so nothing can be slowed down here.',
  'Їзду з цим приводом ще не змодельовано': 'Driving with this drivetrain is not modeled yet',
  'Цього авто ще немає на сторінці «Олива на треку», тож і кола немає': 'This car is not on the “Oil on track” page yet, so it has no lap',
  'якби колеса торкались дороги': 'if the wheels touched the road',
  'Пригальмувати ліве колесо': 'Brake the left wheel',
  'Гальмо лівого': 'Brake left',
  'з двома зчепленнями, {n}-ступенева': 'dual-clutch, {n}-speed',
  'Маховик крутить кошик двох мокрих зчеплень у картері коробки: одне веде вал непарних передач, друге — вал парних. Поки одне везе авто, на другому валу вже ввімкнено наступну передачу, тож перемикання — це лише перехід з одного зчеплення на інше, без розриву тяги. Головна пара й диференціал у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.':
    'The flywheel turns the basket of two wet clutches in the gearbox case: one drives the shaft of the odd gears, the other the shaft of the even ones. While one drives the car, the next gear is already engaged on the other shaft, so a shift is a swap of the clutches with no break in the pull. The final drive and differential sit in the same case, so the halfshafts run straight from the gearbox to the wheels.',
  // Who shifts in the drive (src/ui/car/gear-owner.ts)
  'Хто перемикає передачі': 'Who shifts the gears',
  'водій': 'driver',
  'коробка (D)': 'gearbox (D)',
  'ти': 'you',
  'Передачі вмикає водій': 'The driver shifts',
  'Передачі вибирає коробка': 'The gearbox shifts',
  'Передачі вмикаєш ти, 1–{n}': 'You shift, 1–{n}',
  // The one line of the drive's card on the move (DriveMode.statusLine)
  'Колеса заблоковані й ковзають': 'The wheels are locked and sliding',
  'Педалі твої': 'The pedals are yours',
  'Водій веде коло сам': 'The driver is on the lap',
  'Коло {n}: {diff} до розрахункового': 'Lap {n}: {diff} to the calculated one',
  'Гальмування до зупинки': 'Braking to a stop',
  'Розгін на повному газу': 'Full-throttle launch',
  'Їдеш ти': 'You are driving',
  '{gear}, чекає {next}': '{gear}, {next} waiting',
  'Перемикання без розриву тяги: наступна передача вже ввімкнена на другому валу, одне зчеплення замикається, друге розмикається, а газ не скинуто.':
    'A shift with no break in the pull: the next gear is already engaged on the other shaft, one clutch clamps as the other lets go, and the throttle stays open.',
  'Газ{gas} і гальмо{brake}: передачі вибирає коробка (D), а наступна вже чекає на другому валу. Щоб перемикати самому, натисни передачу (1–{n}).':
    'Gas{gas} and brake{brake}: the gearbox picks the gears (D), with the next one waiting on the other shaft. To shift yourself, press a gear (1–{n}).',
  'Передачі вибираєш ти (1–{n}), як пелюстками: коробка тримає передачу до відсічки, сама понижує її лише перед зупинкою, а пониження, після якого двигун вийшов би за межу обертів, не виконує.':
    'You pick the gears (1–{n}), as with paddles: the gearbox holds a gear up to the rev limiter, downshifts by itself only before a stop, and refuses a downshift that would take the engine past its rev limit.',
  'Авто стоїть на лапах підйомника, колеса висять. Запусти двигун{start}.': 'The car stands on the lift’s arms with its wheels hanging. Start the engine{start}.',
  'Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Увімкни передачу ({gears}) і додай газу: автозчеплення замкнеться саме.':
    'Neutral: the crankshaft and the input shaft turn, and the wheels stand still. Select a gear ({gears}) and give it some gas: the auto clutch will engage by itself.',
  'Передача {gear} увімкнена, а автозчеплення розімкнене: на холостих обертах воно не замикається, щоб двигун не заглух. Додай газу{gas}, і воно плавно замкнеться.':
    'The car is in gear {gear}, but the auto clutch is disengaged: it stays that way at idle so that the engine does not stall. Give it some gas{gas}, and it will engage smoothly.',
  'Передача {gear} увімкнена, а зчеплення розімкнене, тож двигун крутиться сам, а колеса стоять. Плавно відпусти зчеплення{clutch}, і колеса рушать.':
    'The car is in gear {gear}, but the clutch is disengaged, so the engine turns on its own and the wheels stand still. Let the clutch out gently{clutch}, and the wheels will start turning.',
  'Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Вичави зчеплення{clutch}, увімкни передачу ({gears}) і плавно відпусти педаль.':
    'Neutral: the crankshaft and the input shaft turn, and the wheels stand still. Press the clutch{clutch}, select a gear ({gears}) and let the clutch out gently.',
  'Нейтраль: двигун від’єднано від коліс, і вони крутяться самі, поки їх не зупинить тертя в маточинах.':
    'Neutral: the engine is cut off from the wheels, and they spin on by themselves until the friction in the hubs stops them.',
  'Автозчеплення розмикається, синхронізатор вирівнює оберти, і муфта вмикає передачу {gear}.':
    'The auto clutch disengages, the synchronizer matches the speeds, and the sleeve engages gear {gear}.',
  'Вибрано передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає.':
    'The lever asks for gear {gear}: the synchronizer matches the speeds, and the sleeve engages it.',
  'Вибрано передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає. Зчеплення не вичавлене, тож синхронізатору доводиться гальмувати й двигун.':
    'The lever asks for gear {gear}: the synchronizer matches the speeds, and the sleeve engages it. If the clutch pedal is not pressed, the synchronizer has to slow the engine as well.',
  'Гальмо: колеса зупиняються. Автозчеплення при цьому розмикається, і двигун не глухне. Якщо автозчеплення вимкнути, то без педалі зчеплення двигун заглухне, як у житті.':
    'Brake: the wheels stop. The auto clutch disengages at the same time, so the engine does not stall. Turn the auto clutch off, and without the clutch pedal the engine stalls, as in a real car.',
  'Гальмо: колеса зупиняються, а вичавлене зчеплення відокремлює від них двигун, тож він не глухне.':
    'Brake: the wheels stop, and with the clutch pressed the engine is disconnected from them, so it does not stall.',
  'Гальмо: колеса зупиняються, а зчеплення замкнене. Вичави його{clutch}, інакше двигун заглухне, як у житті.':
    'Brake: the wheels stop, and the clutch is engaged. Press it{clutch}, or the engine stalls, as in a real car.',
  'Двигун заглух: зчеплення лишилося замкненим, і колеса зупинили колінвал. Вичави зчеплення{clutch} або постав нейтраль{neutral} і заведи знову{start}.':
    'The engine stalled: the clutch stayed engaged, and the wheels stopped the crankshaft. Press the clutch{clutch} or select neutral{neutral} and start again{start}.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Вільний диференціал ділить момент навпіл, а праве колесо висить без опору, тож і лівому дістається лише тертя маточини. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. An open differential splits the torque in half, and the right wheel hangs with nothing to push against but the friction in its hub, so the left one gets no more torque than that either. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Самоблок множить момент вільного колеса на TBR, а воно висить без опору (TBR × 0 = 0), тож пригальмованому колесу дістається лише момент від попереднього стиснення, {preload} Н·м.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The limited-slip differential multiplies the free wheel’s torque by its TBR, and that wheel hangs with nothing to push against (TBR × 0 = 0), so the braked wheel gets only the preload, {preload} N·m.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0). Тримало б лише попереднє стиснення, а виробник його не називає, тож модель рахує без нього. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The helical limited-slip differential does not help: the right wheel hangs with nothing to push against, so there is nothing to lock against (TBR × 0 = 0). Only a preload would hold, and the maker does not give one, so the model runs without it. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0), а попереднього стиснення в нього немає. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The helical limited-slip differential does not help: the right wheel hangs with nothing to push against, so there is nothing to lock against (TBR × 0 = 0), and it has no preload. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване: ліве {left} об/хв, праве {right} об/хв, корпус диференціала {case} об/хв. Будь-який диференціал тримає ω_л + ω_п = 2ω_к, а скільки моменту дістанеться пригальмованому колесу, вирішує його самоблокування.':
    'The left wheel is braked: the left at {left} rpm, the right at {right} rpm, the differential case at {case} rpm. Every differential keeps ω_l + ω_r = 2ω_c, and how much torque the braked wheel gets depends on how strongly the differential locks.',
  'Колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал зберігає лише суму їхніх обертів, ω_л + ω_п = 2ω_к. Вирівнює оберти тільки різниця моментів на колесах, а на підйомнику, без опору дороги, вона мала, тож різниця зникає нескоро.':
    'The wheels turn at different speeds: the left at {left} rpm, the right at {right} rpm. The differential fixes only their sum, ω_l + ω_r = 2ω_c. Only a difference in torque between the wheels evens them out, and on the lift, with no road to push against, it is small, so the difference lasts a long time.',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара шестерень передачі, головна передача, диференціал, піввісі, колеса.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The power’s path glows: the gear pair, the final drive, the differential, the halfshafts, the wheels.',
  // The car's lap (stage C3b: src/ui/car/lap-mode.ts, friction-circles.ts).
  'Про коло': 'About the lap',
  '{sector}: тиск оливи падає до {p} бар, а вкладишам треба {need}; це триває {s} с': '{sector}: the oil pressure falls to {p} bar, below the {need} bar the bearings need, for {s} s',
  '{sector}: {wheel} колесо бере {u} % свого кола тертя': '{sector}: the {wheel} wheel uses {u}% of its friction circle',
  '{sector}: {wheel} колесо тисне на відбійник із силою {kn} кН': '{sector}: the {wheel} wheel presses on its bump stop with {kn} kN',
  '{sector}: найбільше навантаження на колесо: {wheel}, {kn} кН, у {x} раза більше, ніж коли авто стоїть': '{sector}: the largest load, the {wheel} wheel, {kn} kN, {x} times its load standing still',
  '{sector}: вкладиші зношуються найшвидше': '{sector}: the bearings wear fastest',
  '{sector}: моделі шасі бракує {p} % зчеплення на осі; це триває {s} с': '{sector}: an axle needs {p}% more grip than the chassis model can give it, for {s} s',
  'Олива: тиск ніде не падає нижче потрібного.': 'Oil: the pressure never falls below what is needed.',
  'Вкладиші: олива всюди тримає плівку, знос не росте.': 'Bearings: the oil keeps its film everywhere, so they do not wear.',
  '{sector}: {wheel} колесо мало б дати {u} % свого кола тертя, тобто більше, ніж може шина': '{sector}: the {wheel} wheel would have to give {u}% of its friction circle, more than the tire has',
  'Відбійники: жодне колесо до них не доходить.': 'Bump stops: no wheel reaches them.',
  'Кола тертя шин': 'Tire friction circles',
  'Коло авто': 'The car’s lap',
  'Відкрити на сторінці оливи': 'Open on the oil page',
  'Відкрити в розділі підвісок': 'Open in the suspension scene',
  'На час: коло за колом, поки гріються шини': 'Against the clock: lap after lap as the tires warm',
  'Посилання відкривають те саме місце траси: у них записано відстань від старту, а не час.': 'The links open the same spot on the track: they carry the distance from the start, not the time.',
  'Не вдалося розрахувати коло. Відкрий сторінку ще раз.': 'The lap could not be worked out. Open the page again.',
  'Час кола {time}: той самий, що на сторінці оливи і в сцені «Коло» розділу підвісок.': 'Lap time {time}: the same as on the oil page and in the suspensions’ “Lap” scene.',
  'Рух кузова й коліс і навантаження на колеса дає модель шасі, яка відтворює прискорення кола.': 'The body, the wheels and their loads come from the chassis model, which plays the lap’s accelerations.',
  'Коло квазістатичне: у кожній точці траси авто їде на межі зчеплення, яку дає перенесення ваги, і перемикає передачі миттєво. Водій не помиляється й не береже шин.':
    'The lap is quasi-static: at every point of the track the car is at the grip limit that load transfer sets, and it shifts gears instantly. The driver makes no mistakes and does not save the tires.',
  'Рух кузова, крен, клювання й навантаження на колеса дає модель шасі в заданому режимі: вона відтворює прискорення кола із запізненням шин 0,15 с, сама не кермує й не ковзає. Геометрія підвіски, пружини й амортизатори типові для такого авто, а не заводські. Діаметри стабілізаторів заводські лише там, де їх указано в документах.':
    'The body, its roll and dive and the wheel loads come from the chassis model in prescribed mode: it plays the lap’s accelerations with the tires’ 0.15 s lag, and it neither steers nor slides by itself. The suspension geometry, springs and dampers are typical for such a car, not the factory ones. The anti-roll bar diameters are the factory ones only where a document gives them.',
  'Шини моделі шасі підібрано так, щоб на скідпеді й під час гальмування по прямій вона мала той самий коефіцієнт зчеплення μ, що й авто на розрахунковому колі.':
    'The chassis model’s tires are tuned so that it holds the lap’s μ on a skidpad and braking in a straight line, as the lap’s car does.',
  'Неможливі миті: {share} % кола, випадків: {events}, найдовший {long} с, до {peak} % понад еліпс тертя осі. Тоді від осі в моделі шасі треба більше, ніж вона може дати. Причин дві. Після входу в поворот чи різкого гальмування кузов на мить нахиляється сильніше, ніж в усталеному русі, а квазістатичне коло цього не враховує. І коло ділить перенесення ваги між осями за оцінкою з даних авто, а модель шасі — за своїми пружинами й стабілізаторами, тож на довгому повороті й на виході з нього осі може бракувати зчеплення й кілька секунд. Модель не обмежує сил у такі миті.':
    'Impossible moments: {share}% of the lap, {events} events, the longest {long} s, up to {peak}% over an axle’s friction ellipse. At such a moment an axle of the chassis model needs more than it can give. There are two reasons. The body overshoots after turning in or braking hard, and the quasi-static lap knows nothing of that. And the lap splits the load transfer between the axles using an estimate from the car’s record, while the chassis model splits it by its own springs and anti-roll bars, so in a long corner and on the way out of it an axle may fall short for several seconds. The model does not clip these moments.',
  'Коло авто розраховано лише для заводських шин: на чіпкіших модель шасі з типовою геометрією й оцінкою центра мас відриває внутрішні колеса від дороги або перекидається раніше, ніж шини втрачають зчеплення.':
    'The car’s lap runs on the factory tires only: on tires that grip harder the chassis model, with typical geometry and an estimated center of mass, lifts its inner wheels or rolls over before the tires let go.',
  'Притискної сили немає, а коефіцієнт опору повітря однаковий на всіх швидкостях: сама сила росте з квадратом швидкості.':
    'There is no downforce, and the drag coefficient is the same at all speeds: the force itself grows with the square of speed.',
  'Температур шин, гальм і оливи модель не рахує: олива завжди має 120 °C.': 'Tire, brake and oil temperatures are not modeled: the oil stays at 120 °C.',
  'Температур шин і оливи модель не рахує: олива завжди має 120 °C. Нагрів гальм пораховано окремо, і на рух авто тут він не впливає.':
    'Tire and oil temperatures are not modeled: the oil stays at 120 °C. The heating of the brakes is worked out separately and does not change how the car drives here.',
  'ABS і ESP немає, лише ідеальна межа зчеплення.': 'There is no ABS or ESP, only the ideal limit of grip.',
  // Its discs (stage B7b: src/ui/car/lap-brakes.ts).
  'Гальмівні диски, {n}-ме коло поспіль': 'Brake rotors, lap {n} in a row',
  'Температура передніх і задніх дисків уздовж кола': 'Temperature of the front and rear rotors along the lap',
  'Рахую нагрів…': 'Working out the heat…',
  'Спереду {f} °C, ззаду {r} °C': 'Front {f} °C, rear {r} °C',
  '1-ше': 'lap 1',
  'Гальмівні диски: на першому колі передні нагріваються до {a} °C, а на {n}-му поспіль — до {b} °C, задні — до {c} °C.':
    'Brake rotors: on the first lap the front ones reach {a} °C; on lap {n} in a row they reach {b} °C and the rear ones {c} °C.',
  'На цьому авто стоять керамічні диски PCCB. Це опція, а стандартні чавунні можна вибрати в сцені «Нагрів» розділу «Гальма».':
    'This car has PCCB ceramic rotors. They are an option; you can choose the standard iron ones in the “Heat” scene of the brakes section.',
  'На педаль досить тиснути з силою {f} Н, а можна й {max}, тож на час кола нагрів не впливає.': 'The pedal needs only {f} N of the {max} N the foot can give, so the heat does not change the lap time.',
  'Гальма слабшають, і таке коло на {s} с довше за перше. Тут авто їде перше коло.': 'The brakes fade, and such a lap takes {s} s longer than the first. Here the car drives the first lap.',
  'Це оцінка моделі без повітроводів до гальм: таких вимірів ніхто не опублікував.': 'This is the model’s estimate without brake cooling ducts: nobody has published such measurements.',
  'Відкрити нагрів гальм': 'Open the brake heat scene',
  'Поведінку оливи розраховано для заводського картера з повним рівнем і без акумулятора оливи, як на сторінці оливи. Двигун у цій моделі не нахиляється разом із кузовом.':
    'The oil is worked out for the factory sump, filled to the full mark and with no accumulator, as on the oil page. In the oil model the engine does not lean with the body’s roll.',
  'На ×¼ звук вимкнено': 'At ×¼ the sound is off',
  '{v} км/год · передача {gear}': '{v} km/h · gear {gear}',
  'Кола тертя чотирьох шин: передні вгорі, точка — сила шини як частка того, що шина може дати': 'Friction circles of the four tires: the front ones at the top; the dot is the tire’s force as a share of what the tire can give',
  '{kn} кН': '{kn} kN',
  // Stage C8a: the M3 E30, its propshaft, rear axle and semi-trailing arms.
  'Кардан і піввісі': 'Driveshaft and halfshafts',
  'кардан із проміжною опорою': 'driveshaft with a center support bearing',
  'Кардан передає обертання від коробки до заднього моста. Спереду гумова еластична муфта гасить ривки, посередині вал тримає проміжна опора, а два карданні шарніри дають йому згинатися. Карданний шарнір крутить вал нерівномірно, але два однакові кути з вилками в одній площині цю нерівномірність гасять. Від диференціала до задніх коліс ідуть піввісі з шарнірами рівних кутових швидкостей.':
    'The driveshaft carries the rotation from the gearbox to the rear axle. At the front a rubber flex disc softens the jolts, in the middle a center support bearing holds the shaft, and two U-joints let it run at an angle. A U-joint turns its shaft unevenly, but two equal angles with the yokes in one plane cancel that out. From the differential to the rear wheels run halfshafts with constant-velocity joints.',
  'Кардан, від фланця коробки до фланця головної передачі': 'Driveshaft, gearbox flange to final drive flange',
  'Кут кожного карданного шарніра': 'Angle of each U-joint',
  'Будову кардана взято з каталогу запчастин BMW, а де стоять опора, шарніри й фланці, оцінено за тим, де стоять двигун, коробка й задній міст.':
    'The driveshaft’s construction comes from BMW’s parts catalog; where its support bearing, joints and flanges sit is estimated from where the engine, the gearbox and the rear axle sit.',
  'Зчеплення сидить на маховику, за ним коробка з проміжним валом. Головної передачі в ній немає: з фланця на її хвості обертання йде карданом до заднього моста.':
    'The clutch sits on the flywheel, and behind it is a gearbox with a countershaft. It has no final drive: from the flange at its tail the driveshaft carries the rotation to the rear axle.',
  'Головна передача стоїть в окремому картері заднього моста: ведуча шестерня на фланці кардана крутить велике ведене колесо й ще раз зменшує оберти. Диференціал у веденому колесі дає колесам крутитися з різною швидкістю на повороті, а дисковий самоблок завдяки тертю в пакетах дисків подає більше моменту колесу, яке краще тримається дороги.':
    'The final drive sits in a separate rear axle housing: the pinion on the driveshaft’s flange turns the large final drive gear and cuts the speed once more. The differential in that gear lets the wheels turn at different speeds in a corner, and the plate limited-slip differential uses the friction of its plate packs to send more torque to the wheel that grips better.',
  'Зубці головної передачі': 'Final drive teeth',
  '{crown} : {pinion}': '{crown}:{pinion}',
  '{pct} %': '{pct}%',
  'Попереднє стиснення самоблока виробник не публікує.': 'The maker does not publish the preload of the limited-slip differential.',
  'Блокування під час гальмування двигуном і попереднього стиснення самоблока виробник не публікує.':
    'The maker publishes neither the locking under engine braking nor the preload of the limited-slip differential.',
  'косі важелі': 'semi-trailing arms',
  'Кожне колесо тримає один важіль, що хитається на осі, повернутій під кутом до поперечної осі авто. Схема компактна й лишає місце для заднього сидіння й багажника, але під час ходу підвіски колесо трохи змінює розвал і сходження, тож на різкому повороті воно саме підрулює. Піввісь іде від диференціала до колеса поруч із важелем.':
    'Each wheel is held by one arm that swings on an axis turned at an angle to the car’s transverse axis. The layout is compact and leaves room for the rear seat and the trunk, but over its travel the wheel changes its camber and toe a little, so in a sharp turn it steers slightly on its own. The halfshaft runs from the differential to the wheel beside the arm.',
  'Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці косих важелів.':
    'The maker does not publish the arms’ mounting points: the geometry here is typical, as on the semi-trailing arm page.',
  'Моменти інерції: крен, тангаж, рискання': 'Moments of inertia: roll, pitch, yaw',
  '{ixx}, {iyy}, {izz} кг·м²': '{ixx}, {iyy}, {izz} kg·m²',
  'Розподіл ваги, висоту центра мас і моменти інерції NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто вони наближені.':
    'NHTSA measured the weight split, the center of mass height and the moments of inertia on another car with the same body, the {car}, so for this car they are approximate.',
  'Розподіл ваги NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто він наближений.':
    'NHTSA measured the weight split on another car with the same body, the {car}, so for this car it is approximate.',
  'моменти інерції': 'moments of inertia',
  'Задній міст і кардан': 'Rear axle and driveshaft',
  'коефіцієнт аеродинамічного опору': 'drag coefficient',
  'площа лобової проєкції': 'frontal area',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара шестерень передачі, кардан, головна передача, диференціал, піввісі, колеса.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The power’s path glows: the gear pair, the driveshaft, the final drive, the differential, the halfshafts, the wheels.',
  'Передача {gear}: колеса крутяться в середньому в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Міжосьовий диференціал вільний, тож передня й задня осі можуть крутитися з різною швидкістю. Світиться шлях потужності до чотирьох коліс: пара шестерень передачі, міжосьовий диференціал, кардан, дві головні передачі, піввісі.': 'Gear {gear}: on average the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The center differential is open, so the front and rear axles may turn at different speeds. The power’s path to all four wheels glows: the gear pair, the center differential, the driveshaft, both final drives and the halfshafts.',
  // «The drive» (stage C6a).
  'Поїхати': 'Drive this car',
  'Їзда: пряма': 'Drive: straight',
  'Дорогу видно у вигляді «Ціле авто» або «Механізм»: разом із рентгеном вона для телефона заважка.':
    'The Whole car and Mechanism views show the road: with the X-ray it is too much for a phone.',
  'Моя збірка': 'My build',
  'На цій збірці поки не можна поїхати, тому їде {car}.': 'This build cannot be driven yet, so you are driving the {car} instead.',
  'Розгін 0–100–0': 'Launch 0–100–0',
  'водій проїде сам': 'driver does it all',
  'Перервати': 'Stop the run',
  'двигун стоїть': 'engine off',
  '{s} с, {m} м': '{s} s, {m} m',
  'Кермо тримає водій-автомат.': 'An automatic driver steers.',
  'Швидка модель не рахує підвіски, а тут їде повне авто, тож час заїзду трохи інший.': 'The quick model leaves the suspension out, and here the full car drives, so the run’s time is slightly different.',
  'після заїзду': 'after the run',
  'Кермо тримає водій-автомат. 0–100 за моделлю конструктора: {qs} с.': 'An automatic driver handles the steering. 0–100 according to the car builder’s model: {qs} s.',
  'Кермо тримає водій-автомат. 0–100 за моделлю коробки й приводу: {qs} с.': 'An automatic driver handles the steering. 0–100 according to the gearbox and drivetrain model: {qs} s.',
  'Конструктор приводу з приводом цієї збірки.': 'The drivetrain designer with this build’s drivetrain.',
  'Роторного двигуна в авто в 3D поки немає: на моделі стоїть двигун донора.': 'The 3D view cannot show a rotary engine in a car yet, so the model has the donor’s engine.',
  'На моделі показано привід донора: іншого приводу в 3D поки немає.': 'The model shows the donor’s drivetrain: the 3D view cannot show any other yet.',
  'Розгін починається з місця: зупини авто{brake}.': 'The launch starts from a standstill: stop the car{brake}.',
  'Старт: газ до підлоги, але двигун дає не більше моменту, ніж можуть передати шини, а зчеплення пробуксовує й тримає оберти, поки первинний вал їх не наздожене.':
    'Launch: the throttle is floored, but the engine gives no more torque than the tires can take, and the clutch slips to hold the revs until the input shaft catches up.',
  'Повний газ: момент обмежує зчеплення шин із дорогою, а на нижчих передачах ще й те, що треба розкрутити двигун, вали й колеса.':
    'Full throttle: the tires’ grip on the road limits the torque, and in the low gears so does spinning up the engine, the shafts and the wheels.',
  'Перемикання на межі обертів: газ скинуто, зчеплення розімкнене, синхронізатор вирівнює оберти, і за {pause} с тяга повертається.':
    'Shifting at the rev limit: the throttle closes, the clutch disengages, the synchronizer matches the speeds, and after {pause} s the pull comes back.',
  'Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): гальма тримають кожне колесо на межі зчеплення шини, як ідеальна ABS. Справжньої ABS у моделі немає.':
    'Braking from 105 km/h (or from the build’s top speed, if lower): the brakes hold each wheel at the limit of its tire’s grip, as an ideal ABS would. The model has no real ABS.',
  'Авто стоїть на старті прямої. Натисни «Розгін 0–100–0»{launch}, і водій проїде сам. Або їдь сам: заведи двигун{start}, увімкни першу (1) і тисни газ{gas}.':
    'The car stands at the start of the straight. Press “Launch 0–100–0”{launch}, and the driver will do it all. Or drive it yourself: start the engine{start}, select first (1) and press the gas{gas}.',
  'Газ{gas}, гальмо{brake}, зчеплення{clutch}, передачі (1–{n}). Час 0–100 відлічується з місця, 100–0 — під час гальмування від 100 км/год до зупинки.':
    'Gas{gas}, brake{brake}, clutch{clutch}, gears (1–{n}). 0–100 is timed from a standstill, 100–0 with the brake on from 100 km/h to a stop.',
  'Авто стоїть на прямій. Натисни «Розгін 0–100–0»{launch}, і водій проїде сам. Або їдь сам: увімкни першу (1) і тисни газ{gas}.':
    'The car stands on the straight. Press “Launch 0–100–0”{launch}, and the driver will do it all. Or drive it yourself: select first (1) and press the gas{gas}.',
  // Stage C8b: the WRX STI's four-wheel drive, its double-wishbone rear and its top-mounted intercooler.
  'максимальна швидкість': 'top speed',
  'чи обмежено максимальну швидкість': 'whether the top speed is limited',
  'конічний': 'bevel',
  'планетарний': 'planetary',
  '{kind}, з блокуванням': '{kind}, lockable',
  'Зчеплення сидить на маховику, за ним двовальна коробка. У тому самому картері стоїть передня головна пара з диференціалом, тож від коробки йдуть піввісі до передніх коліс, а з її хвоста обертання йде через міжосьовий диференціал карданом до заднього моста.':
    'The clutch sits on the flywheel, and behind it is a two-shaft gearbox. The front final drive and its differential sit in the same case, so halfshafts run from the gearbox to the front wheels, and from its tail the rotation goes through the center differential and the driveshaft to the rear axle.',
  'три диференціали': 'three differentials',
  'Диференціалів три. Передній стоїть у картері коробки, задній — в окремому картері заднього моста, а міжосьовий за коробкою ділить момент між осями: його шестерні дають передній осі {front} %, задній {rear} %. Як і диференціали в мостах, він дає валам крутитися з різною швидкістю, тож на повороті трансмісія не закручується. Самоблоки подають більше моменту туди, де зчеплення краще.':
    'There are three differentials. The front one sits in the gearbox case, the rear one in a separate rear axle housing, and the center one behind the gearbox splits the torque between the axles: its gears give the front axle {front}% and the rear {rear}%. Like the axle differentials, it lets the shafts turn at different speeds, so the shafts do not wind up in a corner. The limited-slip differentials send more torque to where the grip is better.',
  '{ratio} спереду й ззаду': '{ratio} front and rear',
  'Розподіл моменту між осями': 'Torque split between the axles',
  '{front} : {rear}': '{front}:{rear}',
  'Коефіцієнтів блокування самоблоків і моментів проміжних рівнів міжосьового диференціала виробник не публікує, тож у моделі це наші оцінки.':
    'The maker publishes neither the limited-slip differentials’ locking ratios nor the torque of the center differential’s intermediate levels, so in the model both are our estimates.',
  'Коефіцієнтів блокування самоблоків виробник не публікує.': 'The maker does not publish the limited-slip differentials’ locking ratios.',
  'кардан і чотири піввісі': 'driveshaft and four halfshafts',
  'Кардан передає обертання від міжосьового диференціала за коробкою до заднього моста: посередині його тримає проміжна опора, а карданні шарніри дають валу згинатися. До всіх чотирьох коліс ідуть піввісі з шарнірами рівних кутових швидкостей: передні від диференціала в коробці, задні від заднього моста.':
    'The driveshaft carries the rotation from the center differential behind the gearbox to the rear axle: a center support bearing holds it in the middle, and U-joints let the shaft run at an angle. Halfshafts with constant-velocity joints run to all four wheels: the front ones from the differential in the gearbox, the rear ones from the rear axle.',
  'Кардан, від міжосьового до головної передачі заднього моста': 'Driveshaft, center differential to rear final drive',
  'Передні піввісі, від шарніра до колеса': 'Front halfshafts, joint to wheel',
  'Задні піввісі, від шарніра до колеса': 'Rear halfshafts, joint to wheel',
  'Розмірів кардана, розташування його опори й шарнірів, а також внутрішніх шарнірів піввісей виробник не публікує: усе це оцінено за тим, де стоять коробка й мости.':
    'The maker does not publish the driveshaft’s dimensions, the positions of its support bearing and joints, or those of the halfshafts’ inner joints: they are estimated from where the gearbox and the axles sit.',
  'Кожне колесо тримають два поперечні важелі, верхній коротший за нижній, тож під час ходу підвіски колесо нахиляється верхом усередину й на повороті рівніше тримає шину на дорозі. Сходження задає окрема тяга, а піввісь проходить між важелями.':
    'Each wheel is held by two transverse arms, the upper shorter than the lower, so over its travel the wheel leans its top inward and keeps the tire flatter on the road in a turn. A separate link sets the toe, and the halfshaft passes between the arms.',
  'Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці подвійних важелів.':
    'The maker does not publish the arms’ mounting points: the geometry here is typical, as on the double wishbone page.',
  'Стиснене турбіною повітря гаряче. Інтеркулер лежить на двигуні під повітрозабірником капота, і зустрічний потік, що проходить крізь нього, охолоджує стиснене повітря, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.':
    'Air compressed by the turbo is hot. The intercooler lies on the engine under the hood scoop, and the oncoming air flowing through it cools the charge, so denser air enters the cylinders and brings more oxygen with it. The intercooler’s size here is typical.',
  'Двигун стоїть спереду поздовжньо, перед передньою віссю, а коробка — позаду нього. У картері коробки стоїть передня головна передача з диференціалом, а з хвоста коробки міжосьовий диференціал через кардан крутить задній міст. Тягнуть усі чотири колеса, тож на слизькій дорозі й на виході з повороту авто втрачає зчеплення пізніше, але три диференціали й кардан додають маси й тертя.':
    'The engine sits lengthwise at the front, ahead of the front axle, and the gearbox behind it. The front final drive and its differential sit in the gearbox case, and from the gearbox’s tail the center differential turns the rear axle through the driveshaft. All four wheels pull, so on a slippery road and coming out of a corner the car loses grip later, but the three differentials and the driveshaft add mass and friction.',
  // Stage V11a: every car leads to the page of its layout in the drivetrains section.
  'Сторінка приводу цього авто: від коробки до коліс.': 'This car’s drivetrain page: from the gearbox to the wheels.',
  'Привід: передній': 'Drivetrain: front-wheel drive',
  'Привід: задній': 'Drivetrain: rear-wheel drive',
  'Привід: повний': 'Drivetrain: all-wheel drive',
  // The drive on the lap and the live oil (stage C6b).
  'Їзда: коло': 'Drive: lap',
  'Траса': 'Road',
  'Розгін на прямій': 'Launch on the straight',
  'Темп водія, у відсотках від швидкості розрахункового кола': 'The driver’s pace, as a percentage of the canonical lap’s speed',
  'Останнє коло': 'Last lap',
  'Розрахункове коло — {l2}, у темпі {pace} % — {pred}, а за планом водія, який зважає на межу авто на поворотах, — {plan}.':
    'Calculated lap: {l2}; at a pace of {pace}%: {pred}; the driver’s plan with the car’s limit in the corners: {plan}.',
  'Авто стоїть на старті кола. Заведи двигун{start}, і водій-автомат поїде сам.':
    'The car stands on the start line. Start the engine{start} and the automatic driver will drive off.',
  'Педалі твої, поки ти їх тримаєш: водій кермує далі, а щойно ти їх відпустиш, знову візьме газ і гальмо на себе.':
    'The pedals are yours while you hold them: the driver keeps steering and takes the gas and the brake back once you let go.',
  'Водій-автомат кермує й тримає темп відносно розрахункового кола, а на поворотах їде не швидше, ніж авто може їхати на скідпеді. Газ{gas} і гальмо{brake} твої, поки ти їх тиснеш; увімкни передачу (1–{n}), і далі перемикатимеш вручну.':
    'The automatic driver steers and holds the set pace, a share of the canonical lap’s speed, and in the corners goes no faster than the car can hold on the skidpad. The gas{gas} and the brake{brake} are yours while you press them; selecting a gear (1–{n}) puts the shifting in your hands.',
  'Олива наживо': 'Oil, live',
  'Олива в піддоні: переріз поперек авто й уздовж': 'Oil in the oil pan: a section across the car and along it',
  'поперек': 'across',
  'уздовж': 'along',
  'Роторний двигун: модель оливи його не охоплює.': 'A rotary engine: the oil model does not cover it.',
  'Сухий картер: у баку {l} л оливи': 'Dry sump: {l} L of oil in the tank',
  'Олива відходить від сітки забірника: насос хапає повітря': 'The oil pulls away from the pickup screen: the pump gulps air',
  'Над сіткою забірника {mm} мм оливи': '{mm} mm of oil over the pickup screen',
  // The live lap against the canonical one, and the ladder's offer to drive without sound (stage C6c).
  'Після другого кола тут з’явиться різниця з розрахунковим колом і її складники: перемикання, їзда не на межі, динаміка шасі й шин. Перше коло починається з місця, тож його не враховано.':
    'After the second lap, the difference from the calculated lap will appear here: shifts, the driver off the limit, chassis and tire dynamics. The first lap starts from a standstill and does not count.',
  'Коло {n}: {last} проти {l2} за розрахунком, {diff}. Перемикання: {shift}, їзда не на межі: {off}, динаміка шасі й шин: {chassis}.':
    'Lap {n}: {last} against {l2} calculated, {diff}. Shifts {shift}, the driver off the limit {off}, chassis and tire dynamics {chassis}.',
  'Пристрій не встигає рахувати звук цілого авто, тому звук може тріщати. Без нього авто поїде далі, як їхало.':
    'This device cannot compute the sound of the whole car fast enough, so the sound may crackle. With the sound off, the car will drive on just as before.',
  'Без звуку': 'No sound',
  'Лишити звук': 'Keep the sound',
  'Колеса заблоковані й ковзають: ABS у моделі немає, хоч справжнє авто її має. Відпусти гальмо трохи, і колеса знову покотяться.':
    'The wheels are locked and sliding: the model has no ABS, though the real car does. Ease off the brake and they will roll again.',
  // The cards of a drive from the drivetrain designer (stage V9c).
  'Де стоять ці деталі, оцінено за розмірами авто: це привід із конструктора, а не заводський.': 'Where these parts sit is estimated from the car’s size: this drivetrain comes from the designer, not from the factory.',
  'Цей привід зібрано в конструкторі: тягне лише вісь біля коробки, а її головна передача з диференціалом стоїть у картері коробки.':
    'This drivetrain was put together in the designer: only the axle next to the transmission is driven, and its final drive and differential sit in the transmission’s case.',
  'Цей привід зібрано в конструкторі. Одна головна передача з диференціалом стоїть у картері коробки, друга — на іншій осі, а обертання до неї передає кардан.':
    'This drivetrain was put together in the designer. One final drive and differential sit in the transmission’s case, the other on the far axle, and a driveshaft carries the drive to it.',
  'Цей привід зібрано в конструкторі. Тягне вісь, далека від коробки: її головна передача з диференціалом стоїть окремо, а обертання до неї передає кардан.':
    'This drivetrain was put together in the designer. The axle away from the transmission is the driven one: its final drive and differential sit on their own, and a driveshaft carries the drive to them.',
  'Кардан іде від коробки до дальньої осі, а до кожного ведучого колеса йде піввісь із шарнірами рівних кутових швидкостей.':
    'The driveshaft runs from the transmission to the far axle, and a halfshaft with constant-velocity joints goes to each driven wheel.',
  // The brakes of the drive, which heat (stage B7a).
  '{t} °C': '{t} °C',
  'Температура гальмівних дисків: {wheels}': 'Temperature of the brake rotors: {wheels}',
  'Педаль {n} Н': 'Pedal {n} N',
  'Педаль {n} Н, ABS': 'Pedal {n} N, ABS',
  'Гальмівна рідина {t} °C': 'Brake fluid {t} °C',
  'Завжди холодні': 'Always cold',
  'Диски й колодки лишаються такими, як на старті, скільки не гальмуй: порівняй із гарячими':
    'The rotors and the pads stay as they were at the start, however much you brake: compare them with hot ones',
  'Гальма слабшають': 'The brakes are fading',
  // The stability and the traction control of the drive, and the road under it (stage BE4).
  'ESP вимкнено': 'ESP is off',
  'ESP не втручається в заїзд': 'ESP stays out of the run',
  'ESP стримує двигун': 'ESP holds the engine back',
  'ESP стримує {wheel} і двигун': 'ESP holds {wheel} and the engine',
  'ESP гальмує {wheel}': 'ESP is braking {wheel}',
  'Проста ESP моделі напоготові': 'The model’s simple ESP is ready',
  'ESP спрацювала {n} раз': 'ESP has stepped in {n} time',
  'ESP спрацювала {n} рази': 'ESP has stepped in {n} times',
  'ESP спрацювала {n} разів': 'ESP has stepped in {n} times',
  'ESP на цьому авто не було': 'This car never had ESP',
  'У цих гальмах ESP немає': 'These brakes have no ESP',
  'Стабілізація руху й протибуксовна система: вимкни й порівняй. Лампа блимає, коли вони працюють, і світиться, коли їх вимкнено. Це проста ESP нашої моделі, а не система цього авто.':
    'Stability and traction control: switch them off and compare. The lamp blinks while they work and stays lit while they are off. This is the simple ESP of our model, not this car’s own system.',
  'Заводські цифри міряли на сухій дорозі: порівнюй із ними заїзд на сухій.': 'The factory figures were measured on a dry road: compare them with a run on a dry road.',
  'Розрахункове коло — на сухій дорозі.': 'The calculated lap is on a dry road.',
  'Роздивитися нагрів у його сцені': 'See the heat up close in its scene',
  'Гальмівна рідина біля коліс закипіла: пара стискається й не передає тиску, і педаль провалюється.':
    'The brake fluid at the wheels has boiled: vapor compresses instead of passing the pressure on, and the pedal goes to the floor.',
  'Колодки перегрілися й дають {pct} % тертя холодних за того самого тиску. Педаль тверда, але тиснути на неї треба сильніше.':
    'The pads are overheated and give {pct}% of the friction of cold ones at the same pressure. The pedal is firm, but it has to be pressed harder.',
  'Водієві вже бракує сповільнення: він розраховує на {pct} % запланованого й гальмує раніше.':
    'The driver no longer gets enough deceleration: he counts on {pct}% of what was planned and brakes earlier.',
  'Зараз: ліворуч {l} °C, праворуч {r} °C, а на самій поверхні {fl} і {fr} °C.': 'Now: {l} °C on the left, {r} °C on the right, and {fl} and {fr} °C on the very surface.',
  'Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): нога тисне на повну силу, а водій тримає кожне колесо трохи нижче від межі шини. Енергія руху авто стає теплом: дивись на диски в показнику «Гальма».':
    'Braking from 105 km/h (or from the build’s top speed if that is lower): the foot presses at full force, and the driver keeps each wheel a little below the tire’s limit. The car’s energy of motion turns into heat: watch the rotors in the “Brakes” gauge.',
  // The tyres of the drive, which can warm (tyres plan, stage T5a).
  'холодна': 'cold',
  'у вікні': 'in window',
  'перегріта': 'overheated',
  '{n} бар': '{n} bar',
  '{bar}, звичайний': '{bar}, the usual one',
  'зчеплення {pct} %': 'grip {pct}%',
  'Робоче вікно {from}–{to} °C': 'Working range {from}–{to} °C',
  'Шини: {name}': 'Tires: {name}',
  'Шини: {name}, гріються': 'Tires: {name}, warming up',
  'Шини гріються': 'The tires heat up',
  'Ковзання гріє гуму, а від її температури залежать зчеплення, тиск і знос. Колеса пофарбовано за температурою протектора.':
    'Sliding heats the rubber, and grip, pressure and wear depend on its temperature. The wheels are colored by the temperature of the tread.',
  'Зараз шина тримає однаково, холодна вона чи гаряча: так сайт рахує всі цифри авто. Увімкни, і авто дістане холодні нові шини.':
    'Now a tire grips the same whether it is cold or hot: that is how the site works out every figure of the car. Switch this on and the car gets cold, new tires.',
  'Температура повітря': 'Air temperature',
  'Температура дороги': 'Road temperature',
  'За іншої температури повітря авто знову стає на холодні нові шини, а їхній холодний тиск виставлено саме за неї.':
    'At another air temperature the car is back on cold, new tires, with their cold pressure set at that temperature.',
  'Температуру дороги можна міняти на ходу: шини лишаються такими теплими, як були.': 'The road temperature can be changed on the move: the tires stay as warm as they were.',
  'Діє, коли ввімкнено «Шини гріються».': 'Works when “The tires heat up” is on.',
  'Тип шин': 'Type of tire',
  'На таких шинах авто сюди й приїхало. Зміни тип або тиск, і все рахуватиметься заново, а авто повернеться на старт.':
    'The car came here on these tires. Change the type or the pressure and everything is worked out again, and the car goes back to the start.',
  'Авто приїхало сюди на інших шинах: {name}. Цифри на панелі пораховано вже для нових.': 'The car came here on other tires: {name}. The figures on the dash are already for the new ones.',
  'Холодний тиск спереду': 'Cold pressure, front',
  'Холодний тиск ззаду': 'Cold pressure, rear',
  'Вікно температур, нагрів, знос і звичайний тиск оцінено для типу шин, а не виміряно на якійсь моделі.':
    'The temperature range, the heating, the wear and the usual pressure are estimates for the type of tire, not measurements of any one model.',
  'Порівняти з іншими шинами': 'Compare with other tires',
  'Шини зараз дають близько {pct} % звичайного зчеплення, тож водій повільніше проходить повороти й гальмує раніше.':
    'Right now the tires give about {pct}% of their usual grip, so the driver takes corners more slowly and brakes earlier.',
  'Водій-автомат не їде на самій межі шин, тож тут вони гріються менше, ніж на колах, де авто весь час на межі.':
    'The automatic driver does not drive at the very limit of the tires, so they heat up less here than on the laps where the car is at the limit all the time.',
  'Нагрів шин увімкнено: твій розгін 0–100 і гальмування залежать від того, наскільки шини зараз теплі. Із заводськими цифрами порівнюй заїзди з вимкненим нагрівом.':
    'Tire heating is on: your 0–100 and your stop depend on how warm the tires are right now. Compare runs with the factory figures with the heating off.',
};
