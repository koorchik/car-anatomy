// English of the tyres section (src/ui/tyres/): the comparison of five tyres in one bend, its panels, charts and chain of effects, and the
// table of the types. The types' names (src/data/tyre-names.ts) are in driving.ts, the article in tyres-article.ts.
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

  // The demonstrations' names (src/ui/tyres/demo-list.ts).
  'Сім градусів': 'Seven degrees',
  'Літня на снігу': 'A summer tire on snow',
  'Ширше — не більше': 'Wider is not bigger',
  'Спливання': 'Aquaplaning',
  'Холодний слік': 'The cold slick',
  'Перегрів': 'Overheating',

  // The table of the types.
  'Сухо, 20 °C': 'Dry, 20 °C',
  'Мокро, 7 °C': 'Wet, 7 °C',
  'Типи шин за тертям на трьох дорогах: яку частку ваги авто шина може втримати вбік чи гальмуванням. Типи, а не марки: цифри з відкритих тестів, а де їх немає, оцінка.':
    'The types of tires by their friction on three roads: how much of the car’s weight a tire can hold sideways or under braking. Types, not brands: the figures come from published tests, and where there are none they are estimates.',
  'Тертя з моделі сайту. Малюнок протектора показує тип шини, а не чийсь справжній протектор.':
    'Friction from the site’s model. The tread drawn shows the type of tire, not anybody’s real tread.',

  // The panel.
  'Температура дороги': 'Road temperature',
  'Швидкість у повороті': 'Speed in the bend',
  'Яке авто': 'Car',
  'Які шини, від зовнішньої доріжки': 'Which tires, from the outer lane in',
  'Доріжка {n}': 'Lane {n}',
  'На цій швидкості різниця між шинами найпомітніша.': 'At this speed the tires differ the most clearly.',
  'На цій дорозі всі п’ять мають ту саму межу.': 'On this road all five have the same limit.',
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
  'Найшвидші тут {types}: до {v} км/год.': 'Fastest here: {types}, up to {v} km/h.',
  ' (оцінка)': ' (an estimate)',
  'Винесло назовні, але лишилися на дорозі: {types}.': 'Ran wide but stayed on the road: {types}.',
  'Втрималися: {types}.': 'Held: {types}.',
  'Мороз на сухому асфальті зимових не повертає: при {at} їхнє тертя {winter}, а в літніх {summer} (оцінка). Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.':
    'Frost does not bring the winter tires back on dry asphalt: at {at} their friction is {winter} against {summer} for the summer ones (an estimate). They lead only on a wet road colder than {cross}, on snow and on ice.',
  'На сухому зимові програють літнім за будь-якої погоди: зараз у моделі {winter} проти {summer}. Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.':
    'In the dry, winter tires lose to summer ones in any weather: {winter} against {summer} in the model now. They lead only on a wet road colder than {cross}, on snow and on ice.',
  'Мокра дорога при {at} — межа за моделлю: зимові й звичайні літні тримають однаково, по {winter}. Холодніше попереду зимові, тепліше літні, а за тестом міняються вони десь між {low} і {high}.':
    'A wet road at {at} is the turning point of the model: winter and ordinary summer tires hold the same, {winter}. Colder, the winter ones lead, warmer, the summer ones; in the test they change places somewhere between {low} and {high}.',
  'На холодній мокрій дорозі зимові попереду звичайних літніх: {winter} проти {summer}{estimate}. Місцями вони міняються за моделлю біля {cross}, а за тестом десь між {low} і {high}.':
    'On a cold wet road the winter tires lead the ordinary summer ones: {winter} against {summer}{estimate}. They change places near {cross} in the model, and somewhere between {low} and {high} in the test.',
  'На теплій мокрій дорозі звичайні літні попереду зимових: {summer} проти {winter}{estimate}. Місцями вони міняються за моделлю біля {cross}, а за тестом десь між {low} і {high}.':
    'On a warm wet road the ordinary summer tires lead the winter ones: {summer} against {winter}{estimate}. They change places near {cross} in the model, and somewhere between {low} and {high} in the test.',
  'Сніг тримають не так гумою, як малюнком: канавки й ламелі зачіпаються за нього, тому в літніх {summer}, а в зимових {winter}. Від температури тертя на снігу в моделі не залежить: вимірів для цього не знайшлося.':
    'Snow is held by the tread pattern more than by the rubber: grooves and sipes bite into it, so the summer tires have {summer} and the winter ones {winter}. In the model friction on snow does not depend on the temperature: no measurements of that were found.',
  'Лід біля нуля найслизькіший, на ньому тонка вода: у зимових зараз лише {winter} (оцінка). Холодніший лід тримає краще, а шипи найбільше дають саме біля нуля.':
    'Ice is at its slipperiest near zero, under a film of water: the winter tires have only {winter} now (an estimate). Colder ice holds better, and studs give the most right near zero.',

  // The figures.
  'Хто тримає поворот': 'Who holds the bend',
  'Поворот радіусом {r} м на {speed} просить {g} g.': 'A bend of {r} m radius at {speed} asks for {g} g.',
  'Тертя': 'Friction',
  'Межа, км/год': 'Limit, km/h',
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

  // The switch of what differs, the lanes and the water.
  'Різняться': 'They differ by',
  'Типом': 'Type',
  'Шириною': 'Width',
  'Тиском': 'Pressure',
  'Протектором': 'Tread',
  'П’ять ширин, від зовнішньої доріжки': 'Five widths, from the outer lane in',
  'П’ять тисків, від зовнішньої доріжки': 'Five pressures, from the outer lane in',
  'П’ять протекторів, від зовнішньої доріжки': 'Five treads, from the outer lane in',
  '{front} і {rear}': '{front} and {rear}',
  'заводська': 'factory',
  'звичайний': 'usual',
  'нова': 'new',
  'стерта': 'worn',
  'межа за законом': 'the legal limit',
  'Профіль кожної підібрано так, щоб діаметр не відійшов від заводського більше ніж на 3 %.':
    'The profile of each is picked so that the diameter stays within 3% of the factory one.',
  'Вужче не можна. {why}': 'No narrower. {why}',
  'Ширше не можна. {why}': 'No wider. {why}',
  'Звичайний тиск типу — оцінка: у записах авто його немає.': 'The usual pressure of a type is an estimate: the records of the cars do not have it.',
  'Від нової до 1,6 мм, межі за законом.': 'From a new tire down to 1.6 mm, the legal limit.',
  'Торкнися рядка, і ланцюг над поворотом розкаже про нього.': 'Tap a row and the chain over the bend will tell about it.',

  // The setup panel.
  'Вода на дорозі': 'Water on the road',
  'Тип шин': 'Type of tire',
  'Ширина спереду': 'Front width',
  'Ширина ззаду': 'Rear width',
  'Профіль': 'Profile',
  'Тиск': 'Pressure',
  'Протектор': 'Tread',
  '{n} мм': '{n} mm',
  '{n} бар': '{n} bar',
  '{n} км/год': '{n} km/h',
  '{n} %': '{n}%',
  'Далі шина вже не сяде на цей обід (оцінка).': 'Past that a tire no longer fits this rim (an estimate).',
  'Вужчих дорожніх шин майже не роблять (оцінка).': 'Hardly any narrower road tires are made (an estimate).',
  'Ширших дорожніх шин майже не роблять (оцінка).': 'Hardly any wider road tires are made (an estimate).',
  'Далі немає профілю, з яким діаметр лишився б у межах 3 %.': 'Past that no profile keeps the diameter within 3%.',
  'Діаметр заводський': 'Factory diameter',
  'Діаметр {n} %': 'Diameter {n}%',
  'тонка плівка': 'a thin film',
  'немає': 'none',
  'Вода стоїть лише на мокрій дорозі: торкнися повзунка, і дорога стане мокрою.':
    'Water stands on a wet road only: touch the slider and the road gets wet.',
  'Канавки відводять частину води, решта підіймає шину.': 'The grooves take part of the water away, the rest lifts the tire.',
  'Дорога мокра, але калюж немає, як у тестах мокрого тертя.': 'The road is wet but without puddles, as in the tests of wet friction.',
  '{size}, заводська': '{size}, factory',
  'найближчий до заводського діаметра': 'nearest to the factory diameter',
  '{n} до найближчого': '{n} from the nearest',
  'Інший профіль змінив би діаметр більше ніж на 3 %.': 'Another profile would change the diameter by more than 3%.',
  'Діаметр не відходить від заводського більше ніж на 3 %: інакше брехав би спідометр.':
    'The diameter stays within 3% of the factory one, or the speedometer would lie.',
  '{n}, звичайний': '{n}, the usual',
  'Однаково додаємо або випускаємо в усіх п’яти.': 'Let in or out of all five alike.',
  'Холодний тиск. Звичайний для цього типу {n} (оцінка).': 'Cold pressure. The usual for this type is {n} (an estimate).',
  'нові шини': 'new tires',
  'Кожен тип має свою глибину, від {a} до {b} мм.': 'Each type has a depth of its own, from {a} to {b} mm.',
  'У нових цього типу {n}.': 'New ones of this type have {n}.',
  'Закон дозволяє їздити до 1,6 мм.': 'The law lets you drive down to 1.6 mm.',

  // The chain of effects.
  'нічого не змінено': 'nothing changed',
  'були {type}': 'were {type}',
  'був {size}': 'was {size}',
  'було: {road}': 'was: {road}',
  'ширина спереду': 'front width',
  'ширина ззаду': 'rear width',
  'ширина шин': 'width of the tires',
  'тиск': 'pressure',
  'тиск спереду': 'pressure, front',
  'тиск ззаду': 'pressure, rear',
  'протектор': 'tread',
  'вода на дорозі': 'water on the road',
  'дорога, тепер {at}': 'the road, now {at}',
  'швидкість': 'speed',
  'довжина плями': 'length of the patch',
  'суха пляма': 'dry patch',
  'просідання': 'sag',
  'тертя': 'friction',
  'швидкість спливання': 'floating speed',
  'відгук на кермо': 'response to the wheel',
  'пляма та сама': 'the patch is the same',
  'довжина плями спереду': 'length of the front patch',
  'довжина плями ззаду': 'length of the rear patch',
  'суха пляма спереду': 'dry patch, front',
  'суха пляма ззаду': 'dry patch, rear',
  'просідання спереду': 'sag, front',
  'просідання ззаду': 'sag, rear',
  'тертя спереду': 'friction, front',
  'тертя ззаду': 'friction, rear',
  'тертя те саме': 'friction is the same',
  'авто те саме': 'the car is the same',
  'межа в повороті': 'limit in the bend',
  'швидкість спливання спереду': 'floating speed, front',
  'швидкість спливання ззаду': 'floating speed, rear',
  'швидкість на тих самих обертах': 'speed at the same revs',
  'відгук передніх шин': 'response of the front tires',
  'відгук задніх шин': 'response of the rear tires',
  'було 0': 'was 0',
  'На мокрій дорозі без калюж протектор у моделі нічого не міняє.':
    'On a wet road without puddles the tread changes nothing in the model.',
  'Шини вже спливли, тож тримати нічим.': 'The tires are afloat already, so there is nothing to hold with.',
  'Решта тут майже не міняється.': 'The rest hardly changes here.',
  'Тут ця зміна майже нічого не дає.': 'Here this change does next to nothing.',
  'Тут модель такого зв’язку не знає.': 'The model knows no such link here.',
  'А ще {what}: {n}.': 'Also {what}: {n}.',
  'Калюжа {n} мм.': 'A puddle of {n} mm.',
  'пляма {n}': 'patch {n}',
  'суха пляма {n}': 'dry patch {n}',
  'просідання {n}': 'sag {n}',
  'тертя {n}': 'friction {n}',
  'межа {n}': 'limit {n}',
  'спливає на {n} раніше': 'floats {n} sooner',
  'спливає на {n} пізніше': 'floats {n} later',
  'швидкість {n}': 'speed {n}',
  'відгук {n}': 'response {n}',

  // What the page says of the water, the width, the pressure and the tread.
  'вода {n}': 'water {n}',
  'Спливли всі п’ять: на {speed} вода підняла шини, кермо не працює, і авто їдуть прямо.':
    'All five floated: at {speed} the water lifted the tires, the steering does nothing and the cars go straight on.',
  'Спливли й поїхали прямо: {types}.': 'Floated and went straight on: {types}.',
  'У воді {water} ширша програє: вузька шина спливає на {a}, найширша вже на {b}. На сухому вона виграла б, але зовсім трохи.':
    'In {water} of water the wider tire loses: the narrow one floats at {a}, the widest already at {b}. In the dry it would win, but only just.',
  'Воду {water} канавки ще відводять, тож ширша тримає на {gain} км/год більше. Але спливе вона раніше: на {b} проти {a}.':
    'The grooves still take {water} of water away, so the wider tire holds {gain} km/h more. But it will float sooner: at {b} against {a}.',
  'Площа плями в усіх однакова: її задають вага й тиск. Ширша шина робить пляму коротшою й ширшою, тож гума в ній менше ковзає й гріється, і виходить лише на {gain} км/год більше.':
    'The area of the patch is the same for all: the weight and the pressure set it. A wider tire makes the patch shorter and wider, so the rubber in it slides and heats less, and that gives only {gain} km/h more.',
  'Площа плями в усіх однакова, міняється лише форма. Чи допомагає ширина на снігу й льоду, модель не знає: {gain} км/год різниці дає правило сухої дороги (оцінка). У прочитаному тесті зимових шин на снігу найшвидшими були не найширші, а 225 мм.':
    'The area of the patch is the same for all, only its shape changes. Whether width helps on snow and ice the model does not know: the {gain} km/h come from the rule of a dry road (an estimate). In a test of winter tires on snow that we read, the fastest were not the widest but the 225 mm ones.',
  'Вищий тиск сильніше видавлює воду з-під шини: з {first} вона спливає на {a}, а з {last} на {b}.':
    'A higher pressure squeezes the water out from under the tire harder: at {first} it floats at {a}, at {last} at {b}.',
  'Найбільшого тертя тиск тут не міняє: на стенді він на нього теж майже не впливав. Міняються довжина плями, просідання й відгук на кермо. Помітна різниця з’являється в калюжі.':
    'The pressure does not change the peak friction here: on a test rig it hardly did either. The length of the patch, the sag and the response to the wheel do change. The difference shows in a puddle.',
  'Воду {water} відводять канавки: нова шина спливає на {a}, а стерта до {last} вже на {b}. Гума в них та сама.':
    'It is the grooves that take {water} of water away: a new tire floats at {a}, one worn to {last} already at {b}. Their rubber is the same.',
  'У сліка канавок немає, тож глибина його гуми води не відводить: і новий, і стертий спливають на {a}.':
    'A slick has no grooves, so the depth of its rubber takes no water away: new or worn, it floats at {a}.',
  'На сухому стертий слік у моделі тримає трохи більше, на {gain} км/год: тонша гума менше гнеться (оцінка за виміром дорожньої шини).':
    'On a dry road a worn slick holds a little more in the model, by {gain} km/h: thinner rubber bends less (an estimate from a measured road tire).',
  'На сухому стерта шина тримає трохи більше, на {gain} км/год: нижчі блоки протектора менше гнуться. Так виміряли на стенді одну дорожню шину. Але в калюжі ця сама шина спливе на {b}, а нова на {a}.':
    'On a dry road a worn tire holds a little more, by {gain} km/h: lower blocks of the tread bend less. That was measured on a bench on one road tire. But in a puddle this same tire floats at {b}, and the new one at {a}.',
  'У сліка канавок немає, тож на такій дорозі глибина його гуми в моделі нічого не міняє.':
    'A slick has no grooves, so on such a road the depth of its rubber changes nothing in the model.',
  'Те, що в моделі {types} не поступаються тут зимовим, не доведено: їх міряли в іншому тесті й на іншому авто, а порівняння в холоді ми не знайшли.':
    'That {types} tires keep up with the winter ones here in the model is not proven: they were measured in another test on another car, and we found no comparison in the cold.',
  'У воді {water} канавки в усіх п’яти однаково не встигають: усі спливають на {a}.':
    'In {water} of water the grooves of all five fall short alike: they all float at {a}.',
  'Ланцюг про {type}.': 'The chain is about {type}.',
  'Воду {water} відводять навіть стерті канавки. Додай води, і різниця з’явиться.': 'Even worn grooves take {water} of water away. Add water and the difference appears.',
  'Для {water} води замало й нових канавок: нова шина спливає на {a}, а стерта до {last} на {b}.':
    'For {water} of water even new grooves are not enough: a new tire floats at {a}, one worn to {last} at {b}.',
  'Насправді стерта шина на снігу тримає гірше, бо їй нема чим зачепитися. Ні цього, ні зносу на льоду порівняння ще не рахує.':
    'In truth a worn tire holds worse on snow, for it has nothing to bite with. Neither that nor wear on ice is in this comparison yet.',
  'На мокрій дорозі без калюж глибина канавок у моделі нічого не міняє. Додай води, і різниця з’явиться.':
    'On a wet road without puddles the depth of the grooves changes nothing in the model. Add water and the difference will show.',
  'У воді {water} важить не лише гума, а й канавки: першими спливають {first}, на {a}, останніми {last}, на {b}.':
    'In {water} of water the grooves count along with the rubber: {first} float first, at {a}, {last} last, at {b}.',
  'Воду {water} канавки всіх п’яти ще відводять, тож вирішує гума, як і на тонкій плівці.':
    'The grooves of all five still take {water} of water away, so the rubber decides, as on a thin film.',

  // The figures and the chart of the water.
  'Спливає, км/год': 'Floats, km/h',
  'понад 200': 'over 200',
  '«≈» — оцінка. «Межа» — найбільша швидкість усього авто в цьому повороті.':
    '“≈” is an estimate. “Limit” is the highest speed of the whole car in this bend.',
  '«Спливає» — швидкість, на якій вода підіймає першу вісь.': '“Floats” is the speed at which the water lifts the first axle.',
  '«Спливає» — швидкість, на якій калюжа {n} підіймає першу вісь.': '“Floats” is the speed at which a puddle of {n} lifts the first axle.',
  'Пляма переднього колеса': 'Patch of a front wheel',
  'Довжина × ширина, мм': 'Length × width, mm',
  'Суха частка': 'Dry share',
  'Оцінка для авто, що стоїть рівно. Площу задають вага й тиск, а ширина міняє лише форму.':
    'An estimate for the car standing level. The weight and the pressure set the area; the width only changes the shape.',
  'Швидкість від глибини води, км/год': 'Speed against the depth of the water, km/h',
  'суцільна лінія — межа повороту,': 'solid line: the limit in the bend,',
  'пунктир — шина спливає': 'dashed: the tire floats',
  'Найбільша швидкість у повороті й швидкість спливання залежно від глибини води: {list}':
    'The highest speed in the bend and the floating speed against the depth of the water: {list}',
  'спливає і їде прямо': 'floats and goes straight on',
  'тримає поворот': 'holds the bend',
  'тест шини {size}: {a}–{b}': 'test of a {size}: {a}–{b}',
  'зараз без води': 'no water now',
  'зараз без води, а лінії для мокрої дороги': 'no water now; the lines are for a wet road',
  'зараз тонка плівка': 'a thin film now',

  // About the tyres.
  'А як вони гальмують?': 'And how do they brake?',
  'Тести на цій дорозі': 'Tests on this road',
};
