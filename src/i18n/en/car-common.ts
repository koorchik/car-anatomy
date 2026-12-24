// English for what the car's pages share with the rest of the site: the parts of a whole car and the words of a drive
// that other sections show too. The car pages' own text is in car.ts.
export const CAR_COMMON_EN: Record<string, string> = {
  // The page (src/ui/car/).
  'Ціле авто': 'Whole car',
  'Довжина цього відрізка в натурі': 'The real length of this bar',
  'Передній привід': 'Front-wheel drive',
  'Повний привід': 'All-wheel drive',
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
  'Привід': 'Driven wheels',
  'Коробка': 'Transmission',
  'Підвіска': 'Suspension',
  'роки випуску': 'production years',
  'Двигун: {name}': 'Engine: {name}',
  'Коробка: {name}': 'Transmission: {name}',
  'Підвіска спереду': 'Front suspension',
  'Підвіска ззаду': 'Rear suspension',
  'Підвіска спереду й ззаду': 'Front and rear suspension',
  'Як ще буває': 'Other layouts',
  '{value} (оцінка)': '{value} (estimate)',
  '{value} (не звірено)': '{value} (not verified)',
  'вільний': 'open',
  'заблокований': 'locked',
  '{m} м': '{m} m',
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
  'Олива': 'Oil',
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
  'перед': 'front',
  'зад': 'rear',
  'Передня вісь': 'Front axle',
  'Задня вісь': 'Rear axle',
  'Заднє ліве': 'Rear left',
  'Заднє праве': 'Rear right',
  // «On the lift» (src/ui/car/lift-mode.ts, lift-keys.ts).
  'На підйомнику': 'On the lift',
  'км/год': 'km/h',
  'Передача': 'Gear',
  'Нейтраль': 'Neutral',
  'Педаль гальма': 'Brake pedal',
  'Гальма': 'Brakes',
  'Автозчеплення': 'Auto clutch',
  'Зчеплення': 'Clutch',
  'Педаль зчеплення': 'Clutch pedal',
  'авто': 'auto',
  'Колінвал': 'Crankshaft',
  'Ліве колесо': 'Left wheel',
  'Праве колесо': 'Right wheel',
  'Корпус диференціала': 'Differential case',
  'Щоб завести, вичавіть зчеплення{clutch} або поставте нейтраль{neutral}.': 'To start the engine, press the clutch{clutch} or select neutral{neutral}.',
  // The car's lap (stage C3b: src/ui/car/lap-mode.ts, friction-circles.ts).
  'Що модель не знає': 'What the model does not know',
  // Stage C8a: the M3 E30, its propshaft, rear axle and semi-trailing arms.
  'Блокування під тягою': 'Locking under power',
  'Блокування під час гальмування двигуном': 'Locking under engine braking',
  'Висота центра мас': 'Center of mass height',
  'розмір шин': 'tire size',
  // «The drive» (stage C6a).
  'Системи': 'Systems',
  // Stage C8b: the WRX STI's four-wheel drive, its double-wishbone rear and its top-mounted intercooler.
  '{front} спереду, {transfer} × {own} ззаду': '{front} front, {transfer} × {own} rear',
  '{front} спереду, {rear} ззаду': '{front} front, {rear} rear',
  'Передній диференціал': 'Front differential',
  'Міжосьовий диференціал': 'Center differential',
  'Задній диференціал': 'Rear differential',
  // The drive on the lap and the live oil (stage C6b).
  'Темп': 'Pace',
  'Коло {n}': 'Lap {n}',
  // The brakes of the drive, which heat (stage B7a).
  'переднє ліве': 'front left',
  'переднє праве': 'front right',
  'заднє ліве': 'rear left',
  'заднє праве': 'rear right',
  // Parts of the gearbox a whole car names too, as the gearbox's own cards do (src/i18n/en/gearbox-parts.ts)
  'Головна передача': 'Final drive',
  'Піввісь': 'Halfshaft',
  'Вилка перемикання': 'Shift fork',
  // Cards of the glass body shell, which most sections show (src/scene/car/body-parts.ts)
  'Оболонка за розмірами справжнього авто: довжина, ширина й висота, база й колія, звиси, лінії капота, лобового скла й даху. Форма між цими точками приблизна, а дверей, ручок і фар немає: кузов тут лише показує, де все стоїть. Колісні ніші зроблено за тим, куди ходить колесо, тож шина не торкається кузова навіть на повному повороті керма.':
    'A shell with the real car’s dimensions: length, width and height, wheelbase and track, overhangs, and the lines of the hood, windshield and roof. The shape between those points is approximate, and there are no doors, handles or lights: here the body only shows where everything sits. The wheel wells follow where the wheel travels, so the tire never touches the body, even at full steering lock.',
  'Капот': 'Hood',
  'Кришка моторного відсіку спереду. Її межі — це межі відсіку, у який має вміститися двигун, а кузов над відсіком ніде не нижчий за його верх. Тож двигун, який уміщується у відсік, крізь капот не стирчить.':
    'The lid of the engine bay at the front. Its edges are the edges of the bay the engine has to fit in, and the body over the bay is nowhere lower than the bay’s top. So an engine that fits the bay never pokes through the hood.',
  'Кришка моторного відсіку': 'Engine lid',
  'Двигун тут стоїть позаду водія, тож відсік закриває кришка в задній частині кузова. Її межі — це межі відсіку, у який має вміститися двигун, а кузов над відсіком ніде не нижчий за його верх.':
    'Here the engine sits behind the driver, so a lid in the rear of the body closes the bay. Its edges are the edges of the bay the engine has to fit in, and the body over the bay is nowhere lower than the bay’s top.',
  'Моторний щит': 'Firewall',
  'Перегородка між моторним відсіком і салоном. Тримає жар, шум і запахи двигуна подалі від людей.':
    'The wall between the engine bay and the cabin. It keeps the engine’s heat, noise and fumes away from the people inside.',
};
