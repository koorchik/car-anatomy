// The power-split hybrid's page (stage K15b): its dash, nomogram, demonstration 13, the article's frame and the part
// cards of its model. Words it shares with the manual pages come from gearbox-ui.ts; the record and the article about
// the layout from gearbox-power-split.ts. A few words the automatic's dictionary has too stand here with the same
// English, since this page's chunk does not register that dictionary.

export const GEARBOX_POWER_SPLIT_UI_EN: Record<string, string> = {
  // Shared with the automatic's page, the same English.
  'Номограма': 'Lever diagram',
  'Номограма швидкостей': 'Speed lever diagram',
  'Сонячна шестерня': 'Sun gear',
  'Сателіт': 'Planet gear',
  'Коронна шестерня': 'Ring gear',
  'Вхідний вал': 'Input shaft',
  'Демпфер': 'Damper',

  // The page and its dash.
  'Гібрид із розподілом потужності': 'Power-split hybrid',
  'керування саме вирішує, коли MG1 запустить двигун і на яких обертах його тримати': 'the control itself decides when MG1 starts the engine and what speed to hold it at',
  'швидкість авто задає повзунок, двигун крутить водило, MG1 крутиться так, як велить ряд': 'a slider sets the car\'s speed, the engine turns the carrier, MG1 turns as the gearset dictates',
  'Вимкнути систему': 'Switch system off',
  'Увімкнути систему': 'Switch system on',
  'Двигун, який не залежить від швидкості · {n} з {count}': 'An engine independent of speed · {n} of {count}',
  '{kw} кВт · заряд {soc} %': '{kw} kW · charge {soc} %',
  'Увімкніть систему: двигун не запуститься, доки керування його не попросить. Тисніть газ, B — гальмо.':
    'Switch the system on: the engine will not start until the control asks for it. Press the gas; B is the brake.',
  'MG1 розкручує двигун: стартера немає': 'MG1 is spinning the engine up: there is no starter',
  'Двигун стоїть: тягне лише MG2. Сильніша педаль або понад {kmh} км/год — і MG1 запустить двигун.':
    'The engine stands: only MG2 pulls. A harder pedal or more than {kmh} km/h, and MG1 will start the engine.',
  'MG1 крутиться назад і бере струм: авто їде швидше, ніж дозволяють оберти двигуна':
    'MG1 turns backward and draws current: the car is going faster than the engine speed allows',
  'MG1 тримає реакцію двигуна, і його струм разом зі струмом батареї живить MG2': 'MG1 holds the engine\'s reaction, and its current together with the battery\'s drives MG2',
  'MG1 — {rpm} об/хв, понад його межу {max} об/хв. В авто керування такого не допустить: воно тримає оберти двигуна так, щоб MG1 лишався в межах.':
    'MG1 is at {rpm} rpm, beyond its {max} rpm limit. In the car the control would not allow it: it keeps the engine speed such that MG1 stays within its limit.',
  'Межа MG1: {rpm} об/хв': 'MG1 limit: {rpm} rpm',
  'MG1 тримає реакцію двигуна й дає струм для MG2 і батареї': 'MG1 holds the engine\'s reaction and makes current for MG2 and the battery',
  '{mode}: {kmh} км/год': '{mode}: {kmh} km/h',
  'Система вимкнена': 'System off',
  'Двигун стоїть: MG1 крутиться назад, а коронна — з колесами': 'The engine stands: MG1 turns backward, and the ring turns with the wheels',
  'MG1 крутиться назад: авто швидше за {kmh} км/год, на яких MG1 стоїть при цих обертах':
    'MG1 turns backward: the car is faster than the {kmh} km/h at which MG1 stands at these revs',
  'MG1 крутиться вперед; він стане на {kmh} км/год при цих обертах': 'MG1 turns forward; it will stand at {kmh} km/h at these revs',
  'На столі: двигун {engine}, авто {kmh} км/год': 'On the table: engine {engine}, car {kmh} km/h',
  'З двигуном на {rpm} об/хв MG1 стоїть на {kmh} км/год: коронна тоді крутиться в 108/78 раза швидше за двигун.':
    'With the engine at {rpm} rpm, MG1 stands at {kmh} km/h: the ring then turns 108/78 times faster than the engine.',
  'Двигун стоїть, тож MG1 крутиться назад у 78/30 = 2,6 раза швидше за коронну.': 'The engine stands, so MG1 turns backward 78/30 = 2.6 times faster than the ring.',
  'Електрика': 'Electric',
  'Пуск двигуна': 'Engine starting',
  'Двигун і мотори': 'Engine and motors',
  'Зупинка двигуна': 'Engine stopping',
  'Стоїть': 'Standing',
  'двигун, який не залежить від швидкості': 'an engine independent of speed',
  'Номограма: три осі ряду розподілу (MG1 на сонячній, двигун на водилі, коронна до коліс) на відстанях, пропорційних зубцям 30 і 78, і праворуч редукторний ряд MG2, водило якого стоїть на картері, тож MG2 крутиться в інший бік, ніж коронна. Висота точки — оберти, тож точки кожного ряду завжди на одній прямій. Порожня точка лежить за межами шкали, риски на осі MG1 — межа його обертів. Стрілки — моменти моторів і двигуна: угору — у бік додатних обертів. Стрілка від нуля в бік точки означає, що деталь розганяє інших (мотор), до нуля — що її гальмують (генератор).':
    'Lever diagram: the three axes of the power-split gearset (MG1 on the sun, the engine on the carrier, the ring to the wheels) at distances proportional to the 30 and 78 teeth, and on the right MG2\'s reduction gearset, whose carrier stands on the case, so MG2 turns the other way from the ring. A point\'s height is its speed, so each gearset\'s points always lie on one straight line. A hollow point lies beyond the scale; the dashes on MG1\'s axis are its speed limit. The arrows are the torques of the motors and the engine: up is toward positive speed. An arrow pointing away from zero, the way the point lies, means the part drives the others (a motor); toward zero, that it is being braked (a generator).',
  'Коронна': 'Ring',
  'Батарея': 'Battery',
  'Швидкість авто: {kmh} км/год': 'Car speed: {kmh} km/h',
  'Водило 2': 'Carrier 2',

  // The article's frame.
  'Ряд розподілу: сонячна / сателіт / коронна': 'Power-split gearset: sun / planet / ring',
  '{s} / {p} / {r}, сателітів {n}': '{s} / {p} / {r}, {n} planets',
  'Редукторний ряд MG2': 'MG2 reduction gearset',
  '{s} / {p} / {r}, сателітів {n}, водило на картері': '{s} / {p} / {r}, {n} planets, carrier on the case',
  'Редукція MG2': 'MG2 reduction',
  'Від коронної до диференціала': 'Ring to differential',
  '({b}/{a})·({d}/{c}) = {ratio}': '({b}/{a})·({d}/{c}) = {ratio}',
  'Частка моменту двигуна на коронну': 'Share of engine torque to the ring',
  '{ring}/{sum} = {pct} %': '{ring}/{sum} = {pct} %',
  '{kw} кВт': '{kw} kW',
  '{kw} кВт, {nm} Н·м, до {rpm} об/хв': '{kw} kW, {nm} N·m, up to {rpm} rpm',
  '{v} В, {ah} А·год, {kw} кВт': '{v} V, {ah} A·h, {kw} kW',
  'Потужність системи': 'System power',
  'MG1 стоїть, коли коронна крутиться в ({s} + {r})/{r} = {k} раза швидше за двигун: з двигуном на 1000 об/хв це {a} км/год, на 2000 об/хв — {b} км/год. Швидше авто, повільніший двигун — і MG1 крутиться назад.':
    'MG1 stands when the ring turns ({s} + {r})/{r} = {k} times faster than the engine: with the engine at 1000 rpm that is {a} km/h, at 2000 rpm {b} km/h. A faster car or a slower engine, and MG1 turns backward.',
  'Опублікована головна передача {fd}; зубці дають {ours}.': 'The published final drive is {fd}; the teeth give {ours}.',
  'Показати: двигун, який не залежить від швидкості': 'Show: an engine independent of speed',
  'На столі швидкість авто задає повзунок, а водило крутить двигун, якщо він запущений; MG1 крутиться так, як велить рівність ряду. В авто все робить керування: рушає на MG2, запускає двигун мотором MG1 і тримає його оберти. До {kmh} км/год і на легкій педалі двигун стоїть.':
    'On the table a slider sets the car\'s speed, and the engine turns the carrier if it is running; MG1 turns as the gearset\'s equation dictates. In the car the control does it all: it pulls away on MG2, starts the engine with MG1 and holds its revs. Up to {kmh} km/h and on a light pedal the engine stands.',

  // Demonstration 13.
  'вперед': 'forward',
  'майже стоїть': 'almost standing',
  'Рушання на електриці': 'Pulling away on electricity',
  'Педаль трохи натиснута. Колеса тягне лише MG2, а двигун стоїть. На номограмі точка двигуна лежить на нулі, тож пряма від коронної через неї опускає MG1 нижче нуля: він вільно крутиться назад, без моменту.':
    'The pedal is pressed a little. Only MG2 pulls the wheels, and the engine stands. On the lever diagram the engine\'s point lies at zero, so the line from the ring through it takes MG1 below zero: it spins backward freely, with no torque.',
  '{kmh} км/год за {s} с. Двигун: найбільше {engine} об/хв, тобто стоїть. MG1: {mg1} об/хв, {dir}; MG2: {mg2} об/хв.':
    '{kmh} km/h in {s} s. Engine: at most {engine} rpm, that is, standing. MG1: {mg1} rpm, {dir}; MG2: {mg2} rpm.',
  'Пуск двигуна мотором MG1': 'MG1 starts the engine',
  'Авто котиться на електриці, і педаль натискаємо сильніше: водій просить більше, ніж має давати сам MG2, і керування запускає двигун. Стартера немає. MG1 упирається в коронну, яку тримає авто, крутить водило й розганяє колінвал до холостих обертів, і лише тоді подається паливо.':
    'The car rolls on electricity, and we press the pedal harder: the driver asks for more than MG2 alone should give, and the control starts the engine. There is no starter. MG1 pushes against the ring, which the car holds, turns the carrier and spins the crankshaft up to idle speed, and only then does the fuel go in.',
  'Двигун завівся через {s} с після натискання, без стартера. Тепер він на {engine} об/хв, а MG1 тримає його реакцію й крутиться {dir} на {mg1} об/хв.':
    'The engine started {s} s after the press, with no starter. Now it runs at {engine} rpm, and MG1 holds its reaction, turning {dir} at {mg1} rpm.',
  'MG1 розкручує двигун…': 'MG1 is spinning the engine up…',
  'Круїз': 'Cruising',
  'Вище {kmh} км/год двигун працює завжди. Щоб їхати рівно, треба небагато потужності, тож двигун крутиться повільно, а коронна швидко: пряма номограми лягає майже горизонтально, і MG1 стоїть біля нуля або крутиться назад.':
    'Above {kmh} km/h the engine always runs. Driving steadily takes little power, so the engine turns slowly and the ring fast: the diagram\'s line lies almost flat, and MG1 stands near zero or turns backward.',
  '{kmh} км/год: двигун {engine} об/хв, коронна {ring} об/хв, MG1 {mg1} об/хв, {dir}.': '{kmh} km/h: engine {engine} rpm, ring {ring} rpm, MG1 {mg1} rpm, {dir}.',
  'MG1 змінює напрям': 'MG1 changes direction',
  'Тепер двигун тримаємо на {hold} об/хв і рушаємо з місця. Пряма номограми повертається навколо точки двигуна: що швидше коронна, то нижче MG1. Коли коронна крутиться в (30 + 78)/78 раза швидше за двигун, тобто на {ring} об/хв, MG1 стоїть: це {kmh} км/год. Далі він крутиться назад і вже не дає струм, а бере його.':
    'Now we hold the engine at {hold} rpm and pull away. The diagram\'s line pivots about the engine\'s point: the faster the ring, the lower MG1. When the ring turns (30 + 78)/78 times faster than the engine, that is at {ring} rpm, MG1 stands: that is {kmh} km/h. Past that it turns backward and no longer makes current but draws it.',
  'MG1 зупинився й пішов назад на {kmh} км/год; за зубцями — {calc} км/год. Різниця — ковзання шин, які тягнуть.':
    'MG1 stopped and went backward at {kmh} km/h; the teeth say {calc} km/h. The difference is the slip of the driving tires.',
  'Різкий розгін': 'Hard acceleration',
  'Педаль до підлоги з місця. Двигун одразу виходить на високі оберти й тримає їх, поки авто розганяється, як на варіаторі. Стримує його лише MG1: на малій швидкості двигун не може крутитися швидше, ніж дозволяють оберти MG1.':
    'Pedal to the floor from rest. The engine goes straight to high revs and holds them while the car gathers speed, as with a CVT. Only MG1 holds it back: at low speed the engine cannot turn faster than MG1\'s speed allows.',
  '{kmh} км/год, двигун {engine} об/хв': '{kmh} km/h, engine {engine} rpm',
  'На 40 км/год (за {s} с) двигун уже на {engine40} об/хв; за {t} с — {kmh} км/год, двигун {engine} об/хв.':
    'At 40 km/h (after {s} s) the engine is already at {engine40} rpm; after {t} s, {kmh} km/h, engine {engine} rpm.',

  // Part cards.
  'У ряду розподілу на ній сидить ротор MG1, у редукторному ряду — ротор MG2. Сонячна ряду розподілу має 30 зубців, і їй дістається 28 % моменту двигуна: стільки MG1 мусить тримати.':
    'In the power-split gearset MG1\'s rotor sits on it, in the reduction gearset MG2\'s. The power-split sun has 30 teeth and gets 28 % of the engine\'s torque: that much MG1 has to hold.',
  'Чотири сателіти по 23 зубці в ряду розподілу і п’ять по 18 у редукторному. Крутяться на осях водила, зачеплені із сонячною і з коронною водночас.':
    'Four planets of 23 teeth in the power-split gearset and five of 18 in the reduction gearset. They spin on the carrier\'s pins, in mesh with the sun and the ring at once.',
  'Водило ряду розподілу': 'Power-split planet carrier',
  'Його крутить двигун через демпфер. Водило лежить між сонячною й коронною, тож його швидкість — зважена середня двох: 30·ω_MG1 + 78·ω_корон = 108·ω_дв.':
    'The engine turns it through the damper. The carrier lies between the sun and the ring, so its speed is a weighted mean of the two: 30·ω_MG1 + 78·ω_ring = 108·ω_eng.',
  'Водило редукторного ряду': 'Reduction planet carrier',
  'Прикручене до картера й не крутиться. Тому сонячна з MG2 і коронна крутяться в різні боки, і MG2 обертається в 58/22 = 2,64 раза швидше за коронну: так малий мотор дає великий момент.':
    'Bolted to the case, it does not turn. So the sun with MG2 and the ring turn in opposite directions, and MG2 spins 58/22 = 2.64 times faster than the ring: that is how a small motor gives a large torque.',
  'Обидві коронні (78 і 58 зубців) нарізано всередині однієї деталі, а зовні на ній — ведуча шестерня проміжної пари. Тому коронна завжди крутиться разом з колесами, і на неї сходяться 72 % моменту двигуна і момент MG2.':
    'Both ring gears (78 and 58 teeth) are cut inside one part, and on its outside is the counter drive gear. So the ring always turns with the wheels, and 72 % of the engine\'s torque and MG2\'s torque meet on it.',
  'Ведуча шестерня проміжної пари': 'Counter drive gear',
  '54 зубці на зовнішньому боці коронної. Передає все, що йде до коліс, на проміжний вал.': '54 teeth on the outside of the ring. It passes everything that goes to the wheels on to the countershaft.',
  'Ведена шестерня на 55 зубців і ведуча шестерня головної передачі на 24 на одному валу. Переносить момент від осі моторів до осі коліс.':
    'A 55-tooth driven gear and the 24-tooth final drive pinion on one shaft. It carries the torque from the motors\' axis to the wheels\' axis.',
  '24 зубці на проміжному валу крутять 77 на корпусі диференціала. Разом із проміжною парою від коронної до диференціала виходить (77/24)·(55/54) = 3,27.':
    'The 24 teeth on the countershaft turn the 77 on the differential case. With the counter gears, the ring to the differential comes to (77/24)·(55/54) = 3.27.',
  'Вільний диференціал: ділить момент порівну між передніми колесами й дає їм крутитися з різною швидкістю в повороті.':
    'An open differential: it splits the torque equally between the front wheels and lets them turn at different speeds in a corner.',
  'Веде від диференціала до переднього колеса. Двигун стоїть упоперек, тож піввісі лежать паралельно до осі моторів.':
    'It runs from the differential to a front wheel. The engine sits crosswise, so the halfshafts lie parallel to the motors\' axis.',
  'Ротор MG1': 'MG1 rotor',
  'Генератор на сонячній шестерні ряду розподілу, 42 кВт. Тримає реакцію двигуна й так задає його оберти, а струм віддає MG2 або батареї. Коли авто їде швидше, ніж дозволяють оберти двигуна, MG1 крутиться назад і стає мотором. Він же запускає двигун: стартера немає.':
    'The generator on the power-split sun gear, 42 kW. It holds the engine\'s reaction and so sets its speed, and sends its current to MG2 or the battery. When the car goes faster than the engine speed allows, MG1 turns backward and becomes a motor. It also starts the engine: there is no starter.',
  'Статор MG1': 'MG1 stator',
  'Нерухомий пакет пластин з обмоткою. Інвертор подає на неї трифазний струм або забирає з неї струм, який наводить ротор.':
    'A still stack of laminations with a winding. The inverter feeds it three-phase current or takes the current the rotor induces in it.',
  'Ротор MG2': 'MG2 rotor',
  'Тяговий мотор: 60 кВт, 207 Н·м, до 13 500 об/хв. Через редукторний ряд тягне коронну, а отже колеса. Рушає сам, допомагає двигуну на розгоні й гальмує авто, заряджаючи батарею. Заднього ходу в коробці немає: MG2 просто крутиться в інший бік, ніж під час руху вперед.':
    'The traction motor: 60 kW, 207 N·m, up to 13,500 rpm. Through the reduction gearset it pulls the ring, and so the wheels. It pulls away on its own, helps the engine when accelerating and brakes the car, charging the battery. The transaxle has no reverse gear: MG2 simply turns the other way than when driving forward.',
  'Статор MG2': 'MG2 stator',
  'Нерухомий пакет пластин з обмоткою, з’єднаний з інвертором. Мідні лобові частини обмотки видно на обох торцях.':
    'A still stack of laminations with a winding, wired to the inverter. The copper end turns of the winding show at both ends.',
  'Від демпфера крізь порожнистий ротор MG1 до водила ряду розподілу. Крутиться разом з колінвалом, а коли двигун стоїть, стоїть і він.':
    'From the damper through MG1\'s hollow rotor to the power-split carrier. It turns with the crankshaft, and when the engine stands, so does it.',
  'Пружини між маховиком двигуна й вхідним валом гасять поштовхи спалахів. Зчеплення тут немає: двигун з’єднаний з коробкою завжди.':
    'Springs between the engine\'s flywheel and the input shaft soak up the firing pulses. There is no clutch here: the engine is always joined to the transaxle.',
  'Литий алюмінієвий корпус коробки, моторів і диференціала. У ньому стоять статори, і до нього прикручене водило редукторного ряду.':
    'The cast aluminum housing of the gears, the motors and the differential. The stators sit in it, and the reduction carrier is bolted to it.',
};
