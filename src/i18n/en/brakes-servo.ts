// English of the self-servo scene of the drum page (src/ui/brakes/servo-*.ts).
// The key is the Ukrainian source text (see docs/i18n.md). Names other dictionaries have too carry the same English.

import type { Dictionary } from '../english.ts';

export const BRAKES_SERVO_EN: Dictionary = {
  // The controls
  'Самопідсилення': 'Self-servo',
  'Яке гальмо': 'Which brake',
  'Симплекс': 'Simplex',
  'Дуплекс': 'Duplex',
  'Duo-servo': 'Duo-servo',
  'Диск': 'Disc',
  'Колесо крутиться': 'The wheel turns',
  'Уперед': 'Forward',
  'Назад': 'Back',
  'Авто стоїть': 'The car stands',
  'Носом униз': 'Nose down',
  'Носом угору': 'Nose up',
  'Затягнути ручник': 'Pull the lever',
  '+{n} % тертя': '+{n}% friction',
  'Чим притискаємо': 'What presses',
  'Педаль': 'Pedal',
  'Ручник на схилі': 'Parking brake on a slope',
  'Тертя накладки μ': 'Lining friction μ',
  'у холодної накладки десь {n} (оцінка): волога, перегрів чи олива його змінюють': 'a cold lining has about {n} (an estimate): damp, overheating or oil change it',
  'Тиск у циліндрі': 'Pressure in the cylinder',
  '{n} бар': '{n} bar',
  'на кожну колодку циліндр тисне з силою {n} Н': 'the cylinder pushes each shoe with {n} N',
  'Сила на важелі ручника': 'Pull on the parking lever',
  '{n} Н': '{n} N',
  'важелі множать її на {k} (оцінка), тож на колодку йде {n} Н': 'the levers multiply it by {k} (an estimate), so each shoe gets {n} N',
  'Крутість схилу': 'Slope',
  'американський стандарт FMVSS 135 вимагає триматися на 20 %, тягнучи важіль не сильніше ніж 400 Н': 'the US standard FMVSS 135 asks a car to hold on 20% with no more than 400 N on the lever',
  'Опора колодки від центра': 'Shoe pivot from the center',
  '{n} мм': '{n} mm',
  'ближче до центра — барабан затягує колодку сильніше. Самоклинення з μ {n}': 'closer to the center, the drum pulls the shoe in harder. It locks itself from μ {n}',
  'ближче до центра — барабан діє на колодку сильніше': 'closer to the center, the drum acts on the shoe more strongly',
  'Тут крутиться колесо, а не двигун': 'A wheel turns here, not an engine',

  // The dash
  'на 100 Н притискання — {n} Н тертя': 'for 100 N of push, {n} N of friction',
  'колодка тримає себе сама': 'the shoe holds itself',
  'майже самоклинення': 'on the verge of locking itself',
  'понад {n}': 'over {n}',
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
  'Розміри барабана типові, а не самого ЛуАЗ': 'The drum’s sizes are typical, not the LuAZ’s own',
  'Тримає до {n} %': 'Holds up to {n}%',
  'Натисніть кнопку': 'Press the button',
  'Натисніть кнопку або тримайте пробіл': 'Press the button or hold Space',
  'Довші стрілки — більша сила': 'Longer arrows, more force',
  'Найдовші стрілки вкорочено': 'The longest arrows are cut short',
  'Колесо стоїть': 'The wheel stands still',
  'Авто котиться': 'The car rolls',
  'Шини ковзають': 'The tires slide',

  // The chart
  'самоклин': 'locks itself',
  'тертя накладки μ →': 'lining friction μ →',
  'Скільки сили тертя дає кожне гальмо на одиницю притискання залежно від тертя накладки': 'How much friction force each brake gives for a unit of push, by the friction of its lining',

  // The cards over the stage
  'Колодка самоклинить': 'The shoe locks itself',
  'За тертя від {n} барабан затягує її сам: колесо стає, хоч би як слабко тиснули. Формула дає тут нескінченну силу, тому стрілок немає.':
    'From a friction of {n} the drum pulls it in by itself: the wheel stops however lightly it is pressed. The formula gives an infinite force here, so there are no arrows.',
  'Ручник не втримав': 'The parking brake did not hold',
  'Авто котиться: треба {need} Н·м на колесо, а гальмо дає {have} Н·м.': 'The car rolls: each wheel needs {need} N·m, and the brake gives {have} N·m.',
  'Колеса стоять, а шини ковзають': 'The wheels stand still, but the tires slide',
  'Гальма вистачає, але на задні колеса припадає замало ваги. Сильніше тягнути важіль марно.': 'The brake is strong enough, but the rear wheels carry too little weight. Pulling the lever harder is of no use.',

  // The left panel
  'Що тут відбувається': 'What happens here',
  'Барабан типовий, для 13-дюймових коліс: розмірів гальм самого ЛуАЗ ми не знайшли. Диск узято від BMW M3 E30, його розміри теж оцінка.':
    'The drum is a typical one for 13-inch wheels: we did not find the sizes of the LuAZ’s own brakes. The disc brake is that of a BMW M3 E30, its sizes also an estimate.',
  'Якщо тертя зросте на {n} %': 'If friction grows by {n}%',
  'Сила': 'Force',
  'Число в стовпчиках — скільки ньютонів тертя дає кожен ньютон, яким тиснуть на колодку.': 'The numbers in the columns are the newtons of friction for every newton that presses a shoe.',
  'Чому диск переміг': 'Why the disc won',
  'Собі він не допомагає, тож тиснути на нього треба значно дужче: поршень цього диска має площу у {n} раза більшу, ніж циліндр барабана, а нозі допомагає підсилювач. Зате сила росте рівно настільки, наскільки тертя, і гальма ліворуч і праворуч тягнуть однаково.':
    'It does not help itself, so it must be pressed much harder: the piston of this disc brake has {n} times the area of the drum’s cylinder, and a brake booster helps the foot. In return, the force grows exactly as much as the friction does, and the brakes on the left and the right pull alike.',
  'Стрілки': 'Arrows',
  'барабан затягує колодку: притискає її дужче': 'the drum pulls the shoe in and presses it harder',
  'барабан виштовхує колодку: відпускає її': 'the drum pushes the shoe off and eases it',
  'як тисне накладка вздовж дуги': 'how the lining presses along its arc',
  'чим притискають колодку: циліндр, трос або сусідня колодка': 'what presses the shoe: the cylinder, the cable or the other shoe',
  'тертя диска: колодки не притискає й не відпускає': 'the rotor’s friction: it neither presses the pad nor eases it',
  'Доки тисне те саме, педаль чи ручник, довжини стрілок у всіх чотирьох гальм в одному масштабі. Хід колодок барабана збільшено: ×{n}.':
    'As long as the same thing presses, pedal or lever, the arrows of all four brakes have one scale. The travel of the drum’s shoes is enlarged ×{n}.',

  // The story of each brake
  'Барабан тягне передню колодку на опору й сам притискає її. Задню він так само відштовхує. Тому передня робить {n} % роботи, хоча циліндр тисне на обидві однаково.':
    'The drum drags the front shoe onto its pivot and so presses it in. The rear one it pushes off in the same way. That is why the front shoe does {n}% of the work, although the cylinder pushes both alike.',
  'Колесо крутиться назад, і колодки помінялися ролями: тепер барабан затягує задню, і вона робить {n} % роботи. Сила гальма та сама.':
    'The wheel turns backwards, and the shoes have swapped roles: now the drum pulls in the rear one, and it does {n}% of the work. The force of the brake is the same.',
  'У кожної колодки свій циліндр, і барабан затягує обидві. Разом вони дають більше, ніж одна набіжна й одна збіжна, але назад воно слабше у {n} раза.':
    'Each shoe has a cylinder of its own, and the drum pulls both in. Together they give more than one leading and one trailing shoe, but backwards the brake is {n} times weaker.',
  'Назад барабан відштовхує обидві колодки, і гальмо слабше у {n} раза, ніж уперед. Тому дуплекс ставили спереду, а назад авто їздить повільно й недовго.':
    'Backwards the drum pushes both shoes off, and the brake is {n} times weaker than forwards. That is why a duplex went on the front wheels: a car backs up slowly and not for long.',
  'Назад барабан відштовхує обидві колодки. Уперед із таким тертям він, навпаки, затиснув би їх сам.':
    'Backwards the drum pushes both shoes off. Forwards, with friction like this, it would lock them in by itself.',
  'Опори внизу немає: барабан тягне першу колодку, вона через розпірку штовхає другу, і та робить {n} % роботи. Гальмо дуже сильне в обидва боки, але найвередливіше до тертя.':
    'There is no pivot at the bottom: the drum drags the first shoe, it pushes the second one through a link, and that one does {n}% of the work. The brake is very strong both ways, but the most fickle about friction.',
  'Диск проходить повз колодки й не тягне їх ані до себе, ані від себе. Обидві працюють однаково, і напрям нічого не змінює.':
    'The rotor slides past the pads and pulls them neither in nor off. Both work alike, and the direction changes nothing.',
  'До самоклинення лишився крок: сила вже така, що модель її не рахує. Ще трохи тертя — і барабан триматиме колодку сам.':
    'One step is left before the shoe locks itself: the force is already past what the model works out. A little more friction, and the drum will hold the shoe by itself.',
  'Момент тертя переважив момент тиску: барабан сам затягує колодку, і циліндр їй уже не потрібен. Таке гальмо не відпустити плавно, тому справжні барабани проєктують із запасом до цієї межі.':
    'The moment of the friction has outweighed the moment of the pressure: the drum pulls the shoe in by itself, and the shoe needs no cylinder any more. Such a brake cannot be eased off smoothly, so real drums are designed with a margin to this limit.',
  'Гальмо тримає однаково в обидва боки. Носом униз на задні колеса припадає менше ваги, тож шини там ковзають раніше, ніж носом угору. Зараз авто встоїть на {n} %.':
    'The brake holds the same both ways. Nose down, the rear wheels carry less weight, so their tires slide sooner than nose up. Now the car stands on up to {n}%.',
  'Носом угору авто хоче котитися назад, а назад дуплекс відпускає обидві колодки й тримає у {f} раза слабше. {way} воно встоїть на {n} %. Тому ззаду, де ручник, ставлять симплекс.':
    'Nose up, the car wants to roll backwards, and backwards a duplex eases both shoes and holds {f} times more weakly. {way} it stands on up to {n}%. That is why the rear wheels, where the parking brake is, get a simplex.',
  'Зараз, носом униз,': 'Now, nose down,',
  'Зараз, носом угору,': 'Now, nose up,',
  'Той самий трос притискає колодки диска так само, але диск їм не допомагає, і авто встоїть лише на {n} %. Тому поруч із задніми дисками часто ставлять окремий барабанчик ручника або мотор.':
    'The same cable presses the pads just as hard, but the rotor does not help them, and the car stands on up to {n}% only. That is why rear disc brakes often come with a small parking drum of their own, or a motor.',
};
