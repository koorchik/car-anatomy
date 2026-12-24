// English for what the suspension pages share with the rest of the site: the cards of the parts of a corner and an axle
// and the names other sections call them by. The suspension pages' own text is in suspension.ts.
export const SUSPENSION_COMMON_EN: Record<string, string> = {
  // The page (src/ui/suspensions/).
  'Підвіска': 'Suspension',
  'Стійка Макферсон': 'MacPherson strut',
  'Розібрати': 'Take apart',
  'Сили': 'Forces',
  'Розвал': 'Camber',
  'Звідки цифри': 'Where the numbers come from',
  'Налаштувати': 'Setup',
  // The scenes and the bump scene (src/ui/suspensions/markup.ts, bump-text.ts, strip-chart.ts).
  'Сцена': 'Scene',
  'Наїхати': 'Drive over',
  // What Space does in each scene, in the help of the keys (keys.ts, sceneEventLabel).
  'Спочатку': 'Restart',
  // The scenes' time modes, inactive with the scene's reason (src/ui/suspensions/scene-regions.ts).
  'Показати': 'Show',
  'Пауза': 'Pause',
  'Продовжити': 'Resume',
  'Колеса': 'Wheels',
  '{value} км/год': '{value} km/h',
  'Колесо в повітрі': 'Wheel in the air',
  // The Setup panel (src/ui/suspensions/setup-panel.ts).
  'Комфорт': 'Comfort',
  'Спорт': 'Sport',
  'Заводські': 'Factory',
  '{value} бар': '{value} bar',
  '{value} Гц': '{value} Hz',
  'Справжня довжина цього відрізка': 'The real length of this bar',
  '{value} мм': '{value} mm',
  'Поворотний кулак': 'Steering knuckle',
  'Литий кулак, на якому обертається маточина колеса. До нього сходяться всі ланки: стійка, кульова опора важеля й рульова тяга, тож саме він визначає, як колесо ходить і повертається.':
    'A cast knuckle the wheel hub turns in. All the links meet here: the strut, the control arm’s ball joint and the tie rod, so the knuckle decides how the wheel moves and steers.',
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
  'Корпус амортизатора, жорстко з’єднаний з кулаком. У підвісці Макферсон він сам працює ланкою: його вісь тримає верх кулака, тому шток згинають бічні сили від колеса.':
    'The shock absorber body, fixed rigidly to the knuckle. In a MacPherson suspension it also serves as a link: its axis holds the top of the knuckle, so the wheel’s side forces bend the piston rod.',
  'Перевернута стійка': 'Upside-down strut',
  'Корпус амортизатора тут висить на верхній опорі, а не стоїть у кулаці: стійку перевернуто (upside-down). Як і звичайна стійка Макферсон, вона працює ланкою й тримає верх кулака, але бічні сили бере товста хромована труба, що глибоко заходить у корпус, а не тонкий шток. Тож стійка менше гнеться, а важкий корпус сидить на кузові, і з колесом ходить менша маса. Такі стійки, взяті з 911 GT3, стоять ззаду в Porsche 718 Cayman GT4.':
    'Here the shock absorber’s body hangs from the strut mount instead of standing in the knuckle: the strut is mounted upside down. Like a conventional MacPherson strut it works as a link and holds the top of the knuckle, but the side forces go into a thick chrome tube reaching deep into the body, not into a thin piston rod. So the strut bends less, and with the heavy body fixed to the car, less mass moves with the wheel. The Porsche 718 Cayman GT4 has these struts at the rear, taken from the 911 GT3.',
  'Внутрішня труба стійки': 'Strut inner tube',
  'Хромована труба перевернутої стійки, затиснута в кулаці, з нижньою чашкою пружини над затискачем. Ходить разом із колесом, ковзає в корпусі й несе на верхньому кінці поршень. Вона тонша за корпус, але набагато товща за шток звичайної стійки, тож менше гнеться під бічними силами.':
    'The chrome tube of an upside-down strut, clamped in the knuckle, with the spring’s lower seat above the clamp. It moves with the wheel, slides in the body and carries the piston on its upper end. It is thinner than the body but far thicker than a conventional strut’s piston rod, so it bends less under side forces.',
  'Тримає корпус перевернутої стійки в чашці кузова через гуму, яка гасить шум. Корпус проходить крізь опору, тож над нею видно його кришку. Зсув опори вбік змінює розвал.':
    'Holds the upside-down strut’s body in the strut tower through rubber that keeps noise out. The body passes through the mount, so its cap shows above it. Moving the mount sideways changes the camber.',
  'Пружний упор на внутрішній трубі під корпусом. Наприкінці ходу стиску корпус сідає на нього, упор різко твердне й не дає металу вдаритися в метал. Червоніє, коли стиснутий більш ніж на п’яту частину.':
    'A flexible stop on the inner tube under the body. At the end of bump travel the body lands on it, and it stiffens sharply and keeps metal from hitting metal. It turns red when squeezed by more than a fifth.',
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
    'Turns on a bearing in the knuckle. The brake rotor and the wheel bolt to its flange, and the CV joint’s splined stub shaft goes into it.',
  'Гальмівний диск': 'Brake rotor',
  'Обертається разом із колесом. Колодки скоби стискають його, і тертя перетворює рух на тепло. Канали між двома половинами диска продувають його повітрям.':
    'Turns with the wheel. The caliper’s pads clamp it, and friction turns motion into heat. Vanes between its two halves pump air through it.',
  'Скоба': 'Caliper',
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
  'Тримає верх кулака. Він коротший за нижній, тож під час стиску тягне верх колеса всередину, і на повороті зовнішнє колесо менше завалюється разом із кузовом. Хитається на двох сайлентблоках, а з кулаком з’єднаний кульовою опорою.':
    'Holds the top of the knuckle. It is shorter than the lower arm, so in bump it pulls the top of the wheel inward, and in a turn the outside wheel leans less with the body. It pivots on two bushings and joins the knuckle through a ball joint.',
  'Тяга сходження': 'Toe link',
  'Тримає задню частину кулака, щоб колесо не поверталося від бічних і гальмівних сил. Її довжиною виставляють сходження заднього колеса, а висотою внутрішнього шарніра задають, як воно змінюється з ходом підвіски.':
    'Holds the back of the knuckle so side and braking forces cannot steer the wheel. Its length sets the rear wheel’s toe, and the height of its inner joint sets how the toe changes with suspension travel.',
  'Нижня тяга': 'Lower link',
  'Одна з двох нижніх тяг. Кожна тримає кулак лише вздовж себе, а пара разом працює як нижній важіль з уявною кульовою опорою там, де сходяться їхні лінії. Тому й вісь повороту колеса тут уявна й зміщується з ходом підвіски.':
    'One of the two lower links. Each holds the knuckle only along its own length, and together the pair works as a lower arm with a virtual ball joint where their lines meet. That is why the steering axis is virtual here too and moves with suspension travel.',
  'Верхня тяга': 'Upper link',
  'Одна з двох верхніх тяг. Разом вони працюють як верхній важіль з уявною кульовою опорою за межами кулака. П’ять тяг лишають кулаку один рух — хід колеса, а їхні довжини й кути задають, як колесо змінює розвал і сходження з ходом підвіски.':
    'One of the two upper links. Together they work as an upper arm with a virtual ball joint outside the knuckle. Five links leave the knuckle a single motion, the wheel’s travel, and their lengths and angles set how camber and toe change along it.',
  'Носій стійки': 'Strut carrier',
  'Литий носій, жорстко з’єднаний зі стійкою, стоїть на нижньому важелі. Колісний кулак повертається в ньому навколо власної осі, ближчої до колеса, тож сама стійка з кермом не повертається. Вісь повороту підходить до середини колеса, і момент на ведучих колесах менше смикає кермо.':
    'A cast carrier fixed rigidly to the strut, standing on the lower control arm. The steering knuckle turns in it about its own axis, closer to the wheel, so the strut itself does not steer. The steering axis comes nearer the middle of the wheel, and torque at the driven wheels tugs at the steering wheel less.',
  'Колісний кулак': 'Steering knuckle',
  'Несе маточину й гальмо, а з кермом повертається в носії стійки на двох опорах, зверху й знизу. Лінія через них і є віссю повороту колеса. Рульова тяга тягне саме цей кулак.':
    'Carries the hub and the brake, and turns with the steering in the strut carrier on two bearings, one above and one below. The line through them is the steering axis. The tie rod pulls on this knuckle.',
  'Амортизатор': 'Shock absorber',
  'Корпус з оливою й поршнем, на який навито пружину. Нижнім вушком стоїть на важелі чи тязі, верхнім кінцем кріпиться до кузова. Ланкою він не працює: кулак тримають важелі чи тяги, тож бічні сили шток не згинають.':
    'A body with oil and a piston, with the coil spring around it. Its lower eye sits on an arm or a link, and its top end is fixed to the body. It is not a link: the arms or links hold the knuckle, so side forces do not bend the piston rod.',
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
  'Корпус амортизатора, жорстко з’єднаний з носієм. Як у звичайній стійці Макферсон, він працює ланкою: його вісь тримає верх носія, тому шток згинають бічні сили від колеса.':
    'The shock absorber body, fixed rigidly to the carrier. As in a conventional MacPherson strut, it also serves as a link: its axis holds the top of the carrier, so the wheel’s side forces bend the piston rod.',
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
  'Литий кулак з маточиною. Його тримають п’ять тяг, кожна на своєму шарнірі, і кожна забирає в нього одну можливість рухатися. Лишається одна — хід колеса, тож колесо ходить угору й униз і не повертається.':
    'A cast knuckle with the hub. Five links hold it, each on its own joint, and each takes away one way it could move. One is left, the wheel’s travel, so the wheel moves up and down and does not turn.',
  'Одна з двох нижніх тяг. Кожна тримає кулак лише вздовж себе, а пара разом працює як нижній важіль з уявною кульовою опорою там, де сходяться їхні лінії. Ця уявна опора зміщується з ходом підвіски, тож довжини й кути тяг задають, як колесо змінює розвал і сходження.':
    'One of the two lower links. Each holds the knuckle only along its own length, and together the pair works as a lower arm with a virtual ball joint where their lines meet. That virtual joint moves with suspension travel, so the links’ lengths and angles set how camber and toe change.',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона стоїть на тязі ближче до кузова, ніж колесо, тож стискається менше, ніж піднімається колесо, і мусить бути жорсткішою.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits on a link nearer the body than the wheel, so it compresses less than the wheel rises and has to be stiffer.',
  'Тримає вагу авто й приймає удари від дороги. Від її жорсткості залежать висота кузова й частота його коливань. Тут вона стоїть просто на кулаці, тож стискається майже на стільки ж, на скільки піднімається колесо.':
    'Carries the car’s weight and takes the blows from the road. Its rate sets the ride height and how fast the body bounces. Here it sits right on the knuckle, so it compresses almost as much as the wheel rises.',
  'Корпус з оливою й поршнем. Нижнім вушком стоїть на важелі, тязі чи кулаці, верхнім кінцем кріпиться до кузова. Пружина стоїть окремо від нього, а ланкою він не працює: кулак тримають важелі чи тяги, тож бічні сили шток не згинають.':
    'A body with oil and a piston. Its lower eye sits on an arm, a link or the knuckle, and its top end is fixed to the body. The spring sits apart from it, and it is not a link: the arms or links hold the knuckle, so side forces do not bend the piston rod.',
  'Опора амортизатора, лонжерон і кронштейн, на якому хитаються верхні ланки. Сюди приходять сили від колеса, а вагу авто пружина передає через свою верхню чашку.':
    'The shock absorber’s tower, the frame rail and the bracket the upper links pivot on. The forces from the wheel end up here, and the spring passes the car’s weight on through its own upper seat.',
  'Передає момент від диференціала до колеса. На її кінцях стоять шарніри рівних кутових швидкостей, тож колесо крутиться рівномірно, хоч піввісь нахиляється з ходом підвіски. Біля диференціала її обрізано.':
    'Carries torque from the differential to the wheel. Constant-velocity joints at its ends keep the wheel turning evenly while the shaft tilts with suspension travel. It is cut off near the differential.',
  'Кульковий шарнір рівних кутових швидкостей біля маточини. Кермом це колесо не повертається, тож кути в шарнірі невеликі, а довжини він не змінює.':
    'A ball-type constant-velocity joint at the hub. This wheel does not steer, so the joint works at small angles, and it does not change length.',
  // The rough road and the shaker (src/ui/suspensions/road-scene.ts, shaker-scene.ts, ride-text.ts, ride-chart.ts,
  // frf-chart.ts) and their article (ride-article.ts).
  '{value} м/с²': '{value} m/s²',
  'Швидкість': 'Speed',
  'Запам’ятати як A': 'Remember as A',
  'Забути A': 'Forget A',
  '{value} кг': '{value} kg',
  // The axle as a whole (axle-model.ts).
  'Стабілізатор': 'Anti-roll bar',
  'Пружний сталевий пруток поперек авто, кінцями з’єднаний з обома колесами осі. Коли кузов нахиляється на повороті, одне колесо йде вгору, а друге вниз, пруток закручується й опирається крену. Коли обидва колеса йдуть разом, він не працює.':
    'A springy steel bar across the car, its ends joined to both wheels of the axle. When the body leans in a corner, one wheel rises and the other drops, so the bar twists and resists the roll. When both wheels move together, it does nothing.',
  'Стійка стабілізатора': 'Anti-roll bar link',
  'Коротка тяга з кульовими шарнірами на кінцях. Передає зусилля з кінця стабілізатора на підвіску колеса й дає їм рухатися одне відносно одного.':
    'A short link with a ball joint at each end. It passes the force from the end of the anti-roll bar to the wheel’s suspension and lets the two move relative to each other.',
  'Зубчаста рейка в картері, закріпленому на підрамнику. Шестерня на кінці рульового вала рухає її вбік, і рейка тягне за собою обидві рульові тяги. Гофровані пильники захищають внутрішні шарніри тяг.':
    'A toothed rack in a housing bolted to the subframe. A pinion on the end of the steering shaft moves it sideways, and the rack pulls both tie rods with it. Pleated boots protect the tie rods’ inner joints.',
  // The body shell of the chassis (src/scene/car/parts.ts), which the car overview shares.
  'Оболонка за розмірами справжнього авто: довжина, ширина й висота, база й колія, звиси, лінії капота, лобового скла й даху. Форма між цими точками приблизна, а дверей, ручок і фар немає: кузов тут лише показує, де все стоїть. Колісні ніші побудовано за простором, у якому рухається колесо, тож шина не торкається кузова навіть на повному повороті керма.':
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
  'Попередня': 'Previous',
  'Наступна': 'Next',
  'Подвійні поперечні важелі': 'Double wishbone',
  'Багатоважільна підвіска': 'Multilink suspension',
  'Поздовжні важелі': 'Trailing arms',
  'Косі важелі': 'Semi-trailing arms',
  'Хитний міст': 'Swing axle',
  'Поздовжній важіль': 'Trailing arm',
  'Важіль, що тягнеться від кузова назад до колеса й хитається на осі поперек авто. Колесо ходить по дузі в площині, паралельній боку авто, тож розвал відносно кузова не змінюється, а на крені колесо нахиляється разом із кузовом.':
    'An arm that reaches back from the body to the wheel and swings on an axis across the car. The wheel moves on an arc in a plane parallel to the side of the car, so its camber relative to the body does not change, and in roll the wheel leans with the body.',
  'Косий важіль': 'Semi-trailing arm',
  'Трикутний важіль, вісь хитання якого, якщо дивитися згори, стоїть навскіс: між поперечною й поздовжньою. На ході колесо набирає від’ємний розвал і трохи сходження, а піввісь мусить змінювати довжину, тож на ній два шарніри з осьовим ходом.':
    'A triangular arm whose pivot axis is set at an angle in plan view, between transverse and longitudinal. As it moves through its travel, the wheel gains negative camber and a little toe-in, and the halfshaft has to change length, so it has two plunging joints.',
  'Труба з піввіссю всередині, що хитається на шарнірі біля диференціала, і поздовжня тяга, яка не дає їй повертатися. Колесо завжди перпендикулярне до піввісі, тому розвал змінюється сильно, а центр крену стоїть високо.':
    'A tube with the halfshaft inside that swings on a joint by the differential, and a radius rod that keeps it from turning. The wheel is always square to the halfshaft, so camber changes a lot and the roll center is high.',
  'Маточина на важелі': 'Hub on the arm',
  'Корпус підшипника маточини, жорстко прикручений до важеля або відлитий разом із ним. Окремих шарнірів між ними немає, тож колесо разом із важелем лише хитається навколо осі, що проходить через два сайлентблоки.':
    'The housing of the hub bearing, bolted rigidly to the arm or cast in one piece with it. There are no joints between them, so the wheel and the arm only swing together about the axis through two bushings.',
  'Маточина на трубі': 'Hub on the tube',
  'Корпус підшипника маточини на кінці труби хитного моста. Окремих шарнірів між ними немає, тож колесо разом із трубою хитається навколо осі, що йде через шарнір біля диференціала й сайлентблок поздовжньої тяги.':
    'The housing of the hub bearing at the end of the swing axle’s tube. There are no joints between them, so the wheel and the tube swing together about the axis that runs through the joint by the differential and the radius rod’s bushing.',
  'Сидить на кінці піввісі в трубі хитного моста. Шарніра біля колеса немає, тому колесо завжди перпендикулярне до піввісі й нахиляється разом із нею.':
    'Sits at the end of the halfshaft in the swing axle’s tube. There is no joint at the wheel, so the wheel is always square to the halfshaft and leans with it.',
  'Передня підвіска': 'Front suspension',
  'Вісь': 'Axle',
  'Задня підвіска': 'Rear suspension',
  'розподіл ваги між осями': 'weight split between the axles',
  'висота центра мас': 'center of mass height',
  'колія спереду': 'front track',
  'колія ззаду': 'rear track',
  'розмір шин': 'tire size',
  'Не звірено: {list}.': 'Not verified: {list}.',
  'Джерела: {list}.': 'Sources: {list}.',
  'Кермо': 'Steering',
  'Про цю компоновку загалом': 'About this layout in general',
  // The pushrod page (stage P14): its name and line, its part cards, the third spring's block and unverified names.
  'Штовхач': 'Pushrod',
  'Тонка тяга від нижнього важеля до коромисла на кузові. Коли колесо йде вгору, вона штовхає коромисло й працює на стиск, тому мусить бути товстішою, ніж тяга, яка працює на розтяг (pullrod).':
    'A thin rod from the lower arm to the rocker on the body. When the wheel rises it pushes the rocker and works in compression, so it has to be thicker than a rod that pulls (pullrod).',
  'Коромисло': 'Rocker',
  'Важіль на осі в кузові: на одне його плече тисне штовхач, а друге стискає пружину з амортизатором. Відношення плечей і кути між ними задають, на скільки стискається пружина за міліметр ходу колеса і як це відношення росте на ході.':
    'A lever on an axis in the body: the pushrod moves one arm, and the other compresses the spring and the shock absorber. The ratio of the arms and the angles between them set how far the spring compresses per millimeter of wheel travel and how that ratio rises over the travel.',
  'Третя пружина': 'Third spring',
  'Пружина поперек авто між коромислами лівого й правого колеса. Коли обидва колеса йдуть угору, коромисла повертаються в один бік і стискають її; на крені вони повертаються назустріч одне одному, і її довжина майже не змінюється. Тож вона тримає кузов, коли обидва колеса стискаються разом, а на крен майже не впливає.':
    'A spring across the car between the rockers of the left and right wheels. When both wheels rise, the rockers turn the same way and compress it; in roll they turn against each other and its length barely changes. So it holds the body in heave and hardly notices roll.',
  'Тримає вагу авто й приймає удари від дороги. Стоїть усередині кузова разом з амортизатором, а стискає її коромисло, тож її вага не ходить разом із колесом, і вона не заважає потоку повітря.':
    'Carries the car’s weight and takes the blows from the road. It sits inside the body with the shock absorber and the rocker compresses it, so it adds no weight to the wheel and stays out of the airflow.',
  // The roll scene (src/ui/suspensions/roll-scene.ts, roll-text.ts, roll-chart.ts).
  'Немає': 'None',
  'Заводський': 'Factory',
  'Передня вісь': 'Front axle',
  'Задня вісь': 'Rear axle',
  'мм': 'mm',
  'немає': 'none',
  'передня вісь': 'front axle',
  'задня вісь': 'rear axle',
  'разом': 'total',
  '{value} g': '{value} g',
  'Авто перекинулося.': 'The car rolled over.',
  // The Setup panel's way into the designer, and what the designer says of a design carried from it (from-setup.ts).
  ' і ': ' and ',
  'Відкрити в конструкторі': 'Open in the designer',
  // The lap scene (stage P10, lap-scene.ts and lap-text.ts).
  'Автомобіль': 'Car',
  'Час': 'Time',
  'переднє ліве': 'front left',
  'переднє праве': 'front right',
  'заднє ліве': 'rear left',
  'заднє праве': 'rear right',
  'між поворотами': 'between corners',
  'Те саме місце на колі авто': 'The same place on the car’s lap',
  // The springs and the active suspension (stage P14: springs-scene.ts, active-scene.ts, springs-article.ts).
  '{value} с': '{value} s',
  'Тиск': 'Pressure',
  // The solid-axle pages (stage P6b): their names, the rig's scene, its panel, dash and chart (solid-scene.ts).
  'Міст': 'Axle',
  // The manoeuvres of stage P12b (handling-scene.ts, handling-manoeuvres.ts).
  '{value} м': '{value} m',
  '{m} м за {s} с': '{m} m in {s} s',
  'Дорожні': 'Street',
  'Напівсліки': 'Semi-slicks',
  'Сліки': 'Slicks',
  'Поїхали': 'Go',
  'Шини': 'Tires',
  'Як із заводу': 'Factory settings',
  'це авто': 'this car',
  'Недостатня поворотність': 'Understeer',
  'Межа': 'Limit',
  // The twist-beam page (stage P6a): the beam's part cards, its travel scene and the page's line.
  'Скручувана балка': 'Twist beam',
  // The pitch scene (pitch-scene.ts, pitch-text.ts, pitch-chart.ts).
  'Відпустити': 'Release',
  'відпущено': 'released',
  'Механізм з кульовою гайкою': 'Recirculating-ball steering gear',
  'Гвинт на рульовому валу крутиться в гайці, а між ними по канавках біжать кульки й повертаються трубкою назад. Гайка має зубці й повертає сектор вала сошки. Кульки замінюють тертя ковзання тертям кочення, тож кермо крутиться легко, а механізм міцний.':
    'A worm on the steering shaft turns inside a nut, with balls running in the grooves between them and returning through a tube. The nut has teeth and turns the sector of the pitman shaft. The balls replace sliding friction with rolling, so the gear is light to turn and strong.',
  'Механізм черв’як-ролик': 'Worm-and-roller steering gear',
  'Глобоїдний черв’як на рульовому валу котить ролик на валу сошки. Простий і дешевий, але тертя в ньому більше, ніж у кульовій гайці.':
    'An hourglass worm on the steering shaft drives a roller on the pitman shaft. Simple and cheap, but with more friction than a recirculating ball.',
  'Сошка': 'Pitman arm',
  'Важіль на валу рульового механізму. Механізм повертає її, і вона тягне за собою рульову тягу.': 'The arm on the steering gear’s output shaft. The gear swings it, and it pulls the steering link along.',
  'Середня рульова тяга': 'Relay rod',
  'Тяга між сошкою і маятниковим важелем. Важелі однакові й паралельні, тож вона ходить упоперек авто, не повертаючись, і веде внутрішні шарніри обох рульових тяг. Разом із важелями вона ще й зсувається трохи вздовж авто, тому колеса повертаються не зовсім так, як від рейки.':
    'The rod between the pitman arm and the idler arm. The arms are equal and parallel, so it moves across the car without turning and carries the inner joints of both tie rods. Along with the arms it also shifts a little fore and aft, so the wheels do not turn quite as a rack would turn them.',
  'Маятниковий важіль': 'Idler arm',
  'Такий самий завдовжки, як сошка, але його нічого не крутить: він лише тримає другий кінець середньої тяги й гойдається на втулці. Коли втулка зношена, у кермі з’являється люфт.':
    'As long as the pitman arm, but nothing drives it: it only holds the other end of the relay rod and swings on a bushing. A worn bushing puts play into the steering.',
};
