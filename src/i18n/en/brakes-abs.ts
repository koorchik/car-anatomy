// English for the scene «ABS» of the brakes and for the event «Flat out» of the scene between the axles
// (src/ui/brakes/abs-scene.ts, flat-out.ts).

import type { Dictionary } from '../english.ts';

export const BRAKES_ABS_EN: Dictionary = {
  'Пляма контакту': 'Contact patch',
  'Тут шина торкається дороги, і все гальмування йде через цю пляму завбільшки з долоню. Зелена частина протектора тримається за асфальт, червона вже ковзає. Коли колесо заблоковано, ковзає вся пляма. На малюнку вона довша, ніж насправді: її довжину взято як хорду круглого колеса.':
    'Here the tire touches the road, and all the braking goes through this patch, about the size of a palm. The green part of the tread grips the asphalt, and the red part is already sliding. When the wheel is locked, the whole patch slides. The drawing makes it longer than it really is: its length is taken as the chord of a round wheel.',
  'Мітки ковзання': 'Slip marks',
  'Відстань між мітками на шині й на дорозі однакова. Коли колесо котиться, кожна його мітка лягає на мітку дороги. Коли воно ковзає, його мітки відстають.':
    'The marks on the tire and on the road are equally spaced. When the wheel rolls, each of its marks lands on a mark on the road. When it slips, its marks fall behind.',
  'Як міцно тримає шина залежно від ковзання колеса': 'Tire grip versus wheel slip',
  'заблоковано': 'locked',
  'ковзання →': 'slip →',
  'найбільше за {n} %': 'peak at {n}%',
  'Швидкість авто й колеса, клапани й тиск за останні миті': 'Car and wheel speed, valves and pressure over the last few moments',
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
  'Яке колесо видно зблизька': 'Wheel shown close up',
  'Переднє': 'Front',
  'Заднє': 'Rear',
  'Швидкість на початку': 'Speed at the start',
  'Від натискання педалі до зупинки': 'From pressing the pedal to a stop',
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
  'Сила від дороги, пляма контакту й мітки ковзання': 'Road force, contact patch and slip marks',
  'Загальмувати або зупинити показ': 'Brake, or pause the replay',
  'Рахуємо…': 'Working it out…',
  'Диски {n}': 'Rotors {n}',
  'Шини {n}': 'Tires {n}',
  'Натисни кнопку': 'Press the button',
  'Натисни пробіл': 'Press Space',
  'Обидва авто стоять': 'Both cars have stopped',
  'Гальмує': 'Braking',
  'Показ зупинено': 'Replay paused',
  '{n} км/год': '{n} km/h',
  'на цій дорозі показуємо щонайбільше {n} км/год': 'on this road we show {n} km/h at most',
  'праве колесо; авто їде праворуч': 'the right wheel; the car is moving to the right',
  'на такій дорозі зчеплення цих шин — {n} % від зчеплення на сухій': 'on a road like this, these tires have {n}% of their dry grip',
  'поділка {n} м, від натискання педалі': '{n} m per division, from pressing the pedal',
  'Колесо котиться': 'The wheel is rolling',
  'Його мітки лягають точно на мітки дороги.': 'Its marks land exactly on the marks on the road.',
  'Колесо на мить зупинилося': 'The wheel has stopped for a moment',
  'ABS уже скинула тиск, і дорога зараз розкрутить його знову.': 'ABS has already released the pressure, and the road is about to spin the wheel up again.',
  'Колесо заблоковано': 'The wheel is locked',
  'Диск стоїть і не гріється, а шина їде по дорозі юзом і стирається. Бічній силі таке колесо майже не опирається.':
    'The rotor stands still and does not heat up, while the tire skids along the road and wears away. A wheel like this has almost no sideways grip.',
  'Тиск росте, і ніщо його не стримує': 'The pressure is rising, and nothing holds it back',
  'Без ABS до колеса доходить увесь тиск, який створила нога.': 'Without ABS, the wheel gets all the pressure the foot makes.',
  'ABS працює': 'ABS at work',
  '{n} циклів за секунду. Увімкни «Уповільнення», щоб побачити роботу клапанів.': '{n} cycles per second. Turn on “Slow motion” to see the valves work.',
  'Тримає тиск': 'Holding the pressure',
  'Обидва клапани закрито: тиск у колесі не змінюється, хоч нога тисне далі.':
    'Both valves are closed: the pressure at the wheel does not change, though the foot keeps pressing.',
  'Скидає тиск': 'Releasing the pressure',
  'Колесо сповільнюється швидше за авто. Випускний клапан відкрито, насос повертає рідину назад.':
    'The wheel is slowing down faster than the car. The outlet valve is open, and the pump sends the fluid back.',
  'Додає потроху': 'Adding a little at a time',
  'Колесо вже різко сповільнюється, тож впускний клапан не пускає до нього весь тиск від ноги, а додає його потроху.':
    'The wheel is already slowing hard, so the inlet valve no longer lets through all the pressure from the foot, only a little at a time.',
  'Додає тиск': 'Building the pressure',
  'Колесо знову котиться. Впускний клапан пускає рідину потроху, поки шина тримає.':
    'The wheel is rolling again. The inlet valve lets the fluid in little by little for as long as the tire grips.',
  'Гальмує нога': 'The foot does the braking',
  'Впускний клапан відкрито: тиск у колесі такий самий, як у головному циліндрі.':
    'The inlet valve is open: the pressure at the wheel is the same as in the master cylinder.',
  'Тиск росте': 'The pressure is rising',
  'Впускний клапан відкрито: рідина йде від педалі просто до колеса.':
    'The inlet valve is open: the fluid goes straight from the pedal to the wheel.',
  'Тут різниці майже немає: з ABS авто лишається керованим, але гальмівний шлях не коротший.':
    'There is almost no difference here: with ABS the car stays steerable, but it does not stop any shorter.',
  'Без ABS шлях довший на {m} м, тобто на {p} %.': 'Without ABS the stop is {m} m longer, or {p}%.',
  'Без ABS шлях тут коротший на {m} м, але авто не слухається керма.':
    'Without ABS the stop is {m} m shorter here, but the car does not respond to the steering.',
  'Там, де авто з ABS уже стоїть, авто без ABS іще їде {n} км/год.':
    'Where the car with ABS has already stopped, the car without it is still going {n} km/h.',
  '{n} кДж': '{n} kJ',
  'Лінії на графіках': 'Lines on the charts',
  'швидкість авто': 'car speed',
  'швидкість колеса: що нижче лінія, то більше ковзання': 'wheel speed: the lower the line, the more slip',
  'тиск, який створює нога': 'the pressure the foot makes',
  'тиск у гальмі колеса': 'pressure in the wheel’s brake',
  'тримає': 'holding',
  'скидає': 'releasing',
  'додає': 'building',
  'Що намальовано біля колеса': 'What is drawn at the wheel',
  'сила, з якою дорога гальмує шину': 'the force of the road that brakes the tire',
  'найбільша сила, яку шина могла б дати зараз': 'the greatest force the tire could give right now',
  'ця частина плями тримається за дорогу': 'this part of the patch grips the road',
  'а ця вже ковзає': 'and this part is already sliding',
  'Модулятор стоїть під капотом. Тут його збільшено в {n} раза й поставлено біля колеса, а з клапанів показано лише два — ті, що керують цим колесом.':
    'The modulator sits under the hood. Here it is enlarged {n} times and placed next to the wheel, and only two of its valves are shown, the ones for this wheel.',
  'Де ABS програє': 'Where ABS loses',
  'На пухкому гравії гальмівний шлях із ABS у середньому на 27 % довший: це виміряла американська NHTSA на дев’яти авто. Заблоковане колесо нагортає перед собою клин із камінців, і він гальмує. Вибери дорогу «Гравій»: клин у моделі підібрано саме за цим виміром.':
    'On loose gravel, stops with ABS are 27% longer on average, as the US agency NHTSA measured on nine cars. A locked wheel plows up a wedge of stones in front of it, and the wedge slows the car. Choose the “Gravel” road: the wedge in the model is fitted to this very measurement.',
  'Чого модель не враховує': 'What the model leaves out',
  'Датчики коліс тут працюють без похибок, а клапани завжди спрацьовують однаково швидко. Гальма холодні.':
    'The wheel sensors here have no errors, and the valves always act equally fast. The brakes are cold.',
  'Мотори тут не гальмують: авто зупиняють лише колодки.': 'The motors do not brake here: only the pads stop the car.',
  'Гальмування до упору': 'Full-force braking',
  'що вища швидкість, то дужче встигає розвернутися авто із заблокованими задніми колесами':
    'the higher the speed, the farther a car with locked rear wheels has time to swing around',
  'Нога тисне': 'The foot is pressing',
  'До першого блокування': 'Until the first lockup',
  'До підлоги': 'To the floor',
  'До упору': 'Full force',
  'щойно заблокується перша вісь, нога трохи відпускає педаль: так видно, до чого призводить саме вона':
    'once the first axle locks, the foot eases off a little, so you can see what that axle alone does',
  'блокуються всі чотири колеса, як у переляканого водія авто без ABS': 'all four wheels lock, as when a frightened driver brakes a car without ABS',
  'Авто стоїть': 'The car has stopped',
  'Авто перекинулося': 'The car rolled over',
  'Авто розвернуло, і воно пішло боком. У моделі бічне зчеплення шин більше, ніж дозволяє висота центра мас, тож гальмівного шляху немає.':
    'The car spun around and slid sideways. In the model, the tires have more sideways grip than the height of the center of mass allows, so there is no braking distance.',
  'Зчеплення шин більше, ніж дозволяють коротка база й високий центр мас (його висота тут — оцінка). Тому гальмівного шляху немає.':
    'The tires have more grip than the short wheelbase and the high center of mass allow (its height here is an estimate). So there is no braking distance.',
  'Гальмівний шлях {m} м.': 'Braking distance {m} m.',
  'Їдемо без ABS': 'Driving without ABS',
  'Зараз нога натисне на гальмо, а електроніки, яка б її стримала, немає.':
    'The foot is about to press the brakes, and there are no electronics to hold it back.',
  'Усі колеса ще котяться, і авто слухається керма.': 'All the wheels are still rolling, and the car responds to the steering.',
  'Жодна вісь не заблокувалася': 'Neither axle locked',
  'Шини тримають більше, ніж дають гальма.': 'The tires can hold more than the brakes give.',
  'Авто зупинилося раніше, ніж нога дотиснула до межі шин.': 'The car stopped before the foot reached the limit of the tires.',
  'Заблоковано всі чотири': 'All four are locked',
  'Жодна шина не опирається бічній силі: кермо нічого не змінить, а від найменшого поштовху авто поволі розвертається.':
    'No tire has any sideways grip: steering will change nothing, and the slightest push makes the car slowly turn.',
  'Жодна шина не опирається бічній силі: авто не слухається керма, але й ніщо його не розвертає.':
    'No tire has any sideways grip: the car does not respond to the steering, but nothing swings it around either.',
  'За графіком мала б заблокуватися інша вісь. На ньому зчеплення шини — завжди однакова частка навантаження, а в справжньої шини під більшим навантаженням ця частка менша.':
    'By the chart, the other axle should have locked. There a tire’s grip is always the same share of its load, while in a real tire that share gets smaller as the load grows.',
  'Точка на графіку вище від ідеальної кривої: на задні гальма припадає більша частка сили, ніж на задні колеса ваги.':
    'The point on the chart is above the ideal curve: the rear brakes get a bigger share of the force than the rear wheels do of the weight.',
  'Точка на графіку нижче від ідеальної кривої: на передні гальма припадає більша частка сили, ніж на передні колеса ваги.':
    'The point on the chart is below the ideal curve: the front brakes get a bigger share of the force than the front wheels do of the weight.',
  'Заблокувалися передні': 'The front wheels locked',
  'Авто ковзає майже прямо: задні колеса котяться й не дають хвосту піти вбік. Але кермо нічого не змінить.':
    'The car slides almost straight: the rear wheels are rolling and keep the tail in line. But steering will change nothing.',
  'Авто розвернуло на {n}°': 'The car swung around by {n}°',
  'Заблокувалися задні, авто розвертає': 'The rear wheels locked, and the car is swinging around',
  'Заблоковані задні колеса не опираються бічній силі, а передні ще опираються: хвіст обганяє ніс.':
    'The locked rear wheels have no sideways grip, while the front ones still do: the tail overtakes the nose.',
  'Заблокувалися задні': 'The rear wheels locked',
  'Авто спинилося раніше, ніж устигло розвернутися.': 'The car stopped before it had time to swing around.',
  'Спробуй більшу швидкість.': 'Try a higher speed.',
  'Вони вже не опираються бічній силі, і хвіст починає заносити.': 'They no longer have any sideways grip, and the tail is starting to step out.',
  'ABS': 'ABS',
  'Вимкнено': 'Off',
  // The pedal in the card of a demonstration
  'хід {n} мм': 'travel {n} mm',
  'Педаль за останні {n} с': 'Pedal over the last {n} s',
  '{n} с': '{n} s',
  'Час до зупинки': 'Time to stop',
  'Тепло в шини': 'Heat into the tires',
};
