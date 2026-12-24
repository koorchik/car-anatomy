// What the parts of the car answer a tap with on «How a car works»: a short name and one sentence in the words of the
// route's cards. The parts' own cards (parts-info.ts, gearbox/parts.ts and others) are written for those who came to that
// section, and speak of moments, cams and joints the route has not explained, so every part a visitor can reach on it has
// words here (tests/how-parts.test.ts).
// The last step puts other cars in the route's place, a flat six among them, so the words hold for every one of them: no
// piston goes «down» here.

import { t } from '../../i18n/t.ts';
import type { PartDictionary, PartInfo } from '../../scene/parts-registry.ts';

const gear: PartInfo = { name: t('Шестерня'), text: t('Колесо із зубцями. Мала шестерня крутить велику повільніше, зате сильніше.') };
const synchro: PartInfo = { name: t('Синхронізатор'), text: t('Вирівнює швидкість шестерні й вала, а тоді зчіплює їх. Так вмикається передача.') };
const inputShaft: PartInfo = { name: t('Первинний вал'), text: t('Вхід коробки: його крутить диск зчеплення.') };
const outputShaft: PartInfo = { name: t('Вторинний вал'), text: t('Вихід коробки: звідси обертання йде далі, до коліс.') };
const propshaft: PartInfo = { name: t('Кардан'), text: t('Довгий вал під підлогою: несе обертання від коробки до задніх коліс.') };
const crownWheel: PartInfo = { name: t('Ведене колесо'), text: t('Велика шестерня наприкінці шляху до коліс: крутиться ще повільніше й ще сильніше і несе на собі диференціал.') };
const halfshaft: PartInfo = { name: t('Піввісь'), text: t('Вал від диференціала до одного колеса.') };
const joint: PartInfo = { name: t('Шарнір піввісі'), text: t('Дає піввісі згинатися, коли колесо підстрибує, і крутитися далі.') };
const damper: PartInfo = { name: t('Амортизатор'), text: t('Гасить гойдання, яке лишає після горба пружина.') };

/** One card for several parts that are the same to a newcomer. */
const both = (keys: readonly string[], info: PartInfo): PartDictionary => Object.fromEntries(keys.map((key) => [key, info]));

/** What holds a wheel, on either axle, by the part's name in the suspension's dictionary. */
const HOLDS_WHEEL: ReadonlyArray<readonly [readonly string[], PartInfo]> = [
  [['lower-arm', 'semi-trailing-arm', 'lower-link', 'upper-link'], { name: t('Важіль підвіски'), text: t('Тримає колесо на місці й дає йому ходити вгору та вниз.') }],
  [['toe-link'], { name: t('Тяга колеса'), text: t('Не дає колесу повертатися вбік, коли воно ходить угору та вниз.') }],
  [['bush'], { name: t('Гумова втулка'), text: t('На ній хитається важіль, а гума гасить дрібне тремтіння від дороги.') }],
  [['ball-joint'], { name: t('Кульова опора'), text: t('Кулька в чашці: колесо може і ходити вгору та вниз, і повертатися за кермом.') }],
  [['top-mount'], { name: t('Верхня опора'), text: t('Гумова подушка, якою амортизатор тримається за кузов.') }],
  [['damper-piston'], { name: t('Поршень амортизатора'), text: t('Проштовхує оливу крізь вузькі отвори. Це важко, тому гойдання швидко стихає.') }],
  [['damper-oil'], { name: t('Олива амортизатора'), text: t('Повільно тече крізь вузькі отвори й так гасить гойдання.') }],
  [['bump-stop'], { name: t('Відбійник'), text: t('М\'який упор: не дає металу вдаритися об метал на великому горбі.') }],
  [['knuckle', 'steering-knuckle', 'strut-carrier'], { name: t('Кулак'), text: t('Тримає колесо. До нього сходяться всі деталі підвіски.') }],
  [['hub'], { name: t('Маточина'), text: t('До неї прикручено колесо й гальмівний диск, і разом із ними вона крутиться.') }],
  [['cv-outer', 'cv-inner'], joint],
  [['cv-boot'], { name: t('Гумовий чохол'), text: t('Тримає мастило в шарнірі й не пускає туди бруд.') }],
  [['subframe'], { name: t('Підрамник'), text: t('Міцна рама під авто: на ній тримаються важелі коліс.') }],
  [['body'], { name: t('Кузов'), text: t('Стоїть на пружинах, тож відчуває горби слабше, ніж колеса.') }],
  [['anti-roll-bar'], { name: t('Стабілізатор'), text: t('Пружний прут від колеса до колеса: не дає авто сильно нахилятися в повороті.') }],
  [['bar-link'], { name: t('Тяга стабілізатора'), text: t('З\'єднує кінець стабілізатора з колесом.') }],
  [['tie-rod'], { name: t('Рульова тяга'), text: t('Повертає колесо, коли водій крутить кермо.') }],
  [['rack'], { name: t('Рульова рейка'), text: t('Кермо рухає її вбік, а вона через тяги повертає колеса.') }],
];

export const HOW_PARTS = {
  liner: { name: t('Циліндр'), text: t('Металева труба, у якій ходить поршень.') },
  gas: { name: t('Газ у циліндрі'), text: t('Повітря з бензином, а після іскри розжарений газ. Колір показує, що з ним зараз.') },
  piston: { name: t('Поршень'), text: t('Газ штовхає його, а він через шатун крутить колінвал.') },
  rod: { name: t('Шатун'), text: t('Стрижень між поршнем і колінвалом: робить із руху туди й назад обертання.') },
  crank: { name: t('Колінвал'), text: t('Зігнутий вал: поршні штовхають його по черзі, і він крутиться.') },
  flywheel: { name: t('Маховик'), text: t('Важкий диск на кінці колінвала. До нього притискається диск зчеплення.') },
  'cyl.gas': { name: t('Газ у циліндрі'), text: t('Синій газ холодний, фіолетовий стиснутий, помаранчевий розжарений. Цятки показують, куди він рухається.') },
  head: { name: t('Головка блока'), text: t('Кришка над циліндрами. У ній стоять свічка й клапани.') },
  cover: { name: t('Клапанна кришка'), text: t('Закриває вал, що відкриває клапани, і не дає оливі витікати.') },
  cam: { name: t('Розподільчий вал'), text: t('Вал із виступами: вони по черзі натискають на клапани й відкривають їх.') },
  chain: { name: t('Привод розподільчого вала'), text: t('Зв\'язує його з колінвалом, тож кожен клапан відкривається саме вчасно.') },
  valveIn: { name: t('Впускний клапан'), text: t('Дверцята для повітря: відкриваються, коли циліндр набирає нову порцію.') },
  valveEx: { name: t('Випускний клапан'), text: t('Дверцята для відпрацьованого газу: крізь них поршень його виганяє.') },
  spring: { name: t('Клапанна пружина'), text: t('Закриває клапан, щойно вал перестає на нього натискати.') },
  phaser: { name: t('Регулятор вала'), text: t('Трохи повертає розподільчий вал, щоб клапани відкривалися раніше або пізніше.') },
  'cam-switch': { name: t('Перемикач клапанів'), text: t('Змінює, наскільки широко відкриваються клапани: для спокійної їзди менше, для швидкої більше.') },
  coil: { name: t('Котушка запалювання'), text: t('Робить струм для іскри. Кожен циліндр має свою.') },
  block: { name: t('Блок циліндрів'), text: t('Литий корпус двигуна: у ньому стоять циліндри, і він тримає колінвал.') },
  sump: { name: t('Піддон'), text: t('Тут збирається олива, а насос жене її звідси до всього, що треться.') },
  pulley: { name: t('Шків'), text: t('Колесо на кінці колінвала: крутить ремінь.') },
  belt: { name: t('Ремінь'), text: t('Бере обертання від колінвала й крутить генератор.') },
  alternator: { name: t('Генератор'), text: t('Робить електрику для авто й заряджає акумулятор. Його крутить ремінь від двигуна.') },
  intake: { name: t('Впускний колектор'), text: t('Труби, якими повітря заходить у циліндри.') },
  header: { name: t('Випускний колектор'), text: t('Труби, якими відпрацьований газ виходить із циліндрів.') },
  turbo: { name: t('Турбіна'), text: t('Відпрацьований газ крутить у ній колесо, а воно заганяє в циліндри більше повітря.') },
  ...both(['charge-pipe', 'car.charge-pipe'], { name: t('Труба від турбіни'), text: t('Несе стиснене нею повітря до двигуна.') }),
  'car.clutch-disc': { name: t('Диск зчеплення'), text: t('Сидить на валу коробки. Притиснутий до маховика, він передає обертання двигуна далі, а відсунутий не передає.') },
  'car.clutch-plate': { name: t('Натискний диск'), text: t('Сильна пружина притискає ним диск зчеплення до маховика, а педаль відводить його назад.') },
  'gbx-input': inputShaft,
  'gbx-ta-input': inputShaft,
  'gbx-gear-fixed': gear,
  'gbx-gear-loose': gear,
  'gbx-ta-gear-fixed': gear,
  'gbx-ta-gear-loose': gear,
  'gbx-synchro-hub': synchro,
  'gbx-synchro-sleeve': synchro,
  'gbx-synchro-strut': synchro,
  'gbx-blocker-ring': synchro,
  'gbx-dog-ring': synchro,
  'gbx-ta-synchro-hub': synchro,
  'gbx-countershaft': { name: t('Проміжний вал'), text: t('Несе по шестерні для кожної передачі й крутиться разом із первинним валом.') },
  'gbx-mainshaft': outputShaft,
  'gbx-ta-output': outputShaft,
  'gbx-axle-prop-front': propshaft,
  'gbx-axle-prop-rear': propshaft,
  'gbx-axle-pinion': { name: t('Ведуча шестерня'), text: t('Мала шестерня на кінці кардана. Вона крутить велике ведене колесо.') },
  'gbx-axle-crown': crownWheel,
  'gbx-final-drive': crownWheel,
  'gbx-axle-spider': { name: t('Сателіти'), text: t('Маленькі шестерні всередині диференціала. Завдяки їм одне колесо може обганяти друге.') },
  'gbx-axle-plates': { name: t('Диски самоблока'), text: t('Труться між собою і не дають одному колесу надто обігнати друге.') },
  'gbx-axle-side-gear': { name: t('Шестерня піввісі'), text: t('Віддає обертання одному з коліс.') },
  'gbx-halfshaft': halfshaft,
  'gbx-cv-joint': joint,
  'gbx-case': { name: t('Корпус коробки'), text: t('Металевий ящик, що тримає вали й оливу для шестерень.') },
  'gbx-extension': { name: t('Хвіст коробки'), text: t('Задня частина корпуса, з якої виходить вторинний вал.') },
  'gbx-bellhousing': { name: t('Корпус зчеплення'), text: t('З\'єднує двигун із коробкою. Усередині маховик і зчеплення.') },
  'gbx-output-flange': { name: t('Кінець вторинного вала'), text: t('До цього диска прикручено кардан.') },
  'gbx-shift-tower': { name: t('Опора важеля'), text: t('Звідси рух важеля йде всередину коробки.') },
  'gbx-shift-lever': { name: t('Важіль передач'), text: t('Ним водій вибирає передачу.') },
  'gbx-fork': { name: t('Вилка'), text: t('Коли водій рухає важіль, вона зсуває кільце, яке вмикає передачу.') },
  'gbx-rail': { name: t('Стрижень вилки'), text: t('Рухається за важелем водія й веде за собою вилку.') },
  'gbx-bearing': { name: t('Підшипник'), text: t('Кільце з кульками або роликами: вал у ньому крутиться легко й не хитається.') },
  ...both(['gbx-reverse-idler', 'gbx-ta-reverse-idler'], { name: t('Шестерня заднього ходу'), text: t('Стає між двома іншими, і вихід коробки крутиться навпаки: авто їде назад.') }),
  'gbx-axle-flex-disc': { name: t('Гумова муфта'), text: t('М\'яке з\'єднання коробки з карданом: гасить ривки.') },
  'gbx-axle-ujoint': { name: t('Карданний шарнір'), text: t('Дає довгому валу згинатися й крутитися далі.') },
  'gbx-axle-centre-bearing': { name: t('Опора кардана'), text: t('Тримає довгий вал посередині, щоб він не тремтів.') },
  'gbx-axle-housing': { name: t('Зовнішній корпус'), text: t('Стоїть нерухомо довкола диференціала й тримає оливу, у якій крутяться шестерні.') },
  ...both(['gbx-axle-case', 'gbx-diff-case'], { name: t('Корпус диференціала'), text: t('Крутиться разом із веденим колесом, а маленькі шестерні ділять оберти між колесами авто.') }),
  ...Object.fromEntries(
    ['front', 'rear'].flatMap((axle) => [
      [`susp.${axle}.halfshaft`, halfshaft],
      [`susp.${axle}.wheel`, { name: t('Колесо'), text: t('Металевий диск, на якому сидить шина. Його крутить піввісь або сама дорога.') }],
      [`susp.${axle}.tyre`, { name: t('Шина'), text: t('Єдине, чим авто торкається дороги.') }],
      [`susp.${axle}.spring`, { name: t('Пружина'), text: t('Стискається на горбі, щоб кузов лишався спокійним.') }],
      [`susp.${axle}.strut`, damper],
      [`susp.${axle}.damper`, damper],
      [`susp.${axle}.damper-rod`, damper],
      [`susp.${axle}.caliper`, { name: t('Супорт'), text: t('Стискає колодками диск, коли водій натискає педаль гальма.') }],
      [`susp.${axle}.brake-disc`, { name: t('Гальмівний диск'), text: t('Крутиться разом із колесом. Колодки труться об нього, і рух стає теплом.') }],
      ...HOLDS_WHEEL.flatMap(([keys, info]) => keys.map((key) => [`susp.${axle}.${key}`, info] as const)),
    ]),
  ),
  'car.body': { name: t('Кузов'), text: t('Оболонка авто. Тут вона спрощена: показує, що де стоїть.') },
  'car.bulkhead': { name: t('Перегородка'), text: t('Відділяє двигун від салону: не пускає туди жар і шум.') },
  'car.bonnet': { name: t('Капот'), text: t('Закриває місце, де стоїть двигун.') },
  'car.engine-lid': { name: t('Кришка двигуна'), text: t('Закриває місце, де стоїть двигун.') },
  'car.exhaust-pipe': { name: t('Вихлопна труба'), text: t('Виводить відпрацьований газ двигуна назовні.') },
  'car.catalyst': { name: t('Каталізатор'), text: t('Очищує відпрацьований газ від найшкідливішого.') },
  'car.muffler': { name: t('Глушник'), text: t('Робить вихлоп тихішим.') },
  'car.radiator': { name: t('Радіатор'), text: t('У ньому повітря остуджує рідину, що забирає тепло двигуна.') },
  'car.coolant-hose': { name: t('Шланг радіатора'), text: t('Ним рідина ходить між двигуном і радіатором.') },
  'car.intercooler': { name: t('Охолоджувач повітря'), text: t('Остуджує повітря від турбіни, щоб у циліндри його вмістилося більше.') },
  ...both(['car.fuel-tank', 'car.fuel-tank-front'], { name: t('Паливний бак'), text: t('Тут запас бензину, а насос усередині жене його до двигуна.') }),
  'car.fuel-line': { name: t('Паливна трубка'), text: t('Веде бензин із бака до двигуна.') },
} satisfies PartDictionary;
