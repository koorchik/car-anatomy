// English for the suspension section: its pages and the cards of its parts. The section's chunk registers it before it
// loads (src/ui/suspensions/load.ts), and the model viewer for its corners and axles.

export const SUSPENSION_EN: Record<string, string> = {
  // The page (src/ui/suspensions/).
  'Підвіска': 'Suspension',
  'Стійка Макферсон': 'MacPherson strut',
  'Передня підвіска компактного передньопривідного авто': 'Front suspension of a compact front-wheel-drive car',
  'Хід колеса': 'Wheel travel',
  'Розібрати': 'Take apart',
  'Сили': 'Forces',
  'Лазери': 'Lasers',
  'Рухай повзунок «Хід колеса»: колесо пройде від повного відбою до стиснутого відбійника, а цифри нижче покажуть, як при цьому змінюються розвал, сходження й пружина.':
    'Move the “Wheel travel” slider: the wheel goes from full droop to a pressed bump stop, and the numbers below show how the camber, the toe and the spring change on the way.',
  '«Рентген» робить шину, диск і корпус амортизатора скляними, «Механізм» лишає самі ланки й шарніри. Клацни будь-яку деталь, щоб дізнатися, що вона робить.':
    '“X-ray” turns the tire, the wheel and the strut body to glass, and “Mechanism” leaves only the links and joints. Click any part to find out what it does.',
  'На цьому ході': 'At this travel',
  'Розвал': 'Camber',
  'Сходження': 'Toe',
  'Довжина пружини': 'Spring length',
  'Зусилля пружини': 'Spring force',
  'Хід рахується від проєктної висоти кузова, плюс — колесо вгору. Розвал від’ємний, коли верх колеса нахилений до кузова; сходження додатне, коли перед колеса повернутий до середини авто.':
    'Travel is measured from the design ride height, plus is the wheel moving up. Camber is negative when the top of the wheel leans toward the body; toe is positive when the front of the wheel points toward the middle of the car.',
  'Звідки цифри': 'Where the numbers come from',
  'Точки кріплення стійки, важеля й рульової тяги виміряні на справжньому компактному передньопривідному авто: JTEKT Engineering Journal 1019E (2023), таблиця 1. Модель авто стаття не називає. Висота центра колеса, межі ходу, пружина, відбійник і піввісь типові: їх у статті немає.':
    'The mounting points of the strut, the arm and the tie rod were measured on a real compact front-wheel-drive car: JTEKT Engineering Journal 1019E (2023), Table 1. The paper does not name the car. The wheel center height, the travel limits, the spring, the bump stop and the halfshaft are typical: the paper does not give them.',
  'Підвіски. Анатомія авто': 'Suspensions. Car Anatomy',
  'Налаштувати': 'Setup',
  // The scenes and the bump scene (src/ui/suspensions/markup.ts, bump-text.ts, strip-chart.ts).
  'Сцена': 'Scene',
  'Перешкода': 'Obstacle',
  'Наїхати': 'Drive over',
  'Наїхати на перешкоду': 'Drive over the obstacle',
  'Інша сцена': 'Another scene',
  'Пауза': 'Pause',
  'Продовжити': 'Resume',
  'Стрічка за останні 2 с: дорога, центр колеса, кузов і сила в плямі контакту': 'Strip chart of the last 2 s: the road, the wheel center, the body and the contact patch force',
  'Горб 50 мм': '50 mm bump',
  'Лежачий поліцейський': 'Speed bump',
  'Яма': 'Pothole',
  'Бордюр 100 мм': '100 mm curb',
  'Бордюр 120 мм': '120 mm curb',
  'горб 50 мм × 0,5 м': '50 mm × 0.5 m bump',
  'лежачий поліцейський 70 мм × 1 м': '70 mm × 1 m speed bump',
  'яма 60 мм × 0,4 м': '60 mm × 0.4 m pothole',
  'край бордюру 100 мм': '100 mm curb edge',
  'край бордюру 120 мм': '120 mm curb edge',
  'Сталеві': 'Steel',
  'Литі': 'Cast',
  'Ковані': 'Forged',
  'Колеса': 'Wheels',
  'Пробити: бордюр 120 мм на 40 км/год': 'Bottom out: a 120 mm curb at 40 km/h',
  '{value} км/год': '{value} km/h',
  'Центр колеса': 'Wheel center',
  'Сила в плямі': 'Contact patch force',
  'Кузов, найбільше': 'Body, at most',
  '{g} g, піднявся на {mm} мм': '{g} g, rose {mm} mm',
  'від {lo} до {hi} статичного навантаження': 'from {lo} to {hi} of the static load',
  'Колесо в повітрі': 'Wheel in the air',
  'ні, весь час на дорозі': 'no, on the road all the time',
  '{ms} мс': '{ms} ms',
  '{ms} мс, відривалося {n} рази': '{ms} ms, left the road {n} times',
  '{ms} мс, відривалося {n} разів': '{ms} ms, left the road {n} times',
  'Удар у відбійник': 'Bump stop hit',
  '{g} g, хід {mm} мм із {stop}': '{g} g, travel {mm} mm of {stop}',
  'Хід': 'Travel',
  '{mm} мм із {stop} до відбійника': '{mm} mm of {stop} to the bump stop',
  'Заспокоївся': 'Settled',
  'ні, гойдається й через 3 с': 'no, still bouncing after 3 s',
  'за {s} с': 'in {s} s',
  'Край бордюру — сходинка: дорога за ним вища, тож колесо мусить піднятися на всю висоту одразу, а кузов слідом за ним. Частота кузова {body} Гц, підскоку колеса {hop} Гц.':
    'A curb edge is a step: the road beyond it is higher, so the wheel has to rise its whole height at once, and the body after it. Body frequency {body} Hz, wheel hop {hop} Hz.',
  'Удар триває {ms} мс, тобто частота V/ℓ = {hz} Гц': 'The hit lasts {ms} ms, a frequency V/ℓ of {hz} Hz',
  '{head}: недалеко від частоти кузова ({body} Гц), тому кузов повільно перекочується через перешкоду разом із колесом.':
    '{head}: not far from the body frequency ({body} Hz), so the body slowly rolls over the obstacle together with the wheel.',
  '{head}: між частотою кузова ({body} Гц) і підскоком колеса ({hop} Гц). Колесо йде за дорогою, а пружина й амортизатор передають удар кузову.':
    '{head}: between the body frequency ({body} Hz) and the wheel hop ({hop} Hz). The wheel follows the road, and the spring and the shock pass the hit on to the body.',
  '{head}: вища за підскок колеса ({hop} Гц). Колесо не встигає за дорогою, удар беруть шина й амортизатор, а кузов піднімається менше, ніж на повільному проїзді. Тому дрібну хвилю краще проїжджати швидко, а лежачого поліцейського повільно.':
    '{head}: above the wheel hop ({hop} Hz). The wheel cannot keep up with the road, the tire and the shock take the hit, and the body rises less than on a slow pass. That is why small ripples are better taken fast and a speed bump slowly.',
  'Колесо відривається від дороги.': 'The wheel leaves the road.',
  'Удар у відбійник.': 'The bump stop is hit.',
  // The Setup panel (src/ui/suspensions/setup-panel.ts).
  'Пружина, амортизатор, шина': 'Spring, shock, tire',
  'Жорсткість пружини': 'Spring rate',
  'Зношений': 'Worn',
  'Комфорт': 'Comfort',
  'Спорт': 'Sport',
  'Трек': 'Track',
  'Ступінь демпфування ζ': 'Damping ratio ζ',
  'Висота кузова': 'Ride height',
  'Розвал у статиці': 'Static camber',
  'Сходження в статиці': 'Static toe',
  'Тиск у шині': 'Tire pressure',
  'Заводські': 'Factory',
  '{value} Н/мм': '{value} N/mm',
  '{value} бар': '{value} bar',
  '{value} Гц': '{value} Hz',
  'як із заводу': 'as from the factory',
  'Частота кузова': 'Body frequency',
  'Підскок колеса': 'Wheel hop',
  'Зусилля пружини в спокої': 'Spring force at rest',
  'Прогин шини в спокої': 'Tire deflection at rest',
  'Хід до відбійника': 'Travel to the bump stop',
  'Довжина цього відрізка в натурі': 'The real length of this bar',
  'Тривимірна модель підвіски. Перетягуй, щоб обертати, коліщатком наближай.': '3D model of the suspension. Drag to rotate, scroll to zoom.',
  '{value} мм': '{value} mm',
  '{value} кН': '{value} kN',
  'Поворотний кулак': 'Steering knuckle',
  'Литий кулак, на якому обертається маточина колеса. До нього сходяться всі ланки: стійка, кульова опора важеля й рульова тяга, тож саме він визначає, як колесо ходить і повертається.':
    'A cast knuckle the wheel hub turns in. Every link meets here: the strut, the control arm’s ball joint and the tie rod, so the knuckle decides how the wheel moves and steers.',
  'Нижній важіль': 'Lower control arm',
  'Тримає низ кулака й передає на кузов поздовжні й бічні сили від колеса. Хитається на двох сайлентблоках, а з кулаком з’єднаний кульовою опорою.':
    'Holds the bottom of the knuckle and passes the wheel’s fore-aft and side forces to the body. It pivots on two bushings and joins the knuckle through a ball joint.',
  'Сайлентблок': 'Bushing',
  'Гумова втулка між важелем і кузовом. Дає важелю хитатися без мастила й гасить дрібну вібрацію від дороги. Податливість сайлентблоків модель поки не враховує.':
    'A rubber bushing between the arm and the body. It lets the arm pivot without grease and soaks up fine vibration from the road. The model does not account for bushing compliance yet.',
  'Кульова опора': 'Ball joint',
  'Шарнір між важелем і кулаком: кулька в обоймі дає кулаку і хитатися разом із важелем, і повертатися з кермом. Разом із верхньою опорою стійки вона задає вісь повороту колеса.':
    'The joint between the arm and the knuckle: a ball in a socket lets the knuckle both swing with the arm and turn with the steering. Together with the strut mount it sets the steering axis.',
  'Стійка': 'Strut',
  'Корпус амортизатора, жорстко з’єднаний з кулаком. У підвісці Макферсона він сам працює ланкою: його вісь тримає верх кулака, тому шток згинають бічні сили від колеса.':
    'The shock absorber body, fixed rigidly to the knuckle. In a MacPherson strut it is a link itself: its axis holds the top of the knuckle, so the wheel’s side forces bend the piston rod.',
  'Шток амортизатора': 'Piston rod',
  'Хромований стрижень, закріплений у верхній опорі. Ковзає в корпусі, коли колесо ходить, і несе на нижньому кінці поршень.':
    'A chrome rod fixed in the strut mount. It slides in the body as the wheel moves and carries the piston on its lower end.',
  'Поршень амортизатора': 'Shock absorber piston',
  'Поршень з пакетами тонких шайб-клапанів. Олива протискається крізь його канали, і цей опір гасить коливання кузова й колеса. Окремі пакети працюють на стиск і на відбій, тому відбій буває жорсткішим.':
    'A piston with stacks of thin valve shims. Oil is forced through its passages, and that resistance damps the motion of the body and the wheel. Separate stacks work in compression and in rebound, which is why rebound can be firmer.',
  'Олива амортизатора': 'Shock absorber oil',
  'Заповнює корпус. Її в’язкий опір у клапанах поршня перетворює енергію коливань на тепло.':
    'Fills the body. Its viscous resistance in the piston valves turns the energy of the motion into heat.',
  'Пружина': 'Coil spring',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона навита на стійку, тож стискається майже на стільки ж, на скільки піднімається колесо.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits around the strut, so it compresses almost as much as the wheel rises.',
  'Відбійник': 'Bump stop',
  'Пружний упор на штоку. Наприкінці ходу стиску він різко твердне й не дає металу вдаритися в метал. Червоніє, коли стиснутий більш ніж на п’яту частину.':
    'A flexible stop on the piston rod. At the end of bump travel it stiffens sharply and keeps metal from hitting metal. It turns red when squeezed by more than a fifth.',
  'Верхня опора': 'Strut mount',
  'Кріпить шток до чашки кузова через гуму, яка гасить шум. Підшипник у ній дає всій стійці повертатися разом із кермом. Зсув опори вбік змінює розвал.':
    'Fixes the piston rod to the strut tower through rubber that keeps noise out. A bearing in it lets the whole strut turn with the steering. Moving the mount sideways changes the camber.',
  'Рульова тяга': 'Tie rod',
  'Штовхає й тягне поворотний важіль кулака, повертаючи колесо. Її довжиною виставляють сходження.':
    'Pushes and pulls the knuckle’s steering arm to turn the wheel. Its length sets the toe.',
  'Рульова рейка': 'Steering rack',
  'Зубчаста рейка в картері рухається вбік, коли крутять кермо, і тягне за собою обидві рульові тяги. Гофрований пильник захищає її внутрішній шарнір. Тут показано лише край рейки біля колеса.':
    'A toothed rack in its housing slides sideways when the steering wheel is turned and pulls both tie rods with it. A bellows boot protects its inner joint. Only the end of the rack near the wheel is shown here.',
  'Маточина': 'Hub',
  'Обертається на підшипнику в кулаці. До її фланця кріпляться гальмівний диск і колесо, а всередину заходить шліцьований хвостовик ШРУСа.':
    'Turns on a bearing in the knuckle. The brake rotor and the wheel bolt to its flange, and the splined stub of the CV joint goes into it.',
  'Гальмівний диск': 'Brake rotor',
  'Обертається разом із колесом. Колодки супорта стискають його, і тертя перетворює рух на тепло. Канали між двома половинами диска продувають його повітрям.':
    'Turns with the wheel. The caliper’s pads clamp it, and friction turns motion into heat. Vanes between its two halves pump air through it.',
  'Супорт': 'Brake caliper',
  'Закріплений на кулаці й охоплює диск. Тиск гальмівної рідини притискає колодки до диска.':
    'Bolted to the knuckle and straddling the rotor. Brake fluid pressure presses the pads against the rotor.',
  'Колісний диск': 'Wheel',
  'Тримає шину й кріпиться до маточини гайками. Виліт диска задає, де стоїть середина колеса відносно маточини, а від цього залежить плече обкатки.':
    'Holds the tire and bolts to the hub with lug nuts. The wheel offset sets where the middle of the wheel sits relative to the hub, and the scrub radius depends on it.',
  'Шина': 'Tire',
  'Єдине, що торкається дороги: усі сили проходять через пляму контакту завбільшки з долоню. Шина ще й працює пружиною, набагато жорсткішою за пружину підвіски.':
    'The only thing that touches the road: every force goes through a contact patch the size of a hand. The tire is also a spring, much stiffer than the suspension spring.',
  'Піввісь': 'Halfshaft',
  'Передає момент від диференціала до колеса. На її кінцях стоять шарніри рівних кутових швидкостей, тож колесо крутиться рівномірно, хоч піввісь нахиляється з ходом підвіски й поворотом керма. Біля коробки передач її обрізано.':
    'Carries torque from the differential to the wheel. Constant-velocity joints at its ends keep the wheel turning evenly while the shaft tilts with suspension travel and steering. It is cut off near the transmission.',
  'Внутрішній ШРУС (трипод)': 'Inner CV joint (tripod joint)',
  'Хрестовина з трьома роликами ковзає в пазах корпусу-тюльпана. Тому піввісь може і нахилятися, і змінювати довжину, коли колесо ходить угору й униз.':
    'A spider with three rollers slides in the grooves of a tulip-shaped housing. So the halfshaft can both tilt and change length as the wheel moves up and down.',
  'Зовнішній ШРУС': 'Outer CV joint',
  'Кульковий шарнір рівних кутових швидкостей біля маточини. Працює на великих кутах, бо колесо ще й повертається кермом, а довжини не змінює.':
    'A ball-type constant-velocity joint at the hub. It works at large angles because the wheel also steers, and it does not change length.',
  'Пильник ШРУСа': 'CV boot',
  'Гумова гармошка тримає мастило в шарнірі й не пускає туди бруд. Без неї шарнір швидко зношується.':
    'A rubber bellows keeps the grease in the joint and the dirt out. Without it the joint wears out quickly.',
  'Кузов': 'Body',
  'Чашка стійки, бризковик і лонжерон. Сюди приходять усі сили від колеса, а вагу авто пружина передає через верхню опору стійки.':
    'The strut tower, the inner fender and the frame rail. Every force from the wheel ends up here, and the spring passes the car’s weight on through the strut mount.',
  'Підрамник': 'Subframe',
  'Рама, на якій тримаються важелі, а часто й рульова рейка. Здебільшого кріпиться до кузова через гумові опори, щоб у салон ішло менше шуму.':
    'A frame that carries the control arms and often the steering rack. It is usually mounted to the body through rubber, so less noise reaches the cabin.',
  'Дорога': 'Road',
  'Смуга дороги під колесом з нерівностями сцени.': 'A strip of road under the wheel, with the scene’s bumps on it.',
  'Верхній важіль': 'Upper control arm',
  'Тримає верх кулака. Він коротший за нижній, тож на стиску тягне верх колеса всередину, і в повороті зовнішнє колесо менше завалюється разом із кузовом. Хитається на двох сайлентблоках, а з кулаком з’єднаний кульовою опорою.':
    'Holds the top of the knuckle. It is shorter than the lower arm, so in bump it pulls the top of the wheel inward, and in a turn the outside wheel leans less with the body. It pivots on two bushings and joins the knuckle through a ball joint.',
  'Тяга сходження': 'Toe link',
  'Тримає задню частину кулака, щоб колесо не поверталося від бічних і гальмівних сил. Її довжиною виставляють сходження заднього колеса, а висотою внутрішнього шарніра задають, як воно змінюється на ходу.':
    'Holds the back of the knuckle so side and braking forces cannot steer the wheel. Its length sets the rear wheel’s toe, and the height of its inner joint sets how the toe changes with suspension travel.',
  'Нижня тяга': 'Lower link',
  'Одна з двох нижніх тяг. Кожна тримає кулак лише вздовж себе, а пара разом працює як нижній важіль з уявною кульовою опорою там, де сходяться їхні лінії. Тому й вісь повороту колеса тут уявна й рухається на ходу.':
    'One of the two lower links. Each holds the knuckle only along itself, and together the pair works as a lower arm with a virtual ball joint where their lines meet. That is why the steering axis is virtual here too and moves with suspension travel.',
  'Верхня тяга': 'Upper link',
  'Одна з двох верхніх тяг. Разом вони працюють як верхній важіль з уявною кульовою опорою за межами кулака. П’ять тяг лишають кулаку один рух, хід колеса, а їхні довжини й кути задають, як колесо змінює розвал і сходження на ходу.':
    'One of the two upper links. Together they work as an upper arm with a virtual ball joint outside the knuckle. Five links leave the knuckle a single motion, the wheel’s travel, and their lengths and angles set how camber and toe change along it.',
  'Носій стійки': 'Strut carrier',
  'Литий носій, жорстко з’єднаний зі стійкою, стоїть на нижньому важелі. Колісний кулак повертається в ньому навколо власної осі, ближчої до колеса, тож сама стійка з кермом не повертається. Вісь повороту підходить до середини колеса, і момент на ведених колесах менше смикає кермо.':
    'A cast carrier fixed rigidly to the strut, standing on the lower control arm. The steering knuckle turns in it about its own axis, closer to the wheel, so the strut itself does not steer. The steering axis comes nearer the middle of the wheel, and torque at the driven wheels tugs at the steering wheel less.',
  'Колісний кулак': 'Steering knuckle',
  'Несе маточину й гальмо, а з кермом повертається в носії стійки на двох опорах, зверху й знизу. Лінія через них і є віссю повороту колеса. Рульова тяга тягне саме цей кулак.':
    'Carries the hub and the brake, and turns with the steering in the strut carrier on two bearings, one above and one below. The line through them is the steering axis. The tie rod pulls on this knuckle.',
  'Амортизатор': 'Shock absorber',
  'Корпус з оливою й поршнем, на який навито пружину. Нижнім вушком стоїть на важелі чи тязі, верхнім кінцем кріпиться до кузова. Ланкою він не працює: кулак тримають важелі чи тяги, тож бічні сили шток не згинають.':
    'A body with oil and a piston, the coil spring wound around it. Its lower eye sits on an arm or a link, its top end is fixed to the body. It is not a link: the arms or links hold the knuckle, so side forces do not bend the piston rod.',
  'Литий кулак з маточиною. Його тримають дві кульові опори, верхня й нижня, і рульова тяга. Лінія через дві кульові опори і є віссю повороту колеса.':
    'A cast knuckle with the hub. Two ball joints, upper and lower, and a tie rod hold it. The line through the two ball joints is the steering axis.',
  'Шарнір між важелем і кулаком: кулька в обоймі дає кулаку і хитатися разом із важелем, і повертатися з кермом. Верхня й нижня кульові опори разом задають вісь повороту колеса.':
    'The joint between the arm and the knuckle: a ball in a socket lets the knuckle both swing with the arm and turn with the steering. The upper and lower ball joints together set the steering axis.',
  'Литий кулак з маточиною. Його тримають п’ять тяг, кожна на своєму шарнірі. Кульових опор, через які йде вісь повороту, тут немає: вісь проходить через точки, де сходяться лінії пар тяг.':
    'A cast knuckle with the hub. Five links hold it, each on its own joint. There are no ball joints for the steering axis to run through: it passes through the points where the lines of each pair of links meet.',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона стоїть на важелі ближче до кузова, ніж колесо, тож стискається менше, ніж піднімається колесо, і мусить бути жорсткішою.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits on the arm nearer the body than the wheel, so it compresses less than the wheel rises and has to be stiffer.',
  'Кріпить шток амортизатора до кузова через гуму, яка гасить шум і дає амортизатору трохи хитатися, коли колесо ходить.':
    'Fixes the shock absorber’s piston rod to the body through rubber, which damps noise and lets the shock absorber tilt a little as the wheel moves.',
  'Опора амортизатора, лонжерон і кронштейн, на якому хитаються верхні ланки. Сюди приходять сили від колеса, а вагу авто пружина передає через верхню опору амортизатора.':
    'The shock absorber’s tower, the frame rail and the bracket the upper links pivot on. The forces from the wheel end up here, and the spring passes the car’s weight on through the shock absorber’s upper mount.',
  'Корпус амортизатора, жорстко з’єднаний з носієм. Як у звичайній стійці Макферсона, він працює ланкою: його вісь тримає верх носія, тому шток згинають бічні сили від колеса.':
    'The shock absorber body, fixed rigidly to the carrier. As in a plain MacPherson strut it is a link itself: its axis holds the top of the carrier, so the wheel’s side forces bend the piston rod.',
  'Кріпить шток до чашки кузова через гуму, яка гасить шум. Стійка тут з кермом не повертається: повертається лише колісний кулак у носії.':
    'Fixes the piston rod to the strut tower through rubber, which damps noise. The strut does not steer here: only the steering knuckle turns in the carrier.',
  'Шарнір носія': 'Carrier joint',
  'З’єднує нижній важіль з носієм стійки. Носій з кермом не повертається, тож шарнір лише дає йому хитатися разом із важелем. У RevoKnuckle тут втулка.':
    'Joins the lower control arm to the strut carrier. The carrier does not steer, so the joint only lets it swing with the arm. On the RevoKnuckle it is a sleeve joint.',
  'Тримає низ носія стійки й передає на кузов поздовжні й бічні сили від колеса. Хитається на двох сайлентблоках.':
    'Holds the bottom of the strut carrier and passes the wheel’s fore-aft and side forces to the body. It pivots on two bushings.',
  'Обертається на підшипнику в кулаці. До її фланця кріпляться гальмівний диск і колесо. Це колесо не ведуче, тож піввісі до маточини немає.':
    'Turns on a bearing in the knuckle. The brake rotor and the wheel bolt to its flange. This wheel is not driven, so no halfshaft comes to the hub.',
  'Кулак': 'Knuckle',
  'Литий кулак з маточиною. Його тримають дві кульові опори, верхня й нижня, і тяга сходження: без неї кулак повертався б навколо лінії через кульові опори, а так колесо лише ходить угору й униз.':
    'A cast knuckle with the hub. Two ball joints, upper and lower, and a toe link hold it: without the link the knuckle would turn about the line through the ball joints, and with it the wheel only moves up and down.',
  'Шарнір між важелем і кулаком: кулька в обоймі дає кулаку хитатися разом із важелем. Повертатися навколо лінії через обидві кульові опори кулаку не дає тяга сходження.':
    'The joint between the arm and the knuckle: a ball in a socket lets the knuckle swing with the arm. The toe link keeps the knuckle from turning about the line through both ball joints.',
  'Литий кулак з маточиною. Його тримають п’ять тяг, кожна на своєму шарнірі, і кожна забирає в нього одну можливість рухатися. Лишається одна, хід колеса, тож колесо ходить угору й униз і не повертається.':
    'A cast knuckle with the hub. Five links hold it, each on its own joint, and each takes away one way it could move. One is left, the wheel’s travel, so the wheel moves up and down and does not turn.',
  'Одна з двох нижніх тяг. Кожна тримає кулак лише вздовж себе, а пара разом працює як нижній важіль з уявною кульовою опорою там, де сходяться їхні лінії. Ця уявна опора рухається на ходу, тож довжини й кути тяг задають, як колесо змінює розвал і сходження.':
    'One of the two lower links. Each holds the knuckle only along itself, and together the pair works as a lower arm with a virtual ball joint where their lines meet. That virtual joint moves with suspension travel, so the links’ lengths and angles set how camber and toe change.',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона стоїть на тязі ближче до кузова, ніж колесо, тож стискається менше, ніж піднімається колесо, і мусить бути жорсткішою.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits on a link nearer the body than the wheel, so it compresses less than the wheel rises and has to be stiffer.',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона стоїть просто на кулаці, тож стискається майже на стільки ж, на скільки піднімається колесо.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits right on the knuckle, so it compresses almost as much as the wheel rises.',
  'Корпус з оливою й поршнем. Нижнім вушком стоїть на важелі, тязі чи кулаці, верхнім кінцем кріпиться до кузова. Пружина стоїть окремо від нього, а ланкою він не працює: кулак тримають важелі чи тяги, тож бічні сили шток не згинають.':
    'A body with oil and a piston. Its lower eye sits on an arm, a link or the knuckle, its top end is fixed to the body. The spring stands apart from it, and it is not a link: the arms or links hold the knuckle, so side forces do not bend the piston rod.',
  'Опора амортизатора, лонжерон і кронштейн, на якому хитаються верхні ланки. Сюди приходять сили від колеса, а вагу авто пружина передає через свою верхню чашку.':
    'The shock absorber’s tower, the frame rail and the bracket the upper links pivot on. The forces from the wheel end up here, and the spring passes the car’s weight on through its own upper seat.',
  'Передає момент від диференціала до колеса. На її кінцях стоять шарніри рівних кутових швидкостей, тож колесо крутиться рівномірно, хоч піввісь нахиляється з ходом підвіски. Біля диференціала її обрізано.':
    'Carries torque from the differential to the wheel. Constant-velocity joints at its ends keep the wheel turning evenly while the shaft tilts with suspension travel. It is cut off near the differential.',
  'Кульковий шарнір рівних кутових швидкостей біля маточини. Кермом це колесо не повертається, тож кути в шарнірі невеликі, а довжини він не змінює.':
    'A ball-type constant-velocity joint at the hub. This wheel does not steer, so the joint works at small angles, and it does not change length.',
  // The rough road and the shaker (src/ui/suspensions/road-scene.ts, shaker-scene.ts, ride-text.ts, ride-chart.ts,
  // frf-chart.ts) and their article (ride-article.ts).
  'Погана дорога': 'Rough road',
  'Стенд': 'Shaker rig',
  '{value} %': '{value}%',
  'не неприємно': 'not uncomfortable',
  'трохи неприємно': 'a little uncomfortable',
  'досить неприємно': 'fairly uncomfortable',
  'неприємно': 'uncomfortable',
  'дуже неприємно': 'very uncomfortable',
  'вкрай неприємно': 'extremely uncomfortable',
  ' або ': ' or ',
  '{value} м/с²': '{value} m/s²',
  'Зчеплення шини': 'Tire grip',
  'коливання {value}': 'swing {value}',
  'у повітрі {air} · зчеплення {grip}': 'airborne {air} · grip {grip}',
  'СКВ {value} мм': 'RMS {value} mm',
  'відбійник стиснуто на {value} мм': 'bump stop squeezed by {value} mm',
  'до відбійника {value} мм': '{value} mm left to the bump stop',
  'Колесо втрачає дорогу {value} часу.': 'The wheel loses the road {value} of the time.',
  'Один амортизатор не може бути найкращим і для спини, і для шини: на цій дорозі комфорт найкращий при ζ {comfort}, зчеплення — при ζ {grip}.':
    'One shock absorber cannot be best for both your back and the tire: on this road comfort is best at ζ {comfort}, grip at ζ {grip}.',
  'На {hz} Гц кузов рухається майже однаково з будь-яким амортизатором: три криві для ζ 0,1, 0,3 і 0,7 відходять від однієї точки щонайбільше на {spread}.':
    'At {hz} Hz the body moves almost the same with any shock absorber: the three curves for ζ 0.1, 0.3 and 0.7 stray from one point by {spread} at most.',
  'Точно в одну точку їм не дає зійтися шина: вона теж трохи гасить коливання, її сила залежить від того, як рухається колесо, а рух колеса залежить від амортизатора. Вимкни «Демпфування шини», і криві зійдуться.':
    'The tire keeps them from meeting exactly: it damps a little too, its force depends on how the wheel moves, and the wheel’s motion depends on the shock absorber. Turn off “Tire damping” and the curves meet.',
  'На {hz} Гц кузов рухається однаково з будь-яким амортизатором: три криві для ζ 0,1, 0,3 і 0,7 проходять через одну точку, розкид {spread}.':
    'At {hz} Hz the body moves the same with any shock absorber: the three curves for ζ 0.1, 0.3 and 0.7 pass through one point, spread {spread}.',
  'Без демпфування шини криві сходяться точно. На частоті √(k_t/m_u) колесо гойдається на шині, як вантаж на пружині у власному резонансі: скільки сили його рух забирає в шини, рівно стільки йде на розгін самого колеса. Тож кузову дістається та сама сила, з якою шина тиснула б під нерухомим колесом, хоч який стоїть амортизатор.':
    'Without tire damping the curves meet exactly. At √(k_t/m_u) the wheel bounces on the tire like a weight on a spring at its own resonance: whatever force its motion takes out of the tire is exactly what accelerates the wheel itself. So the body gets the same force the tire would push with under a wheel that did not move, whatever the shock absorber.',
  'Тут не допоможе ні амортизатор, ні навіть активна підвіска між кузовом і колесом, лише легше колесо: воно зсуває точку на вищу частоту, а на графіку опускає її.':
    'Neither a shock absorber nor even an active suspension between the body and the wheel helps here, only a lighter wheel: it moves the point to a higher frequency and, on the chart, lower.',
  'Комфорт, м/с²': 'Comfort, m/s²',
  'Коливання навантаження шини, %': 'Tire load swing, %',
  'Прискорення кузова, м/с²': 'Body acceleration, m/s²',
  'Сила в плямі контакту, Н': 'Contact patch force, N',
  'Гц': 'Hz',
  'кузов {hz} Гц': 'body {hz} Hz',
  'колесо {hz} Гц': 'wheel {hz} Hz',
  'незмінна точка': 'invariant point',
  'пунктир: ζ {zetas}': 'dashed: ζ {zetas}',
  'A: дуже рівна': 'A: very smooth',
  'B: звичайна': 'B: ordinary',
  'C: розбита': 'C: broken',
  'D: дуже погана': 'D: very bad',
  'Дорога за ISO 8608': 'Road by ISO 8608',
  'Швидкість': 'Speed',
  'Розбита дорога на 140 км/год': 'Broken road at 140 km/h',
  'Запам’ятати як A': 'Remember as A',
  'Забути A': 'Forget A',
  'Амортизатор міняй у розділі «Пружина, амортизатор, шина» нижче: стовпчики покажуть, що стало з комфортом, шиною й ходом, а точка на графіку — де це налаштування серед усіх можливих.':
    'Change the shock absorber under “Spring, shock absorber, tire” below: the bars show what happened to comfort, the tire and travel, and the dot on the chart shows where this setting sits among all the possible ones.',
  'Маса колеса з усім, що рухається з ним': 'Mass of the wheel and everything moving with it',
  'Маса колеса': 'Wheel mass',
  '{value} кг': '{value} kg',
  'Графік: комфорт і коливання навантаження шини залежно від ступеня демпфування ζ': 'Chart: comfort and tire load swing against the damping ratio ζ',
  'рахую новий проїзд…': 'computing a new run…',
  'Заміряно {seconds} с дороги класу {road} на {speed} км/год, ζ {zeta}, колесо {kg} кг. Довший стовпчик — гірше.':
    'Measured over {seconds} s of a class {road} road at {speed} km/h, ζ {zeta}, {kg} kg wheel. A longer bar is worse.',
  'Циліндр під колесом трусить шину синусом, від 0,5 до 25 Гц. Криві — розрахунок, точки — заміри симуляції: на кожній частоті вона чекає, доки коливання встановляться, і міряє за цілу кількість періодів.':
    'A post under the wheel shakes the tire with a sine from 0.5 to 25 Hz. The curves are the calculation, the dots are what the simulation measures: at each frequency it waits until the motion settles, then measures over a whole number of periods.',
  'Частота циліндра': 'Post frequency',
  'Демпфування шини': 'Tire damping',
  'Незмінна точка √(k_t/m_u)': 'Invariant point √(k_t/m_u)',
  'Точки від кривої': 'Dots off the curve',
  'На стенді амортизатор однаковий на стиск і відбій, тому його точно описує одна крива. Справжній м’якший на стиск, ніж на відбій, а такий нелінійний амортизатор відходить від кривої до 3 %. Точки міряно на швидкості циліндра 0,02 м/с, а в 3D циліндр рухається в 2,5 раза сильніше, щоб гойдання було видно.':
    'On the rig the shock absorber is the same in bump and rebound, so one curve describes it exactly. A real one is softer in bump than in rebound, and such a nonlinear shock strays from the curve by up to 3%. The dots are measured at a post speed of 0.02 m/s; in 3D the post moves 2.5 times harder so the swing shows.',
  'Графік: прискорення кузова залежно від частоти циліндра': 'Chart: body acceleration against the post frequency',
  'Графік: сила в плямі контакту залежно від частоти циліндра': 'Chart: contact patch force against the post frequency',
  'Тримати частоту': 'Hold the frequency',
  'Прохід частот': 'Sweep the frequencies',
  '{value} Гц, ζ {zeta}': '{value} Hz, ζ {zeta}',
  '({value} Н·с/м)': '({value} N·s/m)',
  'міряю…': 'measuring…',
  '{n} з {total}, до {gap}': '{n} of {total}, up to {gap}',
  'усі {total}, до {gap}': 'all {total}, up to {gap}',
  'Як міряють ефективність підвіски': 'How a suspension’s performance is measured',
  'Одного числа «яка підвіска краща» немає. Інженери дивляться на три речі одразу, і їх зручно уявити трикутником: комфорт (як трясе людей у кузові), зчеплення (наскільки рівно шина тисне на дорогу) і хід (скільки місця колесу треба до відбійника). Внизу сцени ці три кути — стовпчики, і що довший стовпчик, то гірше.':
    'There is no single number for “which suspension is better”. Engineers look at three things at once, and they are easiest to picture as a triangle: comfort (how much the people in the body are shaken), grip (how evenly the tire presses on the road) and travel (how much room the wheel needs before the bump stop). Under the scene these three corners are bars, and the longer the bar, the worse.',
  'Комфорт: зважене прискорення за ISO 2631-1': 'Comfort: weighted acceleration by ISO 2631-1',
  'Стандарт ISO 2631-1 бере вертикальне прискорення там, де сидить людина, і зважує його за частотою фільтром Wk. Найважче він рахує 4–8 Гц: на цих частотах резонують органи черевної порожнини, і людині найнеприємніше. Повільне гойдання на 1–2 Гц важить приблизно вдвічі менше. Середньоквадратичне значення зваженого прискорення стандарт перекладає в слова: до 0,315 м/с² «не неприємно», 0,315–0,63 «трохи неприємно», 0,5–1 «досить неприємно» і так далі. Смуги навмисно перекриваються, бо люди відчувають по-різному.':
    'The ISO 2631-1 standard takes the vertical acceleration where a person sits and weights it by frequency with the Wk filter. It counts 4–8 Hz the heaviest: the abdominal organs resonate there, and it is most unpleasant. The slow bounce at 1–2 Hz weighs about half as much. The standard turns the RMS of the weighted acceleration into words: up to 0.315 m/s² “not uncomfortable”, 0.315–0.63 “a little uncomfortable”, 0.5–1 “fairly uncomfortable” and so on. The bands overlap on purpose, because people feel it differently.',
  'Prosig про ISO 2631': 'Prosig on ISO 2631',
  'Чверть авто в цій сцені не має сидіння, гумових опор і сайлентблоків, які в справжньому авто гасять дрижання колеса. Тому її цифри комфорту, найімовірніше, завищені, а слова варто читати як порівняння двох налаштувань, а не як оцінку авто. Межі двох верхніх смуг узято з вторинних джерел, із текстом стандарту їх не звірено.':
    'The quarter car of this scene has no seat, rubber mounts or bushings, which in a real car soak up the wheel’s buzz. So its comfort figures are most likely too high, and the words are best read as a comparison of two setups, not as a rating of a car. The limits of the top two bands come from secondary sources and have not been checked against the text of the standard.',
  'Зчеплення: як коливається навантаження шини': 'Grip: how the tire load swings',
  'Шина тримає дорогу силою, з якою її притиснуто. На нерівній дорозі ця сила коливається довкола ваги, що припадає на колесо, і міра цього коливання — середньоквадратичне відхилення, поділене на статичне навантаження (у літературі про вантажівки й дорожнє покриття його називають коефіцієнтом динамічного навантаження). Що більше коливання, то частіше шина недовантажена, а коли сила падає до нуля, колесо в повітрі й не тримає зовсім. До того ж шина з удвічі більшим навантаженням дає менше ніж удвічі більшу силу, тож навіть без відривів коливання з’їдає частину зчеплення: це показує цифра «зчеплення» в стовпчику.':
    'A tire holds the road with the force pressing it down. On an uneven road that force swings about the weight on the wheel, and the measure of the swing is its RMS deviation over the static load (the literature on trucks and pavements calls it the dynamic load coefficient). The bigger the swing, the more often the tire is underloaded, and when the force drops to zero the wheel is in the air and does not hold at all. On top of that, a tire with twice the load gives less than twice the force, so even without lifting off the swing eats some of the grip: that is the “grip” figure on the bar.',
  'Buhari та ін.': 'Buhari et al.',
  'М’яка підвіска добре ізолює кузов, але колесу треба більше місця. Сцена показує середньоквадратичний хід і скільки лишилося до відбійника в найглибшій точці проїзду. Удар у відбійник — це і різкий поштовх у кузов, і стрибок навантаження шини.':
    'A soft suspension isolates the body well, but the wheel needs more room. The scene shows the RMS travel and how much was left to the bump stop at the deepest point of the run. Hitting the bump stop is both a sharp jolt into the body and a jump in the tire load.',
  'Чому немає єдиного балу': 'Why there is no single score',
  'Графік поруч зі стовпчиками показує, що комфорт і зчеплення хочуть різного амортизатора: комфорт — м’якого, шина — значно твердішого. Це не вада якоїсь конструкції, а властивість самої системи «кузов — пружина — колесо — шина»: Хедрік і Бутсуен (1990) показали, що з трьох відгуків чверті авто (прискорення кузова, хід і прогин шини) незалежно можна задати лише один, а решта випливають з нього. Будь-який єдиний бал — це вибір ваг між трьома кутами трикутника, тобто вибір, для чого авто: для таксі, для траси чи для бездоріжжя.':
    'The chart beside the bars shows that comfort and grip want different shock absorbers: comfort a soft one, the tire a much firmer one. That is not a flaw of any one design but a property of the body–spring–wheel–tire system itself: Hedrick and Butsuen (1990) showed that of the quarter car’s three responses (body acceleration, travel and tire deflection) only one can be set independently, and the others follow from it. Any single score is a choice of weights between the three corners of the triangle, that is, a choice of what the car is for: a taxi, a track or rough country.',
  'Стенд і незмінна точка': 'The rig and the invariant point',
  'Ще одна межа видна на стенді. На частоті √(k_t/m_u), близько 13 Гц для цього кута, кузов рухається майже однаково з будь-яким амортизатором: криві для різних ζ проходять майже через одну точку, а без демпфування шини точно через неї. Змінити її можна лише масою колеса. Швидкий прохід частот тут збрехав би: кузову на 1,2 Гц треба кілька секунд, щоб розгойдатися, тому стенд зупиняється на кожній частоті й чекає.':
    'One more limit shows on the rig. At √(k_t/m_u), about 13 Hz for this corner, the body moves almost the same with any shock absorber: the curves for different ζ pass almost through one point, and exactly through it without tire damping. Only the wheel’s mass can move it. A quick frequency sweep would lie here: the body at 1.2 Hz needs a few seconds to build up its swing, so the rig stops at each frequency and waits.',
  'Стенди в шиномонтажі (метод EUSAMA) теж трусять колесо, але міряють найменше навантаження шини біля 10–20 Гц і так перевіряють, чи живий амортизатор. Оцінкою підвіски на дорозі це не є: з демпфуванням показник росте дедалі повільніше і навіть за широкої зміни демпфування змінюється менш ніж на 35 пунктів, а тертя в підвісці додає до нього до 30 пунктів.':
    'Shop testers (the EUSAMA method) shake the wheel too, but they measure the lowest tire load around 10–20 Hz and so check whether the shock absorber is still alive. That is not a rating of the suspension on the road: the figure grows ever more slowly with damping and moves by less than 35 points even over a wide range of damping, while friction in the suspension adds up to 30 points to it.',
  // The axle as a whole (axle-model.ts).
  'Стабілізатор': 'Anti-roll bar',
  'Пружний сталевий пруток поперек авто, кінцями з’єднаний з обома колесами осі. Коли кузов нахиляється в повороті, одне колесо йде вгору, а друге вниз, пруток закручується й опирається крену. Коли обидва колеса йдуть разом, він не працює.':
    'A springy steel bar across the car, its ends joined to both wheels of the axle. When the body leans in a corner, one wheel rises and the other drops, so the bar twists and resists the roll. When both wheels move together, it does nothing.',
  'Стійка стабілізатора': 'Anti-roll bar link',
  'Коротка тяга з кульовими шарнірами на кінцях. Передає зусилля з кінця стабілізатора на підвіску колеса й дає їм рухатися одне відносно одного.':
    'A short link with a ball joint at each end. It passes the force from the end of the anti-roll bar to the wheel’s suspension and lets the two move relative to each other.',
  'Зубчаста рейка в картері, закріпленому на підрамнику. Шестерня на кінці рульового вала рухає її вбік, і рейка тягне за собою обидві рульові тяги. Гофровані пильники захищають внутрішні шарніри тяг.':
    'A toothed rack in a housing bolted to the subframe. A pinion on the end of the steering shaft moves it sideways, and the rack pulls both tie rods with it. Pleated boots protect the tie rods’ inner joints.',
  // The body shell of the chassis (src/scene/car/parts.ts), which the car overview shares.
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
  'Усі підвіски': 'All suspensions',
  'Кожна компоновка зі своїми реальними авто. Значок — вид спереду, обчислений з точок кріплення: ланки, колесо, лінія від плями контакту через миттєвий центр і центр крену на середині авто.': 'Each layout with its real cars. The icon is the front view computed from the hardpoints: the links, the wheel, the line from the contact patch through the instant center, and the roll center on the middle of the car.',
  'Вид спереду: {name}': 'Front view: {name}',
  'Розвал на 25 мм стиску': 'Camber over 25 mm of bump',
  'Центр крену': 'Roll center',
  'Непідресорена маса кута': 'Unsprung mass of a corner',
  'Цифри — для власної геометрії сторінки (у Макферсона виміряної JTEKT, в інших типової) у проєктному положенні. У скручуваної балки розвал на стиску рахується для обох коліс разом, а значок показує її ззаду. Нерозрізні мости отримають свої сторінки згодом.': 'The numbers are for each page’s own geometry (measured by JTEKT for the MacPherson, typical for the others) at design ride height. For the twist beam the camber on bump is for both wheels together, and its glyph shows it from behind. Solid axles get their pages later.',
  'Інший тип підвіски': 'Another type of suspension',
  'Попередня підвіска': 'Previous suspension',
  'Попередня': 'Previous',
  'Наступна підвіска': 'Next suspension',
  'Наступна': 'Next',
  'Авто з цією підвіскою': 'Cars with this suspension',
  'Подвійні поперечні важелі': 'Double wishbone',
  'Багаторичажна підвіска': 'Multi-link suspension',
  'Поздовжні важелі': 'Trailing arms',
  'Косі важелі': 'Semi-trailing arms',
  'Хитний міст': 'Swing axle',
  'Поздовжній важіль': 'Trailing arm',
  'Важіль, що тягнеться від кузова назад до колеса й хитається на осі поперек авто. Колесо ходить по дузі в площині, паралельній боку авто, тож розвал відносно кузова не змінюється, а на крені колесо нахиляється разом із кузовом.':
    'An arm that reaches back from the body to the wheel and swings on an axis across the car. The wheel moves on an arc in a plane parallel to the side of the car, so its camber relative to the body does not change, and in roll the wheel leans with the body.',
  'Косий важіль': 'Semi-trailing arm',
  'Трикутний важіль, вісь хитання якого повернута в плані на кут між поперечною й поздовжньою. На ході колесо набирає від’ємний розвал і трохи сходження, а піввісь мусить змінювати довжину, тож на ній два шарніри з осьовим ходом.':
    'A triangular arm whose pivot axis is turned in plan to an angle between transverse and longitudinal. Over the travel the wheel gains negative camber and a little toe-in, and the halfshaft has to change length, so it has two joints with plunge.',
  'Труба з піввіссю всередині, що хитається на шарнірі біля диференціала, і поздовжня тяга, яка тримає її від повороту. Колесо завжди перпендикулярне до піввісі, тому розвал змінюється сильно, а центр крену стоїть високо.':
    'A tube with the halfshaft inside that swings on a joint by the differential, and a radius rod that keeps it from turning. The wheel is always square to the halfshaft, so camber changes a lot and the roll center stands high.',
  'Маточина на важелі': 'Hub on the arm',
  'Корпус підшипника маточини, жорстко прикручений до важеля або відлитий разом із ним. Окремих шарнірів між ними немає, тож колесо разом із важелем лише хитається навколо осі через два сайлентблоки.':
    'The housing of the hub bearing, bolted rigidly to the arm or cast in one piece with it. There are no joints between them, so the wheel and the arm only swing together about the axis through two bushings.',
  'Маточина на трубі': 'Hub on the tube',
  'Корпус підшипника маточини на кінці труби хитного моста. Окремих шарнірів між ними немає, тож колесо разом із трубою хитається навколо осі, що йде через шарнір біля диференціала й сайлентблок поздовжньої тяги.':
    'The housing of the hub bearing at the end of the swing axle’s tube. There are no joints between them, so the wheel and the tube swing together about the axis that runs through the joint by the differential and the radius rod’s bushing.',
  'Сидить на кінці піввісі в трубі хитного моста. Шарніра біля колеса немає, тому колесо завжди перпендикулярне до піввісі й нахиляється разом із нею.':
    'Sits at the end of the halfshaft in the swing axle’s tube. There is no joint at the wheel, so the wheel is always square to the halfshaft and leans with it.',
  'Кут осі хитання': 'Pivot axis angle',
  'Підйом кузова від 1 кН бічної сили': 'Body lift from 1 kN of side force',
  'Шарнір піввісі: кут': 'Halfshaft joint: angle',
  '{value} Н': '{value} N',
  'Задня підвіска передньопривідного авто · вісь хитання поперек авто · типова геометрія': 'Rear suspension of a front-wheel-drive car · pivot axis across the car · typical geometry',
  'Задня підвіска задньопривідного авто · вісь хитання під кутом · типова геометрія': 'Rear suspension of a rear-wheel-drive car · pivot axis at an angle · typical geometry',
  'Задня підвіска авто з двигуном ззаду · вісь хитання вздовж авто · типова геометрія': 'Rear suspension of a rear-engined car · pivot axis along the car · typical geometry',
  '{layout}. Центр крену в спокої {rc} мм, вісь хитання на висоті {pivot} мм. 0° — вісь поперек авто, 90° — уздовж.':
    '{layout}. Roll center at rest {rc} mm, pivot axis {pivot} mm up. 0°: the axis across the car, 90°: along it.',
  'Передня підвіска задньопривідного авто · типова геометрія': 'Front suspension of a rear-wheel-drive car · typical geometry',
  'Задня підвіска задньопривідного авто · п’ять тяг · типова геометрія': 'Rear suspension of a rear-wheel-drive car · five links · typical geometry',
  'Передня підвіска': 'Front suspension',
  'Задня підвіска': 'Rear suspension',
  'Виміряна JTEKT': 'Measured by JTEKT',
  'Типова': 'Typical',
  'маса': 'mass',
  'розподіл ваги між осями': 'weight split between the axles',
  'висота центра мас': 'center of mass height',
  'колія спереду': 'front track',
  'колія ззаду': 'rear track',
  'розмір шин': 'tire size',
  'опис підвіски': 'the description of the suspension',
  'плече осі повороту кулака': 'the knuckle’s kingpin offset',
  'нахил осі повороту кулака': 'the knuckle’s steering axis inclination',
  'тип передньої підвіски': 'the front suspension type',
  'передній стабілізатор': 'the front anti-roll bar',
  'задній стабілізатор': 'the rear anti-roll bar',
  'Двигун цього авто': 'This car’s engine',
  'Точки кріплення важелів — типова геометрія цієї компоновки, поставлена на колію й шини авто: виробники їх не публікують. Пружини, амортизатори й стабілізатори теж типові.': 'The hardpoints are this layout’s typical geometry set on the car’s track and tires: makers do not publish them. The springs, shocks and sway bars are typical too.',
  'Не звірено: {list}.': 'Not verified: {list}.',
  'Джерела: {list}.': 'Sources: {list}.',
  'Розвал, °': 'Camber, °',
  'Сходження, °': 'Toe, °',
  'Зсув плями вбік, мм': 'Contact patch shift sideways, mm',
  'Центр крену, мм': 'Roll center, mm',
  'хід, мм': 'travel, mm',
  'Занизити на 40 мм': 'Lower by 40 mm',
  'Висота внутрішнього шарніра тяги': 'Height of the inner tie rod joint',
  'Кермо': 'Steering',
  'Накласти криві': 'Overlay curves',
  'П’ять тяг, один рух': 'Five links, one motion',
  'Кожна тяга сталої довжини забирає в кулака один рух із шести. Знімай їх по одній і дивись, як кулак хитається вздовж рухів, що звільнилися.': 'Each link of fixed length takes one of the knuckle’s six motions away. Remove them one by one and watch the knuckle wobble along the motions set free.',
  'Зняти тягу': 'Remove a link',
  'Повернути всі': 'Put all back',
  'Розвал, сходження, зсув плями контакту й висота центра крену залежно від ходу колеса': 'Camber, toe, contact patch shift and roll center height against wheel travel',
  'Вид спереду': 'Front view',
  'сходження до зсуву тяги': 'toe before the tie rod moved',
  'крапка — авто в спокої': 'dot: the car at rest',
  'Занижене авто стоїть на 40 мм вище по кривих. Центр крену: {from} → {to} мм. Набір розвалу до відбійника: {g0}° → {g1}°, розвороту немає.': 'A car lowered by 40 mm sits 40 mm further up the curves. Roll center: {from} → {to} mm. Camber gained up to the bump stop: {g0}° → {g1}°, with no reversal.',
  'Занижене авто стоїть на 40 мм вище по кривих. Центр крену: {from} → {to} мм. Розвал набирається ще {g0}°, а заниженому лишається {g1}°: далі він повертає назад.': 'A car lowered by 40 mm sits 40 mm further up the curves. Roll center: {from} → {to} mm. Camber still builds {g0}°, the lowered car has {g1}° left: past that it turns back.',
  'Підрулювання на ході: {value}° на 25 мм. Зсунь шарнір — крива сходження нахилиться.': 'Bump steer: {value}° per 25 mm. Move the joint and the toe curve tilts.',
  'Підрулювання на ході: {value}° на 25 мм. Так з’являється підрулювання на нерівностях: колесо саме повертає, коли йде вгору чи вниз.': 'Bump steer: {value}° per 25 mm. This is how bump steer appears: the wheel steers by itself as it moves up or down.',
  'Вид спереду: ланки, миттєвий центр і центр крену': 'Front view: the links, the instant center and the roll center',
  'Центр крену зараз': 'Roll center now',
  'Центр крену в спокої': 'Roll center at rest',
  'Розвал набирається': 'Camber builds',
  'до відбійника': 'up to the bump stop',
  'Розвал на ході': 'Camber on the travel',
  'не змінюється': 'stays the same',
  'Занижене авто стоїть на 40 мм вище по кривих. Центр крену: {from} → {to} мм. Розвал на ході не змінюється, тож заниження його не зачіпає.': 'A car lowered by 40 mm sits 40 mm further up the curves. Roll center: {from} → {to} mm. The camber stays the same on the travel, so lowering leaves it alone.',
  'до {value} мм ходу, далі назад': 'up to {value} mm of travel, then turns back',
  'Внутрішній ШРУС: хід': 'Inner CV joint: plunge',
  '{min}…{max} мм із {lo}…{hi}': '{min}…{max} mm of {lo}…{hi}',
  'Внутрішній ШРУС: кут': 'Inner CV joint: angle',
  '{value}° із {limit}°': '{value}° of {limit}°',
  'Зовнішній ШРУС на повороті й стиску': 'Outer CV joint at lock and bump',
  'Зовнішній ШРУС: кут': 'Outer CV joint: angle',
  'Ступенів свободи кулака': 'Knuckle’s degrees of freedom',
  'Ступенів свободи: {value}': 'Degrees of freedom: {value}',
  'Про цю компоновку загалом': 'About this layout in general',
  '{value} мм рейки': '{value} mm of rack',
  // The pushrod page (stage P14): its name and line, its part cards, the third spring's block and unverified names.
  'Штовхач і коромисло': 'Pushrod and rocker',
  'Передня підвіска гоночного авто · пружина в кузові, третя пружина · типова геометрія': 'Front suspension of a racing car · spring inside the body, third spring · typical geometry',
  'колісна база': 'wheelbase',
  'пружини': 'springs',
  'треті пружини': 'third springs',
  'Штовхач': 'Pushrod',
  'Тонка тяга від нижнього важеля до коромисла на кузові. Коли колесо йде вгору, вона штовхає коромисло й працює на стиск, тому мусить бути товстішою, ніж тяга, що тягне (pullrod).':
    'A thin rod from the lower arm to the rocker on the body. When the wheel rises it pushes the rocker and works in compression, so it has to be thicker than a rod that pulls (pullrod).',
  'Коромисло': 'Rocker',
  'Важіль на осі в кузові: одним плечем його повертає штовхач, другим він стискає пружину з амортизатором. Відношення плечей і кути між ними задають, на скільки стискається пружина за міліметр ходу колеса і як це відношення росте на ході.':
    'A lever on an axis in the body: the pushrod turns it by one arm, and with the other it compresses the spring and the shock absorber. The ratio of the arms and the angles between them set how far the spring compresses per millimeter of wheel travel and how that ratio rises over the travel.',
  'Третя пружина': 'Third spring',
  'Пружина поперек авто між коромислами лівого й правого колеса. Коли обидва колеса йдуть угору, коромисла повертаються в один бік і стискають її; на крені вони повертаються назустріч, і її довжина майже не змінюється. Тож вона тримає кузов на підйомі, а крену майже не помічає.':
    'A spring across the car between the rockers of the left and right wheels. When both wheels rise, the rockers turn the same way and compress it; in roll they turn against each other and its length barely changes. So it holds the body in heave and hardly notices roll.',
  'Тримає вагу авто й приймає удари від дороги. Стоїть усередині кузова разом з амортизатором, а стискає її коромисло, тож вона не важить на колесі й не заважає повітрю.':
    'Carries the car’s weight and takes the blows from the road. It sits inside the body with the shock absorber and the rocker compresses it, so it adds no weight to the wheel and stays out of the airflow.',
  'Вона стоїть поперек авто між коромислами лівого й правого колеса. Посунь повзунок: жорсткість на підйом росте, а на крен майже не змінюється.':
    'It sits across the car between the rockers of the left and right wheels. Move the slider: the heave stiffness grows, and the roll stiffness barely changes.',
  'Додає кожному колесу на підйомі': 'Adds to each wheel in heave',
  'На підйом': 'In heave',
  'На крен': 'In roll',
  'Бліда позначка — без третьої пружини. Жорсткість на підйом — на кожне колесо, коли обидва йдуть угору на 10 мм; на крен — від пружин, коли одне колесо йде вгору, а друге вниз (без стабілізатора). Сцени з одним колесом третьої пружини не бачать: вона працює, лише коли рухаються обидва.':
    'The pale mark is without the third spring. Heave stiffness is per wheel, with both rising 10 mm; roll stiffness is from the springs, with one wheel rising and the other dropping (no anti-roll bar). The single-wheel scenes do not see the third spring: it works only when both wheels move.',
  '{value} Н·м/°': '{value} N·m/°',
  '{change} до значення без третьої пружини': '{change} against the value without the third spring',
  // The cards of a solid axle's parts (src/scene/suspension/solid-parts.ts).
  'Картер моста': 'Axle housing',
  'Сталева труба від колеса до колеса з диференціалом посередині. Обидва колеса сидять на ній жорстко, тож удар під одним нахиляє й друге, а вся вага картера з диференціалом і головною передачею ходить разом із колесами як непідресорена маса. Піввісі обертаються всередині картера.':
    'A steel tube from wheel to wheel with the differential in the middle. Both wheels sit on it rigidly, so a bump under one tilts the other too, and the whole weight of the housing with the differential and the final drive moves with the wheels as unsprung mass. The halfshafts turn inside the housing.',
  'Труба де Діона': 'De Dion tube',
  'Легка труба, що жорстко тримає обидві маточини, як картер моста, але без диференціала: його закріплено на кузові. Тому колеса лишаються паралельними, а непідресорена маса менша. Тут труба обходить диференціал ззаду.':
    'A light tube that holds both hubs rigidly, like an axle housing, but without the differential: that is mounted on the body. So the wheels stay parallel and the unsprung mass is smaller. Here the tube passes behind the differential.',
  'Нижня поздовжня тяга': 'Lower trailing link',
  'Тримає міст уздовж авто й передає на кузов силу тяги й гальмування. Хитається на сайлентблоках з обох кінців.':
    'Holds the axle fore and aft and passes the drive and braking forces to the body. It pivots on bushings at both ends.',
  'Верхня поздовжня тяга': 'Upper trailing link',
  'Разом із нижньою тягою не дає мосту провертатися від моменту на колесах. Від того, де в боковому виді перетинаються лінії верхніх і нижніх тяг, залежить, наскільки задок присідає під час розгону.':
    'Together with the lower link it keeps the axle from rotating under the torque at the wheels. Where the lines of the upper and lower links meet in side view sets how much the rear squats under acceleration.',
  'Тяга Панара': 'Panhard rod',
  'Поперечна тяга від кузова з одного боку до моста з другого. Тримає міст упоперек, але ходить по дузі, тож на ході зсуває міст убік. Центр крену лежить на її висоті.':
    'A lateral rod from the body on one side to the axle on the other. It locates the axle sideways, but swings in an arc, so over its travel it shifts the axle sideways. The roll center lies at its height.',
  'Механізм Ватта': 'Watt’s linkage',
  'Коромисло на мосту й дві тяги до кузова в протилежні боки. Коли міст іде вгору чи вниз, коромисло повертається, і середина моста лишається майже на одній вертикалі, без бічного зсуву тяги Панара. Центр крену лежить на осі коромисла.':
    'A rocker on the axle and two links to the body running in opposite directions. When the axle moves up or down, the rocker turns, and the middle of the axle stays almost on one vertical line, without the sideways shift of a Panhard rod. The roll center lies at the rocker’s pivot.',
  'Ресора': 'Leaf spring',
  'Пакет зігнутих сталевих листів. Тримає вагу, працює пружиною й сама тримає міст уздовж і впоперек, тож тяг не треба. Видно, як вона прогинається на ході, а міст на ній трохи повертається.':
    'A pack of curved steel leaves. It carries the weight, works as the spring and locates the axle both fore and aft and sideways by itself, so no links are needed. You can see it flex over the travel, and the axle turn slightly on it.',
  'Сережка ресори': 'Leaf spring shackle',
  'Коротка ланка між заднім вушком ресори й кузовом. Ресора на ході змінює довжину між вушками, і сережка хитається, щоб їй не заважати.':
    'A short link between the rear eye of the leaf spring and the body. The spring changes its length between the eyes over its travel, and the shackle swings so as not to resist it.',
  'Гумова втулка у вушку тяги. Коли тяг більше, ніж треба, міст не може рухатися, не стиснувши їх, і тоді закушування беруть на себе сайлентблоки. Сайт фарбує їх червоним відповідно до того, наскільки розтягнуто чи стиснуто тягу.':
    'A rubber bushing in the eye of a link. When there are more links than needed, the axle cannot move without squeezing them, and then the bushings take up the binding. The site colors them red according to how far the link is stretched or compressed.',
  'Стоїть на мосту й упирається в кузов. Міст тримають тяги, тож пружина лише несе вагу й приймає удари.':
    'Sits on the axle and bears against the body. The links locate the axle, so the spring only carries the weight and takes the bumps.',
  'Нижнім вушком кріпиться до моста, верхнім до кузова. Гасить коливання кузова й підскакування важкого моста.':
    'Its lower eye is mounted on the axle and its upper eye on the body. It damps the oscillation of the body and the hop of the heavy axle.',
  'Обертається на підшипнику в кінці моста. До її фланця кріпляться гальмівний диск і колесо.':
    'Turns on a bearing at the end of the axle. The brake rotor and the wheel bolt to its flange.',
  'Закріплений на кінці моста й охоплює диск. Тиск гальмівної рідини притискає колодки до диска.':
    'Mounted on the end of the axle and straddling the rotor. Brake fluid pressure presses the pads against the rotor.',
  'Диференціал на кузові': 'Body-mounted differential',
  'Головна передача й диференціал закріплені на кузові, а не на мосту, тож їхня вага не ходить із колесами. Момент до коліс передають піввісі з шарнірами на обох кінцях.':
    'The final drive and the differential are mounted on the body, not on the axle, so their weight does not move with the wheels. Halfshafts with joints at both ends carry the torque to the wheels.',
  'Іде від диференціала на кузові до маточини на трубі. Відстань між маточинами стала, а виходи диференціала нерухомі, тож на ході піввісь мусить трохи змінювати довжину: це бере внутрішній шарнір.':
    'Runs from the differential on the body to the hub on the tube. The distance between the hubs is fixed and the differential’s outputs do not move, so over the travel the halfshaft has to change its length a little: the inner joint takes this up.',
  'Підлога над мостом і кронштейни, до яких кріпляться тяги, пружини й амортизатори.':
    'The floor above the axle and the brackets that the links, springs and shock absorbers mount to.',

  // The roll scene (src/ui/suspensions/roll-scene.ts, roll-text.ts, roll-chart.ts).
  'Крен': 'Roll',
  'Немає': 'None',
  'Заводський': 'Factory',
  'Товстий': 'Thick',
  'Передня вісь': 'Front axle',
  'Задня вісь': 'Rear axle',
  'Усе шасі': 'Whole chassis',
  'Стабілізатор спереду': 'Front anti-roll bar',
  'Стабілізатор ззаду': 'Rear anti-roll bar',
  'Діаметр, мм': 'Diameter, mm',
  'мм': 'mm',
  'немає': 'none',
  'Бокове прискорення': 'Lateral acceleration',
  'Центри крену': 'Roll centers',
  'Різко повернути': 'Turn sharply',
  'Скідпед': 'Skidpad',
  'Розвал зовнішнього колеса до дороги залежно від бокового прискорення, або перенесення ваги в часі під час різкого повороту': 'Camber of the outer wheel to the road against lateral acceleration, or load transfer over time in a sharp turn',
  '{car}: маса, розподіл ваги й колії з даних авто, пружини й стабілізатори типові.': '{car}: mass, weight distribution and tracks from the car’s data; springs and anti-roll bars are typical.',
  'Типовий хот-хетч (оцінка): 1250 кг, 62 % ваги спереду, центр мас на 0,55 м, спереду ця стійка JTEKT, ззаду типова скручувана балка без окремого стабілізатора.': 'A typical hot hatch (estimate): 1250 kg, 62 % of the weight in front, center of mass at 0.55 m, this JTEKT strut in front and a typical twist beam at the rear with no separate anti-roll bar.',
  'Типове компактне передньопривідне авто (оцінка): 1400 кг, 60 % ваги спереду, стійки спереду й ця балка ззаду, зі стабілізатором у балці.': 'A typical compact front-drive car (estimate): 1400 kg, 60 % of the weight in front, struts in front and this beam at the rear, with an anti-roll bar inside the beam.',
  'Типове задньопривідне авто (оцінка): 1400 кг, 52 % ваги спереду, подвійні важелі спереду й багаторичажна ззаду.': 'A typical rear-drive car (estimate): 1400 kg, 52 % of the weight in front, double wishbones in front and a multilink at the rear.',
  'Стійка JTEKT, типовий хот-хетч': 'JTEKT strut, typical hot hatch',
  'Подвійні важелі, типове авто': 'Double wishbones, typical car',
  'передня вісь': 'front axle',
  'задня вісь': 'rear axle',
  'через важелі й непідресорені маси, миттєво': 'through the links and unsprung masses, at once',
  'пружини й стабілізатор, з креном': 'springs and anti-roll bar, with the roll',
  'разом': 'total',
  '{value} g': '{value} g',
  'Різкий поворот: {value} g за 0,3 с.': 'Sharp turn: {value} g in 0.3 s.',
  'Авто перекинулося.': 'The car rolled over.',
  'Скідпед: прискорення росте до межі шин, {value} g.': 'Skidpad: the acceleration rises to the tires’ limit, {value} g.',
  'Сталий поворот ліворуч: праві колеса зовнішні.': 'Steady left turn: the right wheels are the outer ones.',
  'передня': 'front',
  'задня': 'rear',
  'Крен кузова': 'Body roll',
  '{deg}° ({grad}°/g)': '{deg}° ({grad}°/g)',
  'Перенесення спереду': 'Front share of load transfer',
  'Центр крену, {axle} вісь': 'Roll center, {axle} axle',
  'Підйом кузова': 'Body jacking',
  'Розвал зовнішнього до дороги': 'Outer wheel camber to the road',
  'Колеса, {axle} вісь': 'Wheels, {axle} axle',
  'Внутрішнє / зовнішнє колесо': 'Inner / outer wheel',
  '{inner} / {outer} кН': '{inner} / {outer} kN',
  'Недостатня поворотність {us}°/g: передня вісь бере {share} % перенесення ваги.': 'Understeer {us}°/g: the front axle takes {share} % of the load transfer.',
  'Недостатня поворотність {us}°/g замість {us0}°/g із заводськими стабілізаторами: передня вісь бере {share} % перенесення замість {share0} %.': 'Understeer {us}°/g instead of {us0}°/g with the factory anti-roll bars: the front axle takes {share} % of the load transfer instead of {share0} %.',
  'Шина з більшим навантаженням тримає менше на кожен кілоньютон, тож вісь, яка бере більшу частку, потребує більшого кута відведення.': 'A tire under more load grips less per kilonewton, so the axle that takes the larger share needs a larger slip angle.',
  'Авто охочіше йде прямо, ніж повертає.': 'The car would rather go straight than turn.',
  'Авто повертає охочіше, а задня вісь ближча до заносу.': 'The car turns in more willingly, and the rear is closer to sliding out.',
  'Від’ємне число — надмірна поворотність: задні шини потребують більшого кута, ніж передні.': 'A negative number is oversteer: the rear tires need a larger angle than the front ones.',
  'Модель ставить однакові шини на обидві осі й не має податливості підвіски та керма, яка в серійного авто дає більшу частину недостатньої поворотності. Тож важить, як змінюється число, а не саме число.':
    'The model puts the same tires on both axles and has no suspension or steering compliance, which gives a production car most of its understeer. So what matters is how the number changes, not the number itself.',
  'Обидва внутрішні колеса в повітрі: авто стає на два колеса.': 'Both inner wheels are in the air: the car is up on two wheels.',
  'Внутрішнє заднє колесо в повітрі: задня вісь бере {share} % перенесення, а в статиці воно мало лише {kn} кН.': 'The inner rear wheel is in the air: the rear axle takes {share} % of the load transfer, and at rest that wheel carried only {kn} kN.',
  'Внутрішнє переднє колесо в повітрі: передня вісь бере {share} % перенесення, а в статиці воно мало {kn} кН.': 'The inner front wheel is in the air: the front axle takes {share} % of the load transfer, and at rest that wheel carried {kn} kN.',
  'На передньопривідному авто воно першим почало б буксувати під газом.': 'On a front-drive car it would be the first to spin under power.',
  'Шини такої бічної сили вже не дають: справжнє авто ковзало б раніше. Сцена задає прискорення сама, щоб показати, куди йде вага.': 'The tires cannot make this much side force: a real car would slide first. The scene imposes the acceleration to show where the weight goes.',
  'навантаження в статиці': 'load at rest',
  'через важелі, миттєво': 'through the links, at once',
  'пружини й стабілізатор, потребує крену': 'springs and anti-roll bar, needs body roll',
  'непідресорені маси': 'unsprung masses',
  'Стовпчик над колесом — навантаження шини: 1 кН = 40 мм. Що додалося, стоїть кольором зверху, а що забрано, лишається блідим контуром до рівня статики (риска).': 'The bar over a wheel is the tire’s load: 1 kN = 40 mm. What was added stands on top in color; what was taken away stays as a pale outline up to the load at rest (the tick).',
  'Маса, центр мас і моменти інерції цього авто виміряла NHTSA.': 'NHTSA measured this car’s mass, center of mass and moments of inertia.',
  'Моменти інерції від виробника.': 'Moments of inertia from the maker.',
  'Моменти інерції оцінено з маси, бази й колії за середніми відношеннями шістнадцяти авто, які виміряла NHTSA.': 'Moments of inertia estimated from the mass, wheelbase and track with the mean ratios of sixteen cars NHTSA measured.',
  'Що насправді означає висота центра крену': 'What the roll center height really means',
  'Центр крену — це побудова: лінії від плям контакту через миттєві центри. Жорстка модель зі сталими пружинами каже, що чим вище центр крену, тим менше плече бічної сили до осі крену і тим менший крен.': 'The roll center is a construction: lines from the contact patches through the instant centers. A rigid model with the same springs says that the higher the roll center, the shorter the side force’s arm to the roll axis and the less the body rolls.',
  'Chrysler перевірив це на справжньому авто: передній центр крену ставили на 0, 65 і 132 мм, не змінюючи пружин і стабілізаторів. Усталений крен не змінився, недостатня поворотність майже теж (2,7–2,9°/g). Змінилася швидкість крену в різкому маневрі, 8,2–9,6°/с, і водії це помітили.': 'Chrysler tested this on a real car: the front roll center was set at 0, 65 and 132 mm without changing the springs or anti-roll bars. Steady-state roll did not change, and understeer barely did (2.7–2.9°/g). What changed was the roll rate in a sharp maneuver, 8.2–9.6°/s, and the drivers noticed.',
  'Передній центр крену, мм': 'Front roll center, mm',
  'Chrysler, вимір, °/g': 'Chrysler, measured, °/g',
  'Жорстка модель цього авто, °/g': 'Rigid model of this car, °/g',
  'Модель на цьому екрані рахує те саме авто з іншим переднім центром крену й дає менший усталений крен. Розбіжність не означає, що вимір хибний: у моделі немає податливості сайлентблоків і шин, а силовий центр крену відрізняється від кінематичного. Тож підпис сцени не каже, що крен не залежить від центра крену, але й не обіцяє, що високий центр крену його прибере.': 'The model on this screen computes the same car with another front roll center and gives less steady-state roll. The mismatch does not mean the measurement is wrong: the model has no bushing or tire compliance, and the force-based roll center differs from the kinematic one. So the scene does not claim that roll is independent of the roll center, nor does it promise that a high roll center removes it.',
  'Джерело виміру: Lukianov, Singh, «Vehicle Roll Centers and Roll Axis Examined Again» (Chrysler, 2008).': 'Source of the measurement: Lukianov, Singh, “Vehicle Roll Centers and Roll Axis Examined Again” (Chrysler, 2008).',
  'Розвал зовнішнього колеса до дороги, °': 'Outer wheel camber to the road, °',
  'бокове прискорення, g': 'lateral acceleration, g',
  'Перенесення на цій осі, кН': 'Load transfer on this axle, kN',
  'час, с': 'time, s',
  // The Setup panel's way into the designer, and what the designer says of a design carried from it (from-setup.ts).
  'Авто зі сторінки підвіски з твоїм налаштуванням.': 'The car from the suspension page with your setup.',
  'висоту кузова': 'the ride height',
  'тиск у шині': 'the tire pressure',
  'Конструктор поки не задає {settings}: тут стоять заводські значення.': 'The designer cannot set {settings} yet: the factory values stand here.',
  ' і ': ' and ',
  'Відкрити в конструкторі': 'Open in the designer',
  // The twist-beam page (stage P6a): the beam's part cards, its travel scene and the page's line.
  'Скручувана балка': 'Twist beam',
  'Поперечка між двома важелями, жорстка на згин і м’яка на кручення: зазвичай профіль, відкритий донизу. Коли обидва колеса йдуть угору разом, вона лише повертається з важелями. Коли одне колесо йде вгору, а друге ні, вона закручується, і цей опір працює як стабілізатор. Жовта смужка на ній показує закручування.':
    'A cross member between the two arms, stiff in bending and soft in torsion: usually a section open at the bottom. When both wheels rise together it only turns with the arms. When one wheel rises and the other does not, it twists, and that resistance works as an anti-roll bar. The yellow stripe on it shows the twist.',
  'Поздовжній важіль балки': 'Twist beam trailing arm',
  'Тягнеться від сайлентблока на кузові назад до маточини. Обидва важелі приварено до балки, тож у спільному ході вони хитаються, як звичайні поздовжні важелі, а на крені кожен повертається навколо лінії від свого сайлентблока до центра згину балки.':
    'It runs back from a bushing on the body to the hub. Both arms are welded to the beam, so when the wheels move together they swing like plain trailing arms, and in roll each one turns about the line from its bushing to the beam’s shear center.',
  'Стабілізатор у балці': 'Anti-roll bar in the beam',
  'Сталевий пруток або труба всередині профілю балки, приварена до неї біля важелів. Закручується разом із балкою й додає їй жорсткості на кручення, тож окремого стабілізатора з тягами не треба.':
    'A steel bar or tube inside the beam’s section, welded to it near the arms. It twists with the beam and adds to its torsional stiffness, so no separate anti-roll bar with links is needed.',
  'Гумова втулка у вушку важеля на кузові. Двома такими втулками вісь тримається на кузові, і від них же залежить, як вона піддається бічній силі.':
    'A rubber bushing in the arm’s eye on the body. The axle hangs on the body by two such bushings, and they also decide how it gives way to a side force.',
  'Стоїть на майданчику важеля біля маточини й упирається в кузов. Важелі з балкою тримають колесо, тож пружина лише несе вагу й приймає удари.':
    'It sits on a pad on the arm by the hub and pushes against the body. The arms and the beam locate the wheel, so the spring only carries the weight and takes the bumps.',
  'Нижнім вушком кріпиться до важеля біля маточини, верхнім до кузова. Гасить коливання кузова й підскакування колеса.':
    'Its lower eye is bolted to the arm by the hub, its upper one to the body. It damps the body’s motion and the wheel’s hop.',
  'Обертається на підшипнику на цапфі, привареній до кінця важеля. Розвал і сходження задано кутом цієї цапфи, тож регулювати їх нічим.':
    'It turns on a bearing on the stub axle welded to the end of the arm. Camber and toe are set by the angle of that stub, so there is nothing to adjust them with.',
  'Закріплений на кінці важеля й охоплює диск. На багатьох легких авто ззаду стоять барабанні гальма, тут намальовано диск.':
    'It is mounted at the end of the arm and straddles the disc. Many light cars have drum brakes at the rear; a disc is drawn here.',
  'Підлога над віссю, кронштейни сайлентблоків і чашки пружин та амортизаторів.': 'The floor over the axle, the bushings’ brackets and the cups of the springs and dampers.',
  'Задня підвіска передньопривідного авто · два важелі й балка між ними · типова геометрія': 'Rear suspension of a front-drive car · two arms and a beam between them · typical geometry',
  'Рухай повзунок «Хід колеса». Коли піднімається одне колесо, друге лишається на місці, і балка між важелями закручується: жовта смужка на ній перекошується. Коли обидва колеса йдуть угору разом, балка лише повертається з важелями.':
    'Move the “Wheel travel” slider. When one wheel rises, the other stays where it is, and the beam between the arms twists: the yellow stripe on it skews. When both wheels rise together, the beam only turns with the arms.',
  'Одне колесо': 'One wheel',
  'Обидва колеса': 'Both wheels',
  'Де балка з’єднує важелі': 'Where the beam joins the arms',
  'Модель балки — аналогія з двома осями: у спільному ході обидва важелі хитаються навколо лінії через сайлентблоки, а на крені кожен повертається навколо лінії від свого сайлентблока до центра згину балки. Сама балка тут не гнеться, а закручування між важелями намальовано рівномірним.':
    'The beam’s model is an analogy of two axes: when the wheels move together both arms swing about the line through the bushings, and in roll each one turns about the line from its bushing to the beam’s shear center. The beam itself does not bend here, and the twist between the arms is drawn even along it.',
  'Центр крену від місця балки': 'Roll center by the beam’s place',
  'Вид ззаду': 'Rear view',
  'Висота центра крену залежно від того, де балка з’єднує важелі': 'Height of the roll center by where the beam joins the arms',
  'центр колеса': 'wheel center',
  'біля опор': 'at the bushings',
  'біля коліс': 'at the wheels',
  'Вид ззаду: колеса, балка й центр крену': 'Rear view: the wheels, the beam and the roll center',
  'Центр крену в спокої {rc} мм. 0 — балка біля сайлентблоків, і вісь працює як два поздовжні важелі з центром крену на дорозі; 1 — біля коліс, як нерозрізний міст із центром крену на висоті балки.':
    'Roll center at rest {rc} mm. 0: the beam at the bushings, and the axle works as two trailing arms with the roll center on the road; 1: at the wheels, like a live axle with the roll center at the beam’s height.',
  'Закручування балки': 'Beam twist',
  'Момент у балці': 'Torque in the beam',
  'Хід коліс: ліве / праве': 'Wheel travel: left / right',
  '{l} / {r} мм': '{l} / {r} mm',
  'Розвал: ліве / праве': 'Camber: left / right',
  'Сходження: ліве / праве': 'Toe: left / right',
};
