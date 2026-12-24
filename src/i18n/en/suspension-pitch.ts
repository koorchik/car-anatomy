// English for the braking and acceleration scene (src/ui/suspensions/pitch-scene.ts), which comes with that scene's code.
// A word that several scenes write stands in the dictionary of each.
import { SUSPENSION_CARS_EN } from './suspension-cars.ts';

export const SUSPENSION_PITCH_EN: Record<string, string> = {
  ...SUSPENSION_CARS_EN,
  '{car}: маса, розподіл ваги, колії й стабілізатори з даних авто, пружини типові.': '{car}: mass, weight distribution, tracks and anti-roll bars from the car’s data; springs are typical.',
  '{car}: маса, розподіл ваги й колії з даних авто, пружини й стабілізатори типові.': '{car}: mass, weight distribution and tracks from the car’s data; springs and anti-roll bars are typical.',
  'навантаження в статиці': 'load at rest',
  'непідресорені маси': 'unsprung masses',
  'Камера': 'Camera',
  'Збоку': 'Side',
  'Як в авто': 'As on the car',
  'Гальмо — газ': 'Brake — throttle',
  'Миттєві центри': 'Instant centers',
  'Газ у підлогу': 'Full throttle',
  'Тангаж кузова залежно від поздовжнього прискорення з різним анти-клюванням': 'Body pitch against longitudinal acceleration with different anti-dive',
  'Задні гальма біля диференціала': 'Rear brakes inboard by the differential',
  'анти-клювання {pct} %': 'anti-dive {pct}%',
  'Авто сторінки': "The page's car",
  'Задня вісь не ведуча: диференціала, біля якого стояли б гальма, немає.': 'The rear axle is not driven: there is no differential for the brakes to sit by.',
  'Chevrolet Camaro SS (2016–2024): маса, розподіл ваги, база, колії й шини з даних авто; спереду стійки, ззаду незалежна п’ятиважільна підвіска на типовій геометрії, пружини й стабілізатори типові.':
    "Chevrolet Camaro SS (2016–2024): mass, weight distribution, wheelbase, tracks and tires from the car's data; struts in front and an independent five-link rear on typical geometry, typical springs and anti-roll bars.",
  'Типове авто сторінки «{page}» (оцінка): маса, центр мас і геометрія типові.': 'A typical car of the “{page}” page (an estimate): typical mass, center of mass and geometry.',
  'Гальма біля диференціала віддають момент кузову через піввісі, і їхня сила йде від центра колеса, а гальма в колесах — від плями контакту. Тут це майже нічого не змінює, анти-підйом ззаду {pct} % в обох випадках: важелі цієї осі в підйомі майже не повертають маточину, тож обидві лінії в боковому виді майже паралельні.':
    "Brakes by the differential pass their torque to the body through the half-shafts, so their force acts from the wheel center, while brakes in the wheels act from the contact patch. Here that changes almost nothing, rear anti-lift is {pct}% either way: this axle's links barely turn the hub as it rises, so the two side-view lines are almost parallel.",
  'Частка гальм спереду {pct} %: оцінка за вагою осей на гальмуванні 0,8 g, бо виробники її не публікують.':
    'Front brake share {pct}%: an estimate from the axle loads at 0.8 g of braking, as makers do not publish it.',
  'Головна передача {ratio}, як в авто, яке випробовувала EPA.': 'Final drive {ratio}, as on the car the EPA tested.',
  'Головна передача {ratio} — типова оцінка, від неї залежить момент карданного вала.': 'Final drive {ratio}: a typical estimate, and the propshaft torque depends on it.',
  'Двигун стоїть біля ведучих коліс, карданного вала вздовж авто немає: двигун і головна передача в одному агрегаті на кузові, і їхні реакції гасять одна одну там само. Ліве й праве заднє колесо навантажені однаково (різниця {n} Н).':
    'The engine sits by the driven wheels, so no propshaft runs along the car: the engine and the final drive are one unit on the body, and their reactions cancel right there. The left and right rear wheels carry the same load (a difference of {n} N).',
  'Гальмо до межі шин: {value} g.': 'Brake to the limit of the tires: {value} g.',
  'Гальмування: {value} g.': 'Braking: {value} g.',
  'Газ до межі зчеплення: {value} g.': 'Throttle to the grip limit: {value} g.',
  'Розгін: {value} g.': 'Accelerating: {value} g.',
  'Авто стоїть. Натисніть гальмо або газ.': 'The car stands still. Press the brake or the throttle.',
  'Анти-клювання діє на гальмах: натисніть гальмо, щоб побачити, що воно змінює тангаж, а перенесення ваги ні.': 'Anti-dive works under braking: press the brake to see that it changes the pitch but not the weight transfer.',
  'гальмо, {value} g': 'brake, {value} g',
  'газ, {value} g': 'throttle, {value} g',
  'Поздовжнє прискорення': 'Longitudinal acceleration',
  'Тангаж кузова': 'Body pitch',
  '{deg}°, ніс униз': '{deg}°, nose down',
  '{deg}°, ніс угору': '{deg}°, nose up',
  '{value} кН (m·a·h/L = {textbook} кН)': '{value} kN (m·a·h/L = {textbook} kN)',
  'Колеса спереду / ззаду': 'Wheels front / rear',
  '{front} / {rear} кН': '{front} / {rear} kN',
  'Заднє ліве / праве': 'Rear left / right',
  '{left} / {right} кН': '{left} / {right} kN',
  'Момент карданного вала': 'Propshaft torque',
  'Анти-клювання {pct} %: тангаж {p}°, без анти було б {p0}°. Перенесення ваги те саме, {tr} кН проти {tr0} кН: його задають маса, висота центра мас і база, а важелі лише вирішують, яку частину понесуть вони, а не пружини.':
    'Anti-dive {pct}%: pitch {p}°, without anti it would be {p0}°. The weight transfer is the same, {tr} kN against {tr0} kN: the mass, the height of the center of mass and the wheelbase set it, and the links only decide how much of it they carry instead of the springs.',
  'На нерозрізному мосту гальма біля диференціала крутяться разом із мостом, тож їхня сила, як і в колесах, іде від плями контакту: анти-підйом той самий, {pct} %.':
    'On a live axle, brakes by the differential turn with the axle, so their force, like that of brakes in the wheels, acts from the contact patch: the anti-lift stays the same, {pct}%.',
  'Гальма біля диференціала віддають момент кузову через піввісі, тож їхня сила йде від центра колеса: анти-підйом ззаду {now} % замість {other} % з гальмами в колесах.':
    'Brakes by the differential pass their torque to the body through the half-shafts, so their force acts from the wheel center: rear anti-lift {now}% instead of {other}% with brakes in the wheels.',
  'Гальма в колесах тримаються кулаком, тож їхня сила йде від плями контакту: анти-підйом ззаду {now} %. Біля диференціала було б {other} %.':
    'Brakes in the wheels are held by the knuckle, so their force acts from the contact patch: rear anti-lift {now}%. By the differential it would be {other}%.',
  'Двигун крутить кардан за годинниковою стрілкою, якщо дивитися спереду. Його реакція ({nm} Н·м) кренить кузов в один бік, а шестерня головної передачі крутить балку моста в інший: праве заднє колесо легше за ліве на {n} Н. На мосту момент іде в балку.':
    "The engine turns the propshaft clockwise seen from the front. Its reaction ({nm} N·m) rolls the body one way, and the final drive's pinion turns the axle housing the other: the right rear wheel is {n} N lighter than the left. On a live axle the torque goes into the housing.",
  'Реакція двигуна й реакція шестерні головної передачі ({nm} Н·м) обидві лягають на кузов і гасять одна одну: ліве й праве заднє колесо навантажені однаково (різниця {n} Н). Тут момент лишається в кузові.':
    "The engine's reaction and the final drive pinion's reaction ({nm} N·m) both act on the body and cancel each other: the left and right rear wheels carry the same load (a difference of {n} N). Here the torque stays in the body.",
  'На старті з {g} g у {live} праве заднє колесо легше за ліве на {n} Н, у {ind} — на {m} Н.': 'Launching at {g} g, the right rear wheel of the {live} is {n} N lighter than the left; on the {ind}, {m} N.',
  'через важелі, миттєво (анти-геометрія)': 'through the links, at once (anti-geometry)',
  'пружини, потребує тангажу': 'springs, needs the body to pitch',
  'лінія, вздовж якої зараз іде сила осі, і миттєвий центр у виді збоку': "the line the axle's force acts along now, and the side-view instant center",
  'друга лінія тієї самої осі': 'the other line of the same axle',
  'пунктир: куди мала б іти лінія для 100 % анти': 'dashed: where the line would run for 100% anti',
  'момент карданного вала: реакція на кузові й на балці моста': 'propshaft torque: the reaction on the body and on the axle housing',
  'Стовпчик над колесом — навантаження шини: 1 кН = 40 мм. Лінії стоять збоку від лівих коліс. Сила від плями контакту йде вздовж першої лінії, коли її момент тримає кулак або балка моста (гальма в колесах, диференціал на мосту), а від центра колеса, коли момент іде в кузов (гальма біля диференціала, диференціал на кузові).':
    "The bar over a wheel is the tire's load: 1 kN = 40 mm. The lines stand beside the left wheels. A force acts along the line from the contact patch when the knuckle or the axle housing holds its torque (brakes in the wheels, a differential on the axle), and along the line from the wheel center when its torque goes into the body (inboard brakes, a differential on the body).",
  'Тангаж кузова, ° (угорі ніс униз)': 'Body pitch, ° (up is nose down)',
};
