// English for the scene «ABS» of the brakes and for the event «Flat out» of the scene between the axles
// (src/ui/brakes/abs-scene.ts, flat-out.ts).

import type { Dictionary } from '../english.ts';

export const BRAKES_ABS_EN: Dictionary = {
  'Пляма контакту': 'Contact patch',
  'Тут шина торкається дороги, і все гальмування йде через цю пляму завбільшки з долоню. Зелена частина протектора тримається за асфальт, червона вже ковзає. Коли колесо заблоковано, ковзає вся пляма. Тут її намальовано довшою, ніж вона є: довжину взято як хорду круглого колеса.':
    'Here the tire touches the road, and all the braking goes through this patch, about the size of a palm. The green part of the tread holds on to the asphalt, the red part already slides. When the wheel is locked, the whole patch slides. It is drawn longer here than it really is: its length is taken as the chord of a round wheel.',
  'Мітки ковзання': 'Slip marks',
  'Мітки на шині й на дорозі стоять через однакову відстань. Колесо, що котиться, ставить кожну свою мітку на наступну мітку дороги. Коли воно ковзає, його мітки відстають.':
    'The marks on the tire and on the road are spaced the same distance apart. A rolling wheel sets each of its marks on the next mark of the road. When it slips, its marks fall behind.',
  'Скільки тримає шина залежно від ковзання колеса': 'How much the tire holds against the slip of the wheel',
  'заблоковано': 'locked',
  'ковзання →': 'slip →',
  'найбільше на {n} %': 'most at {n}%',
  'Швидкість авто й колеса, клапани й тиск за останні миті': 'Speed of the car and the wheel, the valves and the pressure over the last moments',
  'швидкість': 'speed',
  'тиск': 'pressure',
  'від педалі': 'from the pedal',
  'впускний: відкрито': 'inlet: open',
  'впускний: закрито': 'inlet: closed',
  'випускний: відкрито': 'outlet: open',
  'випускний: закрито': 'outlet: closed',
  'насос качає': 'pump running',
  'насос стоїть': 'pump stopped',
  'Працює': 'On',
  'Яке колесо видно зблизька': 'The wheel in close-up',
  'Переднє': 'Front',
  'Заднє': 'Rear',
  'Швидкість на початку': 'Speed at the start',
  'Від дотику до педалі до зупинки': 'From touching the pedal to a standstill',
  'З ABS': 'With ABS',
  'Без ABS': 'Without ABS',
  'Шлях, м': 'Distance, m',
  'Час, с': 'Time, s',
  'Тепло в диски, %': 'Heat into the rotors, %',
  'Тепло в шини, %': 'Heat into the tires, %',
  'Загальмувати': 'Brake',
  'Продовжити': 'Resume',
  'Наступна фаза': 'Next phase',
  'авто, км/год': 'car, km/h',
  'Колесо, км/год': 'Wheel, km/h',
  'Ковзання, %': 'Slip, %',
  'Тиск у гальмі, бар': 'Brake pressure, bar',
  'Сила дороги, пляма контакту й мітки ковзання': 'The road’s force, the contact patch and the slip marks',
  'Загальмувати або зупинити показ': 'Brake, or pause the replay',
  'Рахуємо…': 'Working it out…',
  'Диски {n}': 'Rotors {n}',
  'Шини {n}': 'Tires {n}',
  'Натисніть кнопку': 'Press the button',
  'Натисніть пробіл': 'Press Space',
  'Обидва авто стоять': 'Both cars have stopped',
  'Гальмує': 'Braking',
  'Показ зупинено': 'Replay paused',
  '{n} км/год': '{n} km/h',
  'на цій дорозі показуємо щонайбільше {n} км/год': 'on this road we show {n} km/h at most',
  'праве колесо; авто їде праворуч': 'the right wheel; the car goes to the right',
  'на такій дорозі ці шини тримають {n} % від сухого': 'on such a road these tires hold {n}% of what they hold on a dry one',
  'поділка {n} м, від дотику до педалі': '{n} m a division, from touching the pedal',
  'Колесо котиться': 'The wheel rolls',
  'Його мітки лягають точно на мітки дороги.': 'Its marks land exactly on the marks of the road.',
  'Колесо на мить зупинилося': 'The wheel has stopped for a moment',
  'ABS уже скинула тиск, і дорога зараз розкрутить його знову.': 'ABS has already dropped the pressure, and the road is about to spin it up again.',
  'Колесо заблоковано': 'The wheel is locked',
  'Диск стоїть і не гріється, а шина їде по дорозі юзом і стирається. Вбік таке колесо майже не тримає.':
    'The rotor stands still and does not heat up, while the tire skids along the road and wears away. Such a wheel hardly holds sideways.',
  'Тиск росте, і стримати його нікому': 'The pressure rises, and nothing holds it back',
  'Без ABS до колеса йде все, що натисла нога.': 'Without ABS the wheel gets everything the foot has pressed.',
  'ABS працює': 'ABS at work',
  '{n} циклів за секунду. Уповільніть, щоб побачити клапани.': '{n} cycles a second. Slow it down to see the valves.',
  'Тримає тиск': 'Holding the pressure',
  'Обидва клапани закрито: тиск у колесі не міняється, хоч нога тисне далі.':
    'Both valves are closed: the pressure at the wheel does not change, though the foot keeps pressing.',
  'Скидає тиск': 'Dropping the pressure',
  'Колесо сповільнюється швидше за авто. Випускний клапан відкрито, насос повертає рідину назад.':
    'The wheel slows down faster than the car. The outlet valve is open, and the pump sends the fluid back.',
  'Додає по краплі': 'Adding a trickle',
  'Колесо вже гальмує різко, тож впускний клапан більше не пускає до нього всю силу ноги, лише потроху.':
    'The wheel is already slowing hard, so the inlet valve no longer lets the full force of the foot through, only a little at a time.',
  'Додає тиск': 'Building the pressure',
  'Колесо знову котиться. Впускний клапан пускає рідину потроху, поки шина тримає.':
    'The wheel rolls again. The inlet valve lets the fluid in little by little while the tire holds.',
  'Гальмує нога': 'The foot brakes',
  'Впускний клапан відкрито: у колесі той самий тиск, що й у головному циліндрі.':
    'The inlet valve is open: the wheel has the same pressure as the master cylinder.',
  'Тиск росте': 'The pressure rises',
  'Впускний клапан відкрито: рідина йде від педалі просто до колеса.':
    'The inlet valve is open: the fluid goes straight from the pedal to the wheel.',
  'Тут різниці майже немає: ABS лишає авто кероване, але не коротить шлях.':
    'There is almost no difference here: ABS keeps the car steerable but does not shorten the stop.',
  'Без ABS шлях довший на {m} м, це {p} %.': 'Without ABS the stop is {m} m longer, that is {p}%.',
  'Без ABS шлях тут коротший на {m} м, але авто не слухається керма.':
    'Without ABS the stop is {m} m shorter here, but the car does not obey the steering.',
  'Там, де авто з ABS уже стоїть, авто без ABS іще їде {n} км/год.':
    'Where the car with ABS already stands, the car without it is still going {n} km/h.',
  '{n} кДж': '{n} kJ',
  'Лінії графіків': 'Lines of the charts',
  'швидкість авто': 'speed of the car',
  'швидкість колеса: що нижче від авто, то більше ковзання': 'speed of the wheel: the further below the car’s, the more slip',
  'тиск, якого просить нога': 'the pressure the foot asks for',
  'тиск у гальмі колеса': 'the pressure in the wheel’s brake',
  'тримає': 'holding',
  'скидає': 'dropping',
  'додає': 'building',
  'Що намальовано біля колеса': 'What is drawn at the wheel',
  'сила, з якою дорога гальмує шину': 'the force with which the road brakes the tire',
  'найбільша сила, яку шина могла б дати зараз': 'the most the tire could give right now',
  'ця частина плями тримається за дорогу': 'this part of the patch holds on to the road',
  'а ця вже ковзає': 'and this part already slides',
  'Модулятор стоїть під капотом. Тут його збільшено в {n} раза й поставлено біля колеса, а клапанів показано лише два, саме цього колеса.':
    'The modulator sits under the hood. Here it is enlarged {n} times and placed by the wheel, and only two of its valves are shown, those of this wheel.',
  'Де ABS програє': 'Where ABS loses',
  'На пухкому гравії гальмівний шлях із ABS у середньому на 27 % довший: так виміряла американська NHTSA на дев’яти авто. Заблоковане колесо нагортає перед собою клин із камінців, і він гальмує. Оберіть дорогу «Гравій»: клин у моделі підібрано саме під цей вимір.':
    'On loose gravel the stop with ABS is 27% longer on average, as the American NHTSA measured on nine cars. A locked wheel plows up a wedge of stones ahead of itself, and the wedge brakes. Choose the road “Gravel”: the wedge in the model is fitted to this very measurement.',
  'Чого модель не враховує': 'What the model leaves out',
  'Датчики коліс тут без шуму, а клапани завжди однаково швидкі. Гальма холодні.':
    'The wheel sensors have no noise here, and the valves are always equally fast. The brakes are cold.',
  'Мотори тут не гальмують: зупиняють самі колодки.': 'The motors do not brake here: the pads alone stop the car.',
  'Гальмування до упору': 'Braking flat out',
  'що швидше, то далі встигає розвернутися авто із заблокованими задніми':
    'the faster, the further a car with locked rear wheels gets to swing round',
  'Нога тисне': 'The foot presses',
  'До першого блокування': 'To the first lock',
  'До підлоги': 'To the floor',
  'До упору': 'Flat out',
  'щойно стала перша вісь, нога трохи відпускає педаль: видно, що робить саме ця вісь':
    'once the first axle locks, the foot eases a little: you see what that axle alone does',
  'блокуються всі чотири колеса, як у переляканого водія авто без ABS': 'all four wheels lock, as with a frightened driver of a car without ABS',
  'Авто стоїть': 'The car stands',
  'Авто перекинулося': 'The car rolled over',
  'Його розвернуло, і воно пішло боком. У моделі шини тримають убік більше, ніж дозволяє висота центра мас, тож гальмівного шляху немає.':
    'It spun round and slid sideways. In the model the tires hold more sideways than the height of the centre of mass allows, so there is no braking distance.',
  'Шини тримають більше, ніж дозволяють коротка база й високий центр мас (його висота тут — оцінка). Тому гальмівного шляху немає.':
    'The tires hold more than the short wheelbase and the high center of mass allow (its height is an estimate here). So there is no stopping distance.',
  'Гальмівний шлях {m} м.': 'Stopping distance {m} m.',
  'Їдемо без ABS': 'Driving without ABS',
  'Зараз нога натисне на гальма, а електроніки, яка б її стримала, немає.':
    'The foot is about to press the brakes, and there are no electronics to hold it back.',
  'Усі колеса ще котяться, і авто слухається керма.': 'All the wheels still roll, and the car obeys the steering.',
  'Жодна вісь не заблокувалася': 'No axle locked',
  'Шини тримають більше, ніж просять гальма.': 'The tires hold more than the brakes ask for.',
  'Авто спинилося раніше, ніж нога знайшла межу шин.': 'The car stopped before the foot found the limit of the tires.',
  'Заблоковано всі чотири': 'All four are locked',
  'Жодна шина не тримає вбік: кермо нічого не змінить, а від найменшого поштовху авто поволі повертається.':
    'No tire holds sideways: the steering will change nothing, and the slightest push keeps the car slowly turning.',
  'Жодна шина не тримає вбік: авто не слухається керма, але й розвертати його нема чому.':
    'No tire holds sideways: the car does not obey the steering, but nothing swings it round either.',
  'За графіком мала б зірватися інша вісь. Там шина тримає однакову частку будь-якої ваги, а справжня під більшою вагою тримає меншу.':
    'By the chart the other axle should have let go. There a tire holds the same share of any weight, while a real one holds a smaller share of a bigger weight.',
  'Точка на графіку вище від ідеальної кривої: ззаду просять більше, ніж там є ваги.':
    'The point on the chart is above the ideal curve: the rear is asked for more than its share of the weight.',
  'Точка на графіку нижче від ідеальної кривої: більше, ніж ваги, просять спереду.':
    'The point on the chart is below the ideal curve: the front is asked for more than its share of the weight.',
  'Заблокувалися передні': 'The front wheels locked',
  'Авто ковзає майже прямо: задні колеса котяться й тримають хвіст. Але кермо нічого не змінить.':
    'The car slides almost straight: the rear wheels roll and hold the tail. But the steering will change nothing.',
  'Авто розвернуло на {n}°': 'The car swung round by {n}°',
  'Заблокувалися задні, авто розвертає': 'The rear wheels locked, the car swings round',
  'Заблоковані задні колеса не тримають вбік, а передні ще тримають: хвіст обганяє ніс.':
    'The locked rear wheels do not hold sideways while the front ones still do: the tail overtakes the nose.',
  'Заблокувалися задні': 'The rear wheels locked',
  'Авто спинилося раніше, ніж устигло розвернутися.': 'The car stopped before it could swing round.',
  'Спробуйте більшу швидкість.': 'Try a higher speed.',
  'Вони вже не тримають вбік, і хвіст починає йти вбік.': 'They no longer hold sideways, and the tail starts to step out.',
  'ABS': 'ABS',
  'Вимкнено': 'Off',
  // The pedal in the card of a demonstration
  'хід {n} мм': 'travel {n} mm',
  'Педаль за останні {n} с': 'The pedal over the last {n} s',
  '{n} с': '{n} s',
  'Час до зупинки': 'Time to a stop',
  'Тепло в шини': 'Heat into the tyres',
};
