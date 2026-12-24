// English of the self-servo scene of the drum page (src/ui/brakes/servo-*.ts).
// The key is the Ukrainian source text (see docs/i18n.md). Names other dictionaries have too carry the same English.

import type { Dictionary } from '../english.ts';

export const BRAKES_SERVO_EN: Dictionary = {
  // The controls
  'Яке гальмо': 'Which brake',
  'Симплекс': 'Simplex',
  'Дуплекс': 'Duplex',
  'Duo-servo': 'Duo-servo',
  'Диск': 'Disc',
  'Колесо крутиться': 'The wheel turns',
  'Уперед': 'Forward',
  'Назад': 'Back',
  'Авто стоїть': 'The car has stopped',
  'Носом униз': 'Nose down',
  'Носом угору': 'Nose up',
  'Затягнути ручник': 'Pull parking brake',
  '+{n} % тертя': '+{n}% friction',
  'Чим притискаємо': 'Pressed by',
  'Педаль': 'Pedal',
  'Ручник на схилі': 'Parking brake on a slope',
  'Тертя накладки μ': 'Lining friction μ',
  'у холодної накладки десь {n} (оцінка); волога, перегрів чи олива його змінюють': 'about {n} for a cold lining (an estimate); moisture, overheating or oil change it',
  'Тиск у циліндрі': 'Pressure in the cylinder',
  '{n} бар': '{n} bar',
  'циліндр тисне на кожну колодку з силою {n} Н': 'the cylinder pushes on each shoe with {n} N',
  'Сила на важелі ручника': 'Pull on the parking brake lever',
  '{n} Н': '{n} N',
  'важелі множать її на {k} (оцінка), тож на колодку йде {n} Н': 'the levers multiply it by {k} (an estimate), so each shoe gets {n} N',
  'Крутість схилу': 'Slope',
  'за американським стандартом FMVSS 135 авто має втриматися на схилі 20 %, коли важіль тягнуть із силою до 400 Н': 'the US standard FMVSS 135 requires the car to hold on a 20% slope with no more than 400 N on the lever',
  '{n} мм': '{n} mm',

  // The dash
  'на 100 Н притискання — {n} Н тертя': '{n} N of friction for 100 N of push',
  'колодка затискає себе сама': 'the shoe clamps itself',
  'майже самоклин': 'about to lock itself',
  'понад {n}': 'more than {n}',
  'понад {n} %': 'over {n}%',
  'клин': 'locked',
  '+{n} %': '+{n}%',
  'Передня, набіжна': 'Front, leading',
  'Передня, збіжна': 'Front, trailing',
  'Задня, набіжна': 'Rear, leading',
  'Задня, збіжна': 'Rear, trailing',
  'Передня, перша': 'Front, first',
  'Передня, друга': 'Front, second',
  'Задня, перша': 'Rear, first',
  'Задня, друга': 'Rear, second',
  'Внутрішня колодка': 'Inner pad',
  'Зовнішня колодка': 'Outer pad',
  'Тертя +{n} %: {kind} {drum}, диск {disc}': 'Friction +{n}%: {kind} {drum}, disc {disc}',
  '{kind} {drum}, диск {disc}': '{kind} {drum}, disc {disc}',
  'Тертя +{n} % — і сила рівно на стільки ж': 'Friction +{n}%, and the force by exactly as much',
  'Барабан 230 мм, як у ЛуАЗ, а розміри накладок — оцінка': 'The drum’s sizes are typical, not the LuAZ’s own',
  'Тримає до {n} %': 'Holds up to {n}%',
  'Натисни кнопку': 'Press the button',
  'Натисни кнопку або тримай пробіл': 'Press the button or hold Space',
  'Довші стрілки — більша сила': 'Longer arrows, more force',
  'Найдовші стрілки вкорочено': 'The longest arrows are shortened',
  'Колесо стоїть': 'The wheel is not turning',
  'Авто котиться': 'The car is rolling',
  'Шини ковзають': 'The tires are sliding',

  // The chart
  'самоклин': 'locks itself',
  'тертя накладки μ →': 'lining friction μ →',
  'Скільки сили тертя дає кожне гальмо на одиницю притискання залежно від тертя накладки': 'Friction force each brake gives per unit of push, depending on the friction of its lining',

  // The cards over the stage
  'Самоклинення колодки': 'The shoe locks itself',
  'Коли тертя {n} або більше, барабан затягує колодку сам: колесо блокується, хоч би як слабко тиснули. Формула дає тут нескінченну силу, тому стрілок немає.':
    'From a friction of {n} up, the drum pulls the shoe in by itself: the wheel locks however lightly you press. The formula gives an infinite force here, so there are no arrows.',
  'Ручник не втримав': 'The parking brake did not hold',
  'Авто котиться: треба {need} Н·м на колесо, а гальмо дає {have} Н·м.': 'The car is rolling: each wheel needs {need} N·m, and the brake gives {have} N·m.',
  'Колеса стоять, а шини ковзають': 'The wheels are not turning, but the tires are sliding',
  'Гальма вистачає, але на задні колеса припадає замало ваги. Сильніше тягнути важіль марно.': 'The brake is strong enough, but there is too little weight on the rear wheels. Pulling the lever harder is no use.',

  // The left panel
  'Що тут відбувається': 'What happens here',
  'Барабан 230 мм і колісні циліндри 25 мм — із заводського посібника з ремонту ЛуАЗ-969М (1983), а розміри накладок — оцінка. Диск — передній у BMW M3 E30: 280 × 25 мм за омологаційною формою FISA. Радіус, на якому тисне колодка, оцінено.':
    'The drum is a typical one for 13-inch wheels: we did not find the sizes of the LuAZ’s own brakes. The disc brake is that of a BMW M3 E30, its sizes also an estimate.',
  'Якщо тертя зросте на {n} %': 'If friction grows by {n}%',
  'Сила': 'Force',
  'Число в стовпчиках показує, скільки ньютонів тертя дає кожен ньютон, яким тиснуть на колодку.': 'The numbers in the columns show how many newtons of friction each newton of push on a shoe gives.',
  'Чому диск переміг': 'Why the disc won',
  'Собі він не допомагає, тож тиснути на нього треба значно дужче: поршень цього диска має площу у {n} раза більшу, ніж циліндр барабана, а нозі допомагає підсилювач. Зате сила росте рівно настільки, наскільки тертя, і гальма ліворуч і праворуч гальмують однаково.':
    'It does not help itself, so it has to be pressed much harder: the piston of this disc brake has {n} times the area of the drum’s cylinder, and a brake booster helps the foot. In return, the force grows exactly as much as the friction does, and the left and right brakes work equally.',
  'Стрілки': 'Arrows',
  'барабан затягує колодку: притискає її дужче': 'the drum pulls the shoe in: presses it harder',
  'барабан виштовхує колодку: відпускає її': 'the drum pushes the shoe away: eases it off',
  'як тисне накладка вздовж дуги': 'how the lining presses along its arc',
  'чим притискають колодку: циліндр, трос або сусідня колодка': 'what presses the shoe: a cylinder, a cable or the other shoe',
  'тертя диска: колодки не притискає й не відпускає': 'the rotor’s friction: it neither presses the pad nor eases it off',
  'Доки тисне те саме, педаль чи ручник, стрілки всіх чотирьох гальм намальовано в одному масштабі. Хід колодок барабана збільшено: ×{n}.':
    'As long as the same thing does the pressing, the pedal or the parking brake, the arrows of all four brakes are drawn to one scale. The travel of the drum’s shoes is enlarged: ×{n}.',

  // The story of each brake
  'Барабан тягне передню колодку на опору й так сам притискає її. Задню він, навпаки, відштовхує. Тому передня робить {n} % роботи, хоча циліндр тисне на обидві однаково.':
    'The drum drags the front shoe onto its anchor and so presses it in by itself. The rear one, on the contrary, it pushes away. That is why the front shoe does {n}% of the work, although the cylinder pushes both equally.',
  'Колесо крутиться назад, і колодки помінялися ролями: тепер барабан затягує задню, і вона робить {n} % роботи. Сила гальма та сама.':
    'The wheel is turning backward, and the shoes have swapped roles: now the drum pulls in the rear one, and it does {n}% of the work. The force of the brake is the same.',
  'У кожної колодки свій циліндр, і барабан затягує обидві. Разом вони дають більше, ніж одна набіжна й одна збіжна, але назад таке гальмо слабше у {n} раза.':
    'Each shoe has its own cylinder, and the drum pulls both in. Together they give more than one leading and one trailing shoe, but in reverse this brake is {n} times weaker.',
  'Коли колесо крутиться назад, барабан відштовхує обидві колодки, і гальмо слабше у {n} раза, ніж уперед. Тому дуплекс ставили спереду, а назад авто їздить повільно й недовго.':
    'When the wheel turns backward, the drum pushes both shoes away, and the brake is {n} times weaker than going forward. That is why duplex brakes were fitted at the front, and a car never backs up fast or for long.',
  'Коли колесо крутиться назад, барабан відштовхує обидві колодки. Уперед із таким тертям він, навпаки, затиснув би їх сам.':
    'When the wheel turns backward, the drum pushes both shoes away. Going forward, with friction like this, it would lock them in by itself.',
  'Опори внизу немає: барабан тягне першу колодку, вона через розпірку штовхає другу, і та робить {n} % роботи. Гальмо дуже сильне в обидва боки, але найчутливіше до тертя.':
    'There is no anchor at the bottom: the drum drags the first shoe, which pushes the second one through a link, and the second does {n}% of the work. The brake is very strong in both directions, but it is the most sensitive to friction.',
  'Диск проходить повз колодки й не тягне їх ані до себе, ані від себе. Обидві працюють однаково, і напрям нічого не змінює.':
    'The rotor slides past the pads and pulls them neither in nor away. Both work equally, and the direction changes nothing.',
  'До самоклинення лишився крок: сила вже така велика, що модель її не рахує. Ще трохи тертя — і барабан триматиме колодку сам.':
    'The shoe is one step away from locking itself: the force is already too great for the model to calculate. A little more friction, and the drum will hold the shoe by itself.',
  'Момент тертя переважив момент від циліндра: барабан сам затягує колодку, і циліндр їй уже не потрібен. Таке гальмо не відпустити плавно, тому справжні барабани проєктують із запасом до цієї межі.':
    'The moment of the friction has outweighed the moment from the cylinder: the drum pulls the shoe in by itself, and the shoe no longer needs the cylinder. Such a brake cannot be released smoothly, so real drums are designed with a margin to this limit.',
  'Гальмо тримає однаково в обидва боки. Коли авто стоїть носом униз, на задні колеса припадає менше ваги, тож шини там ковзають раніше, ніж носом угору. Зараз авто втримається на схилі до {n} %.':
    'The brake holds equally in both directions. When the car stands nose down, there is less weight on the rear wheels, so their tires slide sooner than nose up. Right now the car will hold on slopes up to {n}%.',
  'Носом угору авто тягне назад, а тоді барабан відштовхує обидві колодки дуплекса, і гальмо тримає у {f} раза слабше. {way} авто втримається на схилі до {n} %. Тому ззаду, де ручник, ставлять симплекс.':
    'Nose up, the car wants to roll backward, and in that direction the drum pushes both shoes of a duplex away, so it holds {f} times more weakly. {way} the car will hold on slopes up to {n}%. That is why the rear wheels, where the parking brake is, get a simplex.',
  'Зараз, носом униз,': 'Now, nose down,',
  'Зараз, носом угору,': 'Now, nose up,',
  'Той самий трос притискає колодки диска так само, але диск їм не допомагає, і авто втримається лише на схилі до {n} %. Тому біля задніх дискових гальм для ручника часто ставлять окремий невеликий барабан або мотор.':
    'The same cable presses the pads just as hard, but the rotor does not help them, and the car will hold only on slopes up to {n}%. That is why rear disc brakes often have a separate small drum or a motor for the parking brake.',
  '{n} Н·м': '{n} N·m',
  'з μ {n}': 'from μ {n}',
  'Самопідсилення C*': 'Self-energizing C*',
  'Момент на колесі': 'Torque at the wheel',
  'Барабан': 'Drum',
  'ніколи': 'never',
};
