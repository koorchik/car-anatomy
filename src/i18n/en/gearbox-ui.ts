// The gearbox pages: the table, its dash, the settings panel, the article's frame and the demonstrations. The pages'
// own data (records, articles) has its English in gearbox-<page>.ts; the parts' cards in gearbox-parts.ts.

export const GEARBOX_UI_EN: Record<string, string> = {
  'Коробка': 'Transmission',
  'Передатні числа': 'Gear ratios',
  'Задній хід': 'Reverse',
  'Знижувальна передача': 'Creeper gear',
  'Знижувальна': 'Creeper',
  'Колісні редуктори': 'Hub reducers',
  'Колісні редуктори {hub} враховано.': 'The {hub} hub reducers are included in these figures.',
  ', двигун — модель конструктора': ', modeled in the engine designer',
  'Міжосьова відстань': 'Center distance',
  '{mm} мм': '{mm} mm',
  'Розрахунковий момент': 'Torque rating',
  '{nm} Н·м': '{nm} N·m',
  'Автомобіль': 'Car',
  ', {hp} к. с.': ', {hp} hp',
  'Шини': 'Tires',
  'Порівняти шини': 'Compare tires',
  '{size}, радіус кочення {mm} мм': '{size}, rolling radius {mm} mm',
  'Передачі {speeds} у справжній коробці йдуть через другу головну передачу, {second}. Наведені вище числа цих передач зведено до першої головної, {first}: загальне число до коліс те саме.':
    'In the real transmission, gears {speeds} run through a second final drive, {second}. For these gears, the ratios above are converted to the first one, {first}: the overall ratio to the wheels is the same.',
  'Опубліковані числа: {ratios}. Наведені вище числа пораховано за зубцями, кількість яких ми відновили за опублікованими числами.':
    'Published ratios: {ratios}. The ratios above are computed from the tooth counts we reconstructed to match them.',
  'Опубліковані числа: {ratios}. Числа вище пораховано із зубців, теж опублікованих.':
    'Published ratios: {ratios}. The ratios above are computed from the tooth counts, which are published too.',
  'Показати: чому шестерні крутяться завжди': 'Show: why the gears always turn',
  'Як звучить': 'How it sounds',
  'На столі коробка крутиться без авто: двигун крутить первинний вал, вторинний крутиться вільно, а передачі вмикаються одразу, без зчеплення. Так видно саму кінематику: що крутиться і з якою швидкістю.':
    'On the bench the transmission turns without a car: the engine turns the input shaft, the output shaft spins freely, and gears engage at once, without a clutch. This shows the kinematics alone: what turns and how fast.',
  'Нейтраль': 'Neutral',
  'Двигун крутить первинний вал, а той через постійну пару {zIn} → {zCm} — проміжний вал і всі шестерні передач на вторинному валу. Сам вторинний вал стоїть: шестерні завжди в зачепленні, просто вільно крутяться на ньому.':
    'The engine turns the input shaft, and through the {zIn} → {zCm} constant-mesh pair it turns the countershaft and every speed gear on the output shaft. The output shaft itself stands still: the gears are always in mesh, they just spin freely on it.',
  'Шестерня першої передачі': 'The first-gear speed gear',
  'Зубців — {z}. На холостих ({idle} об/хв) шестерня крутиться на {rpm} об/хв, а вал під нею стоїть: {idle} · {zIn}/{zCm} · {z1c}/{z} = {rpm}.':
    '{z} teeth, {rpm} rpm at an idle of {idle} rpm, while the shaft under it stands still: {idle} · {zIn}/{zCm} · {z1c}/{z} = {rpm}.',
  'Перша': 'First',
  'Муфта їде до шестерні першої, її шліци насуваються на вінець шестерні й з’єднують її з валом, і вал рушає. Світяться постійна пара й пара першої: {zCm}/{zIn} · {z}/{z1c} = {ratio}. Двигун робить {ratio} оберту на один оберт вала, а на холостому ходу вал крутиться на {rpm} об/хв.':
    'The sleeve slides to the first-gear speed gear, its splines slip over the gear’s dog ring and lock it to the shaft, and the shaft starts to turn. The constant-mesh pair and the first-gear pair light up: {zCm}/{zIn} · {z}/{z1c} = {ratio}. The engine makes {ratio} turns for one turn of the shaft; at idle the shaft turns at {rpm} rpm.',
  '{n}-а, пряма': 'Gear {n}, direct drive',
  'Муфта з’єднує первинний вал із вторинним, і жодне зачеплення не світиться. Момент іде крізь муфту, без зубців, тому пряма передача найтихіша й втрачає найменше. Проміжний вал і шестерні крутяться далі вхолосту.':
    'The sleeve locks the input shaft to the output shaft, and no mesh lights up. Torque goes through the sleeve, with no teeth, so direct drive is the quietest gear and loses the least. The countershaft and the gears keep spinning without load.',
  'Між шестернями проміжного й вторинного валів стоїть проміжна шестерня (зубців: {zIdler}) і змінює напрям обертання, тож світяться три зачеплення: {zCm}/{zIn} · {zR}/{zRc} = {ratio}. Вал крутиться назад, на холостих — {rpm} об/хв.':
    'A {zIdler}-tooth reverse idler sits between the countershaft gear and the output-shaft gear and reverses the direction, so three meshes light up: {zCm}/{zIn} · {zR}/{zRc} = {ratio}. The shaft turns backward, at {rpm} rpm at idle.',
  'Драбина передач: оберти двигуна залежно від швидкості, з перемиканням на межі обертів': 'Gear ladder: engine speed vs. road speed, shifting at the rev limit',
  'швидкість': 'speed',
  'На столі': 'On the bench',
  'Двигун крутить первинний вал, а вихід вільний.': 'The engine turns the input shaft; the output spins freely.',
  'Налаштувати': 'Setup',
  'Синхронізатор': 'Synchronizer',
  // The page's demonstrations in the TitleBlock's menu (page-frame.ts).
  'Чому шестерні крутяться завжди': 'Why the gears always turn',
  'Синхронізатор у повільному русі': 'The synchronizer in slow motion',
  'Хрускіт: оберти не вирівнялися, і муфта проскочила кільце синхронізатора. Вичави зчеплення{clutch} або вирівняй оберти: перед нижчою передачею дай газу в нейтралі, перед вищою відпусти газ.':
    'Grind: the speeds did not match, and the sleeve forced its way past the synchronizer ring. Press the clutch{clutch} or match the revs: blip the throttle in neutral before a lower gear, lift off before a higher one.',
  'Шлях потужності': 'Power flow',
  'Назад': 'Back',
  'Далі': 'Next',
  'Передача': 'Gear',
  // The right panel's name and its button on a phone's top bar, beside «Performance»: «About …» as on every page.
  'Про коробку': 'About the gearbox',
  'Механічна коробка з проміжним валом': 'Manual transmission with a countershaft',
  '{gearbox} · в авто {car} · {engine}': '{gearbox} · in the {car} · {engine}',
  'двигун {name}, {hp} к. с.': '{name} engine, {hp} hp',
  'назад': 'backward',
  'стоїть': 'stands still',
  'нейтраль': 'neutral',
  'число {ratio}': 'ratio {ratio}',
  'Шестерні крутяться, вторинний вал стоїть': 'The gears turn, the output shaft stands still',
  'показ без двигуна, вали крутяться повільно': 'shown without the engine, the shafts turn slowly',
  'Двигун стоїть, тож вали теж стоять': 'The engine is stopped, and so are the shafts',
  'Увімкнути звук двигуна': 'Turn on the engine sound',
  'Вимкнути звук двигуна': 'Turn off the engine sound',
  'Пряма: момент іде крізь муфту, без зачеплень': 'Direct drive: torque goes through the sleeve, with no mesh',
  'Три зачеплення, вал крутиться назад': 'Three meshes, the shaft turns backward',
  'Два зачеплення: постійна пара й пара передачі': 'Two meshes: the constant-mesh pair and the speed pair',
  'пряма: муфта з’єднує первинний вал із вторинним': 'direct drive: the sleeve locks the input shaft to the output shaft',
  '{gear}: на зубець менше': '{gear}: one tooth fewer',
  '{gear}: на зубець більше': '{gear}: one tooth more',
  'Число {n}-ї передачі': 'Ratio of gear {n}',
  'шестерня проміжного вала': 'countershaft gear',
  'шестерня передачі': 'speed gear',
  'Кожна пара зберігає ту саму міжосьову відстань {a} мм і свій модуль: змінюються лише зубці, а кут нахилу зубців підлаштовується. Зміни одразу видно в 3D, у числах і в таблиці.':
    'Every pair keeps the same {a} mm center distance and its own module: only the tooth counts change, and the helix angle adjusts. Changes show at once in 3D, in the ratios and in the table.',
  'Передач': 'Speeds',
  'Постійна пара {z1} → {z2}: {ratio}, весь час крутить проміжний вал': 'Constant-mesh pair {z1} → {z2}: {ratio}, always turns the countershaft',
  'Задній хід: {ratio}, через проміжну шестерню': 'Reverse: {ratio}, through the reverse idler',
  'Швидкість на кожній передачі': 'Road speed in each gear',
  'Оберти після перемикання': 'Revs after each shift',
  'Заводські': 'Factory',
  'кут {deg}°': 'helix {deg}°',
  'Число': 'Ratio',
  'км/год на 1000 об/хв': 'km/h per 1000 rpm',
  'км/год на {rpm} об/хв': 'km/h at {rpm} rpm',
  'Шини {tyre}, радіус кочення {mm} мм, без проковзування. Межа обертів двигуна — {rpm} об/хв.': 'Tires {tyre}, rolling radius {mm} mm, no slip. Engine rev limit {rpm} rpm.',
  '{from}→{to}: {before} → {after} об/хв': '{from}→{to}: {before} → {after} rpm',
  'Передачі вже не йдуть від нижчої до вищої: на якомусь перемиканні оберти не падають, а ростуть.': 'The gears no longer run from low to high: on one of the shifts the revs rise instead of falling.',
  // The two-shaft transaxle page (stage K6a-geom) and the nav between the pages.
  'Двовальна механічна коробка': 'Two-shaft manual transmission',
  'Кожна передача — одна пара між первинним і вторинним валами, між осями яких {a} мм. Пара зберігає цю відстань і свій модуль: змінюються лише зубці, а кут нахилу зубців підлаштовується. Головна передача — теж пара шестерень у тому самому картері, тож інше число дає їй інші зубці. Зміни одразу видно в 3D, у числах і в таблиці.':
    'Each speed is one pair between the input shaft and the output shaft, {a} mm apart. A pair keeps this center distance and its own module: only the tooth counts change, and the helix angle adjusts. The final drive is also a pair of gears in the same case, so a different ratio gives it different tooth counts. Changes show at once in 3D, in the ratios and in the table.',
  'шестерня первинного вала': 'input shaft gear',
  'шестерня вторинного вала': 'output shaft gear',
  'Задній хід: {ratio}, через подвійну проміжну шестерню': 'Reverse: {ratio}, through a compound idler',
  'Диференціал': 'Differential',
  'Шестерні крутяться, вторинний вал і диференціал стоять': 'The gears turn; the output shaft and the differential stand still',
  'Два зачеплення: пара передачі й головна передача': 'Two meshes: the speed pair and the final drive',
  '{n} зачеплення: пари заднього ходу через проміжну шестерню й головна передача, колеса крутяться назад':
    '{n} meshes: the reverse pairs through the idler and the final drive; the wheels turn backward',
  'Попередня': 'Previous',
  'Наступна': 'Next',
  // The car mode (stage K3a).
  'Режим': 'Mode',
  'В авто': 'In the car',
  'Двигун везе авто через зчеплення й коробку, а зчеплення працює саме.': 'The engine drives the car through the clutch and the transmission; the clutch works by itself.',
  'В авто час іде в реальному темпі': 'In the car, time runs only at its real pace',
  'км/год': 'km/h',
  '{kmh} км/год': '{kmh} km/h',
  'Зчеплення': 'Clutch',
  'замкнене': 'engaged',
  'ковзає': 'slipping',
  'розімкнене': 'disengaged',
  'Педаль гальма': 'Brake pedal',
  'Гальма': 'Brakes',
  'Колесо й дорога': 'Wheel and road',
  'колесо {wheel} · дорога {road} км/год ·': 'wheel {wheel} · road {road} km/h ·',
  'ковзання {slip} %': 'slip {slip}%',

  // The gearbox designer's place in the section (stage K10).
  'Відкрити в конструкторі': 'Open in the designer',

  // The full dash of the car mode (stage K3b): the gate, the clutch, the drive panel and its charts.
  'Педаль зчеплення': 'Clutch pedal',
  'авто': 'auto',
  'Диск': 'Disc',
  '{c} °C': '{c} °C',
  'Куліса: {pattern}': 'Shift gate: {pattern}',
  'З двигуном': 'With the engine',
  'Щоб завести, вичави зчеплення{clutch} або постав нейтраль{neutral}.': 'To start the engine, press the clutch{clutch} or select neutral{neutral}.',
  'Двигун заглух: зчеплення замкнулося, а обертів не вистачило. Вичави зчеплення{clutch} або постав нейтраль і заведи знову.':
    'The engine stalled: the clutch locked up while the revs were too low. Press the clutch{clutch} or select neutral, and start it again.',
  'Перемкни вище: {gear}': 'Shift up: {gear}',
  'Перемкни нижче: {gear}': 'Shift down: {gear}',
  'Помічники': 'Driver aids',
  'Автозчеплення': 'Auto clutch',
  'Вимкни його, щоб рушати самому педаллю зчеплення{clutch} і газом.': 'Turn it off to pull away yourself with the clutch pedal{clutch} and the gas.',
  'Підгазовка': 'Rev matching',
  'Під час перемикання вниз система піднімає оберти до тих, які потрібні на нижчій передачі, і зчеплення замикається без ривка.':
    'On a downshift the system raises the revs to what the lower gear will need, and the clutch engages without a jolt.',
  'У цьому авто підгазовка заводська: її передбачив виробник, а вимкнути її можна в налаштуваннях авто.':
    'This car has rev matching from the factory: the maker fits it to the gearbox, and it can be switched off in the car’s settings.',
  'Підказки перемикання': 'Shift hints',
  'Дорога': 'Road',
  'Ухил': 'Grade',
  'Покриття': 'Surface',
  'Сухий асфальт': 'Dry asphalt',
  'Мокрий': 'Wet',
  'Сніг': 'Snow',
  'Лід': 'Ice',
  'Ковзання': 'Slip',
  'Температура диска': 'Disc temperature',
  'Енергія за рушання': 'Energy of the launch',
  'Усього в диск': 'Total into the disc',
  'Розгін з місця': 'From a standstill',
  '0–100 км/год': '0–100 km/h',
  '0–400 м': '0–400 m',
  '{kj} кДж': '{kj} kJ',
  '{s} с, {kmh} км/год': '{s} s, {kmh} km/h',
  'Тяга': 'Traction',
  'Сила на колесах залежно від швидкості: повний газ на кожній передачі, кН. Пунктир — опір руху на цьому ухилі, крапка — авто зараз.':
    'Force at the wheels against speed at full throttle in each gear, kN. Dashed: the road load on this grade; the dot: the car now.',
  'Звідки ця крива: двигун на стенді. Момент узято з останнього заміру на сторінці двигуна.':
    'Where this curve comes from: the engine on the dyno. The torque is taken from the latest run on the engine page.',
  'Момент узято з моделі двигуна. Зроби замір на стенді на <a href="{href}">сторінці двигуна</a> на повному газі, і криву буде побудовано за ним.':
    'The torque comes from the engine model. Make a full-throttle run on the dyno on the <a href="{href}">engine page</a>, and the curve will use it.',
  'Останні 10 с': 'Last 10 s',
  'м/с²': 'm/s²',
  'м/с³': 'm/s³',
  'Н·м на колесах': 'N·m at the wheels',
  // Demonstrations 2 and 3, in the car.
  'Демонстрації': 'Demonstrations',
  'Ще раз': 'Again',
  'Не вдалося завантажити': 'Could not load',
  'Натисни «Ще раз», щоб спробувати знову.': 'Press “Again” to try once more.',
  'Рушаємо': 'Pulling away',
  'Зчеплення відпускаємо повільно': 'Letting the clutch up slowly',
  'Автозчеплення вимкнено: педаль тепер у водія. Трохи газу, близько 2000 об/хв, і педаль повільно, за дві з половиною секунди, проходить місце, де диск починає тримати. Диск ковзає, оберти просідають, авто повзе, а лічильник енергії зчеплення в панелі «Показники» росте.':
    'The auto clutch is off: the pedal is the driver’s now. A little gas, about 2000 rpm, and the pedal slowly, over two and a half seconds, passes the point where the disc starts to bite. The disc slips, the revs sag, the car creeps, and the clutch energy counter in the “Performance” panel climbs.',
  'Оберти просіли до {rpm} об/хв, у диск пішло {kj} кДж.': 'The revs sagged to {rpm} rpm; {kj} kJ went into the disc.',
  'Різко й без газу': 'Abruptly, with no gas',
  'Та сама перша передача, але педаль кинуто одразу і без газу. Зчеплення замикається миттєво, двигун мусить одразу зрушити авто вагою понад тонну — і глухне.':
    'The same first gear, but the pedal is dropped at once with no gas. The clutch locks instantly, the engine has to move a car weighing over a ton at once, and it stalls.',
  'Двигун заглух за {s} с після того, як зчеплення замкнулося.': 'The engine stalled {s} s after the clutch locked.',
  'Багато газу': 'Lots of gas',
  'Тепер 4500 об/хв і газ майже до підлоги, а педаль іде вгору за секунду. Двигун тримає високі оберти, диск довго ковзає, і вся різниця швидкостей іде в тепло: кілоджоулі в диск і градуси на ньому.':
    'Now 4500 rpm and the gas almost floored, while the clutch pedal comes up in a second. The engine holds high revs, the disc slips for a long time, and all the difference in speed turns into heat: kilojoules go into the disc and its temperature climbs.',
  '{kj} кДж у диск, диск нагрівся до {c} °C.': '{kj} kJ into the disc; the disc heated up to {c} °C.',
  'Підйом 15 %, без газу': '15% hill, no gas',
  'Ухил 15 %: на кожні 100 м уперед дорога піднімається на 15 м. Зчеплення вичавлене, гальмо відпускаємо — і без газу авто котиться назад.':
    'A 15% grade: the road rises 15 m for every 100 m ahead. The clutch is down, the brake is let go, and with no gas the car rolls back.',
  'За дві секунди авто покотилося назад до {kmh} км/год.': 'In two seconds the car rolled back to {kmh} km/h.',
  'Підйом 15 %, з газом': '15% hill, with gas',
  'Той самий підйом. Газ, зчеплення потроху вгору, і гальмо відпускаємо, коли диск уже тримає: авто їде вгору, а не назад. Диск ковзає довше, ніж на рівному, бо тримає ще й вагу авто на схилі.':
    'The same hill. Gas, the clutch up bit by bit, and the brake let go once the disc bites: the car goes up, not back. The disc slips longer than on the level, since it also holds the car’s weight on the slope.',
  'Авто їде вгору {kmh} км/год, у диск пішло {kj} кДж.': 'The car climbs at {kmh} km/h; {kj} kJ went into the disc.',
  'Перемикання і оберти': 'Shifting and revs',
  '1→2 на {rpm} об/хв': '1→2 at {rpm} rpm',
  'Газ у підлогу на першій, скільки тримають шини, до {rpm} об/хв, і вгору. Швидкість за мить перемикання майже та сама, тож оберти падають у відношенні чисел передач: {rpm} · {r2}/{r1} ≈ {drop} об/хв. На графіку «Тяга» точка перескакує з кривої першої на криву другої.':
    'Full throttle in first, or as much as the tires will take, up to {rpm} rpm, then the upshift. The road speed barely changes during the shift, so the revs fall in the ratio of the gears: {rpm} · {r2}/{r1} ≈ {drop} rpm. On the Traction chart the dot jumps from the first gear’s curve to the second’s.',
  'У моделі: перед перемиканням {before} об/хв, і {before} · {r2}/{r1} = {expected}; коли зчеплення замкнулося на другій — {after} об/хв.':
    'In the model: {before} rpm before the shift, and {before} · {r2}/{r1} = {expected}; {after} rpm when the clutch locked in second.',
  'Униз без підгазовки': 'Downshift without rev matching',
  'Третя, газ скинуто, і вниз на другу. Друга потребує обертів у {k} раза більших, ніж третя на тій самій швидкості. Без підгазовки зчеплення замикається, коли двигун ще повільніший за первинний вал, і різницю обертів гасить саме авто: воно смикається, на стрічці провал прискорення.':
    'Third, off the gas, and down to second. Second needs {k} times the revs of third at the same speed. Without rev matching the clutch engages while the engine is still slower than the input shaft, and the car takes up the difference: it jolts, and the strip shows a dip in acceleration.',
  'Провал прискорення {a} м/с², у диск {kj} кДж.': 'Acceleration dip {a} m/s²; {kj} kJ into the disc.',
  'Униз з підгазовкою': 'Downshift with rev matching',
  'Те саме перемикання з підгазовкою: поки зчеплення розімкнене, система відкриває дросель і піднімає оберти двигуна до обертів первинного вала на другій. Зчеплення замикається майже без ковзання, і ривка немає.':
    'The same shift with rev matching: while the clutch is disengaged, the system opens the throttle and brings the engine up to the input shaft’s revs in second. The clutch engages with almost no slip, and there is no jolt.',
  'Провал прискорення {a} м/с², у диск {kj} кДж, оберти піднялися до {rpm} об/хв ще до замикання.':
    'Acceleration dip {a} m/s²; {kj} kJ into the disc; the revs rose to {rpm} rpm before the clutch engaged.',
  // Demonstration 16, first half: why a dual-mass flywheel (stage K18a).
  'Рахуємо…': 'Working it out…',
  'Навіщо двомасовий маховик': 'Why a dual-mass flywheel',
  'З демпфером у диску': 'With the disc damper',
  'Холості {idle} об/хв, нейтраль, зчеплення відпущене. Спалах кожні {deg}° колінвала, {hz} Гц: він підганяє колінвал, а стиснення в наступному циліндрі гальмує. Пружини диска зчеплення жорсткі: власна частота {mode} Гц вища за частоту спалахів, тож первинний вал повторює ривки й навіть підсилює їх. Послухай: вільні шестерні б’ються в зазорах, і коробка деренчить. На графіку модель цього авто, два цикли двигуна.':
    'Idling at {idle} rpm, in neutral, the clutch pedal up. A cylinder fires every {deg}° of crankshaft rotation, {hz} Hz: each firing speeds the crankshaft up, and the compression in the next cylinder slows it down. The clutch disc’s springs are stiff: the natural frequency of {mode} Hz is above the firing frequency, so the input shaft follows the jerks and even magnifies them. Listen: the loose gears knock about in their backlash, and the transmission rattles. The chart is this car’s model, two engine cycles.',
  'Колінвал: ±{crank} об/хв (±{deg}°), первинний вал: ±{input} об/хв. Вільні шестерні відриваються від зубців, що їх крутять, і б’ються в зазорах. Ударів за секунду на всі шестерні: {strikes}.':
    'Crankshaft: ±{crank} rpm (±{deg}°), input shaft: ±{input} rpm. The loose gears lift off the teeth that turn them and strike across their backlash. Strikes a second, all the gears together: {strikes}.',
  'колінвал': 'crankshaft',
  'первинний вал': 'input shaft',
  'З двомасовим маховиком': 'With a dual-mass flywheel',
  'Те саме авто, але з двомасовим маховиком. Маховик поділено надвоє: первинна маса на колінвалі, вторинна зі зчепленням, між ними м’які дугові пружини. Власна частота падає до {mode} Гц, нижче за частоту спалахів {hz} Гц, і вторинна маса з первинним валом крутиться майже рівно. Деренчання зникає. На графіку модель того самого авто з диском і з маховиком.':
    'The same car, with a dual-mass flywheel. The flywheel is split in two: the primary mass on the crankshaft, the secondary with the clutch, and soft arc springs between them. The natural frequency drops to {mode} Hz, below the firing frequency of {hz} Hz, and the secondary mass turns almost steadily, the input shaft with it. The rattle stops. The chart is the model of the same car with the disc and with the flywheel.',
  'Первинний вал: ±{disc} → ±{dmf} об/хв, на {pct} % рівніше (LuK: 93–95 %).': 'Input shaft: ±{disc} → ±{dmf} rpm, {pct}% steadier (LuK: 93–95%).',
  'Колінвал без вторинної маси хитається більше: ±{crank} об/хв.': 'Without the secondary mass the crankshaft swings more: ±{crank} rpm.',
  'первинний вал з диском': 'input shaft with the disc',
  'з маховиком': 'with the flywheel',
  'мс': 'ms',
  'Ударів шестерень за секунду: {disc} → {dmf}.': 'Gear strikes a second: {disc} → {dmf}.',
  // Demonstration 16, second half: feel the shunt (stage K18b).
  'Відчути ривок': 'Feel the shunt',
  'Ривок на першій': 'The shunt in first',
  'Перша передача, близько {rpm} об/хв, газ відпущено: двигун гальмує авто, і всі зазори в трансмісії вибрано в бік гальмування. Люфт усієї трансмісії, приведений до коліс, у легковика близько {lash}° (Лагерберг і Егардт). Тепер газ різко на {pedal} %. Момент змінює знак: спершу шестерні й шліци проходять люфт і стукають, потім піввісі й гумова муфта кардана закручуються, як пружини, і авто кілька разів хитається вперед і назад. На графіку модель цього авто: закрутка піввісі й муфти в справжньому масштабі.':
    'First gear, about {rpm} rpm, foot off the gas: the engine is braking the car, and every clearance in the drivetrain is taken up on the braking side. The backlash of a passenger car’s whole drivetrain, measured at the wheels, is about {lash}° (Lagerberg and Egardt). Now the gas goes down sharply to {pedal}%. The torque changes sign: first the gears and splines cross the backlash and knock, then the halfshafts and the driveshaft’s rubber coupling wind up like springs, and the car rocks back and forth a few times. The chart is this car’s model: the twist of the halfshaft and the coupling at true scale.',
  'Стук люфту через {knock} мс після газу, перший мах через {peak} мс. Піввісь закрутилася до {half}°, муфта до {coupling}°. Ривки {hz} Гц.':
    'The backlash knocks {knock} ms after the gas, the first swing peaks at {peak} ms. The halfshaft wound up to {half}°, the coupling to {coupling}°. The shunt is {hz} Hz.',
  'Перша передача, близько {rpm} об/хв, газ відпущено: двигун гальмує авто, і всі зазори в трансмісії вибрано в бік гальмування. Люфт усієї трансмісії, приведений до коліс, у легковика близько {lash}° (Лагерберг і Егардт). Тепер газ різко на {pedal} %. Момент змінює знак: спершу шестерні й шліци проходять люфт і стукають, потім піввісі закручуються, як пружини, і авто кілька разів хитається вперед і назад. На графіку модель цього авто: закрутка піввісі в справжньому масштабі.':
    'First gear, about {rpm} rpm, foot off the gas: the engine is braking the car, and every clearance in the drivetrain is taken up on the braking side. The backlash of a passenger car’s whole drivetrain, measured at the wheels, is about {lash}° (Lagerberg and Egardt). Now the gas goes down sharply to {pedal}%. The torque changes sign: first the gears and splines cross the backlash and knock, then the halfshafts wind up like springs, and the car rocks back and forth a few times. The chart is this car’s model: the twist of the halfshaft at true scale.',
  'Стук люфту через {knock} мс після газу, перший мах через {peak} мс. Піввісь закрутилася до {half}°. Ривки {hz} Гц.':
    'The backlash knocks {knock} ms after the gas, the first swing peaks at {peak} ms. The halfshaft wound up to {half}°. The shunt is {hz} Hz.',
  'Ривки {hz} Гц проти {hz1} Гц на першій. Піввісь до {half}°. Стук люфту через {knock} мс.':
    'The shunt is {hz} Hz against {hz1} Hz in first. Halfshaft up to {half}°. The backlash knocks after {knock} ms.',
  'піввісь': 'halfshaft',
  'муфта кардана': 'driveshaft coupling',
  'Ривок на четвертій': 'The shunt in fourth',
  'Те саме на четвертій, теж близько {rpm} об/хв. Коробка тепер множить момент двигуна менше, тож піввісі закручуються слабше. А маховик і все, що крутиться з двигуном, колеса відчувають у {ratio} раза легшим, ніж на першій: інерція перераховується через квадрат передатного числа. На піввісях хитається менша маса, тому ривки частіші й м’якші.':
    'The same in fourth, again at about {rpm} rpm. The transmission now multiplies the engine’s torque less, so the halfshafts wind up less. And to the wheels, the flywheel and everything turning with the engine feel {ratio} times lighter than in first: inertia scales with the square of the ratio. A smaller mass swings on the halfshafts, so the shunt is quicker and softer.',
  'Ривки {hz} Гц проти {hz1} Гц на першій. Піввісь до {half}°, муфта до {coupling}°. Стук люфту через {knock} мс.':
    'The shunt is {hz} Hz against {hz1} Hz in first. Halfshaft up to {half}°, coupling up to {coupling}°. The backlash knocks after {knock} ms.',
  'Більший люфт': 'More backlash',
  'Знову перша, але люфт утричі більший, як у зношеної трансмісії: {worn}° на колесах замість {lash}°. Поки зазор відкритий, момент до коліс не йде і бік двигуна розганяється вільно, тож зазор закривається пізніше й з сильнішим стуком, а вже потім ідуть ривки.':
    'First gear again, but with three times the backlash, as in a worn drivetrain: {worn}° at the wheels instead of {lash}°. While the gap is open no torque reaches the wheels and the engine side speeds up freely, so the gap closes later and with a harder knock, and only then does the shunt follow.',
  'Стук через {knock} мс замість {knock1} мс, удар {j} Дж замість {j1} Дж. Частота ривків майже та сама: {hz} Гц.':
    'The knock comes after {knock} ms instead of {knock1} ms, a {j} J impact instead of {j1} J. The shunt’s frequency is nearly the same: {hz} Hz.',
  'звичайний люфт': 'normal backlash',
  'утричі більший': 'three times as much',
  // The sound of the gears (stage K5): the drive panel's sound block and demonstration 5.
  'Звук': 'Sound',
  'Лише коробка': 'Gearbox only',
  'Двигун замовкає, і чути самі шестерні, як в електромобілі: кожна пара завиває на частоті своїх зубців, і тон росте з обертами. За звуком двигуна їх майже не чути.':
    'The engine goes quiet and you hear the gears alone, as in an electric car: each pair whines at its tooth frequency, and the pitch rises with rpm. Under the noise of the engine they can barely be heard.',
  'Зубці': 'Teeth',
  'Косі, як у коробці': 'Helical, as built',
  'Прямі': 'Straight-cut',
  'Прямі зубці на тих самих шестернях: так звучала б коробка з прямозубими шестернями, як у гоночного авто чи на задньому ході. Змінюється лише звук.':
    'Straight-cut teeth on the same gears: this is how the gearbox would sound with spur gears, like a racing gearbox or a reverse gear. Only the sound changes.',
  'Звук зубців': 'The sound of the teeth',
  '{a}/{b} — {hz} Гц': '{a}/{b}: {hz} Hz',
  ' і ': ' and ',
  'Лише коробка: друга передача': 'Gearbox only: second gear',
  'Двигун прибрано зі звуку, тож чути саму коробку, як в електромобілі. Повний газ на другій. Момент несуть пари {pairs}, і кожна завиває на частоті своїх зубців: число зубців, помножене на оберти вала за секунду. На {rpm} об/хв це {tones}, і тон росте разом з обертами. Пари інших передач крутяться вхолосту й звучать тихіше.':
    'The engine is taken out of the sound, so you hear the gearbox itself, as in an electric car. Full throttle in second. The torque goes through the pairs {pairs}, and each whines at its tooth frequency: the tooth count times the shaft’s revolutions per second. At {rpm} rpm that is {tones}, and the pitch rises with rpm. The pairs of the other gears spin without load and sound quieter.',
  'На {rpm} об/хв: {tones}.': 'At {rpm} rpm: {tones}.',
  'Прямі зубці': 'Straight-cut teeth',
  'Ті самі шестерні, але зубці прямі. Косий зубець входить у зачеплення поступово, вздовж похилої лінії, і поки одна пара виходить, наступна вже тримає. Прямий зубець входить одразу всією шириною, і жорсткість зачеплення стрибає щоразу, коли навантаження переходить з однієї пари на дві. За законом, підібраним на стенді NASA, ці шестерні на повному газі гучніші на {db} дБ, на половині газу — на {half} дБ.':
    'The same gears, but with straight-cut teeth. A helical tooth comes into mesh gradually, along a slanting line, and while one pair leaves, the next already holds. A straight tooth comes in across its whole width at once, and the mesh stiffness jumps each time the load passes from one pair to two. A formula fitted to NASA test-rig data makes these gears {db} dB louder at full throttle and {half} dB louder at half throttle.',
  'Прямі зубці на другій передачі на повному газі гучніші на {db} дБ.': 'Straight-cut teeth are {db} dB louder at full throttle in second.',
  'Двигун повертається': 'The engine comes back',
  'Двигун знову чути. Біля вихлопу під час розгону на другій передачі шестерні на {db} дБА тихіші за двигун, і випуск майже повністю їх маскує. У салоні їхня частка більша: перегородка моторного відсіку глушить двигун, а коробка стоїть під підлогою. В електромобілі двигуна, що маскує шестерні, немає, є лише шум дороги, тому завивання там помітніше.':
    'The engine is heard again. At the exhaust, accelerating in second, the gears are {db} dBA quieter than the engine, and the exhaust masks them almost completely. In the cabin their share is larger: the firewall muffles the engine, while the gearbox sits under the floor. An electric car has no engine to mask them, only the road noise, so the whine stands out more there.',
  'Задній хід: момент іде через пари заднього ходу {pairs} з проміжною шестернею між ними, і зубці в них прямі, як у більшості механічних коробок. Тож задній хід під навантаженням завиває голосніше за передачі вперед, хоч авто й їде повільно.':
    'Reverse: the torque goes through the reverse pairs {pairs} with the idler gear between them, and their teeth are straight-cut, as in most manual gearboxes. So under load reverse whines louder than the forward gears, even though the car moves slowly.',
  'Задній хід: момент іде через пари {pairs} з проміжною шестернею. Зубці заднього ходу в цій коробці косі, як і в передач уперед.':
    'Reverse: the torque goes through the pairs {pairs} with the idler gear. In this gearbox the reverse teeth are helical, like those of the forward gears.',
  'Назад {kmh} км/год на {rpm} об/хв: {tones}.': 'Backward at {kmh} km/h and {rpm} rpm: {tones}.',
  'Розгін до {below}-ї і далі на пряму {n}-у. На {below}-й найбільш навантажена пара несе на повному газі до {kn} кН. На прямій первинний вал безпосередньо з’єднано з вторинним, і жодна пара моменту не несе: завивання майже зникає, лишається тихий шелест шестерень, що крутяться вхолосту.':
    'Up through the gears to gear {below}, then into gear {n}, the direct one. In gear {below}, the most loaded pair carries up to {kn} kN at full throttle. In the direct gear the input shaft is connected directly to the output shaft and no pair carries torque: the whine all but vanishes, leaving a faint rustle of gears spinning without load.',
  'На прямій передачі жодне зачеплення не навантажене: на кожній парі 0 Н.': 'In the direct gear no mesh is loaded: 0 N on every pair.',
  'Газ скинуто': 'Off the gas',
  'Третя, повний газ, потім нога сходить з педалі, і двигун гальмує авто. Тепер зубці тиснуть один на одного іншими боками, а ці боки шліфують трохи інакше. Частота та сама, бо оберти ті самі, але завивання тихшає і змінює тембр, а з газом повертається.':
    'Third, full throttle, then the foot comes off and the engine brakes the car. Now the teeth press on each other with their other flanks, which are ground a little differently. The pitch is the same, since the rpm is, but the whine gets quieter and changes its timbre, and comes back with the throttle.',
  'Шестерні на {db} дБА тихіші за двигун біля вихлопу: саме таку гучність задано для цього розгону. Це оцінка: SMT виміряв, що навіть в електромобілі біля вуха водія тони шестерень більш ніж на 20 дБА тихіші за загальний шум, а двигун маскує їх ще сильніше.':
    'The gears are {db} dBA quieter than the engine at the exhaust: for this pull the model sets them to exactly that level. It is an estimate: SMT measured that even in an electric car the gear orders at the driver’s ear are more than 20 dBA below the total noise, and an engine masks them even more.',
  'Без газу через коробку йде лише гальмування двигуном, у кілька разів менший момент, тож завивання тихшає насамперед від меншого навантаження. Коли зубці тиснуть боком гальмування, модель ще множить завивання на 0,7 і зсуває фазу другої й третьої гармонік (це оцінка).':
    'Off the gas only the engine braking goes through the gearbox, a torque several times smaller, so the whine drops mainly because the load does. The model also multiplies the whine of the coasting flank by 0.7 and shifts the phase of the second and third harmonics (an estimate).',
  // Demonstration 15, the automated manual's half: SMG II against the driver on the same box (stage K17b).
  'Робот і механіка': 'Automated manual vs. manual',
  'момент двигуна вниз': 'engine torque down',
  'зчеплення розмикається': 'clutch disengages',
  'синхронізація': 'synchronization',
  'передача входить': 'gear goes in',
  'зчеплення замикається': 'clutch engages',
  'момент угору': 'torque up',
  'Водій: {a}→{b} на {rpm} об/хв': 'The driver: {a}→{b} at {rpm} rpm',
  '{name} вимкнено, перемикає водій: скидає газ, автозчеплення розмикає диск, важіль виводить муфту другої й вводить третю, синхронізатор вирівнює оберти, і зчеплення замикається. Поки диск розімкнений, авто котиться без тяги. На графіку прискорення авто за моделлю, перемикання починається на {before} мс.':
    '{name} is off and the driver shifts: lifts off the gas, the auto clutch disengages the disc, the lever takes the sleeve out of second and into third, the synchronizer matches the speeds, and the clutch engages. While the disc is disengaged the car coasts with no drive. The chart shows the car’s acceleration from the model; the shift starts at {before} ms.',
  'Тяги немає {gap} мс, зчеплення знову тримає через {lock} мс після того, як водій скинув газ.':
    'No drive for {gap} ms; the clutch holds again {lock} ms after the driver lifted off the gas.',
  'водій': 'driver',
  'Прискорення авто, модель {car}, та сама коробка.': 'Car acceleration, {car} model, the same transmission.',
  '{name}: та сама коробка': '{name}: the same transmission',
  'Тепер перемикає {name}: нога на газі, привід сам скидає момент двигуна, розмикає зчеплення, переводить муфти й замикає зчеплення. Ті самі шестерні й синхронізатори, але кожен крок триває десятки мілісекунд. Без тяги лише нейтраль, синхронізація й увімкнення: {gap} мс у найшвидшій програмі.':
    'Now {name} shifts: the foot stays on the gas, and the actuator takes the engine’s torque away, disengages the clutch, moves the sleeves and engages the clutch. The same gears and synchronizers, but each step takes tens of milliseconds. Only neutral, synchronization and engagement go without drive: {gap} ms in the fastest program.',
  'Без тяги: {amt} мс проти {manual} мс у водія. Кроки приводу: {steps} мс. Через {after} мс після початку перемикання авто їде на {kmh} км/год швидше.':
    'No drive: {amt} ms against the driver’s {manual} ms. The actuator’s steps: {steps} ms. {after} ms after the shift starts the car is {kmh} km/h faster.',
  'Прискорення авто, модель {car}: обидва перемикання з одного моменту.': 'Car acceleration, {car} model: both shifts from the same moment.',
  'Оберти після перемикання вгору': 'Revs after the upshift',
  'Після перемикання оберти мусять упасти у відношенні чисел передач: {r3}/{r2}. Водій чекає, поки двигун сам скине оберти. {name} замикає зчеплення одразу, і диск, ковзаючи, тягне двигун униз; коли зчеплення замкнулося, двигун крутиться синхронно з новою передачею.':
    'After the shift the revs must fall in the ratio of the gears: {r3}/{r2}. The driver waits for the engine to drop its revs by itself. {name} engages the clutch at once, and the slipping disc pulls the engine down; once the clutch has locked, the engine turns in step with the new gear.',
  '{name}: {before} → {after} об/хв за {lock} мс; водій: {mbefore} → {mafter} об/хв за {mlock} мс. Розрахунок: {before} · {r3}/{r2} ≈ {drop} об/хв.':
    '{name}: {before} → {after} rpm in {lock} ms; the driver: {mbefore} → {mafter} rpm in {mlock} ms. By the ratios: {before} · {r3}/{r2} ≈ {drop} rpm.',
  'Оберти двигуна, модель {car}.': 'Engine speed, {car} model.',
  // The drive panel's control switch and the article of a box with two controls (stage K17b).
  'Керування': 'Control',
  'Педаль і важіль': 'Pedal and lever',
  '{name}: педалі зчеплення немає. Привід сам скидає момент двигуна, розмикає зчеплення, перемикає передачу й знову замикає зчеплення, а нога лишається на газі. Без тяги {gap} мс на перемикання. Нижчу передачу, на якій оберти вийшли б за відсічку, привід не вмикає. У справжньому авто важіль послідовний (на себе — вгору, від себе — вниз) і є пелюстки на кермі; тут передачу вибирають тією самою кулісою.':
    '{name}: there is no clutch pedal. The actuator takes the engine’s torque away, disengages the clutch, shifts and engages it again, and the foot stays on the gas. No drive for {gap} ms per shift. The actuator refuses a lower gear that would take the revs past the rev limiter. In the real car the lever is sequential (pull for up, push for down) and there are paddles on the steering wheel; here the gear is picked on the same gate.',
  'Та сама коробка, але зчеплення й важіль твої; автозчеплення допомагає. Перемкни на {name}, щоб перемикав привід.':
    'The same transmission, but the clutch and the lever are yours; the auto clutch helps. Switch to {name} to let the actuator shift.',
  'Два керування': 'Two controls',
  'Цю коробку ставили з педаллю зчеплення й важелем або як {name}: зчеплення й муфти тоді рухає гідравлічний привід, а шестерні, синхронізатори й зчеплення ті самі. Перемикання робота — сім кроків: двигун скидає момент, зчеплення розмикається, муфта виходить у нейтраль, синхронізатор вирівнює оберти, муфта входить, зчеплення замикається, двигун повертає момент. У найшвидшій програмі без тяги {gap} мс.':
    'This transmission was offered either with a clutch pedal and a lever or as {name}: a hydraulic actuator then moves the clutch and the sleeves, while the gears, the synchronizers and the clutch are the same. An automated manual shift takes seven steps: the engine drops its torque, the clutch disengages, the sleeve goes to neutral, the synchronizer matches the speeds, the sleeve goes in, the clutch engages, and the engine brings its torque back. In the fastest program there is no drive for {gap} ms.',
  'У режимі «В авто» перемикач «Керування» визначає, хто перемикає, а демонстрація «Робот і механіка» порівнює обидва перемикання на графіку.':
    'In the “In the car” mode the “Control” switch chooses who shifts, and the “Automated manual vs. manual” demonstration compares both shifts on a chart.',
  'Зроби шестерню': 'Make a gear',
  'Лабораторія': 'Lab',
  'Як зроблено зубець': 'How a tooth is shaped',
  'Профіль зубця — евольвента. Намотай на коло нитку й змотуй її натягнутою: кінець нитки малює саме цю криву. Нитка завжди перпендикулярна до кривої, тож дві евольвенти тиснуть одна на одну вздовж однієї прямої, і шестерні крутяться рівно, без ривків.':
    'The tooth’s profile is an involute. Wind a string around a circle and unwind it, keeping it taut: its end draws exactly this curve. The string is always perpendicular to the curve, so two involutes push on each other along one straight line, and the gears turn smoothly, without jerks.',
  'Нитка змотується з основного кола, і її кінець малює евольвенту.': 'The string unwinds from the base circle, and its end draws the involute.',
  'Зубці двох шестерень торкаються лише на спільній дотичній до їхніх основних кіл. Це лінія зачеплення: точка контакту біжить нею від вершини зубця колеса до вершини зубця шестірні. Поки одна пара не вийшла, наступна вже має ввійти, тож у контакті то одна, то дві пари.':
    'The teeth of two gears touch only on the common tangent of their base circles. That is the line of action: the contact point runs along it from the tip of the wheel’s tooth to the tip of the pinion’s. Before one pair leaves, the next must already have come in, so at any moment either one pair or two are in contact.',
  'Середня кількість пар у контакті — коефіцієнт перекриття. У прямозубої пари він зазвичай від 1,3 до 1,7. Косий зубець заходить у зачеплення поступово, від одного торця до другого, і на всій ширині вінця пар у контакті більше: ε_γ = ε_α + ε_β. Тому косозубі пари тихіші.':
    'The average number of pairs in contact is the contact ratio. On a spur pair it is usually 1.3 to 1.7. A helical tooth comes into mesh gradually, from one face to the other, and across the face width more pairs are in contact: ε_γ = ε_α + ε_β. That is why helical pairs are quieter.',
  'Відкрити лабораторію зубця': 'Open the tooth lab',
  // The table of all the gearboxes (all-gearboxes.ts) and its button and key.
  'Усі коробки': 'All transmissions',
  // The section's catalogue as the shell walks it (src/ui/gearboxes/catalogue.ts): its words and every page's name.
  'Попередня коробка': 'Previous transmission',
  'Наступна коробка': 'Next transmission',
  'Попередня або наступна коробка': 'Previous or next transmission',
  'Тип {n} з {of} · усього коробок {all}': 'Type {n} of {of} · {all} transmissions in total',
  'Механічна': 'Manual',
  'Двовальна': 'Two-shaft',
  'Автомат': 'Automatic',
  'Два зчеплення': 'Dual-clutch',
  'Гібрид': 'Hybrid',
  'Кулачкова': 'Dog box',
  'інша коробка': 'another transmission',
  'Гідромеханічний автомат': 'Torque-converter automatic',
  'Коробка з двома зчепленнями': 'Dual-clutch transmission',
  'Кулачкова коробка': 'Dog box',
  'Повний привід': 'All-wheel drive',
  'Кожна коробка передач сайту з її типом, передачами й авто. Діапазон чисел — число першої передачі, поділене на число найвищої: що він ширший, то легше рушати й тихіше їхати на трасі.':
    'Every transmission on the site with its type, speeds and cars. The ratio spread is first gear’s ratio divided by the top gear’s: the wider it is, the easier the car pulls away and the quieter it cruises on the highway.',
  'Механічна з проміжним валом': 'Manual with a countershaft',
  'Механічна двовальна': 'Two-shaft manual',
  'Планетарний автомат': 'Planetary automatic',
  'Гібрид із розподілом потужності': 'Power-split hybrid',
  'Варіатор': 'CVT',
  'Кулачкова послідовна': 'Sequential dog box',
  'З двома зчепленнями': 'Dual-clutch',
  '{type}, також робот': '{type}, also as an automated manual',
  'Диференціал і кардан': 'Differential and driveshaft',
  'Після коробки': 'After the transmission',
  'Задній міст': 'Rear axle',
  'Тип': 'Type',
  'Діапазон чисел': 'Ratio spread',
  'Сконструюй свою коробку': 'Design your own transmission',
  'Обери тип, число передач і зубці шестерень, а тоді подивись, як вона працює в авто.': 'Pick the type, the number of speeds and the gear teeth, then see how it works in a car.',
  'Момент — той, на який виробник розраховує вхідний вал; прочерк означає, що виробник його не публікує. У варіатора й гібрида немає сталих передач.':
    'Torque is what the maker rates the input shaft for; a dash means the maker does not publish it. A CVT and a hybrid have no fixed speeds.',
  // The pages' demonstrations and labs, by their names in the menu (src/ui/gearboxes/demo-card.ts).
  'Матриця перемикань': 'Shift matrix',
  'Лабораторія гідротрансформатора': 'Torque converter lab',
  'Якість перемикання': 'Shift quality',
  'Ремінь без ступенів': 'The belt without steps',
  'Наступна передача вже крутиться': 'The next gear is already turning',
  'Двигун, який не залежить від швидкості': 'An engine independent of speed',
  'Кулачки й барабан': 'Dogs and the drum',
  'Диференціал на повороті': 'The differential in a turn',
  'Кардан і ШРУС': 'Driveshaft and CV joint',
  'Повний привід → розділ «Приводи»': 'All-wheel drive → the Drivetrains section',
  'Міжосьові диференціали, муфти й роздавальна коробка': 'Center differentials, couplings and a transfer case',
  'ABS у моделі немає: гальмо до підлоги блокує колеса, навіть якщо справжнє авто має ABS.':
    'The model has no ABS: pressing the brake to the floor locks the wheels even if the real car has ABS.',
  // A gearbox of the designer's with no name yet
  'Своя коробка': 'My transmission',
};
