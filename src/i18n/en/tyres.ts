// English of the tyres section (src/ui/tyres/): the comparison of five tyres in one bend, its panels, chart, article and
// the table of the types. The types' names come with the dictionary `lubrication` (src/data/vehicle-names.ts).
export const TYRES_EN: Record<string, string> = {
  'П’ять шин, один поворот': 'Five tires, one bend',
  'Усі шини': 'All tires',
  'Попередні': 'Previous',
  'Наступні': 'Next',
  'Попередні шини': 'Previous tires',
  'Наступні шини': 'Next tires',
  'Попередні або наступні шини': 'Previous or next tires',
  'інші шини': 'other tires',
  'Про шини': 'About the tires',
  'Сухо': 'Dry',
  'Мокро': 'Wet',
  'Сніг': 'Snow',
  'Лід': 'Ice',
  'Дорога': 'Road',
  '{n} °C': '{n} °C',
  '°C': '°C',
  '{v} км/год': '{v} km/h',
  '{n} кН': '{n} kN',

  // The table of the types.
  'Сухо, 20 °C': 'Dry, 20 °C',
  'Мокро, 7 °C': 'Wet, 7 °C',
  'Типи шин за тертям на трьох дорогах: яку частку ваги авто шина може втримати вбік чи гальмуванням. Типи, а не марки: цифри з відкритих тестів, а де їх немає, оцінка.':
    'The types of tires by their friction on three roads: how much of the car’s weight a tire can hold sideways or under braking. Types, not brands: the figures come from published tests, and where there are none they are estimates.',
  'Тертя з моделі сайту. Картка ставить ці шини в першу доріжку порівняння.': 'Friction from the site’s model. A card puts these tires in the first lane of the comparison.',

  // The panel.
  'Температура дороги': 'Road temperature',
  'Швидкість у повороті': 'Speed in the bend',
  'Яке авто': 'Car',
  'Які шини, від зовнішньої доріжки': 'Which tires, from the outer lane in',
  'Доріжка {n}': 'Lane {n}',
  'На цій швидкості різниця між шинами найпомітніша.': 'At this speed the tires differ the most clearly.',
  'Найпомітніша різниця тут на {v} км/год.': 'On this road they differ the most clearly at {v} km/h.',
  '{n} кг із водієм, на кожній доріжці те саме авто.': '{n} kg with the driver, the same car in every lane.',
  'Мокру дорогу рахуємо не холоднішою за {at}: далі це вже лід (оцінка).': 'A wet road is never colder than {at} here: past that it is ice (an estimate).',
  'Сніг не буває тепліший за 0 °C, тож дорога тут {at}.': 'Snow is never warmer than 0 °C, so the road here is at {at}.',
  'Лід не буває тепліший за 0 °C, тож дорога тут {at}.': 'Ice is never warmer than 0 °C, so the road here is at {at}.',

  // The bend.
  'У поворот': 'Into the bend',
  'У поворот ще раз': 'Into the bend again',
  'скільки тримає колесо': 'what the wheel can hold',
  'скільки просить поворот': 'what the bend asks',
  'просить більше, ніж є': 'asks for more than there is',
  'авто намальовано ×{n}': 'cars drawn ×{n}',
  'до {v} км/год': 'up to {v} km/h',
  'П’ять доріжок одного повороту згори: {car}, {road}, {at}, {speed}. {says}': 'Five lanes of one bend from above: {car}, {road}, {at}, {speed}. {says}',
  'Не втримався ніхто: {speed} для такої дороги забагато.': 'Nobody held: {speed} is too fast for this road.',
  'Тримаються всі п’ять. Додай швидкості або зміни дорогу.': 'All five hold. Go faster or change the road.',
  'Винесло з дороги: {types}.': 'Off the road: {types}.',
  'Винесло назовні, але лишилися на дорозі: {types}.': 'Ran wide but stayed on the road: {types}.',
  'Втрималися: {types}.': 'Held: {types}.',
  'Мороз на сухому асфальті зимових не повертає: при {at} їхнє тертя {winter}, а в літніх {summer}. Зимові виходять уперед лише на мокрому, холоднішому за {cross}, і на снігу.':
    'Frost does not bring the winter tires back on dry asphalt: at {at} their friction is {winter} against {summer} for the summer ones. They lead only on a wet road colder than {cross} and on snow.',
  'На сухому зимові програють літнім за будь-якої погоди: зараз {winter} проти {summer}. Уперед вони виходять лише на мокрому, холоднішому за {cross}, і на снігу.':
    'In the dry, winter tires lose to summer ones in any weather: {winter} against {summer} now. They lead only on a wet road colder than {cross} and on snow.',
  'Мокра дорога холодніша за {cross}, тож зимові тут попереду літніх: {winter} проти {summer}. На сухому так не буває навіть у мороз.':
    'The wet road is colder than {cross}, so the winter tires lead the summer ones here: {winter} against {summer}. In the dry that never happens, not even in frost.',
  'Мокра дорога тепліша за {cross}, тож літні тут попереду зимових: {summer} проти {winter}. Зроби її холоднішою, і вони поміняються місцями.':
    'The wet road is warmer than {cross}, so the summer tires lead the winter ones here: {summer} against {winter}. Make it colder and they change places.',
  'Сніг тримають не гумою, а малюнком: канавки й ламелі зачіпаються за нього, тому в літніх {summer}, а в зимових {winter}. Від температури тертя на снігу в моделі не залежить: вимірів для цього не знайшлося.':
    'Snow is held by the tread pattern, not by the rubber: grooves and sipes bite into it, so the summer tires have {summer} and the winter ones {winter}. In the model friction on snow does not depend on the temperature: no measurements of that were found.',
  'Лід біля нуля найслизькіший, на ньому тонка вода: у зимових зараз лише {winter}. Холодніший лід тримає краще, а шипи найбільше дають саме біля нуля.':
    'Ice is at its slipperiest near zero, under a film of water: the winter tires have only {winter} now. Colder ice holds better, and studs give the most right near zero.',

  // The figures.
  'Хто тримає поворот': 'Who holds the bend',
  'Поворот радіусом {r} м на {speed} просить {g} g.': 'A bend of {r} m radius at {speed} asks for {g} g.',
  'Тертя': 'Friction',
  'Межа, км/год': 'Limit, km/h',
  'Тертя з графіка внизу. «Межа» — найбільша швидкість усього авто в цьому повороті.': 'Friction is the chart’s below. “Limit” is the highest speed of the whole car in this bend.',
  'Переднє зовнішнє колесо': 'Front outer wheel',
  'Просить': 'Asked',
  'Може': 'Can hold',
  'Важче авто просить у шин більше, але й притискає їх міцніше, тож межа швидкості в усіх авто майже однакова.':
    'A heavier car asks more of its tires but also presses them down harder, so the limit of speed is almost the same for every car.',

  // The chart and the tests behind it.
  'Тертя від температури дороги: {road}': 'Friction against road temperature: {road}',
  'суцільна лінія — виміряно,': 'solid line: measured,',
  'пунктир — оцінка': 'dashed: an estimate',
  'Тертя п’яти типів шин залежно від температури дороги. Зараз {at}: {list}': 'Friction of the five types of tires against the road temperature. Now {at}: {list}',
  'зараз {at}': 'now {at}',
  'тут уже лід': 'ice from here on',
  'теплішим не буває': 'never any warmer',
  'без t°': 'no t°',
  'тертя {mu}': 'friction {mu}',
  'гальмування з {v} км/год за {m} м': 'braking from {v} km/h in {m} m',
  '{g} g на колі': '{g} g on a skidpad',
  '{from}…{to} °C': '{from}…{to} °C',
  'температури не вказано': 'no temperature given',
  'Тестів із цифрами для цієї дороги не знайшлося: уся крива — оцінка.': 'No tests with figures were found for this road: the whole curve is an estimate.',

  'Тут їдуть п’ять авто, а не один двигун: сповільнює їх «Уповільнення»': 'Five cars drive here, not one engine: “Slow motion” slows them down',
  'Тут немає валів, які треба сповільнювати окремо: для повороту є «Уповільнення»': 'There are no shafts here to slow down on their own: “Slow motion” is there for the bend',

  // About the tyres.
  'Те саме авто на п’яти типах шин заходить у поворот радіусом {r} м з однаковою швидкістю. Кому вистачає зчеплення, той іде своєю доріжкою. Кому не вистачає, того виносить: авто їде найкрутішою дугою, яку дозволяють шини.':
    'The same car on five types of tires enters a bend of {r} m radius at the same speed. Whoever has the grip keeps to its lane. Whoever lacks it runs wide: the car follows the tightest arc its tires allow.',
  'А як вони гальмують?': 'And how do they brake?',
  'Чому холод міняє переможця': 'Why the cold changes the winner',
  'Гума літніх шин на холоді твердне, і мокру дорогу вона тоді тримає гірше. Суміш зимових лишається м’якою, а ламелі зганяють воду, тому на холодному мокрому вони попереду. На теплому мокрому все навпаки.':
    'The rubber of summer tires hardens in the cold and then holds a wet road worse. The compound of winter tires stays soft and their sipes wipe the water away, so on a cold wet road they lead. On a warm wet road it is the other way round.',
  'На сухому зимові не виграють ніколи, навіть у мороз: м’які високі блоки з ламелями гнуться, і на дорозі працює менше гуми. Тож зимові потрібні не через саму температуру, а через холодну воду, сніг і лід.':
    'In the dry winter tires never win, not even in frost: their soft, tall, siped blocks bend, and less rubber works on the road. So winter tires are needed not for the temperature itself but for cold water, snow and ice.',
  'Як це пораховано': 'How it is computed',
  'Межа авто тут та сама, що й на колі сайту: з перенесенням ваги на зовнішні колеса. Тертя кожного типу взято з кривих на графіку: параболи навколо найкращої температури.':
    'The car’s limit here is the same as on the site’s lap, with the weight moving to the outer wheels. The friction of each type comes from the curves on the chart: parabolas about the best temperature.',
  'На сухому гуму рахуємо на 20 °C теплішою за дорогу (оцінка), а на мокрому, снігу й льоду вона має температуру дороги. Далеко від найкращої температури тертя падає не більше ніж на {n} % (теж оцінка).':
    'In the dry the rubber is taken as 20 °C warmer than the road (an estimate); on a wet road, snow and ice it has the road’s temperature. Far from the best temperature friction falls by no more than {n}% (an estimate too).',
  'Чому авто майже не міняє відповіді': 'Why the car hardly changes the answer',
  'Важче авто міцніше притискає шини, але рівно на стільки ж більше просить у них у повороті. Тому гранична швидкість майже однакова в усіх, а міняються сили під колесами: їх видно в лівій панелі.':
    'A heavier car presses its tires down harder but asks exactly as much more of them in the bend. So the limit of speed is almost the same for all, and it is the forces under the wheels that change: the left panel shows them.',
  'Що виміряно': 'What is measured',
  'Суцільна ділянка кривої лежить між температурами справжніх тестів, пунктир — оцінка. Прозора смуга показує, як розходяться шини одного типу різних марок. Кружок або стовпчик — тест: торкнися його, щоб відкрити джерело.':
    'The solid part of a curve lies between the temperatures of real tests, the dashed part is an estimate. The translucent band shows how far tires of one type but different brands lie apart. A circle or a bar is a test: tap it to open the source.',
  'Чого тут немає': 'What is left out',
  'Заносу, рук водія й електроніки: це усталений поворот, а не динаміка. Поза дорогою авто просто зупиняємо, далі модель не рахує.':
    'Skids, the driver’s hands and the electronics: this is a steady turn, not dynamics. Off the road a car is simply stopped; the model goes no further.',
  'Глибини води й аквапланування, зносу й тиску: шини нові, з тиском за нормою.': 'The depth of water and aquaplaning, wear and pressure: the tires are new and at their rated pressure.',
  'Розміру й ширини: на кожному авто всі п’ять типів однакові, підібрані під його вагу.': 'Size and width: on each car all five types are alike, fitted to its weight.',
  'Марок: тут типи шин, а добра шина слабшого типу може обійти погану кращого.': 'Brands: these are types of tires, and a good tire of a weaker type can beat a poor one of a better type.',
};
