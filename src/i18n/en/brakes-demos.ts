// English for the steps of the demonstrations on the brakes' pages (src/ui/brakes/demo-steps.ts, pedal-trace.ts).

import type { Dictionary } from '../english.ts';

export const BRAKES_DEMOS_EN: Dictionary = {
  '{n} °C': '{n} °C',
  'Розподіл для важчого хвоста': 'A split for a heavier tail',
  'Cayman GT4 дістав гальма від 911 GT3, і вперед вони віддають {split} % сили. У 911 спереду лише {gt3} % ваги, у GT4 {gt4} %. Тому в 911 задні колеса стають першими лише за сповільнення понад {a}, а в легшого ззаду GT4 вже понад {b}.':
    'The Cayman GT4 got its brakes from the 911 GT3, and they send {split}% of the force to the front. The 911 has only {gt3}% of its weight there, the GT4 {gt4}%. So in the 911 the rear wheels lock first only above {a}, and in the GT4 with its lighter tail already above {b}.',
  'До упору зі {n} км/год': 'Flat out from {n} km/h',
  'Електроніку вимкнено. Першими стають задні колеса й перестають тримати вбік, тож хвіст заносить. Авто спиняється за {m} м, повернувшись на {deg}°. Справжній GT4 такого не дозволить: у нього є ABS.':
    'The electronics are off. The rear wheels lock first and stop holding the car sideways, so the tail swings out. The car stops in {m} m, turned by {deg}°. A real GT4 will not let this happen: it has ABS.',
  'Більше сили вперед': 'More force to the front',
  'Повзунок розподілу стоїть на {n} %. Тепер першими стають передні: кермо вже нічого не змінить, зате авто їде прямо. Спиняється воно пізніше, за {m} м: на передніх шинах більша частина ваги, а заблоковані вони тримають менше.':
    'The slider of the split stands at {n}%. Now the front wheels lock first: the steering no longer changes anything, but the car goes straight. It stops later, in {m} m: the front tires carry most of the weight, and locked they hold less.',
  'Той самий заводський розподіл на мокрому': 'The same factory split in the wet',
  'Шини тримають менше, на ніс переходить менше ваги, і за {g} першими стають уже передні. Сталий розподіл ідеальний лише для одного сповільнення, тому в сучасному авто задні гальма притримує електроніка.':
    'The tires hold less, less weight moves to the nose, and at {g} it is the front wheels that lock first. A fixed split is ideal for one deceleration only, so in a modern car electronics hold the rear brakes back.',
  'Обидва контури цілі': 'Both circuits sound',
  'Нога тисне {n} Н, і гальма просять 1 g. Педаль пройшла {mm} мм.': 'The foot presses with {n} N, and the brakes ask for 1 g. The pedal has traveled {mm} mm.',
  'Зник задній контур': 'The rear circuit is lost',
  'Рідина витекла, і задні колеса не гальмують. Передні роблять більшу частину роботи, тож та сама нога дає ще {g}. Але педаль провалюється до {mm} мм: поршень порожнього контуру спершу має дійти до упору.':
    'The fluid has leaked out, and the rear wheels do not brake. The front ones do most of the work, so the same foot still gives {g}. But the pedal sinks to {mm} mm: the piston of the empty circuit has to reach its stop first.',
  'Зник передній контур': 'The front circuit is lost',
  'Лишилися самі задні барабани без підсилювача: {g} від тієї ж ноги, педаль на {mm} мм. Стандарт США дає водієві 500 Н і від авто з несправним контуром вимагає {need}, а тут виходить {most}.':
    'Only the rear drums are left, without a booster: {g} from the same foot, with the pedal at {mm} mm. The US standard gives the driver 500 N and asks a car with a failed circuit for {need}; here it comes to {most}.',
  'Якби контури йшли навхрест': 'If the circuits went diagonally',
  'Тепер кожен контур має переднє колесо й протилежне заднє, тож без одного з них завжди лишається переднє гальмо. Без першого, разом із підсилювачем, та сама нога дає {a} замість {was}, а 500 Н дають {most}: стандарт виконано.':
    'Now each circuit has a front wheel and the opposite rear one, so with one of them lost a front brake always remains. Without the first, and the booster with it, the same foot gives {a} instead of {was}, and 500 N gives {most}: the standard is met.',
  'Колесо зривається': 'The wheel lets go',
  'Час іде у 50 разів повільніше. За {s} с після дотику тиск доходить до {bar} бар, і колесо гальмує вже різко. Клапан закривається: нога тисне далі, але до колеса доходить лише по краплі. За {until} с набирається {top} бар, шина віддає все, що має, і ковзання росте до {slip} %. Ще мить, і колесо стане.':
    'Time runs 50 times slower. {s} s after the touch the pressure reaches {bar} bar, and the wheel is already slowing hard. The valve shuts: the foot presses on, but only a trickle gets to the wheel. By {until} s it adds up to {top} bar, the tire gives all it has, and the slip grows to {slip}%. A moment more and the wheel will lock.',
  'Клапан випускає тиск': 'The valve lets the pressure out',
  'Впускний клапан закрито, випускний відкрито. Тиск падає до {bar} бар, і колесо знову розганяється. Випущену рідину насос жене назад до головного циліндра, тож педаль підіймається під ногою.':
    'The inlet valve is closed, the outlet valve is open. The pressure falls to {bar} bar, and the wheel spins up again. The pump drives the released fluid back to the master cylinder, so the pedal rises under the foot.',
  'Тиск повертається': 'The pressure comes back',
  'Колесо котиться, і блок пускає рідину назад малими порціями, доки тиск не дійде до {bar} бар. Рідина йде з-під ноги, педаль опускається. Далі все спочатку.':
    'The wheel rolls, and the unit lets fluid back in small portions until the pressure reaches {bar} bar. The fluid comes from under the foot, and the pedal goes down. Then it all starts again.',
  'Так до самої зупинки': 'And so on until the car stops',
  'У середньому цикл триває {s} с, тож переднє колесо проходить їх {n} на секунду, і педаль дрижить. Це ABS працює: не відпускайте.':
    'A cycle takes {s} s on average, so a front wheel goes through {n} of them a second, and the pedal trembles. That is the ABS at work: do not let go.',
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
  'Диск рівний, але на ньому лишився шар колодки, {mm} мм. Раз за оберт він розсовує колодки, і педаль підкидає на {pedal} мм. На {kmh} км/год це {n} разів на секунду.':
    'The rotor is true, but a layer of pad material, {mm} mm, is left on it. Once a turn it pushes the pads apart, and the pedal is kicked up by {pedal} mm. At {kmh} km/h that is {n} times a second.',
  'То диск повело чи ні': 'So is the rotor warped or not',
  'Здебільшого ні: під «поведеним» диском знаходять саме такий нерівний шар. Чавун справді змінюється, але вище приблизно {a}. Тут навіть десять стопів поспіль нагрівають його лише до {b}.':
    'Mostly not: what is found on a “warped” rotor is just such an uneven layer. Iron does change, but above about {a}. Here even ten stops in a row heat it to only {b}.',
  'Висота педалі: лінія вгору означає, що педаль штовхає ногу': 'Height of the pedal: a line going up means that the pedal pushes the foot',

  // The same hardware as ABS
  'Авто крутить далі': 'The car goes on turning',
  'Мокра дорога, {kmh} км/год, кермо різко ліворуч і праворуч. ESP вимкнено. Кермо вже прямо, а через секунду лишилося {n} % повороту, і ніс відвернувся від напрямку руху на {deg}°. Педалі гальма ніхто не торкався, тож клапани й насос ABS стоять без діла.':
    'A wet road, {kmh} km/h, the steering hard left and hard right. ESP is off. The steering is straight again, yet a second later {n}% of the turn is left, and the nose has turned {deg}° away from where the car goes. Nobody has touched the brake pedal, so the valves and the pump of ABS stand idle.',
  'Насос тисне сам': 'The pump presses by itself',
  'Той самий маневр з ESP. Насос ABS підіймає тиск у якомусь одному колесі, до {bar} бар, а клапани тримають решту коліс вільними. Через секунду від повороту лишається {n} %, а ніс відхиляється щонайбільше на {deg}°. Нових гальмівних деталей тут немає: додалися датчики повороту й керма та програма.':
    'The same swerve with ESP. The pump of ABS raises the pressure at some one wheel, up to {bar} bar, while the valves keep the other wheels free. A second later {n}% of the turn is left, and the nose turns away by {deg}° at most. There are no new brake parts here: only sensors of the turn and of the steering, and a program.',
  'І на старті той самий насос': 'The same pump at the start',
  'Ліві колеса на льоду, праві на сухому, газ у підлозі. Насос пригальмовує заднє колесо, що буксує, з тиском {bar} бар, і більше сили дістається колесу на сухому. За {s} с авто проїжджає {a} м, а без цього лише {b} м. Без ABS підняти тиск в одному колесі було б нічим.':
    'The left wheels on ice, the right ones on dry asphalt, the gas to the floor. The pump brakes the spinning rear wheel at {bar} bar, and more force reaches the wheel on the dry side. In {s} s the car goes {a} m, and without this only {b} m. Without ABS there would be nothing to raise the pressure at one wheel with.',
};
