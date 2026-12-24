// English for the car section: the overview's page and the cards of the car's own bodies and systems
// (src/scene/car/parts.ts). The section's chunk registers it before it loads (src/ui/car/load.ts).

export const CAR_EN: Record<string, string> = {
  // The page (src/ui/car/).
  'Ціле авто': 'Whole car',
  'Авто цілком. Анатомія авто': 'The whole car. Car Anatomy',
  'Тривимірна модель авто. Перетягуй, щоб обертати, коліщатком наближай, клацни частину, щоб побачити її систему.':
    '3D model of the car. Drag to turn it, scroll to zoom, click a part to see its system.',
  'Довжина цього відрізка в натурі': 'The real length of this bar',
  'Про авто': 'About the car',
  'Передній привід': 'Front-wheel drive',
  'Задній привід': 'Rear-wheel drive',
  'Повний привід': 'All-wheel drive',
  'двигун поперек спереду': 'transverse front engine',
  'двигун уздовж спереду': 'longitudinal front engine',
  'двигун поперек посередині': 'transverse mid engine',
  'двигун уздовж посередині': 'longitudinal mid engine',
  'двигун поперек ззаду': 'transverse rear engine',
  'двигун уздовж ззаду': 'longitudinal rear engine',
  '{value} кг': '{value} kg',

  // The car's own bodies (CAR_PARTS).
  'Вихлопна труба': 'Exhaust pipe',
  'Труба від турбіни (або від колектора в двигуна без турбіни) до зрізу ззаду. Її шлях задає компоновка авто, а не звук: довжину для звуку підібрано окремо, тож глушник стоїть там, куди її доводить звук, якщо лінія це дозволяє.':
    'The pipe from the turbine (or from the manifold on an engine without one) to the tailpipe at the back. Its path is set by the layout of the car, not by the sound: the length for the sound is tuned separately, so the muffler sits where the sound puts it, if the line has room.',
  'Каталізатор': 'Catalytic converter',
  'Кераміка з тонкими каналами, вкритими платиною, паладієм і родієм, допалює те, що не згоріло в циліндрах, і розкладає оксиди азоту. Стоїть одразу за двигуном, бо працює лише гарячим. Розмір тут типовий.':
    'A ceramic block of fine channels coated with platinum, palladium and rhodium burns what did not burn in the cylinders and breaks up nitrogen oxides. It sits right behind the engine because it only works hot. The size here is typical.',
  'Глушник': 'Muffler',
  'Камери й перфоровані труби гасять імпульси вихлопу, перш ніж вони вийдуть назовні. Від того, як далеко він від колектора, залежить, які частоти чути найбільше. Розмір і форма тут типові.':
    'Chambers and perforated tubes damp the exhaust pulses before they get out. How far it is from the manifold decides which frequencies are heard most. The size and shape here are typical.',
  'Радіатор': 'Radiator',
  'Гаряча рідина з двигуна йде тонкими трубками між ребрами, а зустрічне повітря її охолоджує. Стоїть у носі, де повітря найбільше. Розмір тут типовий.':
    'Hot coolant from the engine runs through thin tubes between fins, and the oncoming air cools it. It sits in the nose, where the air is. The size here is typical.',
  'Патрубок радіатора': 'Radiator hose',
  'Верхній патрубок несе гарячу рідину від термостата в радіатор, нижній повертає охолоджену до насоса.':
    'The upper hose carries hot coolant from the thermostat to the radiator, the lower one brings it back cooled to the pump.',
  'Інтеркулер': 'Intercooler',
  'Повітря після компресора турбіни гаряче. Інтеркулер охолоджує його потоком зовнішнього повітря, тож у циліндри заходить щільніше повітря і більше кисню. Розмір тут типовий.':
    'Air leaving the turbo’s compressor is hot. The intercooler cools it with outside air flowing through it, so denser air with more oxygen goes into the cylinders. The size here is typical.',
  'Труба, якою стиснене повітря йде від компресора до інтеркулера, а охолоджене повертається до дросельної заслінки.':
    'The pipe that takes compressed air from the compressor to the intercooler and the cooled air back to the throttle.',
  'Паливний бак': 'Fuel tank',
  'Бак лежить під заднім сидінням, між колесами: там він найкраще захищений від удару і менше зсуває центр мас, коли порожніє. Форма тут умовна.':
    'The tank lies under the rear seat, between the wheels: there it is best protected in a crash and moves the center of mass least as it empties. Its shape here is schematic.',
  // The fuel line (stage C8d).
  'Паливна магістраль': 'Fuel line',
  'Диск зчеплення': 'Clutch disc',
  'Сидить на валу коробки, між маховиком і натискним диском. Коли його притиснуто, він крутиться разом із двигуном; поки ковзає, гріється. Розмір тут типовий, а проміжок біля натиснутої педалі намальовано в багато разів ширшим за справжній.':
    'It sits on the gearbox’s shaft, between the flywheel and the pressure plate. Pressed, it turns with the engine; while it slips, it heats up. The size here is typical, and the gap with the pedal down is drawn many times wider than the real one.',
  'Натискний диск': 'Pressure plate',
  'Крутиться разом із маховиком і сильною пружиною притискає до нього диск зчеплення. Педаль відтягує його назад. Справжній диск суцільний, а тут у ньому прорізи, щоб було видно диск зчеплення за ним.':
    'It turns with the flywheel, and a strong spring makes it press the clutch disc against it. The pedal pulls it back. The real plate is a full ring; here it has gaps, so that the clutch disc behind it can be seen.',
  'Трубка, якою насос у баку жене паливо під днищем до двигуна. Тут вона закінчується там, де на сторінці двигуна шар палива бере паливо: біля насоса високого тиску або паливної рампи. Коли у фокусі двигун або паливо, трубку позначено штрихами кольору шару палива. Шлях трубки тут типовий.':
    'The line through which the pump in the tank sends fuel under the floor to the engine. Here it ends where the engine page’s fuel layer takes its fuel: at the high-pressure fuel pump or the fuel rail. With the engine or the fuel in focus, the line carries dashes in the fuel layer’s color. The line’s path here is typical.',
  'Бак лежить спереду, між передніми колесами перед салоном: двигун ззаду, тож місце в носі вільне. Форма тут умовна.':
    'The tank lies at the front, between the front wheels ahead of the cabin: the engine is at the back, so the nose has room. Its shape here is schematic.',

  // The systems (SYSTEM_CARDS).
  'Той самий двигун, що на його сторінці, у тому самому масштабі: тут видно, як він стоїть в авто і як з’єднується з коробкою передач.':
    'The same engine as on its page, at the same scale: here you see how it sits in the car and how it joins the transmission.',
  'Коробка передач і головна передача': 'Transmission and final drive',
  'Коробка прикручена до задньої площини блока, де обертається маховик. У поперечній коробці в одному картері стоять і передачі, і головна пара з диференціалом, від якого йдуть піввісі до коліс.':
    'The transmission is bolted to the back face of the block, where the flywheel turns. A transverse transmission holds the gears, the final drive and the differential in one case, and the halfshafts run from the differential to the wheels.',
  'Передня підвіска': 'Front suspension',
  'Підвіска й кермо передніх коліс разом із піввісями: геометрія та сама, що на сторінці підвісок.':
    'The suspension and steering of the front wheels with the halfshafts: the same geometry as on the suspension page.',
  'Задня підвіска': 'Rear suspension',
  'Підвіска задніх коліс: геометрія та сама, що на сторінці підвісок.': 'The suspension of the rear wheels: the same geometry as on the suspension page.',
  'Кузов': 'Body',
  'Оболонка за розмірами справжнього авто. Капот побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне.':
    'A shell to the real car’s dimensions. The hood is built from the same engine bay the fit check uses, so the picture and the check always agree.',
  'Вихлоп': 'Exhaust',
  'Лінія від двигуна під днищем до зрізу ззаду: каталізатор одразу за двигуном, далі глушник.': 'The line from the engine under the floor to the tailpipe at the back: the catalytic converter right behind the engine, then the muffler.',
  'Охолодження': 'Cooling',
  'Радіатор у носі й патрубки до двигуна: гаряча рідина йде в радіатор, охолоджена повертається до насоса.':
    'The radiator in the nose and its hoses to the engine: hot coolant goes to the radiator and comes back cooled to the pump.',
  'Повітря': 'Air',
  'Інтеркулер перед радіатором і патрубки наддуву: стиснене турбіною повітря охолоджується, перш ніж зайти в циліндри.':
    'The intercooler in front of the radiator and the charge pipes: the air the turbo compresses is cooled before it goes into the cylinders.',
  'Паливо': 'Fuel',
  'Паливний бак і магістраль від нього до двигуна.': 'The fuel tank and the fuel line from it to the engine.',
  // The overview (stage C1b): the chips, the cards of the systems, the article and the table "All cars".
  'Головна передача й диференціал': 'Final drive and differential',
  'Остання пара шестерень перед колесами та диференціал, який дає колесам крутитися з різною швидкістю в повороті.': 'The last pair of gears before the wheels, and the differential that lets the wheels turn at different speeds in a corner.',
  'Піввісі': 'Half-shafts',
  'Вали від диференціала до коліс, із шарнірами рівних кутових швидкостей на обох кінцях.': 'Shafts from the differential to the wheels, with constant-velocity joints at both ends.',
  'Рейка й рульові тяги, що повертають передні колеса.': 'The rack and the tie rods that turn the front wheels.',
  'Колеса й шини': 'Wheels and tires',
  'Диски, шини й маточини.': 'Rims, tires and hubs.',
  'Диски й супорти на кожному колесі.': 'A disc and a caliper at every wheel.',
  'Піддон двигуна, з якого насос бере оливу.': 'The engine’s oil pan, which the pump draws oil from.',
  'Усі авто': 'All cars',
  'Попереднє': 'Previous',
  'Наступне': 'Next',
  'Попереднє авто': 'Previous car',
  'Наступне авто': 'Next car',
  'Попереднє або наступне авто': 'Previous or next car',
  'Ціле авто {n} з {of} · усього авто {all}': 'Whole car {n} of {of} · {all} cars in all',
  'інше авто': 'another car',
  'Цілком: {whole}, вузлами: {parts}. Цілком відкривається авто, кожна система якого вже має свою модель; решта веде до своїх вузлів у розділах.':
    'Whole cars: {whole}, cars by their parts: {parts}. A car opens whole once every one of its systems has its own model; the rest lead to their parts in the sections.',
  'Відкриваються цілком': 'Open as whole cars',
  'Є окремі вузли': 'Separate parts only',
  'Двигун, модель конструктора': 'Engine, the designer’s model',
  'Привід': 'Driven wheels',
  'Коробка': 'Transmission',
  'Підвіска': 'Suspension',
  'Збери своє авто': 'Build your own car',
  'Візьми готове авто за основу, зміни двигун, коробку чи підвіску й поїдь.': 'Take a ready car as the base, change its engine, transmission or suspension, and drive it.',
  'Маса за даними виробника; що саме вона включає, кожен пише по-своєму.': 'Weight as the manufacturer gives it; each one decides for itself what it includes.',
  'Двигун стоїть поперек над передніми колесами, коробка поруч із ним, а головна передача в тому самому картері, тож від коробки одразу йдуть піввісі. Увесь силовий агрегат уміщується між передніми колесами, тому салон виходить довгим при короткому кузові, а карданного вала й заднього моста немає зовсім. Плата за це — тіснота спереду: двигун із коробкою займають ширину, куди мали б повертатися колеса, тож кут повороту коліс обмежений. Передні колеса водночас тягнуть і кермують, тож потужне авто відчуває тягу на кермі.': 'The engine sits crosswise over the front wheels with the transmission beside it, and the final drive is in the same case, so the halfshafts come straight out of the transmission. The whole powertrain fits between the front wheels, which gives a long cabin in a short body, with no driveshaft and no rear axle at all. The price is a crowded front end: the engine and transmission take up the width the wheels would turn into, so the steering angle is limited. The front wheels both pull and steer, so a powerful car feels the drive through the steering wheel.',
  'Двигун стоїть уздовж спереду, коробка позаду нього, а кардан несе обертання до заднього моста. Так маса розподіляється між осями рівніше, а передні колеса лише кермують, але кардан забирає місце в салоні.': 'The engine sits lengthwise at the front, the transmission behind it, and a driveshaft carries the drive to the rear axle. The weight is split more evenly between the axles and the front wheels only steer, but the driveshaft takes room from the cabin.',
  'Двигун стоїть ззаду, за задньою віссю, а коробка перед ним. Вага над ведучими колесами дає добре зчеплення на розгоні, але перед легкий, і авто вимагає уважності на межі.': 'The engine sits at the back, behind the rear axle, with the transmission ahead of it. The weight over the driven wheels gives good traction when accelerating, but the front is light, and the car asks for care at the limit.',
  'Двигун стоїть між салоном і задньою віссю. Найважча частина авто ближче до центра мас, тож авто легко повертає, але місця для людей і багажу менше.': 'The engine sits between the cabin and the rear axle. The heaviest part of the car is close to its center of mass, so it turns in easily, but there is less room for people and luggage.',
  'Компоновка авто: де стоїть двигун і які колеса він крутить.': 'The car’s layout: where the engine sits and which wheels it drives.',
  'роки випуску': 'production years',
  'маса авто': 'the car\'s weight',
  'ширина без дзеркал': 'the width without mirrors',
  'що саме включає маса': 'what exactly the weight includes',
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
  'Двигун: {name}': 'Engine: {name}',
  'Коробка: {name}': 'Transmission: {name}',
  'Підвіска спереду': 'Front suspension',
  'Підвіска ззаду': 'Rear suspension',
  'Підвіска спереду й ззаду': 'Front and rear suspension',
  'Роки': 'Years',
  '{kg} кг, споряджена': '{kg} kg, curb',
  '{kg} кг': '{kg} kg',
  'Довжина, ширина, висота': 'Length, width, height',
  '{l} × {w} × {h} мм': '{l} × {w} × {h} mm',
  'Колісна база': 'Wheelbase',
  '{hp} к.с.': '{hp} hp',
  'Клацни систему на моделі або кнопку під назвою: камера наблизиться до неї, решта авто поблідне, а картка покаже її числа й поведе в її розділ саме з цим авто.': 'Click a system on the model or a button under the name: the camera moves up to it, the rest of the car fades, and the card shows its figures and leads into its section with this very car.',
  'Це авто в розділах': 'This car in the sections',
  'Як ще буває': 'Other layouts',
  'Точки компоновки (де стоять двигун, бак, радіатор, зріз вихлопу) і профіль кузова виробники здебільшого не публікують: їх оцінено за кресленнями й фотографіями.': 'Manufacturers mostly do not publish the layout points (where the engine, tank, radiator and exhaust exit sit) or the body profile: they are estimated from drawings and photos.',
  '{value} (оцінка)': '{value} (estimate)',
  '{value} (не звірено)': '{value} (not verified)',
  'Зчеплення й коробка': 'Clutch and transmission',
  'вільний': 'open',
  'дисковий самоблок': 'plate limited-slip',
  'самоблок Torsen': 'Torsen limited-slip',
  'гвинтовий самоблок': 'helical limited-slip',
  'в’язкісна муфта': 'viscous coupling',
  'заблокований': 'locked',
  'керована муфта': 'electronically controlled coupling',
  'стійка Макферсон': 'MacPherson strut',
  'багаторичажна': 'multi-link',
  'подвійні поперечні важелі': 'double wishbone',
  'картер з перегородками': 'baffled sump',
  'сухий картер з окремим баком': 'dry sump with a separate tank',
  'механічне упорскування': 'mechanical injection',
  '{hp} к.с. при {rpm} об/хв': '{hp} hp at {rpm} rpm',
  '{nm} Н·м при {rpm} об/хв': '{nm} N·m at {rpm} rpm',
  '{litres} л, циліндрів: {n}': '{litres} L, {n} cylinders',
  'Як стоїть': 'How it sits',
  'поперек, колінвал уздовж осі коліс': 'transverse, crankshaft along the wheels’ axis',
  'уздовж, колінвал уздовж авто': 'longitudinal, crankshaft along the car',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть поперек, тож коробка прикручена збоку, на одній лінії з колінвалом, і весь силовий агрегат уміщується між передніми колесами, звільняючи салон.': 'The same engine as on its own page, at the same scale. It sits crosswise, so the transmission bolts to its side, in line with the crankshaft, and the whole powertrain fits between the front wheels, freeing up the cabin.',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж, а коробка прикручена позаду нього, на одній лінії з колінвалом.': 'The same engine as on its own page, at the same scale. It sits lengthwise, with the transmission bolted behind it, in line with the crankshaft.',
  'механічна, {n}-ступенева': 'manual, {n}-speed',
  'автоматична, {n}-ступенева': 'automatic, {n}-speed',
  'Зчеплення сидить на маховику, за ним двовальна коробка: первинний вал від зчеплення, вторинний поруч. Головна пара й диференціал стоять у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.': 'The clutch sits on the flywheel, followed by a two-shaft transmission: the input shaft from the clutch, the output shaft beside it. The final drive and the differential sit in the same case, so the halfshafts come straight out of the transmission to the wheels.',
  'Зчеплення сидить на маховику, за ним коробка передач, від якої обертання йде далі до ведучих коліс.': 'The clutch sits on the flywheel, followed by the transmission, from which the drive goes on to the driven wheels.',
  'Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю в повороті. Гвинтовий самоблок тертям своїх косозубих сателітів подає більше моменту колесу, що тримає дорогу краще. Колесо в повітрі опору не має, і тоді його тримає лише попереднє стиснення.': 'The last pair of gears cuts the revs once more before the wheels, and the differential lets the wheels turn at different speeds in a corner. A helical limited-slip, through the friction of its helical pinions, sends more torque to the wheel with the better grip. A wheel in the air offers no resistance, and then only the preload holds it.',
  'Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю в повороті.': 'The last pair of gears cuts the revs once more before the wheels, and the differential lets the wheels turn at different speeds in a corner.',
  'Коефіцієнт блокування й попереднє стиснення самоблока виробник не публікує.': 'The manufacturer does not publish the limited-slip’s torque bias ratio or preload.',
  'однакової довжини': 'equal length',
  'Вали від диференціала до коліс, з шарнірами рівних кутових швидкостей на обох кінцях: внутрішній дає валу ходити разом із підвіскою, зовнішній ще й повертатися з колесом. Диференціал стоїть не посередині, тож без проміжного вала піввісі були б різної довжини, а різні кути шарнірів смикали б кермо під газом.': 'Shafts from the differential to the wheels, with constant-velocity joints at both ends: the inner one lets the shaft move with the suspension, the outer one also lets it turn with the wheel. The differential is off center, so without an intermediate shaft the halfshafts would be of different lengths, and the different joint angles would tug the steering under power.',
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
  'У звичайної стійки колесо повертається разом з усією стійкою навколо лінії від верхньої опори до кульової опори, і ця лінія проходить далеко від колеса. Тут поворотний кулак крутиться на власній осі в носії, а стійка лишається нерухомою. Вісь повороту стоїть ближче до середини колеса, тож тяга під газом менше смикає кермо.': 'On a plain strut the wheel steers together with the whole strut, around a line from the top mount to the ball joint, and that line passes far from the wheel. Here the knuckle turns on its own axis in a carrier while the strut stays put. The steering axis sits closer to the middle of the wheel, so the drive under power tugs the steering less.',
  'Підвіска передніх коліс разом із піввісями: геометрія та сама, що на сторінці підвісок.': 'The front suspension together with the halfshafts: the same geometry as on the suspension page.',
  'Плече звичайної стійки взято з патенту Honda US8205900B1, розщеплених осей з того самого патенту (30–40 мм) і з даних Ford про RevoKnuckle (20–30 мм). Свого числа для Civic Type R Honda не публікує.': 'The plain strut’s offset is taken from Honda patent US8205900B1, the split axis’s from the same patent (30–40 mm) and from Ford’s data on RevoKnuckle (20–30 mm). Honda does not publish a figure of its own for the Civic Type R.',
  'Кожне колесо тримають кілька окремих тяг, і кожна задає свій рух: одні тримають розвал, інша сходження. Так можна налаштувати, як колесо повертається на ході й під бічною силою, окремо від того, як воно ходить угору й униз.': 'Each wheel is held by several separate links, and each one sets its own motion: some hold the camber, another the toe. That way how the wheel steers over bumps and under side force can be tuned separately from how it moves up and down.',
  'рейка': 'rack',
  'Рейка йде поперек авто, а рульові тяги з’єднують її кінці з поворотними кулаками обох коліс. Внутрішнє колесо в повороті повертається на більший кут, ніж зовнішнє, бо описує менше коло.': 'The rack runs across the car, and the tie rods connect its ends to the knuckles of both wheels. In a corner the inner wheel turns through a larger angle than the outer one, because it follows a smaller circle.',
  'Радіус розвороту': 'Turning radius',
  '{m} м': '{m} m',
  'Повний поворот зовнішнього колеса': 'Outer wheel at full lock',
  'Кут повного повороту виведено з опублікованого розвороту й колісної бази; рульові важелі типові.':
    'The full-lock angle is derived from the published turning circle and the wheelbase; the steering arms are typical.',
  'Колесо крутиться на маточині, у ній підшипник. Від розміру шини залежить радіус кочення, а з ним і те, скільки обертів двигуна припадає на кілометр за годину на кожній передачі.': 'The wheel turns on a hub with a bearing inside. The tire size sets the rolling radius, and with it how many engine revs go into each km/h in every gear.',
  'Шини спереду': 'Front tires',
  'Шини ззаду': 'Rear tires',
  'Посадковий діаметр дисків': 'Rim diameter',
  'Радіус кочення': 'Rolling radius',
  '{front} мм спереду, {rear} мм ззаду': '{front} mm front, {rear} mm rear',
  'дискові': 'disc',
  'Супорт колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Розміри дисків і супортів тут типові.': 'The caliper squeezes the disc, which turns with the wheel, between its pads, and the friction turns the car’s motion into heat. The disc and caliper sizes here are typical.',
  'Даних про гальма цього авто на сайті ще немає. Які бувають гальма, показує розділ «Гальма».': 'The site has no figures for this car’s brakes yet. The Brakes section shows the kinds there are.',
  'Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами цього авто, скоби — за їхнім видом і поршнями, а решта форми типова.':
    'The caliper squeezes the rotor, which turns with the wheel, between its pads, and the friction turns the car’s motion into heat. The rotors are drawn to this car’s sizes and the calipers to their kind and pistons; the rest of the shape is typical.',
  'Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами збірки, скоби — за їхнім видом і поршнями, а решта форми типова.':
    'The caliper squeezes the rotor, which turns with the wheel, between its pads, and the friction turns the car’s motion into heat. The rotors are drawn to the build’s sizes and the calipers to their kind and pistons; the rest of the shape is typical.',
  'У колеса такого розміру власні гальма цього авто не вміщаються, тому тут намальовано типові.': 'This car’s own brakes do not fit inside wheels of this size, so typical ones are drawn here.',
  'У колеса такого розміру гальма збірки не вміщаються, тому тут намальовано типові.': "The build's brakes do not fit inside wheels of this size, so typical ones are drawn here.",
  'У збірці є барабани. В авто їх поки не намальовано: на їхньому місці типові диски.': 'The build has drums. They are not drawn in the car yet: typical discs stand in their place.',
  'дискові, нерухомі скоби': 'disc, fixed calipers',
  'дискові, плаваючі скоби': 'disc, floating calipers',
  'Передні диски': 'Front rotors',
  'Задні диски': 'Rear rotors',
  'Передня скоба': 'Front caliper',
  'Задня скоба': 'Rear caliper',
  'вентильовані': 'vented',
  'суцільні': 'solid',
  'нерухома': 'fixed',
  'плаваюча': 'floating',
  '{d} × {w} мм': '{d} × {w} mm',
  '{d} мм': 'of {d} mm',
  '{n} поршень': '{n} piston',
  '{n} поршні': '{n} pistons',
  '{n} поршнів': '{n} pistons',
  '{n} ребро': '{n} vane',
  '{n} ребра': '{n} vanes',
  '{n} ребер': '{n} vanes',
  'Диски тут керамічні, це опція. Стандартні чавунні: {front} спереду, {rear} ззаду.': 'The rotors here are ceramic, which is an option. The standard iron ones are {front} front, {rear} rear.',
  'Діаметр і товщина: {size}.': 'Diameter and thickness: {size}.',
  'Диск вентильований: між двома стінками {ribs}, і колесо проганяє між ними повітря.': 'A vented rotor: there are {ribs} between its two cheeks, and the turning wheel pumps air between them.',
  'Диск суцільний, без каналів усередині.': 'A solid rotor, with no channels inside.',
  'Він із вуглекераміки, з отворами, на алюмінієвій маточині.': 'It is carbon-ceramic and drilled, on an aluminum hat.',
  'Кераміка на цьому авто — опція: стандартні диски чавунні, {size}.': 'Ceramic is an option on this car: the standard rotors are iron, {size}.',
  'У маточині диска схований барабан стоянкового гальма.': 'The parking brake’s drum hides in the rotor’s hat.',
  'Обертається разом із колесом: колодки стискають його, і тертя перетворює рух на тепло.': 'It turns with the wheel: the pads squeeze it, and the friction turns motion into heat.',
  'Супорт, або гальмівна скоба': 'Brake caliper',
  'Нерухома скоба, {pistons}: порівну з обох боків диска. Вони тиснуть на обидві колодки одразу, а сама скоба прикручена до кулака й нікуди не їде.':
    'A fixed caliper, {pistons}, as many on each side of the rotor. They press on both pads at once, and the caliper itself is bolted to the knuckle and goes nowhere.',
  'Плаваюча скоба, {pistons} з внутрішнього боку. Він притискає свою колодку, а корпус скоби їде напрямними назустріч і притягує до диска другу.':
    'A floating caliper, {pistons} on the inboard side. It pushes its own pad on, and the caliper’s body slides the other way on its pins and pulls the second one onto the rotor.',
  'Гальма: нерухома скоба': 'Brakes: fixed caliper',
  'Гальма: плаваюча скоба': 'Brakes: floating caliper',
  'Сторінка гальм цього авто.': 'This car’s brakes page.',
  'від турбіни до зрізу': 'from the turbo to the exit',
  'від турбін до зрізу': 'from the turbos to the exit',
  'Двигун стоїть над самим зрізом, тож лінія коротка: від двигуна вниз, назад уздовж його боку, через каталізатор у глушник, що лежить поперек авто між двигуном і зрізом. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.':
    'The engine sits right over the exit, so the line is short: down from the engine, back along its side, through the catalytic converter into a muffler lying across the car between the engine and the exit. The pipe lengths in the sound synthesis are tuned to the engine’s sound, not to this car, so they differ from the line the layout sets.',
  'поперек авто за двигуном': 'across the car behind the engine',
  'Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж за задньою віссю, шківом назад, а коробка прикручена перед ним, між задніми колесами, на одній лінії з колінвалом.':
    'The same engine as on its page, at the same scale. It sits lengthwise behind the rear axle, pulley rearward, and the transmission is bolted ahead of it, between the rear wheels, in line with the crankshaft.',
  'Підвіска передніх коліс: геометрія та сама, що на сторінці підвісок. Колеса тут лише кермують, піввісей до них немає.':
    'The suspension of the front wheels: the same geometry as on the suspension page. These wheels only steer, and no halfshafts reach them.',
  'Радіатори стоять у носі, де повітря найбільше, а двигун ззаду, тож рідина йде до них і назад трубами під днищем через усе авто. Розмір радіаторів і те, як проходять труби, тут типові.':
    'The radiators sit in the nose, where there is the most air, and the engine is at the back, so the coolant goes to them and back through pipes under the floor along the whole car. The radiators’ size and the pipes’ path here are typical.',
  'Стиснене турбінами повітря гаряче. Інтеркулери лежать над двигуном під решіткою кришки моторного відсіку, і повітря крізь неї охолоджує їх, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулерів тут типовий, а патрубки до них ще не намальовано.':
    'Air compressed by the turbos is hot. The intercoolers lie over the engine under the grille of the engine lid, and air through it cools them, so denser air with more oxygen goes into the cylinders. The intercoolers’ size here is typical, and their pipes are not drawn yet.',
  'Бак лежить спереду, між передніми колесами перед салоном: двигун ззаду, тож місце в носі вільне. Насос у баку жене паливо магістраллю під днищем через усе авто до двигуна. Форма бака й шлях магістралі тут умовні.':
    'The tank lies at the front, between the front wheels ahead of the cabin: the engine is at the back, so the nose has room. The pump in the tank sends fuel through the fuel line under the floor along the whole car to the engine. The tank’s shape and the line’s path here are schematic.',
  'Оболонка за розмірами справжнього авто. Кришку двигуна ззаду побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.':
    'A shell to the real car’s dimensions. The engine lid at the back is built from the same engine bay the fit check uses, so the picture and the check always agree. There are no doors, handles or lights: the body here only shows where everything sits.',
  'від колектора до зрізу': 'from the manifold to the exit',
  'Лінія від двигуна під днищем до зрізу ззаду: каталізатор одразу за двигуном, далі глушник. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.': 'The line from the engine under the floor to the exit at the back: the catalytic converter right behind the engine, then the muffler. The pipe lengths in the sound synthesis are tuned to the engine’s sound, not to this car, so they differ from the line the layout sets.',
  'Лінія в авто': 'Line in the car',
  'До глушника в синтезі звуку': 'To the muffler in the sound synthesis',
  'там, куди його ставить синтез': 'where the synthesis puts it',
  'на своєму місці під задньою частиною': 'in its place under the rear',
  'Як вихлоп формує звук, пояснює стаття двигуна.': 'The engine’s article explains how the exhaust shapes the sound.',
  'Олива стікає в піддон під колінвалом, а насос бере її звідти через забірник. У довгому повороті чи на гальмуванні олива хлюпає до стінки піддона, і забірник може хапнути повітря: що з цього виходить на треку, показує сторінка оливи.': 'Oil drains into the pan under the crankshaft, and the pump draws it from there through the pickup. In a long corner or under braking the oil sloshes to the wall of the pan, and the pickup can suck in air: what that leads to on track is shown on the oil page.',
  'Олива стікає в піддон, а забірник стоїть у коробці з дверцятами, що відкриваються лише всередину, тож у повороті олива лишається біля нього. Як довго коробка тримає, показує сторінка оливи.': 'Oil drains into the pan, and the pickup sits in a box with trap doors that open only inward, so in a corner the oil stays by it. How long the box holds is shown on the oil page.',
  'Олива лишається в самому двигуні, але окремі ступені насоса відкачують її з головок і картера до камери, де з неї виходить повітря, і насос тиску бере її звідти. Що з нею відбувається в поворотах на треку, показує сторінка оливи.': 'The oil stays in the engine itself, but separate pump stages scavenge it from the heads and the crankcase into a chamber where the air leaves it, and the pressure pump draws it from there. What happens to it in corners on track is shown on the oil page.',
  'Ступені відкачування одразу забирають оливу з мілкого піддона в окремий бак, а насос тиску бере її з дна бака, тож нахил йому не страшний. Що з нею відбувається в поворотах на треку, показує сторінка оливи.': 'Scavenge stages pull the oil straight out of the shallow pan into a separate tank, and the pressure pump draws it from the bottom of the tank, so tilt does not trouble it. What happens to it in corners on track is shown on the oil page.',
  'Олива': 'Oil',
  'Олива з фільтром': 'Oil with filter',
  'повітряне': 'air',
  'Радіатор стоїть у носі, де повітря найбільше. Гаряча рідина від двигуна йде верхнім патрубком у радіатор, а охолоджена нижнім повертається до насоса. Розмір радіатора тут типовий.': 'The radiator sits in the nose, where there is the most air. Hot coolant from the engine goes through the upper hose into the radiator, and the cooled coolant returns to the pump through the lower one. The radiator’s size here is typical.',
  'з інтеркулером': 'with intercooler',
  'Стиснене турбіною повітря гаряче. Інтеркулер перед радіатором охолоджує його зустрічним потоком, і в циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.': 'Air compressed by the turbo is hot. The intercooler in front of the radiator cools it with the oncoming airflow, so denser air, and with it more oxygen, goes into the cylinders. The intercooler’s size here is typical.',
  '{bar} бар': '{bar} bar',
  'Бак лежить під заднім сидінням, між колесами: там він найкраще захищений від удару і менше зсуває центр мас, коли порожніє. Насос у баку жене паливо магістраллю під днищем до двигуна. Форма бака й шлях магістралі тут умовні.': 'The tank lies under the rear seat, between the wheels: there it is best protected in a crash and shifts the center of mass less as it empties. The pump in the tank sends fuel through the fuel line under the floor to the engine. The tank’s shape and the line’s path here are schematic.',
  'Оболонка за розмірами справжнього авто. Капот побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.': 'A shell with the real car’s dimensions. The hood is built from the same engine bay that checks whether the engine fits, so the picture and the check always agree. There are no doors, handles or lights: here the body only shows where everything sits.',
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
  'Гальмівна система': 'Brakes',
  'Компоновка': 'Layout',
  'Маса': 'Weight',
  '{mm} мм': '{mm} mm',
  'Шини': 'Tires',
  'Максимальна швидкість': 'Top speed',
  '{kmh} км/год': '{kmh} km/h',
  'Розгін 0–100 км/год': '0–100 km/h',
  '{nm} Н·м': '{nm} N·m',
  'Робочий об’єм': 'Displacement',
  'Передаточні числа': 'Gear ratios',
  'Задній хід': 'Reverse',
  'Диференціал': 'Differential',
  'Тип': 'Type',
  '{litres} л': '{litres} L',
  'Картер': 'Sump',
  'Наддув': 'Boost',
  // The centre differential's levels on the lift and in the drive (src/ui/car/centre-dash.ts, centre-keys.ts).
  'Блокування міжосьового слабше або сильніше': 'Center lock weaker or stronger',
  'Відкритий: момент ділять шестерні, {front}:{rear}': 'Open: the gears split the torque, {front}:{rear}',
  'Заблоковано: осі крутяться разом': 'Locked: the axles turn together',
  'Муфта тримає: осі крутяться разом': 'The clutch holds: the axles turn together',
  'Муфта ковзає й переносить {nm} Н·м (оцінка)': 'The clutch slips and carries {nm} N·m (estimate)',
  'перед': 'front',
  'зад': 'rear',
  'Передня вісь': 'Front axle',
  'Задня вісь': 'Rear axle',
  'Момент на осях': 'Torque at the axles',
  'Рівень {name}': '{name} level',
  '{name}: {n} з {of}': '{name}: {n} of {of}',
  'Блокування слабше (−)': 'Weaker lock (−)',
  'Блокування сильніше (+)': 'Stronger lock (+)',
  'Блокування слабше': 'Weaker lock',
  'Блокування сильніше': 'Stronger lock',
  'Поділ шестерень: {front}:{rear}': 'The gears\' split: {front}:{rear}',
  '{n} ручний рівень': '{n} manual level',
  '{n} ручні рівні': '{n} manual levels',
  '{n} ручних рівнів': '{n} manual levels',
  '{name} має {levels} (− і +). Ємність його муфти не опублікована, {nm} Н·м — наша оцінка. Автоматичного режиму й механічного самоблока, що стоїть поруч у міжосьовому, в моделі немає.':
    'The {name} has {levels} (− and +). The capacity of its clutch is not published, {nm} N·m is our estimate. The model has neither the automatic mode nor the mechanical limited-slip that sits beside the clutch in the center differential.',
  'Пригальмувати одне колесо': 'Brake one wheel',
  'Гальмо колеса': 'Brake wheel',
  'Корпус заднього': 'Rear case',
  'Заднє ліве': 'Rear left',
  'Заднє праве': 'Rear right',
  'Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал тримає лише їхню суму, а міжосьовий — лише зважене середнє осей, тож різниця тримається довго: на підйомнику, без опору дороги, вирівнювати їх майже нічому.':
    'The rear wheels turn at different speeds: left {left} rpm, right {right} rpm. The differential holds only their sum, and the center one only the axles\' weighted mean, so the difference lasts long: on the lift, with no road to push against, there is next to nothing to even them out.',
  'Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. {name} тримає осі разом, але лише їхні середні оберти, а між колесами однієї осі стоїть ще її диференціал. Різниця тримається довго: на підйомнику, без опору дороги, вирівнювати їх майже нічому.':
    'The rear wheels turn at different speeds: left {left} rpm, right {right} rpm. The {name} holds the axles together, but only their mean speeds, and between the wheels of an axle there is still its own differential. The difference lasts long: on the lift, with no road to push against, there is next to nothing to even them out.',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. {name} тримає міжосьовий, тож передня й задня осі крутяться разом. Пригальмуйте одне колесо, а тоді відпустіть {name} (−) до 0, і осі розійдуться.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The {name} holds the center differential, so the front and rear axles turn together. Brake one wheel, then take the {name} (−) down to 0, and the axles part.',
  'Заднє ліве колесо стоїть, але {name} тримає осі разом: передня {front} об/хв, задня {rear} об/хв. Швидкість, якої воно не взяло, дістається лише сусідньому: праве заднє крутиться вдвічі швидше за свою вісь, {right} об/хв.':
    'The rear left wheel stands still, but the {name} holds the axles together: front {front} rpm, rear {rear} rpm. The speed it does not take goes only to its neighbor: the rear right wheel turns twice as fast as its axle, {right} rpm.',
  'Заднє ліве колесо стоїть, і міжосьовий розводить осі: передня {front} об/хв, задня {rear} об/хв. Його шестерні тримають лише зважене середнє, {sf}·ω_пер + {sr}·ω_зад = {mean} об/хв, тож швидкість, якої бракує ззаду, дістається передній осі. Додайте рівень {name} (+), і осі зрівняються.':
    'The rear left wheel stands still, and the center differential lets the axles part: front {front} rpm, rear {rear} rpm. Its gears hold only the weighted mean, {sf}·ω_front + {sr}·ω_rear = {mean} rpm, so the speed the rear lacks goes to the front axle. Raise the {name} level (+), and the axles even out.',
  // «On the lift» (src/ui/car/lift-mode.ts, lift-keys.ts).
  'На підйомнику': 'On the lift',
  'Цей привід на підйомнику ще не змодельовано': 'This drivetrain is not modelled on the lift yet',
  'На підйомнику оберти задають газ і колеса, тож тримати двигун на малих обертах тут не можна. Повільний рух дає «Наочно».': 'On the lift the gas and the wheels set the revs, so the engine cannot be held at low revs here. For slow motion use Visual.',
  'Двигун і колеса крутяться разом зі звуком, тому реальну фізику тут не сповільнити. Повільний рух дає «Наочно».': 'The engine and the wheels turn with the sound, so the real physics cannot be slowed down here. For slow motion use Visual.',
  'Авто, дорога й звук ідуть разом у реальному часі, тож сповільнити тут не можна нічого.': 'The car, the road and the sound run together in real time, so nothing can be slowed down here.',
  'Їзду з цим приводом ще не змодельовано': 'Driving with this drivetrain is not modelled yet',
  'Цього авто ще немає на сторінці «Олива на треку», тож і кола немає': 'This car is not on the “Oil on track” page yet, so it has no lap',
  'км/год': 'km/h',
  'якби колеса торкались дороги': 'if the wheels touched the road',
  'Передача': 'Gear',
  'Нейтраль': 'Neutral',
  'Педаль гальма': 'Brake pedal',
  'Гальма': 'Brakes',
  'Пригальмувати ліве колесо': 'Brake the left wheel',
  'Гальмо лівого': 'Brake left',
  'Автозчеплення': 'Auto clutch',
  'з двома зчепленнями, {n}-ступенева': 'dual-clutch, {n}-speed',
  'Маховик крутить кошик двох мокрих зчеплень у картері коробки: одне веде вал непарних передач, друге — вал парних. Поки одне везе авто, на другому валу вже ввімкнено наступну передачу, тож перемикання — це обмін зчеплень без розриву тяги. Головна пара й диференціал у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.':
    'The flywheel turns the basket of two wet clutches in the gearbox case: one drives the shaft of the odd gears, the other the shaft of the even ones. While one drives the car, the next gear is already engaged on the other shaft, so a shift is a swap of the clutches with no break in the pull. The final drive and differential sit in the same case, so the halfshafts come straight out of the gearbox.',
  'Коробка з двома зчепленнями: увімкнено — передачі вибирає вона сама (D), вимкнено — ви, кнопками передач або цифрами, як пелюстками (M)':
    'Dual-clutch box: on, it picks the gears itself (D); off, you do, with the gear buttons or the digits, as with paddles (M)',
  'Передачі: коробка (D)': 'Gears: the box (D)',
  'Передачі: ви (M)': 'Gears: you (M)',
  'Передачі: коробка': 'Gears: the box',
  '{gear}, чекає {next}': '{gear}, {next} waiting',
  'Перемикання без розриву тяги: наступна передача вже ввімкнена на другому валу, одне зчеплення стискається, друге відпускає, газ не знято.':
    'A shift with no break in the pull: the next gear is already engaged on the other shaft, one clutch clamps as the other lets go, the throttle stays open.',
  'Газ{gas} і гальмо{brake}: передачі вибирає коробка (D), поки на другому валу чекає наступна. Вимкніть «Передачі: коробка», щоб перемикати самому (1–{n}).':
    'Gas{gas} and brake{brake}: the box picks the gears (D), with the next one waiting on the other shaft. Switch off “Gears: the box” to shift yourself (1–{n}).',
  'Передачі ваші (1–{n}), як пелюстками: коробка тримає передачу до відсічки, сама понижує лише перед зупинкою й відмовляє, якщо двигун вийшов би за межу обертів.':
    'The gears are yours (1–{n}), as with paddles: the box holds a gear up to the limiter, shifts down by itself only before a stop, and refuses a downshift that would take the engine past its limit.',
  'Зчеплення': 'Clutch',
  'Педаль зчеплення': 'Clutch pedal',
  'авто': 'auto',
  'Колінвал': 'Crankshaft',
  'Ліве колесо': 'Left wheel',
  'Праве колесо': 'Right wheel',
  'Корпус диференціала': 'Differential case',
  'Авто стоїть на лапах підйомника, колеса висять. Запустіть двигун{start}.': 'The car stands on the lift\'s arms with its wheels hanging. Start the engine{start}.',
  'Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Увімкніть передачу ({gears}) і додайте газу: автозчеплення рушить само.':
    'Neutral: the crankshaft and the input shaft turn, and the wheels stand still. Select a gear ({gears}) and give it some gas: the auto clutch pulls away by itself.',
  'Передача {gear} увімкнена, а автозчеплення розімкнене: на холостих воно не рушає, щоб двигун не заглух. Додайте газу{gas}, і воно плавно замкнеться.':
    'Gear {gear} is in, and the auto clutch is open: at idle it does not pull away, so that the engine does not stall. Give it some gas{gas}, and it closes smoothly.',
  'Передача {gear} увімкнена, а зчеплення розімкнене, тож двигун крутиться сам, а колеса стоять. Плавно відпустіть зчеплення{clutch}, і колеса рушать.':
    'Gear {gear} is in, and the clutch is open, so the engine turns on its own and the wheels stand still. Let the clutch up gently{clutch}, and the wheels start turning.',
  'Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Вичавіть зчеплення{clutch}, увімкніть передачу ({gears}) і плавно відпустіть.':
    'Neutral: the crankshaft and the input shaft turn, and the wheels stand still. Press the clutch{clutch}, select a gear ({gears}) and let the clutch up gently.',
  'Нейтраль: двигун від коліс відключено, і вони крутяться самі, поки їх не зупинить тертя в маточинах.':
    'Neutral: the engine is cut off from the wheels, and they spin on by themselves until the friction in the hubs stops them.',
  'Автозчеплення розмикається, синхронізатор вирівнює оберти, і муфта вмикає передачу {gear}.':
    'The auto clutch opens, the synchronizer matches the speeds, and the sleeve engages gear {gear}.',
  'Важіль просить передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає.':
    'The lever asks for gear {gear}: the synchronizer matches the speeds, and the sleeve engages it.',
  'Важіль просить передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає. Без вичавленого зчеплення йому доводиться гальмувати й двигун.':
    'The lever asks for gear {gear}: the synchronizer matches the speeds, and the sleeve engages it. With the clutch up it has to slow the engine as well.',
  'Гальмо: колеса зупиняються. Автозчеплення при цьому розмикається, і двигун не глухне. Вимкніть автозчеплення, і без педалі зчеплення двигун заглухне, як у житті.':
    'Brake: the wheels stop. The auto clutch opens as they do, so the engine does not stall. Turn the auto clutch off, and without the clutch pedal the engine stalls, as in a real car.',
  'Гальмо: колеса зупиняються, а вичавлене зчеплення відокремлює від них двигун, тож він не глухне.':
    'Brake: the wheels stop, and the pressed clutch keeps the engine apart from them, so it does not stall.',
  'Гальмо: колеса зупиняються, а зчеплення замкнене. Вичавіть його{clutch}, інакше двигун заглухне, як у житті.':
    'Brake: the wheels stop, and the clutch is engaged. Press it{clutch}, or the engine stalls, as in a real car.',
  'Двигун заглух: зчеплення лишилося замкненим, і колеса зупинили колінвал. Вичавіть зчеплення{clutch} або поставте нейтраль{neutral} і заведіть знову{start}.':
    'The engine stalled: the clutch stayed engaged, and the wheels stopped the crankshaft. Press the clutch{clutch} or select neutral{neutral} and start again{start}.',
  'Щоб завести, вичавіть зчеплення{clutch} або поставте нейтраль{neutral}.': 'To start the engine, press the clutch{clutch} or select neutral{neutral}.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Вільний диференціал ділить момент навпіл, а праве колесо висить без опору, тож і лівому дістається лише тертя маточини. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. An open differential splits the torque in half, and the right wheel hangs with nothing to push against, so the left one gets only the hub\'s friction too. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Самоблок множить момент вільного колеса на TBR, а воно висить без опору (TBR × 0 = 0), тож пригальмованому колесу дістається лише попереднє стиснення, {preload} Н·м.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The limited-slip differential multiplies the free wheel\'s torque by its TBR, and that wheel hangs with nothing to push against (TBR × 0 = 0), so the braked wheel gets only the preload, {preload} N·m.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0). Тримало б лише попереднє стиснення, а виробник його не називає, тож модель рахує без нього. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The helical limited-slip differential does not help: the right wheel hangs with nothing to push against, so there is nothing to lock against (TBR × 0 = 0). Only a preload would hold, and the maker does not give one, so the model runs without it. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0), а попереднього стиснення в нього немає. Так само буксує колесо в повітрі чи на льоду.':
    'The left wheel is braked, so the right one turns twice as fast as the differential case: ω_r = 2ω_c − ω_l. The helical limited-slip differential does not help: the right wheel hangs with nothing to push against, so there is nothing to lock against (TBR × 0 = 0), and it has no preload. A wheel in the air or on ice spins the same way.',
  'Ліве колесо пригальмоване: ліве {left} об/хв, праве {right} об/хв, корпус диференціала {case} об/хв. Будь-який диференціал тримає ω_л + ω_п = 2ω_к, а скільки моменту дістанеться пригальмованому колесу, вирішує його самоблокування.':
    'The left wheel is braked: the left at {left} rpm, the right at {right} rpm, the differential case at {case} rpm. Every differential keeps ω_l + ω_r = 2ω_c, and how much torque the braked wheel gets is up to its limited slip.',
  'Колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал тримає лише їхню суму, ω_л + ω_п = 2ω_к. Вирівнює їх тільки різниця моментів на колесах, а на підйомнику, без опору дороги, вона мала, тож різниця тримається довго.':
    'The wheels turn apart: the left at {left} rpm, the right at {right} rpm. The differential holds only their sum, ω_l + ω_r = 2ω_c. Only a difference of torque at the wheels evens them out, and on the lift, with no road to push against, it is small, so the difference lasts a long time.',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара передачі, головна передача, диференціал, піввісі, колеса.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The power\'s path glows: the gear pair, the final drive, the differential, the halfshafts, the wheels.',
  // The car's lap (stage C3b: src/ui/car/lap-mode.ts, friction-circles.ts).
  'Про коло': 'About the lap',
  '{sector}: тиск оливи падає до {p} бар, а вкладишам треба {need}, {s} с': '{sector}: the oil pressure falls to {p} bar where the bearings need {need}, {s} s',
  '{sector}: {wheel} колесо бере {u} % свого кола тертя': '{sector}: the {wheel} wheel uses {u}% of its friction circle',
  '{sector}: {wheel} колесо тисне на відбійник із силою {kn} кН': '{sector}: the {wheel} wheel presses on its bump stop with {kn} kN',
  '{sector}: найбільше навантаження, {wheel} колесо, {kn} кН, у {x} раза більше, ніж стоячи': '{sector}: the largest load, the {wheel} wheel, {kn} kN, {x} times its load standing still',
  '{sector}: вкладиші зношуються найшвидше': '{sector}: the bearings wear fastest',
  '{sector}: моделі шасі бракує {p} % зчеплення осі, {s} с': '{sector}: the chassis model is {p}% short of an axle’s grip, {s} s',
  'Олива: тиск ніде не падає нижче потрібного.': 'Oil: the pressure never falls below what is needed.',
  'Вкладиші: олива всюди тримає плівку, знос не росте.': 'Bearings: the oil keeps its film everywhere, so they do not wear.',
  '{sector}: {wheel} колесо мало б дати {u} % свого кола тертя, більше, ніж шина має': '{sector}: the {wheel} wheel would have to give {u}% of its friction circle, more than the tire has',
  'Відбійники: жодне колесо до них не доходить.': 'Bump stops: no wheel reaches them.',
  'Кола тертя шин': 'Tire friction circles',
  'Коло авто': 'The car’s lap',
  'Відкрити на сторінці оливи': 'Open on the oil page',
  'Відкрити на сцені підвісок': 'Open in the suspension scene',
  'На час: коло за колом, поки гріються шини': 'Against the clock: lap after lap as the tires warm',
  'Посилання відкривають те саме місце траси: вони несуть відстань від старту, а не час.': 'The links open the same place of the track: they carry the distance from the start, not the time.',
  'Що модель не знає': 'What the model does not know',
  'Коло не вдалося порахувати. Відкрий сторінку ще раз.': 'The lap could not be worked out. Open the page again.',
  'Час кола {time}: той самий, що на сторінці оливи й у сцені «Коло» підвісок.': 'Lap time {time}: the same as on the oil page and in the suspensions’ “Lap” scene.',
  'Кузов, колеса й їхні навантаження дає модель шасі, яка програє прискорення кола.': 'The body, the wheels and their loads come from the chassis model, which plays the lap’s accelerations.',
  'Коло квазістатичне: у кожній точці траси авто на межі зчеплення, яку дає перенесення ваги, і перемикає передачі миттєво. Водій не помиляється й не береже шини.':
    'The lap is quasi-static: at every point of the track the car is at the limit of grip that load transfer gives, and it shifts gears instantly. The driver makes no mistakes and does not save the tires.',
  'Кузов, крен, клювання й навантаження коліс дає модель шасі в заданому режимі: вона програє прискорення кола із запізненням шин 0,15 с, сама не кермує й не ковзає. Геометрія підвіски, пружини й амортизатори типові для такого авто, а не заводські. Діаметри стабілізаторів заводські лише там, де їх називає документ.':
    'The body, its roll and dive and the wheel loads come from the chassis model in prescribed mode: it plays the lap’s accelerations with the tires’ 0.15 s lag, and it neither steers nor slides by itself. The suspension geometry, springs and dampers are typical for such a car, not the factory ones. The anti-roll bars have factory diameters only where a document gives them.',
  'Шини моделі шасі підібрано так, щоб вона тримала μ кола на скідпеді й на гальмуванні по прямій, як і авто кола.':
    'The chassis model’s tires are fitted so that it holds the lap’s μ on a skidpad and braking in a straight line, as the lap’s car does.',
  'Неможливі миті: {share} % кола, {events} подій, найдовша {long} с, до {peak} % понад еліпс тертя осі. Тоді вісь у моделі шасі потребує більше, ніж може дати. Причин дві. Кузов перехитується після входу в поворот чи різкого гальмування, а квазістатичне коло цього не знає. І коло ділить перенесення ваги між осями за оцінкою із запису авто, а модель шасі за своїми пружинами й стабілізаторами, тож у довгому повороті й на виході з нього вісь може не дотягувати й кілька секунд. Модель таких митей не обрізає.':
    'Impossible moments: {share}% of the lap, {events} events, the longest {long} s, up to {peak}% over an axle’s friction ellipse. At such a moment an axle of the chassis model needs more than it can give. There are two reasons. The body overshoots after turning in or braking hard, which the quasi-static lap does not know. And the lap splits the load transfer between the axles by an estimate from the car’s record, while the chassis model splits it by its own springs and anti-roll bars, so in a long corner and on the way out of it an axle may fall short for several seconds. The model does not cut these moments off.',
  'Коло авто їде лише на заводських шинах: на напівсліках і сліках модель шасі з типовою геометрією й оцінкою центру мас відриває внутрішні колеса або перекидається раніше, ніж відпускають шини.':
    'The car’s lap runs on the factory tires only: on semi-slicks and slicks the chassis model, with typical geometry and an estimated center of mass, lifts its inner wheels or rolls over before the tires let go.',
  'Притискної сили немає, а коефіцієнт опору повітря однаковий на всіх швидкостях: сама сила росте з квадратом швидкості.':
    'There is no downforce, and the drag coefficient is the same at all speeds: the force itself grows with the square of speed.',
  'Температури шин, гальм і оливи немає: олива стоїть на 120 °C.': 'There are no tire, brake or oil temperatures: the oil stays at 120 °C.',
  'Температури шин і оливи немає: олива стоїть на 120 °C. Нагрів гальм пораховано окремо, і на рух авто тут він не впливає.':
    'There are no tire or oil temperatures: the oil stays at 120 °C. The heat of the brakes is worked out separately and does not change how the car drives here.',
  'ABS і ESC немає, лише ідеальна межа зчеплення.': 'There is no ABS or ESC, only the ideal limit of grip.',
  // Its discs (stage B7b: src/ui/car/lap-brakes.ts).
  'Гальмівні диски, {n}-ме коло поспіль': 'Brake rotors, lap {n} in a row',
  'Температура передніх і задніх дисків уздовж кола': 'Temperature of the front and rear rotors along the lap',
  'Рахую нагрів…': 'Working out the heat…',
  'Спереду {f} °C, ззаду {r} °C': 'Front {f} °C, rear {r} °C',
  '1-ше': 'lap 1',
  'Гальмівні диски: на першому колі передні нагріваються до {a} °C, на {n}-му поспіль до {b} °C, задні до {c} °C.':
    'Brake rotors: on the first lap the front ones reach {a} °C, on lap {n} in a row {b} °C, the rear ones {c} °C.',
  'На авто стоять керамічні диски PCCB. Це опція, а стандартні чавунні можна вибрати в сцені «Нагрів» розділу «Гальма».':
    'The car wears PCCB ceramic rotors. They are an option, and the standard iron ones can be chosen in the scene “Heat” of the brakes section.',
  'Нозі вистачає {f} Н із {max}, тож часу кола нагрів не коштує.': 'The foot needs {f} N out of {max}, so the heat costs the lap no time.',
  'Гальма слабшають, і таке коло довше за перше на {s} с. Тут авто їде перше.': 'The brakes fade, and such a lap takes {s} s longer than the first. The car here drives the first.',
  'Це оцінка моделі без повітроводів до гальм: таких вимірів ніхто не опублікував.': 'This is the model’s estimate without brake ducts: nobody has published such measurements.',
  'Відкрити нагрів гальм': 'Open the heat of the brakes',
  'Олива рахується для заводського картера, повного рівня й без акумулятора, як на сторінці оливи. Двигун у моделі оливи не нахиляється разом із креном кузова.':
    'The oil is worked out for the factory sump, a full level and no accumulator, as on the oil page. In the oil model the engine does not lean with the body’s roll.',
  'На ×¼ звук вимкнено': 'At ×¼ the sound is off',
  '{v} км/год · {gear}-а передача': '{v} km/h · gear {gear}',
  'Кола тертя чотирьох шин: передні вгорі, точка — сила шини як частка того, що шина може дати': 'Friction circles of the four tires: the front ones at the top, the dot is the tire’s force as a share of what the tire can give',
  '{kn} кН': '{kn} kN',
  // Stage C8a: the M3 E30, its propshaft, rear axle and semi-trailing arms.
  'Кардан і піввісі': 'Driveshaft and halfshafts',
  'кардан із проміжною опорою': 'driveshaft with a center support bearing',
  'Кардан несе обертання від коробки до заднього моста. Спереду гумова еластична муфта гасить ривки, посередині вал тримає проміжна опора, а два карданні шарніри дають йому згинатися. Карданний шарнір крутить вал нерівномірно, але два однакові кути з вилками в одній площині цю нерівномірність гасять. Від диференціала до задніх коліс ідуть піввісі з шарнірами рівних кутових швидкостей.':
    'The driveshaft carries the turning from the gearbox to the rear axle. At the front a rubber flex disc softens the jolts, in the middle a center support bearing holds the shaft, and two U-joints let it bend. A U-joint turns its shaft unevenly, but two equal angles with the yokes in one plane cancel that out. From the differential to the rear wheels run halfshafts with constant-velocity joints.',
  'Кардан, від фланця коробки до фланця головної передачі': 'Driveshaft, gearbox flange to final drive flange',
  'Кут кожного карданного шарніра': 'Angle of each U-joint',
  'Будову кардана взято з каталогу запчастин BMW, а де стоять опора, шарніри й фланці, оцінено за тим, де стоять двигун, коробка й задній міст.':
    'The driveshaft’s make-up comes from BMW’s parts catalog; where its support bearing, joints and flanges sit is estimated from where the engine, the gearbox and the rear axle stand.',
  'Зчеплення сидить на маховику, за ним коробка з проміжним валом. Головної передачі в ній немає: з фланця на її хвості обертання йде карданом до заднього моста.':
    'The clutch sits on the flywheel, and behind it a gearbox with a countershaft. It has no final drive: from the flange at its tail the driveshaft carries the turning to the rear axle.',
  'Головна передача стоїть в окремому картері заднього моста: ведуча шестерня на фланці кардана крутить велике ведене колесо й ще раз зменшує оберти. Диференціал у веденому колесі дає колесам крутитися з різною швидкістю в повороті, а дисковий самоблок тертям пакетів дисків подає більше моменту колесу, що тримає дорогу краще.':
    'The final drive sits in a separate rear axle housing: the pinion on the driveshaft’s flange turns the large final drive gear and cuts the speed once more. The differential in that gear lets the wheels turn at different speeds in a turn, and the plate limited-slip differential, by the friction of its plate packs, sends more torque to the wheel that grips better.',
  'Зубці головної передачі': 'Final drive teeth',
  '{crown} : {pinion}': '{crown}:{pinion}',
  'Блокування під тягою': 'Locking under power',
  'Блокування під час гальмування двигуном': 'Locking under engine braking',
  '{pct} %': '{pct}%',
  'Попереднє стиснення самоблока виробник не публікує.': 'The maker does not publish the preload of the limited-slip differential.',
  'Блокування на гальмуванні двигуном і попереднє стиснення самоблока виробник не публікує.':
    'The maker publishes neither the locking under engine braking nor the preload of the limited-slip differential.',
  'косі важелі': 'semi-trailing arms',
  'Кожне колесо тримає один важіль, що хитається на осі, повернутій під кутом до поперечної осі авто. Схема компактна й лишає місце для заднього сидіння й багажника, але на ході колесо трохи змінює розвал і сходження, тож у різкому повороті воно саме підрулює. Піввісь іде від диференціала до колеса поруч із важелем.':
    'Each wheel is held by one arm that swings on an axis turned at an angle to the car’s transverse axis. The layout is compact and leaves room for the rear seat and the trunk, but over its travel the wheel changes its camber and toe a little, so in a sharp turn it steers itself. The halfshaft runs from the differential to the wheel beside the arm.',
  'Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці косих важелів.':
    'The maker does not publish the arms’ mounting points: the geometry here is typical, as on the semi-trailing arm page.',
  'Висота центра мас': 'Center of mass height',
  'Моменти інерції: крен, тангаж, рискання': 'Moments of inertia: roll, pitch, yaw',
  '{ixx}, {iyy}, {izz} кг·м²': '{ixx}, {iyy}, {izz} kg·m²',
  'Розподіл ваги, висоту центра мас і моменти інерції NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто вони наближені.':
    'NHTSA measured the weight split, the center of mass height and the moments of inertia on another car with the same body, the {car}, so for this car they are approximate.',
  'Розподіл ваги NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто він наближений.':
    'NHTSA measured the weight split on another car with the same body, the {car}, so for this car it is approximate.',
  'моменти інерції': 'moments of inertia',
  'Задній міст і кардан': 'Rear axle and driveshaft',
  'розмір шин': 'tire size',
  'коефіцієнт аеродинамічного опору': 'drag coefficient',
  'площа лобової проєкції': 'frontal area',
  'Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара передачі, кардан, головна передача, диференціал, піввісі, колеса.':
    'Gear {gear}: the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The power\'s path glows: the gear pair, the driveshaft, the final drive, the differential, the halfshafts, the wheels.',
  'Передача {gear}: колеса крутяться в середньому в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Міжосьовий диференціал відкритий, тож передня й задня осі можуть крутитися з різною швидкістю. Світиться шлях потужності до чотирьох коліс: пара передачі, міжосьовий диференціал, кардан, дві головні передачі, піввісі.': 'Gear {gear}: on average the wheels turn {total} times slower than the crankshaft, {i} in the gearbox × {fd} in the final drive. The center differential is open, so the front and the rear axle may turn at different speeds. The power\'s way to all four wheels glows: the gear pair, the center differential, the driveshaft, both final drives and the half-shafts.',
  // «The drive» (stage C6a).
  'Поїхати': 'Drive this car',
  'Їзда: пряма': 'The drive: the straight',
  'Дорогу видно у вигляді «Ціле авто» або «Механізм»: із рентгеном телефон її не тягне.':
    'The Whole car and Mechanism views show the road: with the X-ray it is too much for a phone.',
  'Моя збірка': 'My build',
  'Цю збірку поки не можна повести, тому їде {car}.': 'This build cannot be driven yet, so the {car} drives instead.',
  'Розгін 0–100–0': 'Launch 0–100–0',
  'водій проїде сам': 'it drives itself',
  'Перервати': 'Stop the run',
  'двигун стоїть': 'engine off',
  'Системи': 'Systems',
  '{s} с, {m} м': '{s} s, {m} m',
  'Кермо тримає водій-автомат.': 'An automatic driver holds the steering.',
  'після заїзду': 'after the run',
  'Кермо тримає водій-автомат. 0–100 за моделлю конструктора: {qs} с.': 'An automatic driver holds the steering. 0–100 by the car builder\'s model: {qs} s.',
  'Кермо тримає водій-автомат. 0–100 за моделлю коробки й приводу: {qs} с.': 'An automatic driver holds the steering. 0–100 by the model of the gearbox and the drivetrain: {qs} s.',
  'Конструктор приводу з приводом цієї збірки.': 'The drivetrain designer with the drive of this build.',
  'Роторний двигун в авто 3D поки не малює: на моделі двигун донора.': 'The 3D cannot draw a rotary engine in a car yet: the model shows the donor\'s engine.',
  'На моделі привід донора: іншого приводу 3D поки не малює.': "The model shows the donor's driveline: the 3D cannot draw another one yet.",
  'Розгін починається з місця: зупиніть авто{brake}.': 'The launch starts from a standstill: stop the car{brake}.',
  'Старт: газ до підлоги, але двигун дає не більше моменту, ніж беруть шини, а зчеплення пробуксовує й тримає оберти, поки первинний вал їх не наздожене.':
    'Launch: the throttle floored, but the engine gives no more torque than the tires take, and the clutch slips to hold the revs until the input shaft catches up.',
  'Повний газ: момент обмежує зчеплення шин із дорогою, а на нижчих передачах ще й те, що треба розкрутити двигун, вали й колеса.':
    'Full throttle: the tires\' grip on the road limits the torque, and in the low gears so does spinning up the engine, the shafts and the wheels.',
  'Перемикання на межі обертів: газ знято, зчеплення розімкнене, синхронізатор вирівнює оберти, і за {pause} с тяга повертається.':
    'A shift at the rev limit: the throttle off, the clutch open, the synchronizer matches the speeds, and after {pause} s the pull comes back.',
  'Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): гальма тримають кожне колесо на межі зчеплення шини, як ідеальна ABS. Справжньої ABS у моделі немає.':
    'Braking from 105 km/h (or from the build\'s top speed, if lower): the brakes hold each wheel at the limit of its tire\'s grip, as an ideal ABS would. The model has no real ABS.',
  'Авто стоїть на старті прямої. Натисніть «Розгін 0–100–0»{launch}, і водій проїде сам. Або ведіть самі: заведіть двигун{start}, увімкніть першу (1) і тисніть газ{gas}.':
    'The car stands at the start of the straight. Press “Launch 0–100–0”{launch}, and the driver does it all. Or drive it yourself: start the engine{start}, select first (1) and press the gas{gas}.',
  'Газ{gas}, гальмо{brake}, зчеплення{clutch}, передачі (1–{n}). 0–100 рахується з місця, 100–0 — з гальмом від 100 км/год до зупинки.':
    'Gas{gas}, brake{brake}, clutch{clutch}, gears (1–{n}). 0–100 counts from a standstill, 100–0 with the brake on from 100 km/h to a stop.',
  'Авто стоїть на прямій. Натисніть «Розгін 0–100–0»{launch}, і водій проїде сам. Або ведіть самі: увімкніть першу (1) і тисніть газ{gas}.':
    'The car stands on the straight. Press “Launch 0–100–0”{launch}, and the driver does it all. Or drive it yourself: select first (1) and press the gas{gas}.',
  // Stage C8b: the WRX STI's four-wheel drive, its double-wishbone rear and its top-mounted intercooler.
  'максимальна швидкість': 'top speed',
  'чи обмежено максимальну швидкість': 'whether the top speed is limited',
  'конічний': 'bevel',
  'планетарний': 'planetary',
  '{kind}, з блокуванням': '{kind}, lockable',
  'Зчеплення сидить на маховику, за ним двовальна коробка. У тому самому картері стоїть передня головна пара з диференціалом, тож від коробки йдуть піввісі до передніх коліс, а з її хвоста обертання йде через міжосьовий диференціал карданом до заднього моста.':
    'The clutch sits on the flywheel, and behind it a two-shaft gearbox. The front final drive and its differential sit in the same case, so halfshafts run from the gearbox to the front wheels, and from its tail the turning goes through the center differential and the driveshaft to the rear axle.',
  'три диференціали': 'three differentials',
  'Диференціалів три. Передній стоїть у картері коробки, задній в окремому картері заднього моста, а міжосьовий за коробкою ділить момент між осями: його шестерні дають передній осі {front} %, задній {rear} %. Як і мостові, він дає валам крутитися з різною швидкістю, тож у повороті нічого не закручується. Самоблоки подають більше моменту туди, де зчеплення краще.':
    'There are three differentials. The front one sits in the gearbox case, the rear one in a separate rear axle housing, and the center one behind the gearbox splits the torque between the axles: its gears give the front axle {front}% and the rear {rear}%. Like the axle differentials, it lets the shafts turn at different speeds, so nothing winds up in a turn. The limited-slip differentials send more torque to where the grip is better.',
  '{front} спереду, {transfer} × {own} ззаду': '{front} front, {transfer} × {own} rear',
  '{ratio} спереду й ззаду': '{ratio} front and rear',
  '{front} спереду, {rear} ззаду': '{front} front, {rear} rear',
  'Розподіл моменту між осями': 'Torque split between the axles',
  '{front} : {rear}': '{front}:{rear}',
  'Коефіцієнти блокування самоблоків і моменти проміжних рівнів міжосьового виробник не публікує, тож у моделі це наші оцінки.':
    'The maker publishes neither the limited-slip differentials’ locking ratios nor the torque of the center differential’s intermediate levels, so in the model both are our estimates.',
  'Коефіцієнти блокування самоблоків виробник не публікує.': 'The maker does not publish the limited-slip differentials’ locking ratios.',
  'кардан і чотири піввісі': 'driveshaft and four halfshafts',
  'Кардан несе обертання від міжосьового диференціала за коробкою до заднього моста: посередині його тримає проміжна опора, а карданні шарніри дають валу згинатися. До всіх чотирьох коліс ідуть піввісі з шарнірами рівних кутових швидкостей: передні від диференціала в коробці, задні від заднього моста.':
    'The driveshaft carries the turning from the center differential behind the gearbox to the rear axle: a center support bearing holds it in the middle, and U-joints let the shaft bend. Halfshafts with constant-velocity joints run to all four wheels: the front ones from the differential in the gearbox, the rear ones from the rear axle.',
  'Кардан, від міжосьового до головної передачі заднього моста': 'Driveshaft, center differential to rear final drive',
  'Передні піввісі, від шарніра до колеса': 'Front halfshafts, joint to wheel',
  'Задні піввісі, від шарніра до колеса': 'Rear halfshafts, joint to wheel',
  'Розміри кардана, де стоять його опора й шарніри і де внутрішні шарніри піввісей, виробник не публікує: їх оцінено за тим, де стоять коробка й мости.':
    'The maker publishes neither the driveshaft’s sizes, where its support bearing and joints sit, nor where the halfshafts’ inner joints are: they are estimated from where the gearbox and the axles stand.',
  'Кожне колесо тримають два поперечні важелі, верхній коротший за нижній, тож на ході колесо нахиляється верхом усередину й у повороті тримає шину рівніше на дорозі. Сходження задає окрема тяга, а піввісь проходить між важелями.':
    'Each wheel is held by two transverse arms, the upper shorter than the lower, so over its travel the wheel leans its top inward and keeps the tire flatter on the road in a turn. A separate link sets the toe, and the halfshaft passes between the arms.',
  'Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці подвійних важелів.':
    'The maker does not publish the arms’ mounting points: the geometry here is typical, as on the double wishbone page.',
  'Стиснене турбіною повітря гаряче. Інтеркулер лежить на двигуні під повітрозабірником капота, і зустрічний потік крізь нього охолоджує повітря, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.':
    'Air compressed by the turbo is hot. The intercooler lies on the engine under the hood scoop, and the oncoming air through it cools the charge, so denser air, and with it more oxygen, goes into the cylinders. The intercooler’s size here is typical.',
  'Передній диференціал': 'Front differential',
  'Міжосьовий диференціал': 'Center differential',
  'Задній диференціал': 'Rear differential',
  'Двигун стоїть уздовж спереду, перед передньою віссю, а коробка позаду нього. У картері коробки стоїть передня головна передача з диференціалом, а з хвоста коробки міжосьовий диференціал через кардан крутить задній міст. Тягнуть усі чотири колеса, тож на слизькій дорозі й на виході з повороту авто втрачає зчеплення пізніше, але три диференціали й кардан додають маси й тертя.':
    'The engine sits lengthwise at the front, ahead of the front axle, and the gearbox behind it. The front final drive and its differential sit in the gearbox case, and from the gearbox’s tail the center differential turns the rear axle through the driveshaft. All four wheels pull, so on a slippery road and out of a turn the car loses grip later, but the three differentials and the driveshaft add mass and friction.',
  // Stage V11a: every car leads to the page of its layout in the drivetrains section.
  'Сторінка приводу цього авто: від коробки до коліс.': 'This car’s drivetrain page: from the gearbox to the wheels.',
  'Привід: передній': 'Drivetrain: front-wheel drive',
  'Привід: задній': 'Drivetrain: rear-wheel drive',
  'Привід: повний': 'Drivetrain: all-wheel drive',
  // The drive on the lap and the live oil (stage C6b).
  'Їзда: коло': 'The drive: the lap',
  'Траса': 'Road',
  'Розгін на прямій': 'Launch on the straight',
  'Темп': 'Pace',
  'Темп водія, відсотків швидкості канонічного кола': 'The driver\'s pace, percent of the canonical lap\'s speed',
  'Передачі: водій': 'Gears: the driver',
  'Передачі: ви': 'Gears: you',
  'Останнє коло': 'Last lap',
  'Коло {n}': 'Lap {n}',
  'Розрахункове коло {l2}, на темпі {pace} % — {pred}; план водія з межею авто в поворотах — {plan}.':
    'The calculated lap {l2}; at a pace of {pace}%, {pred}; the driver\'s plan with the car\'s limit in the corners: {plan}.',
  'Авто стоїть на старті кола. Заведіть двигун{start}, і водій-автомат поїде сам.':
    'The car stands on the start line. Start the engine{start} and the automatic driver will drive off.',
  'Педалі ваші, поки ви їх тримаєте: водій кермує далі й візьме газ і гальмо, щойно ви їх відпустите.':
    'The pedals are yours while you hold them: the driver keeps steering and takes the gas and the brake back once you let go.',
  'Водій-автомат кермує й тримає темп від канонічного кола, а в поворотах — не швидше, ніж авто тримає на скідпеді. Газ{gas} і гальмо{brake} ваші, поки тиснете; передача (1–{n}) забирає важіль.':
    'The automatic driver steers and keeps a pace of the canonical lap, and in the corners no faster than the car holds on the skidpad. The gas{gas} and the brake{brake} are yours while you press them; a gear (1–{n}) takes the lever.',
  'Олива наживо': 'Oil, live',
  'Олива в піддоні: переріз поперек авто й уздовж': 'Oil in the oil pan: a section across the car and along it',
  'поперек': 'across',
  'уздовж': 'along',
  'Роторний двигун: модель оливи його не охоплює.': 'A rotary engine: the oil model does not cover it.',
  'Сухий картер: у баку {l} л оливи': 'Dry sump: {l} L of oil in the tank',
  'Олива відходить від сітки забірника: насос хапає повітря': 'The oil leaves the pickup\'s screen: the pump gulps air',
  'Над сіткою забірника {mm} мм оливи': '{mm} mm of oil over the pickup\'s screen',
  // The live lap against the canonical one, and the ladder's offer to drive without sound (stage C6c).
  'Після другого кола тут з’явиться різниця з розрахунковим колом: перемикання, водій не на межі, динаміка шасі й шин. Перше коло починається з місця й не рахується.':
    'After the second lap, the difference from the calculated lap shows here: shifts, the driver off the limit, chassis and tire dynamics. The first lap starts from a standstill and does not count.',
  'Коло {n}: {last} проти {l2} за розрахунком, {diff}. Перемикання {shift}, водій не на межі {off}, динаміка шасі й шин {chassis}.':
    'Lap {n}: {last} against {l2} calculated, {diff}. Shifts {shift}, the driver off the limit {off}, chassis and tire dynamics {chassis}.',
  'Пристрій не встигає рахувати звук для цілого авто, тому він може тріщати. Без звуку авто поїде далі, як їхало.':
    'This device cannot compute the sound of the whole car in time, so it may crackle. Without sound the car drives on just as it was.',
  'Без звуку': 'No sound',
  'Лишити звук': 'Keep the sound',
  'Колеса заблоковані й ковзають: ABS у моделі немає, хоч справжнє авто її має. Відпустіть гальмо трохи, і колеса знову покотяться.':
    'The wheels are locked and sliding: the model has no ABS, though the real car does. Ease off the brake and they will roll again.',
  // The cards of a drive from the drivetrain designer (stage V9c).
  'Де стоять ці деталі, оцінено за розмірами авто: це привід із конструктора, а не заводський.': 'Where these parts sit is estimated from the car\'s size: this drive comes from the designer, not from the factory.',
  'Цей привід зібрано в конструкторі: тягне лише вісь біля коробки, а її головна передача з диференціалом стоїть у картері коробки.':
    'This drive was put together in the designer: only the axle next to the gearbox pulls, and its final drive and differential sit in the gearbox\'s case.',
  'Цей привід зібрано в конструкторі. Одна головна передача з диференціалом стоїть у картері коробки, друга на іншій осі, а обертання до неї несе кардан.':
    'This drive was put together in the designer. One final drive and differential sit in the gearbox\'s case, the other on the far axle, and a propshaft takes the drive to it.',
  'Цей привід зібрано в конструкторі. Тягне вісь, далека від коробки: її головна передача з диференціалом стоїть окремо, а обертання до неї несе кардан.':
    'This drive was put together in the designer. The axle away from the gearbox pulls: its final drive and differential stand on their own, and a propshaft takes the drive to them.',
  'Кардан іде від коробки до дальньої осі, а до кожного ведучого колеса йде піввісь із шарнірами рівних кутових швидкостей.':
    'The propshaft runs from the gearbox to the far axle, and a halfshaft with constant-velocity joints goes to each driven wheel.',
  // The brakes of the drive, which heat (stage B7a).
  '{t} °C': '{t} °C',
  'переднє ліве': 'front left',
  'переднє праве': 'front right',
  'заднє ліве': 'rear left',
  'заднє праве': 'rear right',
  'Температура гальмівних дисків: {wheels}': 'Temperature of the brake rotors: {wheels}',
  'Педаль {n} Н': 'Pedal {n} N',
  'Педаль {n} Н, ABS': 'Pedal {n} N, ABS',
  'Гальмівна рідина {t} °C': 'Brake fluid {t} °C',
  'Холодні назавжди': 'Cold forever',
  'Диски й колодки лишаються такими, як на старті, скільки б ви не гальмували: порівняйте з гарячими':
    'The rotors and the pads stay as they were at the start, however much you brake: compare with the hot ones',
  'Гальма слабшають': 'The brakes are fading',
  'Розібрати нагрів на сцені': 'Take the heat apart in its scene',
  'Рідина в супорті закипіла: пара стискається замість того, щоб передавати тиск, і педаль провалюється.':
    'The fluid in the caliper has boiled: vapor compresses instead of passing the pressure on, and the pedal goes to the floor.',
  'Колодки перегрілися й тримають {pct} % того, що холодні за того самого тиску. Педаль тверда, але тиснути на неї треба сильніше.':
    'The pads are overheated and hold {pct}% of what cold ones do at the same pressure. The pedal is firm, but it has to be pressed harder.',
  'Водієві вже бракує сповільнення: він розраховує на {pct} % від плану й гальмує раніше.':
    'The driver is already short of deceleration: he counts on {pct}% of the plan and brakes earlier.',
  'Зараз: ліворуч {l} °C, праворуч {r} °C, а на самій поверхні {fl} і {fr} °C.': 'Now: {l} °C on the left, {r} °C on the right, and {fl} and {fr} °C on the rubbed face itself.',
  'Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): нога тисне на всю, а водій тримає кожне колесо трохи нижче межі шини. Рух авто стає теплом: дивіться на диски в показнику «Гальма».':
    'Braking from 105 km/h (or from the build\'s top speed if that is lower): the foot presses all the way, and the driver holds each wheel a little under the tire\'s limit. The motion of the car turns into heat: watch the rotors in the «Brakes» gauge.',
  // The tyres of the drive, which can warm (tyres plan, stage T5a).
  'холодна': 'cold',
  'у вікні': 'in window',
  'перегріта': 'overheated',
  '{n} бар': '{n} bar',
  '{bar}, звичайний': '{bar}, the usual one',
  'зчеплення {pct} %': 'grip {pct}%',
  'Робоче вікно {from}–{to} °C': 'Working window {from}–{to} °C',
  'Шини: {name}': 'Tires: {name}',
  'Шини: {name}, гріються': 'Tires: {name}, warming up',
  'Шини гріються': 'The tires heat up',
  'Ковзання гріє гуму, а від її температури залежать зчеплення, тиск і знос. Колеса пофарбовано за температурою протектора.':
    'Sliding heats the rubber, and grip, pressure and wear depend on its temperature. The wheels are colored by the temperature of the tread.',
  'Зараз шина тримає однаково, холодна вона чи гаряча: так сайт рахує всі цифри авто. Увімкніть, і авто дістане холодні нові шини.':
    'Now a tire holds the same whether it is cold or hot: that is how the site works out every figure of the car. Switch this on and the car gets cold, new tires.',
  'Температура повітря': 'Air temperature',
  'Температура дороги': 'Road temperature',
  'В іншому повітрі авто знову на холодних нових шинах, а холодний тиск виставлено в ньому.':
    'In other air the car is on cold, new tires again, and their cold pressure is set in that air.',
  'Дорогу можна міняти на ходу: шини лишаються такими теплими, як були.': 'The road can be changed under way: the tires stay as warm as they were.',
  'Діє, коли шини гріються.': 'Takes effect while the tires heat up.',
  'Тип шин': 'Type of tire',
  'З такими це авто й приїхало. Інший тип або тиск — інший розрахунок, тож авто стане на старт.':
    'The car came on these. Another type or pressure is another calculation, so the car goes back to the start.',
  'Авто приїхало на інших: {name}. Цифри на панелі пораховано вже для цих шин.': 'The car came on others: {name}. The figures on the dash are already for these tires.',
  'Холодний тиск спереду': 'Cold pressure, front',
  'Холодний тиск ззаду': 'Cold pressure, rear',
  'Вікно температур, нагрів, знос і звичайний тиск — оцінки для типу шин, а не виміри якоїсь моделі.':
    'The temperature window, the heating, the wear and the usual pressure are estimates for the type of tire, not measurements of any one model.',
  'Порівняти з іншими шинами': 'Compare with other tires',
  'Шини зараз тримають близько {pct} % звичайного зчеплення, тож водій повільніший у поворотах і гальмує раніше.':
    'Right now the tires hold about {pct}% of their usual grip, so the driver is slower in corners and brakes earlier.',
  'Водій-автомат не веде авто самою межею шин, тож тут вони гріються менше, ніж на колах, де авто йде межею весь час.':
    'The automatic driver does not hold the car at the very limit of the tires, so they heat up less here than on the laps where the car is at the limit all the time.',
  'Нагрів шин увімкнено: ваші 0–100 і зупинка — на тих шинах, які зараз під авто, а заводські цифри порівнюйте з вимкненим нагрівом.':
    'Tire heating is on: your 0–100 and your stop are on the tires the car has right now, so compare the factory figures with the heating off.',
};
