// English for the oil sump page, the lap and the lubrication controls: Ukrainian source text to English.
export const LUBRICATION_EN: Record<string, string> = {
  // The test circuit (src/data/vehicle-names.ts)
  'Тестове коло': 'Test circuit',
  'Пряма старт-фініш': 'Start-finish straight',
  'Шпилька': 'Hairpin',
  'Шикана': 'Chicane',
  'Слалом': 'Slalom',
  'Швидка дуга': 'Fast sweeper',
  'Задня пряма з горбом': 'Back straight with a crest',
  'Карусель': 'Carousel',
  'Правий': 'Right-hander',
  // Designer controls, figures and diagnosis (src/ui/designer/params.ts, src/designer/*.ts)
  'Картер': 'Sump',
  'Мокрий': 'Wet',
  'З перегородками': 'Baffled',
  'Інтегрований сухий': 'Integrated dry',
  'Сухий': 'Dry',
  'Як олива повертається до насоса. Сухий картер дає мілкий піддон і нижчий колінвал, менше втрат на розбризкування оливи, але важчий. Мокрий найпростіший, але на треку забірник може опинитися над оливою. Перегородки й відкачування головок тримають оливу біля забірника.':
    'How the oil gets back to the pump. A dry sump gives a shallow pan and a lower crank and loses less to oil churned by the crank, but weighs more. A wet sump is simplest, but on track its pickup can end up above the oil. Baffles and head scavenging keep the oil at the pickup.',
  'л': 'L',
  'Більше оливи дає глибший піддон: колінвал стоїть вище, зате на виражах забірнику є з чого брати. У сухого картера олива живе в баку, тому висота від неї не залежить.':
    'More oil needs a deeper pan, so the crank sits higher, but the pickup has more to draw from in long corners. A dry sump keeps its oil in the tank, so its height does not depend on it.',
  'Колінвал над дном піддона': 'Crank over the pan floor',
  '{mm} мм': '{mm} mm',
  'Бак оливи': 'Oil tank',
  'Оливи в піддоні': 'Oil in the pan',
  'Маса мащення': 'Lubrication mass',
  '+{kg} кг': '+{kg} kg',
  'Висота колінвала над дном піддона': 'Crank height over the pan floor',
  'Об’єм оливи': 'Oil capacity',
  'Глибокий піддон': 'Deep oil pan',
  'Вісь колінвала стоїть на {mm} мм над дном піддона: двигун доведеться посадити вище, або піддон зачепить дорогу.':
    'The crank axis is {mm} mm above the pan floor: the engine has to sit higher, or the pan will hit the road.',
  'Менше оливи або сухий картер з окремим баком.': 'Less oil, or a dry sump with a separate tank.',
  'Замало оливи': 'Too little oil',
  'Навіть на прямій на межі обертів забірник лише на {mm} мм під оливою: решта в головках і на стінках.':
    'Even on a straight at the rev limit the pickup is only {mm} mm under the oil: the rest is in the heads and on the walls.',
  'Більше оливи, глибший піддон або сухий картер.': 'More oil, a deeper pan or a dry sump.',
  // The bearing failure (src/designer/reliability.ts)
  'Голодування вкладишів': 'Bearing oil starvation',
  'Олива не доходить до шатунних шийок, коли тиск у магістралі падає нижче потрібного.': 'Oil does not reach the crankpins when the gallery pressure falls below what they need.',
  'Більше оливи, перегородки в піддоні або сухий картер.': 'More oil, baffles in the pan or a dry sump.',
  'Провернуло шатунний вкладиш: олива не дійшла до підшипника.': 'A rod bearing spun: the oil did not reach it.',
  'Інший картер, шини чи олива цьому двигуну вже не допоможуть: спершу ремонт.': 'Another sump, tires or oil level won’t help this engine now: repair it first.',
  // The car selection (src/data/sump-cars.ts)
  'Заводський мокрий картер великого V8: багато оливи, але й багато її в обігу на високих обертах.': 'The factory wet sump of a big V8: plenty of oil, but plenty of it in circulation at high revs too.',
  'Опозитний мокрий картер: на довгому повороті олива збирається в головці на зовнішньому боці.': 'A boxer’s wet sump: in a long corner the oil collects in the head on the outside.',
  'Поперечний двигун: у повороті олива тече вздовж колінвала, а на гальмуванні поперек піддона.': 'A transverse engine: in a corner the oil runs along the crank, under braking across the pan.',
  'Інтегрований сухий картер 9A1: олива в самому двигуні, але ступені відкачування забирають її з головок.': 'The 9A1’s integrated dry sump: the oil stays in the engine, but scavenge stages pull it out of the heads.',
  'Сухий картер з окремим баком. Двигун стоїть шківом назад, тож гальмування жене оливу до маховика.': 'A dry sump with a separate tank. The engine sits pulley rearward, so braking drives the oil toward the flywheel.',
  'Інтегрований сухий картер, як у Cayman, але двигун стоїть за задньою віссю шківом назад, тож гальмування жене оливу до маховика.': 'An integrated dry sump, as in the Cayman, but the engine sits behind the rear axle pulley rearward, so braking drives the oil toward the flywheel.',
  'Шестиступінчастий сухий картер з окремим відкачуванням кожного відсіку колінвала.': 'A six-stage dry sump that scavenges every crank bay separately.',
  'Інтегрований сухий картер, як у Cayman S, але на 4,0-літровому двигуні, що крутиться до 8000 об/хв, і на ширших шинах.': 'An integrated dry sump, as in the Cayman S, but on a 4.0-liter engine that revs to 8,000 rpm, and on wider tires.',
  // Parts of the page's 3D (src/scene/lubrication/parts.ts)
  'Олива в піддоні': 'Oil in the pan',
  'На гальмуванні й у поворотах олива відкочується до стінки піддона, а її поверхня нахиляється і хлюпає. Якщо вона відійде від сітки забірника, насос засмокче повітря.':
    'Under braking and in corners the oil runs to one wall of the pan, and its surface tilts and sloshes. If it leaves the pickup screen, the pump draws air.',
  'Перегородка заводського піддона': 'Factory pan baffle',
  'Невисокі стінки навколо колодязя з вирізами. Вони гасять хлюпання і трохи затримують оливу біля забірника, але в довгому повороті олива все одно переливається через них.':
    'Low walls with cut-outs round the well. They calm the sloshing and hold the oil by the pickup for a moment, but in a long corner it still spills over them.',
  'Коробка навколо забірника': 'Box round the pickup',
  'Трековий піддон тримає оливу біля забірника в закритій коробці. Олива заходить усередину крізь дверцята, а назовні виходить лише щілинами, тож коробка лишається повною довше за поворот.':
    'A track pan keeps the oil by the pickup in a closed box. Oil comes in through trap doors and leaks out only through gaps, so the box stays full longer than a corner lasts.',
  'Дверцята перегородки': 'Trap door',
  'Пластинки на завісах, що відкриваються лише всередину коробки. Коли олива набігає на стінку, вони пропускають її до забірника, а коли вона відкочується назад, закриваються.':
    'Hinged flaps that open only into the box. When the oil surges against the wall they let it through to the pickup, and when it runs back they close.',
  'Сітка від розбризкування': 'Windage screen',
  'Сітка між колінвалом і оливою. Вона знімає краплі, які відкидають противаги, і не дає валу збивати оливу в піну. Це дає трохи потужності на високих обертах і менше повітря в оливі.':
    'A screen between the crank and the oil. It strips the drops the counterweights throw and keeps the crank from whipping the oil into foam: a little more power at high revs and less air in the oil.',
  'Скребок колінвала': 'Crank scraper',
  'Пластина за кілька міліметрів від противаг. Вона знімає оливу, яку вал тягне за собою, і відправляє її в піддон.':
    'A blade a few millimeters off the counterweights. It strips the oil the crank drags round with it and sends it down to the pan.',
  'Камера відділення повітря': 'Deaeration chamber',
  'Сюди ступені відкачування зганяють спінену оливу з головок і картера. Олива закручується, повітря виходить, і насос тиску бере вже чисту оливу.':
    'The scavenge stages send the foamy oil from the heads and the crankcase here. It swirls, the air escapes, and the pressure stage draws clean oil.',
  'Відкачування з головок': 'Head scavenging',
  'Окремі ступені насоса висмоктують оливу з головок. Без них олива в повороті збирається в головці на зовнішньому боці й повертається в піддон занадто повільно.':
    'Separate pump stages suck the oil out of the heads. Without them, in a corner the oil collects in the outer head and returns to the pan too slowly.',
  'Олива в головці': 'Oil in the head',
  'Частина оливи завжди в дорозі: у головках, на стінках картера, у каналах. На високих обертах її більше, а в піддоні відповідно менше.':
    'Some of the oil is always on its way: in the heads, on the crankcase walls, in the passages. At high revs there is more of it, and so less in the pan.',
  'Рівень у баку': 'Tank level',
  'Скільки оливи в баку сухого картера. Вихід знизу по центру бака, тому нахил оливи в баку насосу не страшний, поки рівень не впаде майже до дна.':
    'How much oil the dry sump’s tank holds. Its outlet is at the bottom center, so the oil tilting in the tank does not bother the pump until the level falls almost to the bottom.',
  'Акумулятор оливи': 'Oil accumulator',
  'Циліндр з поршнем: з одного боку олива, з другого стиснене повітря. Поки тиск у магістралі високий, він набирає оливу, а коли тиск падає, віддає її назад. Рятує на короткі провали, але не на довгі.':
    'A cylinder with a piston: oil on one side, compressed air on the other. While the gallery pressure is high it takes oil in, and when the pressure drops it gives it back. It saves short dips, not long ones.',
  'Висота колінвала': 'Crank height',
  'Відстань від осі колінвала до найнижчої точки піддона. Що глибший піддон, то вище доводиться ставити двигун. Сухий картер дозволяє посадити його нижче.':
    'From the crank axis to the lowest point of the pan. The deeper the pan, the higher the engine has to sit. A dry sump lets it sit lower.',
  // The page's article (src/ui/sump/article.ts)
  'Олива має дійти до вкладишів і на прямій, і в повороті на 1,3 g. Що станеться з нею в піддоні, залежить від того, як вона повертається до насоса.':
    'Oil has to reach the bearings on a straight and in a 1.3 g corner alike. What it does in the pan depends on how it gets back to the pump.',
  'Мокрий картер': 'Wet sump',
  'Олива лежить у піддоні під колінвалом, а насос бере її крізь сітку забірника на дні. На гальмуванні й у поворотах поверхня нахиляється так, щоб стояти поперек відчутої сили тяжіння: при 1 g на 45°, при 1,3 g на 52°. Олива ще й хлюпає з власною частотою, близько одного коливання на секунду в піддоні V8. Коли поверхня відходить від сітки, насос засмоктує повітря.':
    'The oil lies in the pan under the crank, and the pump draws it through the pickup screen at the bottom. Under braking and in corners the surface tilts to stand square to the felt gravity: 45° at 1 g, 52° at 1.3 g. The oil also sloshes at its own frequency, about once a second in a V8’s pan. When the surface leaves the screen, the pump sucks air.',
  'Мокрий з перегородками': 'Baffled wet sump',
  'Трековий піддон замикає забірник у коробці з дверцятами, що відкриваються лише всередину. Олива забігає в коробку і там лишається, поки поворот не стане довшим за кілька секунд. Сітка над оливою не дає колінвалу збивати її в піну, а скребок знімає оливу з противаг.':
    'A track pan shuts the pickup in a box with trap doors that open only inward. Oil runs into the box and stays there unless a corner lasts longer than a few seconds. A screen over the oil keeps the crank from whipping it into foam, and a scraper strips oil off the counterweights.',
  'Інтегрований сухий картер': 'Integrated dry sump',
  'Олива живе в самому двигуні, але окремі ступені насоса відкачують її з головок і картера до камери, де з неї виходить повітря. Так зроблено в Porsche 9A1: головки опозитного двигуна не тримають оливу на зовнішньому боці повороту. Майстри LN Engineering усе ж називають таку систему функціонально мокрою, а Cayman GT4 RS отримав окремий бак саме через перевантаження.':
    'The oil lives in the engine itself, but separate pump stages scavenge it from the heads and the crankcase into a chamber where the air escapes. The Porsche 9A1 works like this, so the boxer’s heads don’t hold oil on the outside of a corner. LN Engineering still calls such a system functionally wet, and the Cayman GT4 RS got a separate tank precisely because of the g-loads.',
  'Сухий картер': 'Dry sump',
  'Піддон мілкий: кілька ступенів відкачування одразу забирають з нього оливу в окремий бак, де відділяється повітря. Насос тиску бере оливу з дна бака, тож нахил йому не страшний. Двигун можна посадити нижче, а колінвал менше б’є по оливі. Ціна в масі, складності й вартості.':
    'The pan is shallow: several scavenge stages take the oil out of it at once into a separate tank, where the air separates. The pressure stage draws from the bottom of the tank, so tilting doesn’t bother it. The engine can sit lower, and the crank churns less oil. The price is weight, complexity and cost.',
  'Олива в дорозі': 'Oil on its way',
  'Оливи з фільтром {litres} л: оцінка за об’ємом двигуна.': 'Oil with the filter: {litres} L, an estimate from the displacement.',
  'Оливи з фільтром {litres} л: цифру не звірено з документом виробника.': 'Oil with the filter: {litres} L, not checked against a document from the maker.',
  'Оливи з фільтром {litres} л.': 'Oil with the filter: {litres} L.',
  'Де в заводському піддоні стоїть колодязь, не звірено.': 'Where the well sits in the factory pan is not verified.',
  'Частина оливи завжди в головках, на стінках і в каналах. На високих обертах насос гонить її більше, тому в піддоні лишається менше: у великого V8 в дорозі близько 1,8 л, а на гальмуванні й у поворотах до трьох. Через це низький рівень оливи на треку небезпечніший, ніж здається на стоянці.':
    'Some of the oil is always in the heads, on the walls and in the passages. At high revs the pump moves more of it, so less stays in the pan: in a big V8 about 1.8 liters are on their way, and up to three under braking and in corners. That makes a low oil level more dangerous on track than it looks when parked.',
  'Шини й довгі повороти': 'Tires and long corners',
  'Дорожні спортивні шини тримають 1,0–1,15 g, напівсліки 1,1–1,3 g. Для сліків без притискної сили називають і 1,4–1,8 g, але в тестах одного авто коло на них лише на 3 % швидше, ніж на напівсліках. Тому сліки тут тримають 1,35 g. Заводський мокрий картер розрахований на перше: GM продає Camaro ZL1 1LE з мокрим картером для трек-днів на шинах 1,10 g, а BMW обіцяє подачу оливи до 1,4 g лише для S65 з двосекційним піддоном і окремим насосом повернення.':
    'Sporty street tires grip at 1.0–1.15 g, semi-slicks at 1.1–1.3 g. For slicks without downforce 1.4–1.8 g is quoted too, but in tests of one car they lap only 3% faster than semi-slicks. So slicks grip at 1.35 g here. A factory wet sump is built for the first: GM sells the Camaro ZL1 1LE with a wet sump for track days on 1.10 g tires, and BMW promises oil supply up to 1.4 g only for the S65, with a two-section pan and a return pump of its own.',
  'На сліках олива піднімається стінкою вище за фланець піддона, до противаг. Колінвал зриває її на стінки картера, і поки вона стікає назад, у піддоні її бракує: забірник на мить оголюється, хоча оливи в двигуні вистачає, а без літра оголюється надовго. У цій моделі двигун, що стоїть уздовж авто, голодує насамперед на різкому гальмуванні, бо схематичний колодязь широкий, на всю ширину піддона, але короткий. Поперечний двигун з тієї самої причини голодує в поворотах. У справжніх піддонах колодязь часто вужчий, тож довгий поворот небезпечний і для поздовжнього двигуна. Тому Porsche ставить на 718 GT4 RS і Spyder RS окремий бак із сімома ступенями відкачування. Інтегрований сухий картер у моделі з повною оливою тримає й на сліках, а провали в нього з’являються лише в деяких двигунів, коли оливи менше. Скільки секунд і за якого перевантаження голодує конкретний піддон, виробники не публікують, тому межі в моделі задано за цими опорами.':
    'On slicks the oil climbs the pan’s wall past the flange and up to the counterweights. The crank strips it off onto the crankcase walls, and while it runs back down the pan is short of it: the pickup uncovers for a moment although the engine has enough oil, and for long when it is a liter short. In this model an engine that sits along the car starves first under hard braking, because the schematic well is as wide as the pan but short. A transverse engine starves in corners for the same reason. In real pans the well is often narrower, so a long corner is dangerous for a lengthwise engine too. That is why Porsche gives the 718 GT4 RS and Spyder RS a separate tank with seven scavenge stages. In the model an integrated dry sump with full oil holds even on slicks, and dips only in some engines when the oil is low. Makers don’t publish how many seconds at what g-load a given pan starves, so the model’s limits are set by these reference points.',
  'Чому падає тиск і що буде з вкладишами': 'Why the pressure drops and what happens to the bearings',
  'Олива заходить у свердління колінвала на корінній шийці й мусить дійти до осі проти відцентрового тиску в самому свердлінні. Що вищі оберти й більша шийка, то більший потрібен тиск: для шийки 65 мм на 6000 об/хв це близько 1,7 бар плюс запас плівки. Повітря в оливі знижує тиск на свою частку. Коли тиску замало, вкладиш ще частку секунди працює на оливі в зазорі, а потім метал торкається металу. Гідрокомпенсатори відчувають це трохи згодом, коли повітря дійде до них магістраллю.':
    'Oil enters the crank’s drilling at the main journal and has to reach the axis against the centrifugal pressure in the drilling itself. The higher the revs and the bigger the journal, the more pressure it takes: about 1.7 bar plus a film margin for a 65 mm journal at 6000 rpm. Air in the oil lowers the pressure by its own share. With too little pressure a bearing runs for a fraction of a second on the oil left in its clearance, then metal touches metal. Hydraulic lifters feel it a little later, when the air reaches them along the gallery.',
  'Циліндр з поршнем і стисненим повітрям набирає оливу, поки тиск високий, і віддає її, коли тиск падає. 3-квартовий Accusump між 5 і 2 бар віддає близько 0,76 л: великому V8 цього вистачає на пів секунди, малому двигуну на дві. Рятує від коротких провалів, але не від довгих поворотів.':
    'A cylinder with a piston and compressed air takes oil in while the pressure is high and gives it back when it drops. A 3-quart Accusump gives about 0.76 L between 5 and 2 bar: half a second for a big V8, two seconds for a small engine. It saves short dips, not long corners.',
  'Колодязь спереду чи ззаду': 'Well at the front or the rear',
  'Глибока частина піддона стоїть там, де дозволяє кузов. Задній колодязь першим відкривається на гальмуванні, передній на розгоні. Перемикач «Колодязь піддона» показує, як це змінює провали на тому самому колі.':
    'The deep part of the pan sits where the body allows. A rear well is the first to uncover under braking, a front one under acceleration. The «Pan well» switch shows how that changes the dips on the same lap.',
  'Коло тут канонічне для всього сайту: у поворотах, на розгоні й гальмуванні вага переходить між колесами, а шина Magic Formula дає тим менше зчеплення на кілограм навантаження, чим сильніше її притиснуто. Траса складена з постійних дуг і прямих, перемикання миттєві, а двигун, якого немає серед авто сторінки (з каталогу чи конструктора), їде в умовному авто без перенесення ваги. Форма піддона схематична, а сталі перегородок, відкачування й зносу оцінено з порядку величини і налаштовано лише глобально. Тому модель показує механізм і порядок систем, а не точні секунди для конкретного авто. Знос показано смугою: скільки кіл приблизно витримають вкладиші.':
    'The lap here is the site’s canonical one: in corners, under acceleration and under braking weight moves between the wheels, and a Magic Formula tire grips less per kilogram of load the harder it is pressed down. The circuit is made of constant arcs and straights, shifts are instant, and an engine that is not among the page’s cars (from the catalog or the designer) laps in a generic car without load transfer. The pan’s shape is schematic, and the constants of the baffles, scavenging and wear are estimated from orders of magnitude and tuned only globally. So the model shows the mechanism and the order of the systems, not exact seconds for a given car. Wear is shown as a band: roughly how many laps the bearings will last.',
  // Instruments (src/ui/sump/gauges.ts)
  'Манометр тиску оливи': 'Oil pressure gauge',
  'Діаграма перевантажень: гальмування й розгін угору-вниз, повороти вліво-вправо': 'g-g diagram: braking and acceleration up and down, corners left and right',
  'Мапа кола з автомобілем': 'Map of the lap with the car',
  'Тиск оливи і перевантаження за останні 20 секунд': 'Oil pressure and g-load over the last 20 seconds',
  'тиск, бар': 'pressure, bar',
  'олива на сітці': 'oil at the screen',
  // The page (src/ui/sump/sump-page.ts, src/ui/engines/sump-host.ts)
  'знос незначний': 'wear negligible',
  'сотні кіл': 'hundreds of laps',
  'десятки кіл': 'tens of laps',
  'кілька кіл': 'a few laps',
  'не доїде коло': 'won’t finish a lap',
  'гальмування': 'braking',
  'поворот': 'cornering',
  'розгін': 'accelerating',
  'горб': 'crest',
  'Спереду': 'Front',
  'Посередині': 'Middle',
  'Ззаду': 'Rear',
  'заводський': 'factory',
  'Двигун і автомобіль': 'Engine and car',
  'Шини': 'Tires',
  'Повно': 'Full',
  'Мінімум (−1 л)': 'Minimum (−1 L)',
  'Нижче мінімуму (−2 л)': 'Below minimum (−2 L)',
  'Колодязь піддона': 'Pan well',
  'Те саме коло з іншим картером': 'The same lap with another sump',
  'Найгірші моменти кола': 'Worst moments of the lap',
  'Поїхали': 'Go',
  'Швидкість програвання': 'Playback speed',
  'Звук': 'Sound',
  'З початку': 'Restart',
  'Ресурс вкладишів': 'Bearing life',
  'Вкладиші цього двигуна. Інший картер, шини чи олива їх не відновлюють, лише ремонт; інший двигун приходить з новими.': 'This engine’s bearings. Another sump, tires or oil level doesn’t restore them, only a repair does; another engine comes with new ones.',
  'Вкладиші': 'Bearings',
  'Тиск оливи': 'Oil pressure',
  'Перевантаження': 'g-load',
  'Коло': 'Lap',
  'Останні 20 секунд': 'Last 20 seconds',
  'Свій з конструктора: {name}': 'Your own from the designer: {name}',
  '{car} · {sump} · {mass} кг': '{car} · {sump} · {mass} kg',
  '{car} · {sump} · {mass} кг з водієм': '{car} · {sump} · {mass} kg with driver',
  'Рахую коло…': 'Working out the lap…',
  'Мін. тиск, бар': 'Min. pressure, bar',
  'Нижче потрібного, с': 'Below need, s',
  'Вкладиші витримають': 'Bearings last',
  'Шини: {tyre}, олива: {oil}. Кіл до поломки модель дає лише за порядком величини.': 'Tires: {tyre}, oil: {oil}. The model gives laps to failure only as an order of magnitude.',
  'мінімум за щупом': 'dipstick minimum',
  'на літр нижче мінімуму': 'a liter under the minimum',
  'повно': 'full',
  'Тиск ніде не падає нижче потрібного.': 'The pressure never falls below the need.',
  '{sector}, {phase}: {s} с нижче потрібного, до {p} бар': '{sector}, {phase}: {s} s below the need, down to {p} bar',
  'між поворотами': 'between corners',
  'Показати': 'Show',
  'Відремонтувати': 'Repair',
  'Пауза': 'Pause',
  '{rpm} об/хв, {gear}-а': '{rpm} rpm, gear {gear}',
  '{v} км/год': '{v} km/h',
  'Тиск {p} бар · потрібно не менше {need}': 'Pressure {p} bar · needs at least {need}',
  'У баку {tank} л · у головках {heads} · на стінках {walls}': 'In the tank {tank} L · in the heads {heads} · on the walls {walls}',
  'У піддоні {pan} л · у головках {heads} · на стінках {walls}': 'In the pan {pan} L · in the heads {heads} · on the walls {walls}',
  'Насос тиску бере оливу з дна бака': 'The pressure stage draws from the bottom of the tank',
  'Забірник хапає повітря': 'The pickup is drawing air',
  'Забірник під оливою на {mm} мм': 'Pickup {mm} mm under the oil',
  'Вісь колінвала над дном піддона: {mm} мм': 'Crank axis over the pan floor: {mm} mm',
  'Тиск нижче потрібного': 'Pressure below the need',
  'Вкладиші без плівки оливи': 'Bearings without an oil film',
  'До гідрокомпенсаторів дійшла олива з повітрям: на справжньому двигуні вони просідають': 'Aerated oil has reached the hydraulic lifters: in a real engine they would bleed down',
  'Акумулятор віддає оливу': 'The accumulator gives oil',
  'Тиск оливи нижче потрібного': 'Oil pressure below the need',
  // The designer's track widget (src/ui/designer/track-widget.ts)
  'На треку': 'On track',
  'Перевірити на треку': 'Try it on track',
  'тиск тримається': 'pressure holds',
  'короткі провали до {s} с': 'short dips up to {s} s',
  'голодування: вкладиші витримають {band}': 'starving: the bearings last {band}',
  // The lap's gearbox under the car (src/ui/sump/sump-page.ts, stage K7)
  'Модель кола: точкова маса з перенесенням ваги, шиною Magic Formula й опором руху цього авто, перемикання без втрати часу.': 'Lap model: a point mass with load transfer, a Magic Formula tire and this car’s road load; shifts take no time.',
  'Модель кола: точкова маса без перенесення ваги, бо в умовного авто немає центру мас і колії, перемикання без втрати часу.': 'Lap model: a point mass without load transfer, since the generic car has no center of mass or track width; shifts take no time.',
  'Що тут із підвіскою': 'What the suspension does here',
  'Те саме місце на колі авто': 'The same place on the car’s lap',
  'Ціле авто на тому самому місці траси, на його заводських шинах': 'The whole car at the same place of the track, on its factory tires',
  'Те саме місце кола на сцені «Коло» підвісок, на тих самих шинах': 'The same place of the lap in the suspensions’ “Lap” scene, on the same tires',
  'Максимальна швидкість {kmh} км/год ({gear}-а передача).': 'Top speed {kmh} km/h (gear {gear}).',
  'На колі умовна {gears}-ступінчаста коробка з ККД {eff}. Справжню коробку коло бере лише в авто, чию трансмісію описано на сайті.':
    'The lap uses a stand-in {gears}-speed transmission with an efficiency of {eff}. It takes a real transmission only for a car whose drivetrain the site describes.',
  'На колі справжня {gears}-ступінчаста коробка цього авто, {name}, як на <a href="{href}">сторінці коробки</a>.':
    'The lap uses this car’s real {gears}-speed transmission, the {name}, as on <a href="{href}">the transmission page</a>.',
  '0–100 км/год: рахую…': '0–100 km/h: working it out…',
  'На колі справжня {gears}-ступінчаста коробка цього авто, {name}, з повним приводом, як на <a href="{href}">сторінці його приводу</a>.':
    'The lap uses this car’s real {gears}-speed transmission, the {name}, with all four wheels driven, as on <a href="{href}">the page of its drivetrain</a>.',
  '0–100 км/год за {s} с: розгін з місця всіма чотирма колесами, з часом на перемикання.': '0–100 km/h in {s} s: a standing start on all four wheels, with time for the shifts.',
  '0–100 км/год за {s} с: розгін з місця, як на сторінці коробки, з часом на перемикання.': '0–100 km/h in {s} s: a standing start as on the transmission page, with time for the shifts.',
  '0–100 км/год за {s} с: розгін з місця, як у конструкторі коробки; перемикання тут без розриву тяги.': '0–100 km/h in {s} s: a standing start as in the transmission designer; here the shifts do not break the pull.',
};
