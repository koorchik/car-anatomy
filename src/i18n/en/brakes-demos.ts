// English for the steps of the demonstrations on the brakes' pages (src/ui/brakes/demo-steps.ts, pedal-trace.ts).

import type { Dictionary } from '../english.ts';

export const BRAKES_DEMOS_EN: Dictionary = {
  '{n} °C': '{n} °C',
  'Розподіл для важчого хвоста': 'A brake split for a heavier tail',
  'Cayman GT4 дістав гальма від 911 GT3, і вперед вони віддають {split} % сили. У 911 спереду лише {gt3} % ваги, у GT4 {gt4} %. Тому в 911 задні колеса блокуються першими лише за сповільнення понад {a}, а в GT4 з легшим хвостом — уже понад {b}.':
    'The Cayman GT4 got its brakes from the 911 GT3, and they send {split}% of the force to the front. The 911 has only {gt3}% of its weight there, the GT4 {gt4}%. So in the 911 the rear wheels lock first only above {a}, but in the GT4, with its lighter tail, already above {b}.',
  'До упору зі {n} км/год': 'Full force from {n} km/h',
  'Електроніку вимкнено. Першими блокуються задні колеса й уже не опираються бічній силі, тож хвіст заносить. Авто зупиняється за {m} м, розвернувшись на {deg}°. Справжній GT4 такого не дозволить: у нього є ABS.':
    'The electronics are off. The rear wheels lock first and lose their sideways grip, so the tail swings out. The car stops in {m} m, turned by {deg}°. A real GT4 will not let this happen: it has ABS.',
  'Більше сили вперед': 'More force to the front',
  'Повзунок розподілу стоїть на {n} %. Тепер першими блокуються передні: кермо вже нічого не змінить, зате авто їде прямо. Зупиняється воно пізніше, за {m} м: на передніх шинах більша частина ваги, а заблоковані вони тримають гірше.':
    'The split slider is at {n}%. Now the front wheels lock first: steering no longer changes anything, but the car goes straight. It takes longer to stop, {m} m: the front tires carry most of the weight, and they grip less when locked.',
  'Той самий заводський розподіл на мокрій дорозі': 'The same factory split on a wet road',
  'Шини тримають гірше, на ніс переходить менше ваги, і вже за {g} першими блокуються передні. Сталий розподіл ідеальний лише для одного сповільнення, тому в сучасному авто задні гальма притримує електроніка.':
    'The tires grip less, less weight moves to the nose, and at {g} it is the front wheels that lock first. A fixed split is ideal for only one deceleration, so in a modern car the electronics hold the rear brakes back.',
  'Обидва контури цілі': 'Both circuits intact',
  'Нога тисне з силою {n} Н, і гальма дають 1 g. Педаль пройшла {mm} мм.': 'The foot presses with {n} N, and the brakes give 1 g. The pedal has traveled {mm} mm.',
  'Задній контур відмовив': 'The rear circuit has failed',
  'Рідина витекла, і задні колеса не гальмують. Більшу частину роботи й так роблять передні, тож та сама сила ноги дає ще {g}. Але педаль провалюється на {mm} мм: поршень порожнього контуру спершу має дійти до упору.':
    'The fluid has leaked out, and the rear wheels do not brake. The front ones do most of the work anyway, so the same foot force still gives {g}. But the pedal sinks {mm} mm: the piston of the empty circuit has to reach its stop first.',
  'Передній контур відмовив': 'The front circuit has failed',
  'Лишилися тільки задні барабани без підсилювача: та сама сила ноги дає {g}, а педаль іде на {mm} мм. Стандарт США дозволяє водієві тиснути з силою 500 Н і вимагає від авто з несправним контуром {need}, а тут виходить {most}.':
    'Only the rear drums are left, without a booster: the same foot force gives {g}, and the pedal goes down {mm} mm. The US standard allows the driver 500 N and requires {need} from a car with a failed circuit; here it comes to {most}.',
  'Якби контури йшли навхрест': 'If the circuits ran diagonally',
  'Тепер у кожному контурі переднє колесо й протилежне заднє, тож якщо один відмовить, одне переднє гальмо завжди працюватиме. Без першого контуру, а з ним і без підсилювача, та сама сила ноги дає {a} замість {was}, а 500 Н дають {most}: вимогу стандарту виконано.':
    'Now each circuit has a front wheel and the opposite rear one, so if one fails, a front brake always remains. Without the first circuit, and the booster with it, the same foot force gives {a} instead of {was}, and 500 N gives {most}: the standard is met.',
  'Колесо зривається': 'The wheel breaks loose',
  'Час іде у 50 разів повільніше. За {s} с після дотику до педалі тиск доходить до {bar} бар, і колесо вже різко сповільнюється. Клапан закривається: нога тисне далі, але до колеса рідина йде лише потроху. До {until} с тиск сягає {top} бар, шина тримає з останніх сил, і ковзання росте до {slip} %. Ще мить, і колесо заблокується.':
    'Time runs 50 times slower. {s} s after the foot touches the pedal, the pressure reaches {bar} bar, and the wheel is already slowing hard. The valve shuts: the foot presses on, but only a little fluid at a time gets to the wheel. By {until} s the pressure reaches {top} bar, the tire has no grip left to give, and the slip grows to {slip}%. A moment more and the wheel will lock.',
  'Клапан випускає тиск': 'The valve releases the pressure',
  'Впускний клапан закрито, випускний відкрито. Тиск падає до {bar} бар, і колесо знову розганяється. Випущену рідину насос жене назад до головного циліндра, тож педаль підіймається під ногою.':
    'The inlet valve is closed, the outlet valve is open. The pressure falls to {bar} bar, and the wheel spins up again. The pump pushes the released fluid back to the master cylinder, so the pedal rises under the foot.',
  'Тиск повертається': 'The pressure comes back',
  'Колесо котиться, і блок знову пускає до нього рідину малими порціями, доки тиск не дійде до {bar} бар. Ця рідина йде з-під ноги, тож педаль опускається. Далі все спочатку.':
    'The wheel is rolling, and the unit lets fluid back in small portions until the pressure reaches {bar} bar. That fluid comes from under the foot, so the pedal goes down. Then it all starts again.',
  'Так до самої зупинки': 'And so on until the car stops',
  'У середньому цикл триває {s} с, тож за секунду переднє колесо проходить їх {n}, і педаль дрижить. Це працює ABS: не відпускай педаль.':
    'A cycle takes {s} s on average, so a front wheel goes through {n} of them per second, and the pedal trembles. That is the ABS at work: keep your foot down.',
  'Розмах цього дрижання порахувала модель, а справжній блок його згладжує.': 'The size of this trembling comes from the model; a real unit smooths it out.',
  '{n} коло': '{n} lap',
  '{n} кола': '{n} laps',
  '{n} кіл': '{n} laps',
  'Останні два кола': 'The last two laps',
  '{laps} на межі шин, чавунні диски й стара рідина, яка кипить уже за {boils}. На фініші диск нагрітий до {disc}, а рідина лише до {fluid}, і педаль тверда.':
    '{laps} at the limit of the tires, with cast-iron rotors and old fluid that boils at just {boils}. At the finish the rotor is at {disc} and the fluid only at {fluid}, and the pedal is firm.',
  'Авто стоїть': 'The car has stopped',
  'Повітря гальма вже не обдуває, і тепло диска йде крізь колодки в скобу. Диск холоне, а рідина гріється й за {min} хв закипає. Нога стискає пару: педаль іде на {now} мм замість {sound}.':
    'No air flows past the brakes anymore, and the rotor’s heat goes through the pads into the caliper. The rotor cools, but the fluid heats up and boils after {min} min. The foot compresses vapor: the pedal goes down {now} mm instead of {sound}.',
  'Свіжа рідина й повільне коло': 'Fresh fluid and a slow lap',
  'На повільному колі диск віддає тепло повітрю, і на зупинці він має {disc} замість {was}. Рідина все одно нагріється до {peak}, але свіжа DOT 4 кипить аж за {boils}, і педаль лишається твердою.':
    'On a slow lap the rotor gives its heat to the air, and when the car stops it is at {disc} instead of {was}. The fluid still heats up to {peak}, but fresh DOT 4 does not boil until {boils}, and the pedal stays firm.',
  'Диск б’є, а педаль не тремтить': 'The rotor wobbles, but the pedal stays still',
  'Край диска ходить на {mm} мм за оберт. Плаваюча скоба їздить за ним на пальцях, обидві колодки рухаються разом, і рідина лишається на місці. Биття збільшено у 200 разів.':
    'The edge of the rotor moves by {mm} mm per turn. The floating caliper follows it on its pins, both pads move together, and the fluid stays where it is. The runout is enlarged 200 times.',
  'Слід колодки відчуває нога': 'The foot feels a pad deposit',
  'Диск рівний, але на ньому лишився шар матеріалу колодки, {mm} мм. Раз за оберт він розсовує колодки, і педаль підкидає на {pedal} мм. На {kmh} км/год це {n} разів на секунду.':
    'The rotor is true, but a {mm} mm layer of pad material is left on it. Once per turn it pushes the pads apart, and the pedal kicks up by {pedal} mm. At {kmh} km/h that is {n} times a second.',
  'То диск повело чи ні?': 'So is the rotor warped or not?',
  'Здебільшого ні: на «поведеному» диску зазвичай знаходять саме такий нерівний шар. Структура чавуну справді змінюється, але вище приблизно {a}. Тут навіть десять гальмувань поспіль нагрівають його лише до {b}.':
    'Usually not: a “warped” rotor mostly turns out to have just such an uneven layer. The structure of cast iron does change, but only above about {a}. Here even ten stops in a row heat it to only {b}.',
  'Висота педалі: коли лінія йде вгору, педаль штовхає ногу': 'Pedal height: when the line goes up, the pedal is pushing back at the foot',

  // The same hardware as ABS
  'Авто крутить далі': 'The car keeps turning',
  'Мокра дорога, {kmh} км/год, кермо різко ліворуч і праворуч. ESP вимкнено. Кермо вже прямо, а через секунду авто зберігає ще {n} % швидкості повороту, і ніс відвернувся від напрямку руху на {deg}°. Педалі гальма ніхто не торкався, тож клапани й насос ABS стоять без діла.':
    'A wet road, {kmh} km/h, the steering hard left and hard right. ESP is off. The steering is straight again, but a second later the car still has {n}% of its turning rate, and its nose points {deg}° away from its direction of travel. Nobody has touched the brake pedal, so the valves and the pump of the ABS stand idle.',
  'Насос тисне сам': 'The pump works on its own',
  'Той самий маневр з ESP. Насос ABS підіймає тиск у якомусь одному колесі, до {bar} бар, а клапани не пускають його до решти. Через секунду лишається {n} % швидкості повороту, а ніс відхиляється щонайбільше на {deg}°. Нових гальмівних деталей тут немає: додалися датчики повороту авто й керма та програма.':
    'The same swerve with ESP. The ABS pump raises the pressure at a single wheel, up to {bar} bar, while the valves keep it away from the others. A second later {n}% of the turning rate is left, and the nose points {deg}° off at most. There are no new brake parts here: only sensors for the car’s rotation and the steering, and a program.',
  'І на старті той самий насос': 'The same pump when pulling away',
  'Ліві колеса на льоду, праві на сухому асфальті, газ у підлозі. Насос пригальмовує заднє колесо, що буксує, тиском {bar} бар, і більше сили дістається колесу на сухому. За {s} с авто проїжджає {a} м, а без цього лише {b} м. Без ABS підняти тиск в одному колесі було б нічим.':
    'The left wheels are on ice, the right ones on dry asphalt, the gas pedal on the floor. The pump brakes the spinning rear wheel at {bar} bar, and more force reaches the wheel on the dry side. In {s} s the car covers {a} m, and without this only {b} m. Without ABS there would be nothing to raise the pressure at just one wheel.',
};
