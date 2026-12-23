// English for the steps of the demonstrations on the brakes' pages (src/ui/brakes/demo-steps.ts, pedal-trace.ts).

import type { Dictionary } from '../english.ts';

export const BRAKES_DEMOS_EN: Dictionary = {
  '{n} °C': '{n} °C',
  'Розподіл для важчого хвоста': 'A split for a heavier tail',
  'Cayman GT4 дістав гальма від 911 GT3. У 911 спереду лише {gt3} % ваги, у GT4 {gt4} %. Під 911 розподіл {split} ідеальний до {a}, а в легшого ззаду GT4 тільки до {b}. Далі першою зривається задня вісь.':
    'The Cayman GT4 got its brakes from the 911 GT3. The 911 has only {gt3}% of its weight at the front, the GT4 {gt4}%. For the 911 a {split} split is ideal up to {a}, for the GT4 with its lighter tail only up to {b}. Beyond that the rear axle lets go first.',
  'До упору зі {n} км/год': 'Flat out from {n} km/h',
  'Електроніку вимкнено. Першими стають задні колеса й перестають тримати вбік, хвіст обганяє ніс. Авто спиняється за {m} м, розвернувшись на {deg}°. Справжній GT4 такого не дозволить: у нього є ABS.':
    'The electronics are off. The rear wheels lock first and stop holding the car sideways, and the tail overtakes the nose. The car stops in {m} m, turned by {deg}°. A real GT4 will not let this happen: it has ABS.',
  'Більше сили вперед': 'More force to the front',
  'Повзунок розподілу стоїть на {n} %. Тепер першими стають передні: кермо вже нічого не змінить, зате авто їде прямо й спиняється за {m} м.':
    'The slider of the split stands at {n}%. Now the front wheels lock first: the steering no longer changes anything, but the car goes straight and stops in {m} m.',
  'Той самий заводський розподіл на мокрому': 'The same factory split in the wet',
  'Шини тримають менше, на ніс переходить менше ваги, і за {g} першими стають уже передні. Сталий розподіл ідеальний лише для одного сповільнення, тому в сучасному авто задні гальма притримує електроніка.':
    'The tires hold less, less weight moves to the nose, and at {g} it is the front wheels that lock first. A fixed split is ideal for one deceleration only, so in a modern car electronics hold the rear brakes back.',
  'Обидва контури цілі': 'Both circuits sound',
  'Нога тисне приблизно {n} Н, і гальма просять 1 g. Педаль пройшла {mm} мм.': 'The foot presses with about {n} N, and the brakes ask for 1 g. The pedal has traveled {mm} mm.',
  'Зник задній контур': 'The rear circuit is lost',
  'Рідина витекла, і задні колеса не гальмують. Та сама нога дає ще {g}, бо більшу частину роботи роблять передні. Але педаль провалюється до {mm} мм: поршень порожнього контуру спершу має дійти до упору.':
    'The fluid has leaked out, and the rear wheels do not brake. The same foot still gives {g}, because the front ones do most of the work. But the pedal sinks to {mm} mm: the piston of the empty circuit has to reach its stop first.',
  'Зник передній контур': 'The front circuit is lost',
  'Лишилися самі задні барабани без підсилювача: {g} від тієї ж ноги, педаль на {mm} мм. Навіть 500 Н дають {most}, а стандарт США для авто з несправним контуром вимагає {need}.':
    'Only the rear drums are left, without a booster: {g} from the same foot, with the pedal at {mm} mm. Even 500 N gives {most}, while the US standard asks a car with a failed circuit for {need}.',
  'Якби контури йшли навхрест': 'If the circuits went diagonally',
  'Тепер кожен контур має переднє колесо й протилежне заднє, тож без одного з них завжди лишається переднє гальмо. Без першого це {a} замість {was}, без другого було б {b}: підсилювач тут стоїть лише в першому.':
    'Now each circuit has a front wheel and the opposite rear one, so with one of them lost a front brake always remains. Without the first that is {a} instead of {was}; without the second it would be {b}, because the booster here is in the first one only.',
  'Колесо зривається': 'The wheel lets go',
  'Час іде у 50 разів повільніше. За {s} с після дотику тиск доходить до {bar} бар, шина віддає все, що має, і ковзання росте до {slip} %. Ще мить, і колесо стане.':
    'Time runs 50 times slower. {s} s after the touch the pressure reaches {bar} bar, the tire gives all it has, and the slip grows to {slip}%. A moment more and the wheel will lock.',
  'Клапан випускає тиск': 'The valve lets the pressure out',
  'Впускний клапан закрито, випускний відкрито. Тиск падає до {bar} бар, і колесо знову розганяється. Випущену рідину насос жене назад до головного циліндра, тож педаль підіймається під ногою.':
    'The inlet valve is closed, the outlet valve is open. The pressure falls to {bar} bar, and the wheel spins up again. The pump drives the released fluid back to the master cylinder, so the pedal rises under the foot.',
  'Тиск повертається': 'The pressure comes back',
  'Колесо котиться, і блок пускає рідину назад малими порціями, доки тиск не дійде до {bar} бар. Рідина йде з-під ноги, педаль опускається. Далі все спочатку.':
    'The wheel rolls, and the unit lets fluid back in small portions until the pressure reaches {bar} bar. The fluid comes from under the foot, and the pedal goes down. Then it all starts again.',
  'Так до самої зупинки': 'And so on until the car stops',
  'Один цикл триває близько {s} с, тож переднє колесо проходить їх {n} на секунду, і педаль дрижить. Це ABS працює: не відпускайте.':
    'One cycle takes about {s} s, so a front wheel goes through {n} of them a second, and the pedal trembles. That is the ABS at work: do not let go.',
  'Розмах тут рахує модель, а справжній блок його згладжує.': 'The size of the motion here is the model’s; a real unit smooths it.',
  '{n} коло': '{n} lap',
  '{n} кола': '{n} laps',
  '{n} кіл': '{n} laps',
  'Останні два кола': 'The last two laps',
  '{laps} на межі шин, чавунні диски й стара рідина, яка кипить уже на {boils}. На фініші диск має {disc}, а рідина лише {fluid}, і педаль тверда.':
    '{laps} at the limit of the tires, iron rotors and old fluid that boils at just {boils}. At the finish the rotor is at {disc} and the fluid only at {fluid}, and the pedal is firm.',
  'Авто стоїть': 'The car stands',
  'Вітру немає, і жар диска йде крізь колодки в супорт. Диск холоне, а рідина гріється й за {min} хв закипає. Нога стискає пару: педаль іде на {now} мм замість {sound}.':
    'There is no wind, and the rotor’s heat goes through the pads into the caliper. The rotor cools, but the fluid heats up and boils after {min} min. The foot squeezes vapor: the pedal goes {now} mm instead of {sound}.',
  'Свіжа рідина й повільне коло': 'Fresh fluid and a slow lap',
  'На повільному колі диск віддає жар повітрю й стає з {disc} замість {was}. Рідина все одно нагріється до {peak}, але свіжа DOT 4 кипить аж на {boils}, і педаль лишається твердою.':
    'On a slow lap the rotor gives its heat to the air and stops at {disc} instead of {was}. The fluid still heats up to {peak}, but fresh DOT 4 boils only at {boils}, and the pedal stays firm.',
  'Диск б’є, а педаль мовчить': 'The rotor wobbles, the pedal stays silent',
  'Край диска ходить на {mm} мм за оберт. Плаваюча скоба їздить за ним на пальцях, обидві колодки рухаються разом, і рідина лишається на місці. Биття збільшено у 200 разів.':
    'The edge of the rotor moves by {mm} mm in a turn. The floating caliper follows it on its pins, both pads move together, and the fluid stays where it is. The run-out is enlarged 200 times.',
  'Слід колодки чує нога': 'The foot feels a pad deposit',
  'Цей диск рівний, але на ньому лишився шар матеріалу колодки, {mm} мм. Раз за оберт він розсовує колодки, поршень відступає, і педаль підкидає на {pedal} мм. На {kmh} км/год це {n} разів на секунду.':
    'This rotor is true, but a layer of pad material, {mm} mm, is left on it. Once a turn it pushes the pads apart, the piston backs off, and the pedal is kicked up by {pedal} mm. At {kmh} km/h that is {n} times a second.',
  'То диск повело чи ні': 'So is the rotor warped or not',
  'Здебільшого ні: під «поведеним» диском знаходять саме такий нерівний шар. Чавун справді змінюється, але вище приблизно {a}. Тут навіть десять стопів поспіль нагрівають його лише до {b}.':
    'Mostly not: what is found on a “warped” rotor is just such an uneven layer. Iron does change, but above about {a}. Here even ten stops in a row heat it to only {b}.',
  'Педаль під ногою': 'The pedal under the foot',
  'Висота педалі: лінія вгору означає, що педаль штовхає ногу': 'Height of the pedal: a line going up means that the pedal pushes the foot',
};
