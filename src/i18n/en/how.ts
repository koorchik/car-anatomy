// English for «How a car works», the beginner's route (src/ui/how/): the words of its ten steps, the page around them
// and «About the route». The page's chunk registers it (src/ui/car/load.ts and host.ts), before the 3D's own.
export const HOW_EN: Record<string, string> = {
  // The steps (steps.ts); their names are the shell's too and stand in UI_EN (src/shell/how-steps.ts)
  'У циліндр, металеву трубу всередині двигуна, заходить повітря, а крихітний розпилювач додає до нього бензин: на повному газі лише одну краплю. Свічка підпалює цю суміш іскрою. За дві тисячні секунди все згоряє, і розжарений газ шукає, куди розширитися.':
    'Air enters the cylinder, a metal tube inside the engine, and a tiny nozzle adds gasoline to it: at full throttle just one drop. A spark plug lights the mixture. In two thousandths of a second it has all burned, and the red-hot gas looks for a way to expand.',
  'зменш краплю і подивись, як слабшає спалах.': 'make the drop smaller and watch the flash get weaker.',
  'Тікати газу нікуди, тож він штовхає поршень униз, наче на нього стали три таких авто. Потім поршень виганяє відпрацьований газ, набирає свіже повітря, стискає його, і все починається знову.':
    'The gas has nowhere to go, so it pushes the piston down as if three of these cars were standing on it. Then the piston drives out the burned gas, draws in fresh air, squeezes it, and it all starts over.',
  'покрути двигун рукою і знайди мить, коли газ штовхає.': 'turn the engine by hand and find the moment when the gas pushes.',
  'Поршень рухається вгору й униз, а колесу треба обертання: стрижень і зігнутий вал роблять одне з іншого, як нога й педаль велосипеда. Кожен циліндр штовхає лише раз на два оберти. Тому їх тут чотири, і працюють вони по черзі.':
    'A piston moves up and down, but a wheel needs to turn: a rod and a bent shaft make one out of the other, like a leg and a bicycle pedal. Each cylinder pushes only once in two turns. That is why there are four of them here, taking turns.',
  'заведи двигун і натисни газ.': 'start the engine and press the gas.',
  'Двигун не вміє крутитися дуже повільно: він заглухне. Тому між ним і колесами стоїть зчеплення: диск, який можна притиснути або відсунути. Поки він ковзає, колеса розкручуються плавно; коли притиснеться, двигун і колеса крутяться разом.':
    'An engine cannot turn very slowly: it would stall. So between it and the wheels there is a clutch, a disc that can be pressed on or moved away. While it slips, the wheels gain speed smoothly; once it is pressed tight, the engine and the wheels turn together.',
  'повільно відпусти педаль, і диск притиснеться.': 'let the pedal up slowly, and the disc will press on.',
  'Мала шестерня крутить велику повільніше, зате сильніше. На першій передачі двигун робить 12 обертів, поки колеса роблять один, тож сили вистачає, щоб рушити. На п\'ятій досить трохи більше ніж трьох, і авто їде швидко.':
    'A small gear turns a big one more slowly but with more force. In first gear the engine makes 12 turns while the wheels make one, so there is enough force to get moving. In fifth a little over three will do, and the car goes fast.',
  'перемкни передачу й порівняй, як крутяться двигун і колеса.': 'shift gears and compare how the engine and the wheels turn.',
  'На повороті зовнішнє колесо їде довшим шляхом: за повне коло різниця майже 9 метрів. Диференціал крутить обидва колеса й водночас дозволяє одному обганяти друге.':
    'In a turn the outer wheel has further to go: over a full circle the difference is almost 9 meters. The differential turns both wheels and still lets one run ahead of the other.',
  'притримай одне колесо й подивись на друге.': 'hold one wheel and watch the other.',
  'Колесо відштовхує дорогу назад, а дорога штовхає авто вперед. Авто тримається за неї чотирма плямами, кожна завбільшки з листівку. Попросиш у шини більше, ніж вона втримає, і колесо крутиться на місці.':
    'The wheel pushes the road back, and the road pushes the car forward. The car holds on to it by four patches, each the size of a postcard. Ask the tire for more than it can hold, and the wheel spins in place.',
  'газ до підлоги на сухому, а потім на снігу.': 'floor it on a dry road, then on snow.',
  'Колесо підстрибує на горбі, а кузов майже спокійний: поштовх забирає пружина. Сама вона ще довго гойдала б авто, тому поруч стоїть амортизатор, який гасить рух.':
    'The wheel jumps over a bump while the body stays almost still: the spring takes the jolt. On its own it would keep rocking the car for a long time, so next to it sits a damper that calms the motion.',
  'прибери амортизатор і наїдь ще раз.': 'take the damper away and hit the bump again.',
  'Педаль притискає колодки до диска, що крутиться разом із колесом, і рух стає теплом. Зупинка зі 100 км/год могла б закип\'ятити півтора літра води. А тримає авто зрештою шина: на снігу зупинка втричі довша.':
    'The pedal presses the pads against a disc that turns with the wheel, and motion becomes heat. A stop from 100 km/h could boil a liter and a half of water. But in the end it is the tire that holds the car: on snow the stop is three times as long.',
  'натискай сильніше, доки колесо не перестане крутитися.': 'press harder until the wheel stops turning.',
  'Увесь шлях пройдено: крапля, поршень, колінвал, зчеплення, коробка, диференціал, шина. Майже кожну з цих частин роблять по-різному, і двигун може стояти спереду, посередині чи ззаду. Тут можна роздивитися інші варіанти й скласти власне авто.':
    'That is the whole way: drop, piston, crankshaft, clutch, transmission, differential, tire. Almost every one of these parts is made in different ways, and the engine can sit in the front, in the middle or in the back. Here you can look at the other versions and build a car of your own.',
  'постав інше авто: Porsche 911 чи Honda Civic.': 'bring in another car: a Porsche 911 or a Honda Civic.',

  // «Other ways», the ways deeper into the site (steps.ts, others.ts)
  'Буває інакше': 'Other ways',
  'Буває інакше:': 'Other ways:',
  'дизель, де іскри немає': 'a diesel, which has no spark',
  'полум\'я зблизька': 'the flame up close',
  'лежачі поршні': 'pistons lying flat',
  'замість поршня ротор': 'a rotor instead of a piston',
  'один циліндр': 'one cylinder',
  'вісім': 'eight',
  'шістнадцять': 'sixteen',
  'зчеплення з оливи, гідротрансформатор': 'a clutch made of oil, the torque converter',
  'два зчеплення': 'two clutches',
  'автомат': 'an automatic',
  'ланцюг замість шестерень': 'a chain instead of gears',
  'склади свою': 'build your own',
  'сила на передні колеса': 'force to the front wheels',
  'на всі чотири': 'to all four',
  'хто рушить першим': 'who gets away first',
  'шина зблизька': 'the tire up close',
  'п\'ять важелів на колесо': 'five arms per wheel',
  'колеса на одній балці': 'wheels on one beam',
  'розділ «Гальма»': 'the Brakes section',
  'як авто клює носом під час гальмування': 'how a car dives under braking',

  // The page (page.ts)
  'Десять кроків від краплі пального до колеса на BMW M3 (E30)': 'Ten steps from a drop of fuel to the wheel on a BMW M3 (E30)',
  'Попередній': 'Previous',
  'Наступний': 'Next',
  'Попередній крок': 'Previous step',
  'Наступний крок': 'Next step',
  'інший крок': 'another step',
  'Крок {n} з {count}': 'Step {n} of {count}',
  'Крок маршруту': 'Step of the route',
  'Спробуй:': 'Try it:',
  'Збираю авто…': 'Putting the car together…',
  'Не вдалося завантажити модель. Тексти кроків можна читати й без неї.': 'The model did not load. The steps can still be read without it.',
  'Тривимірна модель авто на кроці маршруту. Перетягуй, щоб обертати, коліщатком наближай, клацни деталь, щоб дізнатися, що це.':
    '3D model of the car at a step of the route. Drag to turn it, scroll to zoom, click a part to learn what it is.',

  // On the road, steps 7 to 9 (page.ts, road-controls.ts)
  'На дорозі показано записаний заїзд: у справжньому часі або сповільнено.': 'On the road a recorded run is shown: in real time or slowed down.',
  'Поїхати': 'Drive this car',
  'Газ:': 'Gas:',
  'Плавно': 'Gently',
  'До підлоги': 'To the floor',
  'Як рухаються кузов і колесо за весь заїзд': 'How the body and the wheel move over the whole run',
  'Дорога': 'Road',
  'Сухо': 'Dry',
  'Сніг': 'Snow',
  'Авто їде': 'Car goes',
  'Колесо крутиться': 'The wheel turns',
  'дорога штовхає авто': 'the road pushes the car',
  'колесо штовхає дорогу': 'the wheel pushes the road',
  'Чути двигун': 'Hear the engine',
  'Наїхати': 'Drive over',
  'Амортизатор:': 'Damper:',
  'є': 'yes',
  'немає': 'none',
  'шлях кузова': 'path of the body',
  'шлях колеса': 'path of the wheel',
  'Педаль': 'Pedal',
  'Гальмувати': 'Brake',
  'з 50 км/год': 'from 50 km/h',
  'Минулого разу: {m} м, педаль {p}, сухо': 'Last time: {m} m, pedal {p}, dry',
  'Минулого разу: {m} м, педаль {p}, сніг': 'Last time: {m} m, pedal {p}, snow',
  'Не вдалося порахувати заїзд.': 'The run could not be worked out.',
  'Рахую заїзд…': 'Working out the run…',
  'Колеса перестали крутитися, і авто ковзає. ABS справжнього M3 попустила б гальма, та тут її вимкнено навмисно.':
    'The wheels have stopped turning and the car slides. The ABS of a real M3 would ease the brakes, but here it is off on purpose.',
  'Колесо крутиться швидше, ніж їде авто: шина ковзає.': 'The wheel turns faster than the car moves: the tire slips.',
  '{v} км/год': '{v} km/h',
  '{m} м': '{m} m',
  '— м': '— m',
  '{n} %': '{n}%',

  // «About the route» (page.ts, about.ts)
  'Про маршрут': 'About the route',
  'Увесь маршрут, від першого кроку до останнього, показано на одному авто: BMW M3 (E30). Його двигун, коробка, довгий вал до задніх коліс (кардан) і диференціал стоять один за одним, тож шлях сили — одна лінія. Зчеплення тут із педаллю, а циліндрів чотири.':
    'The whole route, from the first step to the last, is shown on one car: the BMW M3 (E30). Its engine, transmission, the long shaft to the rear wheels (the driveshaft) and the differential stand one behind another, so the path of the force is a single line. It has a clutch pedal and four cylinders.',
  'Більшість сучасних авто влаштовані інакше: двигун стоїть упоперек, а сила йде на передні колеса.': 'Most modern cars are built differently: the engine sits sideways and the force goes to the front wheels.',
  'Звідки числа': 'Where the numbers come from',
  'одна крапля пального': 'one drop of fuel',
  'На один спалах на повному газі циліндр бере близько {ml} мл бензину. Крапля води з піпетки — приблизно 0,05 мл. Скільки повітря набирає циліндр — оцінка.':
    'For one flash at full throttle a cylinder takes about {ml} mL of gasoline. A drop of water from a dropper is roughly 0.05 mL. How much air the cylinder draws in is an estimate.',
  'дві тисячні секунди': 'two thousandths of a second',
  'Дев\'ять десятих суміші згоряє за {deg}° повороту колінвала після іскри. На {rpm} об/хв це {ms} мс. Кут дає модель циліндра цього двигуна.':
    'Nine tenths of the mixture burn within {deg}° of crankshaft rotation after the spark. At {rpm} rpm that is {ms} ms. The angle comes from the model of this engine’s cylinder.',
  'три таких авто': 'three of these cars',
  'Найсильніше газ тисне одразу після спалаху: на тих самих {rpm} об/хв приблизно на {bar} бар більше, ніж повітря довкола. На поршень такого діаметра це сила, що дорівнює вазі {cars} таких авто з водієм, тобто більше ніж трьох. Тиск дає та сама модель.':
    'The gas presses hardest right after the flash: at the same {rpm} rpm about {bar} bar more than the air around. On a piston this wide that is a force equal to the weight of {cars} such cars with a driver, so more than three. The pressure comes from the same model.',
  '12 обертів і трохи більше ніж три': '12 turns and a little over three',
  'Передаточне число першої передачі, помножене на число головної передачі (пари шестерень перед диференціалом), дає {first}. З п\'ятою передачею виходить {fifth}.':
    'The ratio of the first gear times that of the final drive (the pair of gears before the differential) gives {first}. With the fifth gear it comes to {fifth}.',
  'майже 9 метрів': 'almost 9 meters',
  'Зовнішнє колесо їде по колу, радіус якого більший на відстань між колесами. Тож за повне коло різниця — ця відстань, помножена на 2π: {m} м. Наскільки крутий сам поворот, не має значення.':
    'The outer wheel follows a circle whose radius is larger by the distance between the wheels. So over a full circle the difference is that distance times 2π: {m} m. How tight the turn itself is does not matter.',
  'листівка': 'a postcard',
  'На колесо припадає приблизно чверть ваги авто. Якщо тиск у шині {bar} бар, дороги торкається близько {cm} см² гуми, а листівка А6 має 155 см². Обрис плями разом із канавками протектора більший: його показує сцена «Шина». Тиск — оцінка.':
    'Each wheel carries about a quarter of the car’s weight. With {bar} bar in the tire about {cm} cm² of rubber touch the road, and an A6 postcard has 155 cm². The outline of the patch together with the grooves of the tread is larger: the “Tire” scene shows it. The pressure is an estimate.',
  'півтора літра води': 'a liter and a half of water',
  'Енергії руху авто масою {kg} кг на швидкості {v} км/год вистачить, щоб нагріти {l} л води від 20 до 100 °C.':
    'The energy of motion of a car of {kg} kg at {v} km/h is enough to heat {l} L of water from 20 to 100 °C.',
  'на снігу втричі довша': 'three times as long on snow',
  'У моделі сайту сніг тримає шину в {times} раза слабше, ніж сухий асфальт. Якщо гальмувати на межі шини, зупинка довша приблизно в стільки ж разів. А для легкого гальмування досить і снігу, тож тоді різниці майже немає.':
    'In the site’s model snow holds the tire {times} times more weakly than dry asphalt. If you brake at the limit of the tire, the stop is longer by about as much. For gentle braking even snow is enough, so then there is almost no difference.',
  'Заїзди на дорозі': 'The runs on the road',
  'На кроках про шину, пружину й гальмо показано заїзд, порахований наперед: двигун, коробку, підвіску й чотири шини розраховано разом. Метри до зупинки, швидкість авто й швидкість колеса взято просто з цього розрахунку, і в уповільненні вони ті самі.':
    'The steps of the tire, the spring and the brake show a run worked out beforehand: the engine, the transmission, the suspension and the four tires are computed together. The meters to a stop, the speed of the car and the speed of the wheel are read straight from that computation, and in slow motion they are the same.',
  'Світіння диска — ілюстрація: що більше тепла дістав диск за заїзд, то воно яскравіше. Справжній диск від однієї зупинки з 50 км/год лише теплішає. Коли колеса перестали крутитися, диск майже не гріється: тепло йде в шину й дорогу.':
    'The glow of the disc is an illustration: the more heat the disc took in the run, the brighter it is. A real disc only grows warmer from one stop from 50 km/h. Once the wheels have stopped turning the disc hardly heats at all: the heat goes into the tire and the road.',
  'Коли амортизатор прибрано, у моделі лишаються два відсотки його сили. Горб, газ і швидкості вибрали ми самі. Справжнє M3 має ABS, яка не дає колесам стати. На маршруті її вимкнено, щоб було видно блокування.':
    'With the damper taken away the model keeps two percent of its force. The bump, the gas and the speeds are our own choice. A real M3 has ABS, which keeps the wheels from locking. On the route it is off, so that you can see them lock.',
  // The controls of the first six steps (src/ui/how/controls.ts, how-keys.ts).
  'Пальне': 'Fuel',
  'ціла крапля': 'a whole drop',
  '{n} % краплі': '{n}% of a drop',
  'Ручка колінвала': 'Crankshaft handle',
  'набирає': 'draws in',
  'стискає': 'squeezes',
  'штовхає': 'pushes',
  'виганяє': 'drives out',
  'Завести': 'Start',
  'Заглушити': 'Shut off',
  'об/хв': 'rpm',
  'Запустити двигун': 'Start engine',
  'запуск': 'start',
  'Педаль зчеплення': 'Clutch pedal',
  'натиснута': 'pressed',
  'відпущена': 'released',
  'відпущена на {n} %': '{n}% released',
  'Диск': 'Disc',
  'Двигун заглух: диск притиснувся надто швидко. Зараз двигун заведеться знову, а ти відпусти педаль повільніше.':
    'The engine stalled: the disc was pressed too quickly. The engine will start again now, and you can release the pedal more slowly.',
  'оберта двигуна': 'turns of the engine',
  'оберт колеса': 'turn of the wheel',
  'Притримати ліве колесо': 'Hold the left wheel',
  'Відпустити ліве колесо': 'Let the left wheel go',
  'Ліве колесо': 'Left wheel',
  'Праве колесо': 'Right wheel',
  'Двигун і колеса крутяться разом зі звуком, тож сповільнити тут можна лише картинку: для цього є «Наочно».':
    'The engine and the wheels turn along with the sound, so only the picture can be slowed here: that is what “Readable” is for.',
  'На цьому кроці двигун крутиться сповільнено, щоб було видно кожен рух.': 'On this step the engine turns slowly, so that every movement can be seen.',
  'пів краплі': 'half a drop',
  'Разом із пальним удвічі меншає й повітря: суміш така сама, лише її вдвічі менше. Полум\'я, колір газу й довжину стрілки взято з розрахунку одного циклу цього двигуна на 3000 об/хв. Крапель пораховано наперед одинадцять, і повзунок вибирає найближчу. Коротка стрілка є й наприкінці стискання: стиснутий газ теж тисне на поршень, який іде йому назустріч. Метал перед полум\'ям зроблено прозорим.':
    'Along with the fuel the air is halved too: the mixture is the same, there is only half as much of it. The flame, the color of the gas and the length of the arrow come from one computed cycle of this engine at 3,000 rpm. Eleven drops are worked out ahead, and the slider picks the nearest. There is a short arrow at the end of the compression too: the squeezed gas also pushes on the piston, which is coming toward it. The metal in front of the flame is made transparent.',
  'педаль зчеплення': 'the clutch pedal',
  'Авто висить на підйомнику, і колеса не відчувають його ваги, тож замість неї їх злегка притримують гальма. Увімкнено четверту передачу: на ній двигун легше заглушити, ніж на першій. Проміжок біля диска намальовано більшим, ніж насправді.':
    'The car hangs on a lift and its wheels do not feel its weight, so the brakes hold them lightly instead. Fourth gear is engaged: the engine stalls in it more easily than in first. The gap beside the disc is drawn wider than it really is.',
  'притримане колесо': 'the wheel held back',
  'Диференціал ділить оберти між колесами: коли одне стоїть, друге крутиться вдвічі швидше. У диференціалі цього авто ще й труться пластини, і двигун мусить долати це тертя. Коли відпустити колесо, гальмо другого колеса вирівнює їхні оберти.':
    "The differential shares its turns between the wheels: while one stands, the other turns twice as fast. This car's differential also has friction plates, and the engine has to overcome them. When the wheel is let go, the other one's brake evens their speeds.",
  'Що спрощено': 'What is simplified',
  'усе авто': 'the whole car',
  'На підйомнику двигун повільно крутить колеса на третій передачі: так видно, які колеса він рухає. Двигуна тут не чути. Світиться шлях сили від колінвала до цих коліс. На телефоні двигун може не світитися, а деякі частини, про які маршрут не розповідав, сховано.':
    'On the lift the engine turns the wheels slowly in third gear, which shows the ones it drives. The engine is not heard here. The way of the force glows from the crankshaft to those wheels. On a phone the engine may stay unlit, and some parts the route has not spoken of are hidden.',
  // The last step: another car and the doors (src/ui/how/whole.ts, page.ts).
  'На останньому кроці замість нього можна поставити інше.': 'On the last step you can bring in another car in its place.',
  'Постав інше авто': 'Bring in another car',
  '{car}: двигун стоїть {where}, а сила йде {wheels}.': '{car}: the engine sits {where} and drives {wheels}.',
  'спереду вздовж авто': 'lengthwise at the front',
  'спереду впоперек': 'crosswise at the front',
  'посередині вздовж авто': 'lengthwise in the middle',
  'посередині впоперек': 'crosswise in the middle',
  'ззаду вздовж авто': 'lengthwise at the back',
  'ззаду впоперек': 'crosswise at the back',
  'на передні колеса': 'the front wheels',
  'на задні колеса': 'the rear wheels',
  'на всі чотири колеса': 'all four wheels',
  'Не вдалося поставити це авто.': 'This car could not be brought in.',
  'Каталоги й конструктор авто': 'The catalogues and the car builder',
  'Коробки': 'Transmissions',
  '{section}: {count}': '{section}: {count}',
  'Скласти своє авто': 'Build your own car',
  'Огляд авто': 'Car overview',
  'Увімкнути звук': 'Unmute',
};
