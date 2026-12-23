// English for two cars side by side (#/drivetrains/pair, src/ui/drivetrains/pair/) and for the ready pairs
// (src/data/driveline-pairs.ts). The few words the layouts' pages have too are here with the same English: this page
// does not load their dictionary.

export const DRIVETRAINS_PAIR_EN: Record<string, string> = {
  // The ready pairs (driveline-pairs.ts)
  'Q5 і Macan': 'Q5 and Macan',
  'Двигун стоїть однаково, а завжди ведуча вісь різна: в Audi передня, у Porsche задня.': 'The engine sits the same way, but the axle that always drives differs: the front one in the Audi, the rear one in the Porsche.',
  'Q5 2008 і Q5 ultra': 'Q5 2008 and Q5 ultra',
  'Те саме місце двигуна, а між осями різне: у старшого самоблокувальний диференціал, який крутить обидві осі завжди, у новішого муфта, яка підключає задню.':
    'The engine sits in the same place, but what joins the axles differs: the older car has a self-locking differential that always drives both, the newer one a clutch that brings in the rear.',
  'Q5 і GR Yaris': 'Q5 and GR Yaris',
  'Обидва підключають задню вісь муфтою, але в Audi двигун уздовж авто й перед віссю, а в Toyota впоперек і майже над нею.':
    'Both bring in the rear axle with a clutch, but the Audi’s engine is lengthwise and ahead of the axle, the Toyota’s crosswise and almost above it.',
  'WRX STI і Q5': 'WRX STI and Q5',
  'Обидва двигуни стоять уздовж перед передньою віссю, але опозитний низький і широкий, а рядний високий і вузький.':
    'Both engines sit lengthwise ahead of the front axle, but the boxer is low and wide, the inline one tall and narrow.',

  // The drive modes (about.ts)
  'Режими': 'Modes',
  'Porsche пише, що Sport і Sport Plus перемикають швидше й на вищих обертах і піднімають оберти холостого ходу, а Launch Control є лише в Sport Plus. Розгін 0–100: 6,4 с, із Sport Plus 6,2 с. Ці два числа перевіряють модель, а не задають її: у ній різниця між режимами більша, десь 0,4 с.':
    'Porsche says that Sport and Sport Plus shift faster and at higher revs and raise the idle speed, and that only Sport Plus has Launch Control. 0–100 km/h takes 6.4 s, or 6.2 s with Sport Plus. These two figures check the model and are not its input: in it the modes are further apart, by some 0.4 s.',
  'Audi пише, що в dynamic момент іде на задню вісь раніше й більший. Що коробка тоді переходить у спортивну програму, Audi пише про споріднену коробку A4.': 'Audi says that in dynamic the rear axle gets its torque earlier and more of it. That the gearbox then takes its sport program, Audi says of the related gearbox of the A4.',
  'Повністю натиснута педаль дає той самий момент двигуна в кожному режимі. У сцені авто стоять на першій передачі, тож там видно лише педаль і муфту, а перемикання показують два заїзди внизу: оранжева риска на тахометрі стоїть там, де коробка перемкне вгору.':
    'The pedal on the floor gives the same engine torque in every mode. In the scene both cars stay in first gear, so it shows only the pedal and the clutch; the two runs below show the shifts: the orange mark on the rev counter stands where the gearbox will shift up.',

  // The controls (markup.ts, page.ts)
  'Розміри': 'Dimensions',
  'Вага': 'Weight',
  'Сухо': 'Dry',
  'Лід під передніми': 'Ice under the front',
  'Лід під задніми': 'Ice under the rear',
  'Їхати': 'Go',
  'Стоп': 'Stop',
  'Спочатку': 'Restart',
  'Їхати або стати': 'Drive off or stop',

  'Ухил': 'Grade',
  '{n} % угору': '{n}% uphill',
  рівно: 'level',
  'Однаково для обох авто': 'The same for both cars',
  'Шлях моменту': 'Torque path',
  'Показати шлях': 'Show the path',
  'Сховати шлях': 'Hide the path',
  'Попередній крок шляху': 'Previous step of the path',
  'Наступний крок шляху': 'Next step of the path',
  'момент приходить завжди': 'torque always gets here',
  'лише коли муфта тримає': 'only while the clutch holds',
  'Авто ліворуч': 'Car on the left',
  'Авто праворуч': 'Car on the right',
  'Поруч можна поставити будь-які два авто розділу, електричне теж.': 'Any two cars of this section can stand side by side, the electric one too.',
  'Готові пари': 'Ready-made pairs',
  'Про пару': 'About the pair',
  '{car}: друга вісь увімкнена': '{car}: second axle engaged',
  'Не рушає на цей ухил: {cars}': 'Cannot climb this grade: {cars}',
  'Обидва стоять на гальмах': 'Both stand on their brakes',
  'Увесь шлях': 'The whole path',
  'Крок {n} з {all}': 'Step {n} of {all}',

  // The left panel (markup.ts, words.ts)
  'Зараз': 'Now',
  'Тяга передньої осі': 'Front axle’s share of the pull',
  'Вал уздовж авто': 'Shaft along the car',
  'Втрати дорогою': 'Losses on the way',
  'Частка тяги, яку піввісі приносять до передніх коліс. Втрати — між входом коробки й колесами.':
    'The share of the pull that the halfshafts bring to the front wheels. Losses are between the transmission’s input and the wheels.',
  'Що намальовано': 'What is drawn',
  'лінія через обидві передні осі': 'the line through both front axles',
  'двигун і скільки він виступає за передню вісь': 'the engine and how far it reaches past the front axle',
  'довжина піввісей': 'halfshaft length',
  'частка ваги на осі в спокої': 'share of the weight on the axle at rest',
  'вал передає момент: що більший, то яскравіше': 'a shaft carries torque: the more, the brighter',
  'стоїть': 'stands still',
  '{n} об/хв, тягне': '{n} rpm, pulling',
  '{n} об/хв, без тяги': '{n} rpm, no pull',
  '{n} % · {kw} кВт': '{n}% · {kw} kW',

  // The captions over the stage (words.ts)
  'двигун: {n} см': 'engine: {n} cm',
  'двигун: {n} см позаду': 'engine: {n} cm behind',
  '{n} см': '{n} cm',
  '{n} % ваги': '{n}% of weight',

  // The steps of the torque path (words.ts)
  'передній мотор': 'front motor',
  'задній мотор': 'rear motor',
  'мотор': 'motor',
  'редуктор': 'reduction gears',
  'зчеплення': 'clutch',
  'коробка': 'transmission',
  'роздавальна коробка': 'transfer case',
  'міжосьовий диференціал': 'center differential',
  'кулачкова муфта водія': 'driver’s dog clutch',
  'муфта': 'coupling',
  'суцільний вал до обох осей': 'one shaft to both axles',
  'конічна пара до кардана': 'bevel gears to the driveshaft',
  'вал до передньої осі': 'shaft to the front axle',
  'кардан до задньої осі': 'driveshaft to the rear axle',
  'вал': 'shaft',
  'передня головна пара': 'front final drive',
  'задня головна пара': 'rear final drive',
  'головна пара': 'final drive',
  'передній диференціал': 'front differential',
  'задній диференціал': 'rear differential',
  'диференціал': 'differential',
  'муфти задніх коліс': 'rear wheel clutches',
  'кулачкова муфта піввісі': 'halfshaft dog clutch',
  'передні піввісі': 'front halfshafts',
  'задні піввісі': 'rear halfshafts',
  'піввісі': 'halfshafts',
  'колісні редуктори': 'hub reductions',
  'муфти в маточинах': 'freewheeling hubs',
  'передні колеса': 'front wheels',
  'задні колеса': 'rear wheels',
  'колеса': 'wheels',
  'В обох: {steps}': 'In both: {steps}',
  'уже на колесах': 'already at the wheels',
  'тягне лише передня вісь': 'only the front axle pulls',
  'тягне лише задня вісь': 'only the rear axle pulls',
  'завжди тягне передня вісь': 'the front axle always pulls',
  'завжди тягне задня вісь': 'the rear axle always pulls',
  'завжди тягнуть обидві осі': 'both axles always pull',

  // About the pair (about.ts)
  'Яка вісь тягне': 'Which axle pulls',
  'Обидва двигуни стоять уздовж авто в тому самому місці, перед передньою віссю. Різниця в тому, яка вісь їде завжди. Audi Q5 із системою quattro ultra завжди веде передню, а задню підключає муфта на виході коробки. Porsche Macan завжди веде задню, а передню підключає муфта. Q5 2008 року був іще іншим: його самоблокувальний міжосьовий диференціал ділив момент 40:60, більше назад.':
    'Both engines sit lengthwise in the same place, ahead of the front axle. The difference is which axle always drives. The Audi Q5 with quattro ultra always drives the front one, and a clutch at the transmission’s output brings in the rear. The Porsche Macan always drives the rear one, and a clutch brings in the front. The 2008 Q5 was different again: its self-locking center differential split the torque 40:60, more to the rear.',
  '{car}: ведуча лише передня вісь.': '{car}: only the front axle is driven.',
  '{car}: ведуча лише задня вісь.': '{car}: only the rear axle is driven.',
  '{car} завжди веде передню вісь, а задню підключає муфта.': 'The {car} always drives the front axle, and a clutch brings in the rear one.',
  '{car} завжди веде задню вісь, а передню підключає муфта.': 'The {car} always drives the rear axle, and a clutch brings in the front one.',
  'Коли друга вісь не потрібна, муфта розмикається, а кулачкова муфта роз’єднує ще й піввісь, тож кардан стоїть.':
    'When the second axle is not needed, the clutch opens and a dog clutch also parts a halfshaft, so the driveshaft stands still.',
  'Вісь за муфтою в моделі крутиться трохи швидше, а муфту притискає вже малий газ, тож, коли тяги треба мало, більшу її частину бере саме ця вісь. На скільки вона швидша, виробник не публікує, це оцінка.':
    'In the model the axle behind the clutch turns slightly faster, and even a light throttle closes the clutch, so when little pull is needed that axle takes most of it. The maker does not publish how much faster it turns; this is an estimate.',
  '{car} завжди веде передню вісь, а задню водій підключає важелем.': 'The {car} always drives the front axle, and the driver engages the rear one with a lever.',
  '{car} завжди веде задню вісь, а передню водій підключає важелем.': 'The {car} always drives the rear axle, and the driver engages the front one with a lever.',
  '{car}: обидві осі сидять на одному валу, а скільки тягне задня, вирішують муфти її коліс.': '{car}: both axles are on one shaft, and the clutches of the rear wheels decide how much the rear pulls.',
  '{car} завжди веде обидві осі: самоблокувальний міжосьовий диференціал ділить момент {split}, а під різним зчепленням зсуває його до осі, яка тримає. Поки всі колеса тримають, він майже замкнений, і тяга лягає ближче до ваги на осях.':
    'The {car} always drives both axles: a self-locking center differential splits the torque {split} and, when grip differs, moves it to the axle that holds. While every wheel holds it is almost locked, and the pull settles closer to the weight on the axles.',
  '{car} завжди веде обидві осі: міжосьовий диференціал ділить момент {split}.': 'The {car} always drives both axles: the center differential splits the torque {split}.',
  '{car}: на кожній осі свій мотор, вала вздовж авто немає.': '{car}: a motor of its own on each axle, and no shaft along the car.',
  'Де стоїть двигун': 'Where the engine sits',
  'У {car} двигуна немає: мотори стоять на осях.': 'The {car} has no engine: its motors sit on the axles.',
  'Двигун {car} виступає вперед за передню вісь на {n} см.': 'The engine of the {car} reaches {n} cm ahead of the front axle.',
  'Двигун {car} починається за {n} см позаду передньої осі.': 'The engine of the {car} begins {n} cm behind the front axle.',
  'Передні піввісі {car} однакові, по {n} см.': 'The front halfshafts of the {car} are equal, {n} cm each.',
  'Передні піввісі {car}: ліва {l} см, права {r} см.': 'The front halfshafts of the {car}: left {l} cm, right {r} cm.',
  'Задні піввісі {car} однакові, по {n} см.': 'The rear halfshafts of the {car} are equal, {n} cm each.',
  'Задні піввісі {car}: ліва {l} см, права {r} см.': 'The rear halfshafts of the {car}: left {l} cm, right {r} cm.',
  'Скільки ваги на осях': 'How much weight the axles carry',
  'На передній осі в спокої {x} % ваги {a} і {y} % ваги {b}: це смужки під осями. Скільки тяги шини тримають, залежить від ваги над ними, а котра вісь її отримує, вирішує привід.':
    'At rest the front axle carries {x}% of the weight of the {a} and {y}% of the {b}: these are the bars under the axles. How much pull the tires hold depends on the weight above them, and the drivetrain decides which axle gets it.',
  'виступ двигуна': 'the engine’s reach',
  'частка ваги': 'the weight share',
  'довжина піввісей і місце диференціала': 'the halfshaft length and the place of the differential',
  'місткість муфти': 'the clutch capacity',
  'коли муфта розмикається': 'when the clutch opens',
  'Оцінки, а не дані виробника, для {car}: {list}.': 'Estimates, not the maker’s data, for the {car}: {list}.',
  'Двигуни обох авто тримають 2000 об/хв на першій передачі, тож тяга дорівнює опору й ухилу. Електромобіль тримає схожу швидкість.':
    'The engines of both cars hold 2000 rpm in first gear, so the pull equals the resistance and the grade. An electric car holds a similar speed.',
  'На льоду під ведучою віссю й малому газу муфта то вмикає другу вісь, то відпускає її: модель не пам’ятає, що дорога слизька.':
    'With ice under the driven axle and a light throttle, the clutch keeps bringing in the second axle and letting it go: the model does not remember that the road is slippery.',
  'Сторінки цих авто': 'The pages of these cars',
  '{car}: {layout}': '{car}: {layout}',
  '{car}: усе авто': '{car}: the whole car',
  'Джерела: {links}': 'Sources: {links}',
};
