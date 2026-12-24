// English for the steering scene of the suspension page (stage P13): its tools, panel, dash, charts and article
// (src/ui/suspensions/steering-scene.ts, steering-charts.ts) and the cards of the steering's parts
// (src/scene/suspension/steering-parts.ts). The section's loader registers it with the section's own words.
export const SUSPENSION_STEERING_EN: Record<string, string> = {
  // Words the designer's dictionary has too, in the same English.
  '{value} м': '{value} m',
  '{value} Н·м': '{value} N·m',
  'Графік': 'Chart',
  'Діаметр розвороту': 'Turning circle',
  'Звичайний': 'Conventional',
  'Змінне передатне число': 'Variable ratio',
  'Кермо по дроту': 'Steer-by-wire',
  'Кульова гайка': 'Recirculating ball',
  'На двох осях': 'Dual-axis',
  'Нахил поздовжньої тяги': 'Drag link angle',
  'Передатне число механізму': 'Gear ratio',
  'Підсилювач': 'Power steering',
  'Плече на осі колеса': 'Spindle offset',
  'Плече обкатки': 'Scrub radius',
  'Подвійні важелі': 'Double wishbones',
  'Рульовий механізм': 'Steering gear',
  'Частка Аккермана на упорі': 'Ackermann share at full lock',
  'Черв’як-ролик': 'Worm and roller',
  'Гідравлічний': 'Hydraulic',
  'Електрогідравлічний': 'Electro-hydraulic',
  'Електричний на колонці': 'Electric on the column',
  'Електричний на шестерні': 'Electric on the pinion',
  'Електричний на рейці': 'Electric on the rack',
  'Рейка': 'Rack',

  // Tools, panel and dash.
  'Хід моста': 'Axle travel',
  'Авто згори: кути передніх коліс, лінії їхніх осей до лінії заднього моста, спільний центр повороту й кола, якими котяться колеса':
    'The car from above: the front wheels’ angles, the lines of their axes to the rear axle’s line, the common turn center, and the circles the wheels roll on',
  'Аккерман': 'Ackermann',
  'Зусилля': 'Effort',
  'Підрулювання': 'Bump steer',
  'Графік керма': 'Steering chart',
  'Хід рейки за оберт керма': 'Rack travel per steering wheel turn',
  'Кулак стійки': 'Strut knuckle',
  'Гальмування на різному покритті': 'Braking on split μ',
  'Ліві колеса на льоду: гальмувати': 'Left wheels on ice: brake',
  'Відпустити гальма': 'Release the brakes',
  'Як колеса слухаються керма': 'How the wheels follow the steering wheel',
  'Внутрішнє колесо на повороті йде меншим колом, тож має повернутися на більший кут. Якщо кожне колесо котиться без бокового ковзання, лінії їхніх осей сходяться в одній точці на лінії заднього моста: це і є умова Аккермана. Рульові важелі, нахилені до середини заднього моста, дають її приблизно, а частку Аккермана сцена міряє на упорі.':
    'In a turn the inner wheel runs on a smaller circle, so it has to turn through a larger angle. If each wheel rolls without sliding sideways, the lines of their axes meet at one point on the rear axle’s line: that is the Ackermann condition. Steering arms angled toward the middle of the rear axle give it approximately, and the scene measures the Ackermann share at full lock.',
  'Коли лінії осей не сходяться, авто котиться навколо спільного центра між ними, а обидві шини трохи ковзають убік. Тому діаметр розвороту залежить від обох коліс: якщо внутрішнє повернуте менше, ніж треба, коло стає більшим. Модель міряє його по середині зовнішньої передньої шини, а коло «від бордюру до бордюру» на ширину шини більше.':
    'When the axis lines do not meet, the car rolls around a common center between them and both tires slide sideways a little. So the turning circle depends on both wheels: if the inner one turns less than it should, the circle grows. The model measures it at the middle of the outer front tire; a curb-to-curb circle is wider by one tire width.',
  'Вісь повороту колеса нахилена назад (кастер) і до середини авто. Тому на повороті зовнішнє колесо нахиляється верхом усередину, а ніс авто трохи піднімається: вага прагне його опустити й повертає кермо до центра.':
    'The wheel’s steering axis leans back (caster) and in toward the middle of the car. So in a turn the outer wheel leans its top inward and the nose of the car rises a little: the weight tries to bring it down and returns the steering wheel to center.',
  'На кермо тиснуть бічна сила на плечі механічного виносу (кастер виносить вісь уперед плями контакту) і стабілізуючий момент шини, який зручно описати пневматичним виносом: точка прикладання сили в плямі зміщена назад. Біля межі зчеплення пневматичний винос зникає, і кермо легшає.':
    'The steering wheel feels the side force on the lever of the mechanical trail (caster puts the axis ahead of the contact patch) and the tire’s aligning torque, which is easiest to think of as pneumatic trail: the force acts behind the middle of the patch. Near the limit of grip the pneumatic trail fades and the steering goes light.',
  'Механізми': 'Steering gears',
  'Рейка з шестернею проста й точна, тому стоїть майже в усіх легкових авто. Кульова гайка й черв’як-ролик повертають сошку; на незалежній підвісці від неї йде середня тяга до маятникового важеля з другого боку, а на керованому мосту — поздовжня тяга до кулака. Передатне число сцена не задає, а виводить з механізму: множить хід рейки чи кут сошки за оберт керма на кут повороту колеса, що припадає на одиницю ходу тяги.':
    'A rack and pinion is simple and precise, so almost every passenger car has one. A recirculating ball or a worm and roller turns a pitman arm; on an independent suspension a center link runs from it to an idler arm on the other side, and on a steered axle a drag link runs to the knuckle. The scene does not set the steering ratio: it derives it from the mechanism, the rack travel or pitman arm angle per steering wheel turn times the wheel angle per link travel.',
  'Підсилювачі': 'Power steering',
  'Гідравлічний підсилювач качає оливу насосом від двигуна, золотник на валу відкривається під зусиллям водія, а циліндр на рейці штовхає її. Електрогідравлічний має той самий циліндр, але насос з електродвигуном. Електричний ставлять на колонку, на шестерню або на саму рейку: що ближче до коліс, то більшу силу він може дати. Кермо по дроту не має вала до механізму: рейку рухає електродвигун, а відчуття на кермі створює інший.':
    'Hydraulic power steering pumps oil with an engine-driven pump; a valve on the shaft opens under the driver’s effort and a cylinder on the rack pushes it. Electro-hydraulic has the same cylinder but a pump with an electric motor. Electric assist sits on the column, on the pinion or on the rack itself: the closer to the wheels, the more force it can give. Steer-by-wire has no shaft to the gear: a motor moves the rack and another one makes the feel at the steering wheel.',
  'Крива підсилення в сцені ілюстративна: закони керування виробників не опубліковано. Перший серійний гідропідсилювач серед легкових авто мав Chrysler Imperial 1951 року, перший електропідсилювач — Suzuki Cervo 1988 року. Змінне передатне число з електроприводом першою мала Honda S2000 Type V 2000 року, активне кермо BMW з’явилося 2003 року на 5-й серії, а кермо по дроту без механічного зв’язку має Lexus RZ 450e.':
    'The assist curve in the scene is illustrative: makers do not publish their control laws. The first production passenger car with power steering was the 1951 Chrysler Imperial, the first with electric power steering the 1988 Suzuki Cervo. The 2000 Honda S2000 Type V was first with an electrically driven variable ratio, BMW’s Active Steering arrived in 2003 on the 5 Series, and the Lexus RZ 450e has steer-by-wire with no mechanical link.',
  'Історію взято з Вікіпедії («Power steering»); з першоджерелами виробників її не звірено.':
    'The history is from Wikipedia (“Power steering”); it has not been checked against the makers’ own sources.',
  'Без підсилювача: серійних тоді ще не було.': 'No power steering: no production car had it yet.',
  'Підсилювач гідравлічний: електричних тоді ще не було, а чи стояв гідравлічний на цьому авто, не звірено.':
    'Hydraulic power steering: electric assist did not exist yet, and whether this car had hydraulic assist has not been verified.',
  'Механізм і підсилювач для цього авто не звірено: стоять типові.': 'The steering gear and assist of this car have not been verified: typical ones are shown.',
  'Який саме підсилювач у цього авто, не звірено: показано типовий.': 'Which kind of power assist this car has is not verified: a typical one is shown.',
  'За документами, підсилювача керма це авто не має.': 'According to the documents, this car has no power steering.',
  'Підсилювач такий, як у документах на це авто.': 'The power assist is the one given in this car’s documents.',
  'Справжнє кермо цього авто має черв’як з роликом, а обидві рульові тяги йдуть від його сошки, без середньої тяги й маятникового важеля. З типовою стійкою так не зробити, тож тут рейка. Її підібрано за цифрами з документів: передатне число керма {ratio} : 1 і {turns} оберта від упору до упору.':
    'The real car has a worm-and-roller box, and both tie rods run from its pitman arm, with no relay rod and no idler arm. That cannot be done with the typical strut, so here the car has a rack, matched to the documents’ figures: a steering ratio of {ratio}:1 and {turns} turns from lock to lock.',
  'За документами, передатне число керма цього авто {ratio} : 1, а від упору до упору {turns} оберта. Довжин сошки, важелів і тяг там немає. Тут вони типові, підібрані під це передатне число, тож кількість обертів у моделі наближена.':
    'According to the documents, this car has a steering ratio of {ratio}:1 and {turns} turns from lock to lock. They do not give the lengths of the pitman arm, the steering arms or the rods. Here those are typical, chosen to give that ratio, so the number of turns in the model is approximate.',
  'Кут повного повороту виведено з опублікованого діаметра розвороту.': 'The full-lock angle is worked out from the published turning circle.',
  'Передатне число керма й діаметр розвороту цього авто опубліковані.': 'This car’s steering ratio and turning circle are published figures.',
  'Оберти керма від упору до упору й діаметр розвороту цього авто опубліковані, а передатне число виходить із моделі.':
    'This car’s turns from lock to lock and its turning circle are published figures; the steering ratio comes from the model.',
  'Діаметр розвороту цього авто опубліковано, а передатне число типове.': 'This car’s turning circle is a published figure; the steering ratio is typical.',
  'Передатне число й кут повного повороту теж типові, тож справжній діаметр розвороту може бути іншим.':
    'The steering ratio and the full-lock angle are typical too, so the real turning circle may differ.',
  'Механізм для цього авто не звірено: стоїть типовий.': 'The steering gear of this car has not been verified: a typical one is shown.',
  'Такої передньої підвіски, як у цього авто, конструктор не має: замість неї стоїть типова, і сцена показує кермо на ній.':
    'The designer has no front suspension like this car’s, so a typical one stands in for it, and the scene shows the steering on that.',
  'Жодне першоджерело не підтверджує, що механізм у цього авто саме такий; геометрія тяг і сошки типова.':
    'No primary source confirms that this car’s steering gear is of this kind; the geometry of the links and the pitman arm is typical.',
  'Керований міст': 'Steered axle',
  'Незалежна передня підвіска': 'Independent front suspension',
  'Ресори моста тут замінено пружинами з важелями й тягою Панара: ресори разом із тягою Панара модель не розв’язує, а рульовий привід від цього не змінюється.':
    'Here the axle’s leaf springs are replaced by coil springs on links with a track bar: the model does not solve leaf springs together with a track bar, and the steering linkage is the same either way.',
  'Звідси передатне число керма {centre} : 1 у центрі й {lock} : 1 на упорі: механізм, помножений на важелі й тяги. Змінне передатне число робить механізм ближче до упору швидшим (значення понад 1) або повільнішим; форма його кривої — вибір моделі.':
    'Hence a steering ratio of {centre} : 1 on center and {lock} : 1 at full lock: the gear times the arms and links. A variable ratio makes the gear quicker (above 1) or slower toward the lock; the shape of its curve is the model’s choice.',
  'паралельна тязі Панара': 'parallel to the track bar',
  'Поздовжня тяга йде від сошки на рамі до кулака, тяга Панара — від рами до моста. На ході моста кожен кінець описує дугу своєї тяги; у вигляді «Механізм» обидві дуги намальовано. Коли тяги паралельні й однакові, дуги збігаються й колеса не підрулюють; нахили поздовжню тягу, і різниця дуг поверне колеса без руху керма.':
    'The drag link runs from the pitman arm on the frame to the knuckle, the track bar from the frame to the axle. As the axle travels, each end follows the arc of its own link; the “Mechanism” view draws both arcs. When the two are parallel and equal, the arcs coincide and the wheels do not steer; tilt the drag link and the difference between the arcs turns the wheels with the steering wheel still.',
  'вправо': 'to the right',
  'вліво': 'to the left',
  'Праві колеса гальмують сильніше, тож авто розвертає вправо. Плеча обкатки немає: гальмівна сила проходить через вісь повороту, і кермо не тягне.':
    'The right wheels brake harder, so the car yaws to the right. There is no scrub radius: the brake force passes through the steering axis and the steering wheel does not pull.',
  'Праві колеса гальмують сильніше, тож авто розвертає вправо. Плече обкатки {scrub}: гальмівна сила на ньому повертає колеса {side}, і кермо тягне туди ж із моментом {torque}.':
    'The right wheels brake harder, so the car yaws to the right. Scrub radius {scrub}: the brake force acting at that offset turns the wheels {side}, and the steering wheel pulls that way with {torque}.',
  'Це туди ж, куди розвертають гальма: водію треба втримати кермо.': 'That is the same direction the brakes yaw the car, so the driver has to hold the steering wheel.',
  'Це проти розвороту: від’ємне плече саме трохи підрулює проти заносу, тому його й роблять.':
    'That is against the yaw: a negative scrub radius steers a little against the slide by itself, which is why cars are built with one.',
  'З плечем того самого розміру, але іншого знака колеса повернуло б {side}. Тут плече задають точки кріплення стійки чи моста; повзунок є для подвійних важелів, багатоважільної підвіски й підвіски зі штовхачем.':
    'With a scrub radius of the same size but the other sign the wheels would turn {side}. Here the scrub radius is set by the strut’s or the axle’s hardpoints; double wishbones, multilinks and pushrod suspensions have a slider for it.',
  'Гальма стоять біля диференціала, тож гальмівна сила діє на маточину, і рахується вже не плече обкатки, а плече на осі колеса.':
    'The brakes sit by the differential, so the force arrives at the hub and its lever is the spindle offset.',
  'Як у типового авто': 'As on the typical car',
  '{value} оберта': '{value} turns',
  'Колеса, ліве / праве': 'Wheels, left / right',
  'Передатне число, центр / упор': 'Steering ratio, center / full lock',
  'Обертів від упору до упору': 'Turns lock to lock',
  'Розвал зовнішнього колеса': 'Outer wheel camber',
  'Підйом носа': 'Nose lift',
  'Зусилля при {g} g, з підсилювачем / без': 'Torque at {g} g, with / without assist',
  'На місці, кермо на упорі: з підсилювачем / без': 'Stationary at full lock, with / without assist',
  'Гальмування, лід зліва': 'Braking, ice on the left',
  'кермо тягне вправо': 'steering pulls right',
  'кермо тягне вліво': 'steering pulls left',
  'кермо не тягне': 'no pull',
  'Момент від тяги на кулаку': 'Torque on each knuckle under power',
  'Підрулювання на ході {mm} мм': 'Bump steer over {mm} mm',
  'Кермо тягне вправо.': 'The steering pulls right.',
  'Кермо тягне вліво.': 'The steering pulls left.',
  'Кермо не тягне.': 'The steering does not pull.',
  'Під газом сила тяги прикладена до маточини, а кулак повертається навколо осі повороту. Плече між ними на висоті осі колеса й дає момент, який смикає кермо, коли колеса тягнуть по-різному. Розщеплена вісь підводить вісь повороту ближче до колеса.':
    'Under power the drive force acts at the hub while the knuckle turns about the steering axis. The offset between them at hub height makes the moment that tugs the steering wheel when the wheels pull unequally. A split axis brings the steering axis closer to the wheel.',
  'Момент від тяги при {g} g': 'Torque under power at {g} g',
  'За даними Ford, у звичайної стійки Focus і Mondeo плече 50–75 мм, у RevoKnuckle 20–30 мм; JTEKT дає для своєї стійки 68,6 мм. Honda свого числа для Civic Type R не публікує: плече «на двох осях» — оцінка, половина звичайного, у межах 30–40 мм її патенту US8205900B1. Подвійні важелі — типова геометрія конструктора.':
    'Per Ford, the conventional strut of the Focus and Mondeo has a 50–75 mm offset and the RevoKnuckle 20–30 mm; JTEKT’s strut gives 68.6 mm. Honda publishes no figure for the Civic Type R: the dual-axis offset is an estimate, half the conventional one, within the 30–40 mm of its patent US8205900B1. The double wishbones are the designer’s typical geometry.',
  'Шарнір рульової тяги модель лишає там, де його виміряла JTEKT, тож коли вісь повороту ближче до колеса, рульовий важіль стоїть до неї під іншим кутом: частка Аккермана від цього падає, а діаметр розвороту змінюється мало. Це наслідок моделі, а не виміряна властивість цих кулаків.':
    'The model keeps the tie rod’s outer joint where JTEKT measured it, so with the steering axis nearer the wheel the steering arm meets it at another angle: the Ackermann share drops with it, while the turning circle hardly changes. That is the model’s doing, not a measured property of these knuckles.',
  'Кут внутрішнього колеса залежно від кута зовнішнього, °': 'Inner wheel angle against the outer wheel’s, °',
  'зовнішнє колесо, до {max}°': 'outer wheel, up to {max}°',
  'паралельно': 'parallel',
  'повний Аккерман': 'full Ackermann',
  'це авто': 'this car',
  'Зусилля на кермі в повороті, Н·м': 'Steering wheel torque in a turn, N·m',
  'бічне прискорення, до {max} g': 'lateral acceleration, up to {max} g',
  'без підсилювача': 'without assist',
  'у тому числі від механічного виносу': 'of which from mechanical trail',
  'з підсилювачем': 'with assist',
  'Поворот коліс від ходу моста при нерухомому кермі, °': 'Wheel steer over axle travel with the steering wheel held, °',
  'хід моста, від −{max} до +{max} мм': 'axle travel, from −{max} to +{max} mm',
  'без підрулювання': 'no bump steer',
  'тяга паралельна тязі Панара': 'drag link parallel to the track bar',
  'ця поздовжня тяга': 'this drag link',
  'крива підсилювача ілюстративна, поріг {value}': 'the assist curve is illustrative, threshold {value}',

  // The plan view.
  'лід': 'ice',
  'авто розвертає вправо': 'the car yaws right',
  'кермо тягне вправо →': 'steering pulls right →',
  '← кермо тягне вліво': '← steering pulls left',

  // Cards of the steering's parts.
  'Рульове колесо. Його кут механізм перетворює на кут коліс: передатне число показує, у скільки разів кермо повертається більше, ніж колеса. На моделі воно повертається на той самий кут, що й у цифрах.':
    'The steering wheel. The gear turns its angle into the wheels’ angle: the steering ratio says how many times further the steering wheel turns than the wheels. On the model it turns through the same angle as in the numbers.',
  'Рульовий вал': 'Steering shaft',
  'Вал від керма до механізму з карданними шарнірами там, де він змінює напрям. У колонці він складається або зминається при ударі, щоб не вдарити водія.':
    'The shaft from the steering wheel to the gear, with universal joints where it changes direction. In the column it telescopes or collapses in a crash so it does not strike the driver.',
  'Насос гідропідсилювача': 'Power steering pump',
  'Лопатевий насос із пасовим приводом від двигуна. Качає оливу постійно, навіть коли кермо стоїть прямо, тому забирає потужність весь час, поки двигун працює.':
    'A vane pump belt-driven by the engine. It pumps oil all the time, even with the steering wheel straight, so it takes power for as long as the engine runs.',
  'Золотник': 'Control valve',
  'Розподільник на валу шестерні або механізму. Торсіон між валом керма й шестернею трохи закручується під зусиллям водія, золотник відкривається і пускає оливу під тиском у потрібну порожнину циліндра.':
    'A rotary valve on the pinion or gear shaft. A torsion bar between the steering shaft and the pinion twists a little under the driver’s effort, the valve opens and lets oil under pressure into whichever side of the cylinder needs it.',
  'Гідроциліндр': 'Power cylinder',
  'Поршень на рейці всередині картера. Олива під тиском з одного боку поршня штовхає рейку туди ж, куди її тягне шестерня, і бере на себе більшу частину зусилля.':
    'A piston on the rack inside its housing. Oil under pressure on one side of the piston pushes the rack the way the pinion is pulling it and carries most of the effort.',
  'Електронасос': 'Electric pump',
  'Насос гідропідсилювача з власним електродвигуном. Крутиться лише тоді, коли потрібна допомога, і не залежить від обертів двигуна, тож економить пальне. Циліндр і золотник ті самі, що й у гідравлічного.':
    'A power steering pump with its own electric motor. It runs only when assist is needed and does not depend on engine speed, so it saves fuel. The cylinder and the valve are the same as in hydraulic assist.',
  'Електродвигун на колонці': 'Column-mounted electric motor',
  'Двигун через черв’ячну передачу допомагає крутити рульовий вал. Найдешевший варіант, стоїть у салоні, тож боїться вологи менше. Уся сила йде через вал і шестерню, тому він найслабший.':
    'A motor helps turn the steering shaft through a worm gear. The cheapest layout; it sits in the cabin, so moisture is less of a problem. All of its force goes through the shaft and the pinion, so it is the weakest.',
  'Електродвигун на шестерні': 'Pinion-mounted electric motor',
  'Двигун крутить саму шестерню рейки, оминаючи вал. Вал і карданні шарніри вже не несуть зусилля підсилювача, тож можна дати більше допомоги, ніж на колонці.':
    'A motor turns the rack’s pinion directly, bypassing the shaft. The shaft and its universal joints no longer carry the assist force, so it can give more help than one on the column.',
  'Електродвигун на рейці': 'Rack-mounted electric motor',
  'Двигун поряд з рейкою через пас крутить кульову гайку на самій рейці. Сила йде прямо на рейку, тому так роблять на важких і потужних авто.':
    'A motor beside the rack turns a ball nut on the rack itself through a belt. The force goes straight into the rack, so heavy and powerful cars are built this way.',
  'Двигун зворотного зв’язку': 'Feedback motor',
  'У кермі по дроту вал не доходить до механізму. Датчик міряє кут керма, а цей двигун створює опір, щоб водій відчував дорогу. Яким буде це відчуття, вирішує програма.':
    'In steer-by-wire the shaft does not reach the gear. A sensor measures the steering wheel angle and this motor makes the resistance that lets the driver feel the road. Software decides what that feel is.',
  'Привід рейки': 'Rack actuator',
  'Електродвигун, який сам рухає рейку за командою від блока керування. Механічного зв’язку з кермом немає, тож передатне число може змінюватися як завгодно.':
    'An electric motor that moves the rack by itself at the control unit’s command. There is no mechanical link to the steering wheel, so the ratio can vary freely.',
  'Поздовжня рульова тяга': 'Drag link',
  'Тяга від сошки на рамі до кулака моста. Сошка стоїть на рамі, а кулак на мосту, тож коли міст ходить на ресорах, кінець тяги описує власну дугу. Якщо вона не збігається з дугою моста, колеса повертаються без руху керма.':
    'The link from the pitman arm on the frame to the axle’s knuckle. The pitman arm is on the frame and the knuckle on the axle, so as the axle moves on its springs the link’s end follows its own arc. Where that arc differs from the axle’s, the wheels turn with the steering wheel still.',
  'Поперечна рульова тяга': 'Tie rod',
  'Тяга між рульовими важелями обох кулаків. Їздить разом із мостом, тож на ході моста не підрулює. Її довжина задає сходження, а нахил важелів до неї — частку Аккермана.':
    'The rod between the steering arms of both knuckles. It rides with the axle, so it does not steer the wheels as the axle travels. Its length sets the toe, and the angle of the arms to it sets the Ackermann share.',
  'Кулак моста': 'Axle knuckle',
  'Повертається на двох кульових опорах у вилці на кінці балки моста. Від кожного кулака йде рульовий важіль до поперечної тяги, а від правого ще й важіль до поздовжньої.':
    'It turns on two ball joints in the yoke at the end of the axle housing. Each knuckle carries a steering arm for the tie rod, and the right one has another arm for the drag link.',
  // Words of the other scenes the steering scene writes too
  'Як у цього авто': 'As on this car',
  'типова геометрія': 'typical geometry',
};
