// English for the home page (src/home/): its lead, cards, cars and demonstrations, and the text about the models. The
// words of the menu are in UI_EN, which the home page has as every page does.
export const HOME_EN: Record<string, string> = {
  // The card about the models (src/shell/models-about.ts), which every page can open: the shell fetches it with these words
  'Модель, а не копія. Усе на сайті — розрахункові моделі механізмів: розміри, з яких вони будуються, і цифри, з якими їх звірено, взяті з даних виробника, а форма деталей схематична. Модель показує, як і чому механізм працює, але не відтворює конкретного авто до гвинтика. Це модель в інженерному сенсі, а не зменшена копія.':
    'A model, not a replica. Everything on the site is a computational model of a mechanism: the dimensions it is built from and the figures it is checked against come from manufacturer data, while the shapes of the parts are schematic. A model shows how and why a mechanism works, but does not reproduce a particular car down to the last bolt. It is a model in the engineering sense, not a scale miniature.',
  'Що рахується': 'What is computed',
  'Кінематика колінвала, клапанів, шестерень і важелів; сили інерції й вібрації; звук, синтезований із подій у циліндрах і трубах випуску без жодного запису; олива в піддоні на колі траси; трансмісія від маховика до коліс; шасі з перенесенням ваги й шинами. Цифри, графіки, звук і рух на екрані виходять із цих формул, а не з підставлених вручну таблиць.':
    'The kinematics of crankshafts, valves, gears and suspension arms; inertia forces and vibration; sound synthesized from the events in the cylinders and exhaust pipes, without a single recording; oil in the pan around a lap of the track; the drivetrain from the flywheel to the wheels; the chassis with load transfer and tires. The figures, charts, sound and motion on screen come from these formulas, not from tables filled in by hand.',
  'Що спрощено': 'What is simplified',
  '3D-модель — параметрична схема: її побудовано за кількома ключовими розмірами (діаметр і хід, колісна база, точки кріплення важелів), а форма деталей узагальнена, не скопійована із заводських креслень. Де виробник не публікує точок кріплення чи інших розмірів, узято типову геометрію. Оцінки без першоджерела так і позначено: «не звірено».':
    'The 3D model is a parametric diagram: it is built from a few key dimensions (bore and stroke, wheelbase, suspension hardpoints), and the parts have generalized shapes, not copied from factory drawings. Where the manufacturer does not publish hardpoints or other dimensions, typical geometry is used. Estimates without a primary source are marked as such: “not verified”.',
  'Звідки цифри': 'Where the numbers come from',
  'З даних виробника й першоджерел: технічних характеристик, сервісних матеріалів, наукових статей. Посилання стоять у статті кожної сторінки. Формули калібруються лише сталими, спільними для всіх двигунів і авто, без поправок під окрему цифру, тому розбіжність моделі із заводськими даними видно, а не сховано. Чого виробник не публікує, те виводиться з опублікованих цифр (наприклад, опір повітря — з максимальної швидкості) або замінюється типовим значенням, і це позначено.':
    'From manufacturer data and primary sources: specifications, service materials, research papers. The links are in each page’s article. The formulas are calibrated only with constants shared by all engines and cars, with no corrections to fit a single figure, so any mismatch between the model and the factory data is shown, not hidden. What the manufacturer does not publish is either derived from published figures (aerodynamic drag, for example, is worked out from the top speed) or taken as typical and marked.',

  // The top bar's help (src/home/home-top-bar.ts)
  'Ці клавіші працюють на сторінках розділів, де є модель.': 'These keys work on the section pages that have a model.',

  // The lead (src/home/home.ts)
  'Як працює авто: 10 кроків': 'How a car works: 10 steps',
  'Відкрити ціле авто': 'Open the whole car',
  'Двигун': 'Engine',
  'Коробка': 'Transmission',
  'Підвіска': 'Suspension',
  'Конструктори': 'Designers',
  'Зміни будь-яку цифру, і модель порахує, що з цього вийде: потужність, розгін, міцність, поведінку на дорозі. Посилання зберігає конструкцію, тож нею легко поділитися.':
    'Change any number and the model works out what comes of it: power, acceleration, strength, behavior on the road. The link keeps the design, so it is easy to share.',
  'Готові авто': 'Ready cars',
  'Відкрий авто в рентгені, а звідти перейди до будь-якого його вузла. Помаранчевим позначено двигун і ведучі колеса.':
    'Open a car in X-ray and go from there to any of its parts. The engine and the driven wheels are marked in orange.',
  'Або одразу спробуй': 'Or try one right away',
  'Інтерактивна база знань про будову автомобіля. Без записів і готових 3D-файлів: рух, звук і цифри рахує модель просто в браузері.':
    'An interactive knowledge base about how a car is built. No recordings and no ready-made 3D files: motion, sound and numbers are computed by the model right in the browser.',

  // The cards (src/home/home-cards.ts)
  'Відкрити: {item}': 'Open: {item}',
  'Ціле авто в рентгені й у справжньому розмірі. Наведи на систему, наблизь її й перейди до її розділу.':
    'The whole car in X-ray and in true size. Hover over a system, zoom in on it and go to its section.',
  'Ціле авто в рентгені й у справжньому розмірі. Торкнися системи, наблизь її й перейди до її розділу.': 'The whole car in X-ray and in true size. Tap a system, zoom in on it and go to its section.',
  'Рядні, V-подібні, опозитні й роторні, від 1 до 16 циліндрів. Заведи, послухай, постав на стенд.':
    'Inline, V, flat and rotary, from 1 to 16 cylinders. Start one, listen, put it on the dyno.',
  'Механіка, автомат, варіатор, з двома зчепленнями, кулачкова, гібрид. Перемикай передачі на столі або в авто.':
    'Manual, automatic, CVT, dual-clutch, sequential, hybrid. Shift gears on the bench or in the car.',
  'Передній, задній і повний. Постав авто на старт на сухому чи на снігу й подивись, яке рушить першим.':
    'Front-, rear- and all-wheel drive. Line the cars up on a dry road or on snow and see which one gets away first.',
  'Десять схем, від стійки Макферсон до штовхачів. Прокоти колесо через перешкоду, перевір крен і кермо.':
    'Ten layouts, from the MacPherson strut to the pushrod. Roll a wheel over a bump, check the body roll and the steering.',
  'Як мокрий і сухий картер тримають оливу біля забірника, поки авто їде коло.': 'How a wet and a dry sump keep the oil at the pickup while the car drives a lap.',
  'Компоновка, колінвал, клапани, наддув, вихлоп: потужність, момент і надійність перераховуються одразу, а двигун можна завести й послухати.':
    'Layout, crankshaft, valves, boost, exhaust: power, torque and reliability update at once, and the engine can be started and heard.',
  'Підбери передачі й зубці, а модель порахує передатні числа, міцність, синхронізатори й масу.': 'Choose the gears and their teeth, and the model works out the ratios, strength, synchronizers and mass.',
  'Постав справжньому авто інші диски, барабани, скоби чи підсилювач, а модель порахує перше й десяте гальмування, нагрів на спуску й те, яка вісь заблокується першою.':
    'Give a real car different rotors, drums, calipers or a booster, and the model works out its first and tenth stops, how hot the brakes get on a descent and which axle locks first.',
  'Дай справжньому авто інші ведучі осі, муфти й самоблоки, а модель порахує розгін на сухому й на снігу, підйом, який здолає авто з одним колесом на льоду, і чого все це коштує на поворотах.':
    'Give a real car other driven axles, clutches and limited-slip differentials, and the model works out the launch on a dry road and on snow, one wheel on ice and the price paid in corners.',
  'Збери передню й задню осі з будь-яких схем і налаштувань і подивись, що з цього вийде на дорозі.': 'Put together the front and rear axles from any layouts and settings and see what comes of it on the road.',
  'Постав у кузов справжнього авто двигун, коробку й підвіску з каталогів або своїх конструкторів і порахуй розгін, максимальну швидкість і час кола.':
    'Put an engine, a transmission and a suspension, from the catalogs or of your own design, into the body of a real car and work out acceleration, top speed and lap time.',
  'двигун': 'engine',
  'коробка': 'transmission',
  'привід': 'drivetrain',
  'підвіска': 'suspension',
  'гальма': 'brakes',
  '{parts} → авто → поїхати': '{parts} → a car → drive it',
  '2.0 турбо, рядна четвірка · механіка · передній привід': '2.0 turbo inline-four · manual · front-wheel drive',
  '3.0 бітурбо, опозитна шістка · механіка · задній привід': '3.0 twin-turbo flat-six · manual · rear-wheel drive',
  '2.3, рядна четвірка · механіка · задній привід': '2.3 inline-four · manual · rear-wheel drive',
  '2.5 турбо, опозитна четвірка · механіка · повний привід': '2.5 turbo flat-four · manual · all-wheel drive',
  '4.0, опозитна шістка · PDK · задній привід': '4.0 flat-six · PDK · rear-wheel drive',
  'Для того, хто нічого не знає про авто: десять коротких кроків від краплі пального до колеса.': 'For someone who knows nothing about cars: ten short steps from a drop of fuel to the wheel.',
  'Чому хрестовий V8 не трясе': 'Why a cross-plane V8 does not shake',
  'Макферсон на перешкоді': 'A MacPherson strut over a bump',
  'BMW M3 E30: коробка в авто': 'BMW M3 E30: the transmission in the car',
  'Олива на сліках': 'Oil on slicks',
  'Коло на Porsche 911': 'A lap in the Porsche 911',
  'Дискові, барабанні й рекуперативні. Загальмуй і подивись, яка вісь заблокується першою.':
    'Disc, drum and regenerative. Brake and see which axle locks first.',
  'Літні, всесезонні, зимові, напівсліки й шиповані: п’ять однакових авто на одному повороті. Намочи дорогу або засип її снігом і подивись, які втримаються.':
    'Summer, all-season, winter, slicks: five identical cars in one bend. Wet the road or cover it with snow and see which one holds.',
  'Один циліндр у розрізі, такт за тактом. Зсунь іскру й подивись, скільки роботи втратиться.': 'One cylinder cut open, stroke by stroke. Shift the spark and see how much work is lost.',
  'Чотири авто бачать перешкоду одночасно. Вибери швидкість, шини й дорогу та подивись, де зупиниться кожне.':
    'Four cars see an obstacle at the same moment. Choose the speed, the tires and the road and see where each one stops.',

  // The questions (src/home/home-questions.ts)
  'Питання': 'Questions',
  'Обери питання, і відкриється модель, на якій видно відповідь: рух, цифри й коротке пояснення.':
    'Pick a question, and the model that shows the answer opens: motion, numbers and a short explanation.',
  'Ще {n} питання': '{n} more',
  'Ще {n} питань': '{n} more',
  'Чому рядна четвірка вібрує?': 'Why does an inline-four vibrate?',
  'Звідки у V8 бурчання?': 'Where does the V8 rumble come from?',
  'Куди дівається олива на повороті?': 'Where does the oil go in a corner?',
  'Як олива доходить до підшипників?': 'How does oil get to the bearings?',
  'Що робить зчеплення, коли авто рушає?': 'What does the clutch do when a car pulls away?',
  'Чому автомат не глухне, коли авто стоїть?': 'Why doesn’t an automatic stall when the car is standing still?',
  'Навіщо колесам однієї осі крутитися по-різному?': 'Why do the wheels of one axle need to turn at different speeds?',
  'Чому шестерні крутяться навіть у нейтралі?': 'Why do the gears turn even in neutral?',
  'Як синхронізатор зрівнює оберти перед увімкненням передачі?': 'How does a synchronizer match the speeds before a gear engages?',
  'Чому зубці шестерень саме такої форми?': 'Why are gear teeth shaped the way they are?',
  'Чому після перемикання падають оберти?': 'Why do the revs drop after a shift?',
  'Навіщо маховику пружини всередині?': 'Why does a flywheel have springs inside?',
  'Чому авто смикається, коли різко додати газу?': 'Why does the car jerk when you step on the gas?',
  'Чому коробка виє?': 'Why does a transmission whine?',
  'Хто швидше перемикає механіку: водій чи робот?': 'Who shifts a manual faster: the driver or a robot?',
  'Як автомат робить вісім передач із чотирьох планетарних рядів?': 'How does an automatic make eight gears from four planetary sets?',
  'Від чого залежить, м’яко чи з ривком перемикає автомат?': 'What decides whether an automatic shifts smoothly or with a jolt?',
  'Як варіатор обходиться без передач?': 'How does a CVT do without gears?',
  'Навіщо коробці два зчеплення?': 'Why would a transmission need two clutches?',
  'Що відчуває водій, коли зчеплення міняються ролями?': 'What does the driver feel when the clutches trade places?',
  'Чому оберти двигуна гібрида не залежать від швидкості авто?': 'Why doesn’t a hybrid’s engine speed depend on the car’s speed?',
  'Чому мотоцикл перемикає передачі без зчеплення?': 'Why can a motorcycle shift without the clutch?',
  'Чому карданний шарнір крутить вал нерівномірно?': 'Why does a universal joint turn its shaft unevenly?',
  'Авто з яким приводом рушить на снігу першим?': 'Which drivetrain pulls away first on snow?',
  'Як авто рушає, коли одне ведуче колесо на льоду?': 'How does a car pull away with one drive wheel on ice?',
  'Куди поїде авто, якщо додати газу на повороті?': 'Where does the car go if you add gas in a corner?',
  'Яким шляхом тяга йде від двигуна до коліс?': 'How does the drive get from the engine to the wheels?',
  'До якої швидкості авто з повним приводом розганяється краще?': 'Up to what speed does a car with all-wheel drive accelerate better?',
  'Чому кермо тягне вбік на повному газі?': 'Why does the steering wheel pull to one side at full throttle?',
  'Чи рушить авто з повним приводом, коли передні колеса на льоду?': 'Will a car with all-wheel drive pull away with its front wheels on ice?',
  'Чому позашляховик застрягає з одним колесом у повітрі?': 'Why does an off-roader get stuck with one wheel in the air?',
  'Чому із заблокованим повним приводом авто впирається на крутому повороті?': 'Why does locked all-wheel drive bind in a tight turn?',
  'Навіщо позашляховику знижена передача?': 'Why does an off-roader need a low range?',
  'Чому момент ділять 41 на 59, а не навпіл?': 'Why is the torque split 41 to 59 and not in half?',
  'Коли муфта підключає другу вісь?': 'When does the coupling bring in the second axle?',
  'Як привід допомагає авто повернути?': 'How does the drivetrain help the car turn?',
  'Чому авто хилиться на повороті?': 'Why does a car lean in a corner?',
  'Чому авто клює носом на гальмах?': 'Why does a car dive when it brakes?',
  'Що робить підвіска, коли колесо наїжджає на перешкоду?': 'What does the suspension do when a wheel hits a bump?',
  'Чому авто виносить назовні повороту?': 'Why does a car run wide in a corner?',
  'Чи краще тримає жорстка підвіска на поганій дорозі?': 'Does a stiff suspension grip better on a rough road?',
  'Чому шина тримає, лише коли трохи ковзає?': 'Why does a tire grip only when it slips a little?',
  'Чому внутрішнє колесо повертає крутіше за зовнішнє?': 'Why does the inner wheel steer more than the outer one?',
  'Чому порожнє авто трясе більше, ніж завантажене?': 'Why does an empty car ride rougher than a loaded one?',
  'Чому колесо нахиляється, коли підвіска стискається?': 'Why does a wheel tilt when the suspension compresses?',
  'На якій частоті колесо починає стрибати?': 'At what frequency does a wheel start to hop?',
  'Що змінює активна підвіска на тій самій дорозі?': 'What does an active suspension change on the same road?',
  'Чому на нерозрізному мосту одне колесо нахиляє друге?': 'Why does one wheel tilt the other on a solid axle?',
  'Скільки зчеплення лишається в кожної шини на колі?': 'How much grip does each tire have left over a lap?',
  'Чому передні гальма сильніші за задні?': 'Why are the front brakes stronger than the rear ones?',
  'Чому зимові шини влітку тримають гірше?': 'Why do winter tires grip worse in summer?',
  'Чому гальма слабшають, коли перегріються?': 'Why do brakes fade when they overheat?',
  'Як нога зупиняє авто вагою понад тонну?': 'How does a foot stop a car that weighs more than a ton?',
  'Що робить ABS, коли педаль тремтить?': 'What does ABS do when the pedal shakes?',
  'Чому барабан гальмує сильніше, ніж на нього тиснуть?': 'Why does a drum brake multiply the force pressing on it?',
  'Куди тягне авто, коли праві колеса на льоду?': 'Which way does the car pull with its right wheels on ice?',
  'Куди дівається енергія, коли гальмує електромобіль?': 'Where does the energy go when an electric car brakes?',
  'Як гальмо одного колеса повертає авто на дорогу?': 'How does braking one wheel bring the car back onto the road?',
  'Коло на час': 'A lap against the clock',
  'Porsche 718 Cayman GT4 гріє шини коло за колом. Вибери тип шин, тиск і погоду й подивись, на якому колі буде найкращий час і коли гума перегріється.':
    'A Porsche 718 Cayman GT4 warms its tires lap after lap. Choose the tire type, the pressures and the weather and see on which lap the best time comes and when the rubber overheats.',
};
