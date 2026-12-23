// English of the tyres section (src/ui/tyres/): the comparison of five tyres in one bend, its panels and chart, and the
// table of the types. The types' names (src/data/tyre-names.ts) are in UI_EN, the article in tyres-article.ts.
export const TYRES_EN: Record<string, string> = {
  'Тип {n} з {of}': 'Type {n} of {of}',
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
  'Мороз на сухому асфальті зимових не повертає: при {at} їхнє тертя {winter}, а в літніх {summer} (оцінка). Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.':
    'Frost does not bring the winter tires back on dry asphalt: at {at} their friction is {winter} against {summer} for the summer ones (an estimate). They lead only on a wet road colder than {cross}, on snow and on ice.',
  'На сухому зимові програють літнім за будь-якої погоди: зараз у моделі {winter} проти {summer}. Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.':
    'In the dry, winter tires lose to summer ones in any weather: {winter} against {summer} in the model now. They lead only on a wet road colder than {cross}, on snow and on ice.',
  'Мокра дорога при {at} — межа: зимові й літні тримають однаково, по {winter}. Холодніше попереду зимові, тепліше літні.':
    'A wet road at {at} is the turning point: winter and summer tires hold the same, {winter}. Colder, the winter ones lead; warmer, the summer ones.',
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
  'Тертя з графіка внизу, «≈» — оцінка. «Межа» — найбільша швидкість усього авто в цьому повороті.': 'Friction is the chart’s below, “≈” is an estimate. “Limit” is the highest speed of the whole car in this bend.',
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
  'А як вони гальмують?': 'And how do they brake?',
  'Тести на цій дорозі': 'Tests on this road',
};
