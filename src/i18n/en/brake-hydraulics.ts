// English of the cards of the brake hydraulics' parts (src/scene/brakes/hydraulic-parts.ts).
// The key is the Ukrainian source text (see docs/i18n.md). Names other dictionaries have too carry the same English.

import type { Dictionary } from '../english.ts';

export const BRAKE_HYDRAULICS_EN: Dictionary = {
  'Щит моторного відсіку з кронштейном педалі': 'Firewall with the pedal bracket',
  'Стінка між салоном і моторним відсіком. На ній висить педаль, а з другого боку прикручено підсилювач або головний циліндр. Уся сила ноги впирається сюди.':
    'The wall between the cabin and the engine bay. The pedal hangs on it, and the booster or the master cylinder is bolted to its other side. All the force of the foot rests here.',
  'Педаль гальма': 'Brake pedal',
  'Важіль: накладка далеко від осі, штовхач близько, тож сила зростає в кілька разів, а хід у стільки ж разів коротшає. Хід педалі намальовано справжнім.':
    'A lever: the pad is far from the pivot and the pushrod is close, so the force grows several times and the travel shrinks as many times. The pedal’s travel is drawn true to life.',
  'Штовхач': 'Pushrod',
  'Передає силу педалі далі: на підсилювач, а без нього прямо на поршень головного циліндра.': 'It passes the pedal’s force on: to the booster, or without one straight to the piston of the master cylinder.',
  'Вакуумний підсилювач': 'Vacuum booster',
  'Бляшана камера, поділена мембраною. Спереду розрідження від двигуна, ззаду, коли тиснуть педаль, впускають повітря. Різниця тисків штовхає мембрану разом зі штовхачем. Діаметр виведено з допомоги, яку він дає: більша допомога потребує ширшої мембрани.':
    'A sheet-metal can split by a diaphragm. In front there is vacuum from the engine; behind it air is let in when the pedal is pressed. The difference in pressure pushes the diaphragm along with the pushrod. The diameter follows from the help it gives: more help takes a wider diaphragm.',
  'Гідровакуумний підсилювач': 'Line-mounted vacuum booster',
  'Стоїть не на педалі, а в магістралі одного контуру, за головним циліндром. Мембрана тисне на власний поршень, і рідина за ним іде до коліс під більшим тиском. Другий контур має лише силу ноги.':
    'It stands not at the pedal but in the line of one circuit, after the master cylinder. The diaphragm presses on a piston of its own, and the fluid past it goes to the wheels at a higher pressure. The other circuit has the force of the foot alone.',
  'Мембрана підсилювача': 'Booster diaphragm',
  'Гума між двома камерами. Коли на неї вже тисне повна різниця тисків, підсилювач віддав усе, і далі тиск росте лише від ноги.':
    'Rubber between the two chambers. Once the full difference in pressure is on it, the booster has given all it has, and from there on only the foot adds pressure.',
  'Тарілка мембрани з клапаном': 'Diaphragm plate with the valve',
  'Мембрана спирається на неї, а сила йде через шток на поршень. Клапан усередині впускає рівно стільки повітря, скільки просить нога.':
    'The diaphragm rests on it, and the force goes through the rod to the piston. The valve inside lets in exactly as much air as the foot asks for.',
  'Повітря в задній камері': 'Air in the rear chamber',
  'Поки педаль відпущено, тут таке саме розрідження, як спереду. Натиснули — клапан впускає повітря. Що видніша блакить, то більша допомога.':
    'With the pedal released there is the same vacuum here as in front. Press it, and the valve lets air in. The more the blue shows, the greater the help.',
  'Електромеханічний підсилювач': 'Electromechanical booster',
  'Мотор замість вакууму: не потребує двигуна внутрішнього згоряння й може тиснути сам, без ноги. Якщо струму немає, нога через штовхач тисне прямо на поршень.':
    'A motor in place of vacuum: it needs no combustion engine and can press by itself, without the foot. With no current, the foot presses straight on the piston through the pushrod.',
  'Мотор і шестерні підсилювача': 'Booster motor and gears',
  'Мотор крутить гайку гвинта, а гвинт від цього йде вперед. Зубці намальовано умовно.': 'The motor turns the nut of the spindle, and that drives the spindle forward. The teeth are only illustrative.',
  'Гвинт підсилювача': 'Booster spindle',
  'Перетворює оберти гайки на хід і тисне на поршень головного циліндра разом із ногою.': 'It turns the rotation of the nut into travel and presses on the piston of the master cylinder together with the foot.',
  'Зворотна пружина': 'Return spring',
  'Повертає поршень і мембрану, щойно відпустили педаль.': 'It brings the piston and the diaphragm back as soon as the pedal is released.',
  'Головний циліндр': 'Master cylinder',
  'Два поршні один за одним у спільному отворі, кожен для свого контуру. Тиск — це сила, поділена на площу поршня, тому тонший циліндр дає більший тиск, але довший хід педалі.':
    'Two pistons one behind the other in a common bore, each for its own circuit. Pressure is the force divided by the area of the piston, so a thinner cylinder gives more pressure but a longer pedal travel.',
  'Перший поршень': 'First piston',
  'Його штовхає педаль. Рідина перед ним іде в перший контур і водночас штовхає другий поршень. Поршні намальовано на справжньому ході: кожен витісняє рівно той об’єм, який бере його контур.':
    'The pedal pushes it. The fluid ahead of it goes into the first circuit and pushes the second piston at the same time. The pistons are drawn at their true travel: each displaces exactly the volume its circuit takes.',
  'Другий поршень': 'Second piston',
  'Плаває між двома камерами. Якщо перший контур обірвався, перший поршень доходить до другого й штовхає його просто: педаль провалюється глибше, але другий контур гальмує.':
    'It floats between the two chambers. If the first circuit has broken, the first piston reaches the second and pushes it directly: the pedal sinks deeper, but the second circuit brakes.',
  'Рідина контуру': 'Circuit fluid',
  'Кожен контур має свій колір. Що яскравіша рідина, то вищий тиск у ній.': 'Each circuit has its own color. The brighter the fluid, the higher its pressure.',
  'Бачок': 'Reservoir',
  'Запас рідини для обох контурів. Перегородка ділить його навпіл, щоб витік одного контуру не забрав рідину в другого.':
    'A supply of fluid for both circuits. A partition splits it in half, so that a leak in one circuit does not take the fluid of the other.',
  'Рідина в бачку': 'Fluid in the reservoir',
  'Рівень поволі падає, коли стираються колодки, і швидко, коли десь тече. Рідина вбирає вологу з повітря, тож її міняють за часом, а не за пробігом.':
    'The level drops slowly as the pads wear and quickly when there is a leak. The fluid absorbs moisture from the air, so it is changed by time, not by mileage.',
  'Симулятор педалі': 'Pedal simulator',
  'Гальма за проводом: нога стискає тут пружину, щоб педаль відчувалася звично, а колодки тисне насос. Якщо система відмовила, вхід сюди закривається, і рідина від ноги йде до коліс.':
    'Brakes by wire: the foot compresses a spring here so that the pedal feels familiar, while a pump presses the pads. If the system has failed, the way in here closes, and the fluid from the foot goes to the wheels.',
  'Поршень симулятора': 'Simulator piston',
  'Рідина від педалі штовхає його проти пружини. До коліс вона при цьому не доходить.': 'The fluid from the pedal pushes it against the spring and does not reach the wheels.',
  'Поршень гідровакуумного підсилювача': 'Piston of the line-mounted booster',
  'Позаду нього тиск від ноги, попереду — підсилений: різницю додає мембрана.': 'Behind it is the pressure from the foot, ahead of it the boosted one: the diaphragm adds the difference.',
  'Передній контур': 'Front circuit',
  'Трубки й шланги до двох передніх коліс. Що яскравіша й товща лінія, то більший тиск. Передні гальма роблять більшу частину роботи, тож без цього контуру лишається мало. Трубки намальовано товщими, ніж насправді.':
    'Pipes and hoses to the two front wheels. The brighter and thicker the line, the higher the pressure. The front brakes do most of the work, so little is left without this circuit. The pipes are drawn thicker than they are.',
  'Задній контур': 'Rear circuit',
  'Трубки й шланги до двох задніх коліс. Що яскравіша й товща лінія, то більший тиск. Трубки намальовано товщими, ніж насправді.':
    'Pipes and hoses to the two rear wheels. The brighter and thicker the line, the higher the pressure. The pipes are drawn thicker than they are.',
  'Діагональний контур': 'Diagonal circuit',
  'Одне переднє й одне заднє колесо навхрест. Якщо другий контур обірветься, лишиться половина гальм, але авто тягтиме вбік. Трубки намальовано товщими, ніж насправді.':
    'One front and one rear wheel crosswise. If the other circuit breaks, half of the brakes are left, but the car pulls to one side. The pipes are drawn thicker than they are.',
  'Канал до насоса': 'Channel to the pump',
  'Сюди випускний клапан скидає рідину з колеса, що блокується. Звідси насос жене її назад у контур.': 'The outlet valve dumps the fluid of a wheel that is locking up here. From here the pump drives it back into the circuit.',
  'З’єднання трубок': 'Line fittings',
  'Гайки, трійники й скоби, де сталева трубка переходить у гнучкий шланг: колесо рухається, а кузов ні.': 'Nuts, tees and clips where the steel pipe turns into a flexible hose: the wheel moves, the body does not.',
  'Витік': 'Leak',
  'Трубку обірвано: рідина витікає, і тиску в цьому контурі немає. Другий контур має свою камеру й свою половину бачка, тож працює далі.':
    'The pipe is broken: the fluid runs out, and this circuit has no pressure. The other circuit has its own chamber and its own half of the reservoir, so it goes on working.',
  'Модулятор ABS': 'ABS modulator',
  'Блок із каналами між головним циліндром і колесами. На кожне колесо два клапани: впускний пускає тиск, випускний скидає. Коли колесо починає блокуватися, блок перекриває йому тиск, скидає трохи й додає знову, кілька разів на секунду.':
    'A block with channels between the master cylinder and the wheels. There are two valves for each wheel: the inlet lets pressure in, the outlet releases it. When a wheel starts to lock, the block shuts its pressure off, releases some and adds it again, several times a second.',
  'Впускний клапан модулятора': 'Modulator inlet valve',
  'Без струму відкритий, тож зі знеструмленою ABS гальма працюють як звичайні. Засвічена котушка його закрила: тиск до колеса більше не росте. Хід штока збільшено, справжній менший за міліметр.':
    'Open without current, so with a dead ABS the brakes work as plain ones. A lit coil has closed it: the pressure at the wheel no longer rises. The travel of the stem is enlarged; the real one is less than a millimeter.',
  'Випускний клапан модулятора': 'Modulator outlet valve',
  'Без струму закритий. Засвічена котушка його відкрила: рідина виходить із гальма цього колеса, і воно знову крутиться. Хід штока збільшено, справжній менший за міліметр.':
    'Closed without current. A lit coil has opened it: fluid leaves the brake of this wheel, and the wheel turns again. The travel of the stem is enlarged; the real one is less than a millimeter.',
  'Зворотний насос': 'Return pump',
  'Мотор крутить ексцентрик, а той штовхає два плунжери, по одному на контур. Вони повертають скинуту рідину до головного циліндра. Саме тому педаль тремтить, коли працює ABS.':
    'The motor turns an eccentric, which pushes two plungers, one for each circuit. They return the released fluid to the master cylinder. That is why the pedal trembles when the ABS works.',
  'Гідроакумулятор': 'Hydraulic accumulator',
  'Насос наперед накачує сюди рідину проти стиснутого газу, тож тиск для гальм готовий ще до того, як нога торкнулася педалі.':
    'The pump fills it with fluid in advance against compressed gas, so the pressure for the brakes is ready before the foot touches the pedal.',
  'У гальмах за проводом він лише слухає ногу: рідина йде в симулятор, а тиск для коліс робить насос. Коли система відмовляє, клапани відкривають прямий шлях, і тоді це звичайний головний циліндр без підсилювача.':
    'In brakes by wire it only listens to the foot: the fluid goes into the simulator, and a pump makes the pressure for the wheels. When the system fails, valves open the direct way, and then it is an ordinary master cylinder without a booster.',
  'Блок керування тиском': 'Pressure control unit',
  'Бере рідину з гідроакумулятора й сам робить тиск, якого просить педаль, окремо для кожного колеса. Коли частину сповільнення дає мотор, колодкам лишається менше, а нога цього не відчуває.':
    'It takes fluid from the accumulator and makes the pressure the pedal asks for by itself, separately for each wheel. When the motor gives part of the deceleration, less is left for the pads, and the foot does not feel it.',
};
