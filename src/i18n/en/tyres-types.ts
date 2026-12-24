// English of the articles of the types of tyre (src/ui/tyres/type-article.ts, type-facts.ts) and of «What is written on a
// tyre» (marks-article.ts), a chunk of its own that comes after the page.
export const TYRES_TYPES_EN: Record<string, string> = {
  // The parts of an article.
  'Де виграє': 'Where it wins',
  'Де програє': 'Where it loses',
  'Що виміряно': 'What is measured',
  'Наскільки марки розходяться': 'How far the brands stand apart',
  'З чим рахує модель': 'What the model reckons with',
  'Джерело: {link}': 'Source: {link}',
  'Жодного відкритого тесту з цифрами для цього типу ми не знайшли, тож усі його числа тут — оцінка.': 'We found no open test of this type with figures, so every number of it here is an estimate.',
  'Інших тестів цього типу, які ми змогли прочитати, немає.': 'There is no other test of this type that we could read.',
  'виміряно': 'measured',
  'з вторинного джерела': 'from a secondary source',
  'оцінка': 'estimate',
  'Марки': 'Brands',
  '±{n} %': '±{n}%',
  'На мокрій дорозі найкраща марка цього типу тримає на {n} % більше за найгіршу ({status}).':
    'On a wet road the best brand of this type holds {n}% more than the worst ({status}).',
  'У цей розкид вміщається й середнє тертя інших типів: {types}. Тож вибір марки тут важить не менше, ніж вибір між ними.':
    'The mean friction of other types lies within this spread too: {types}. So here the choice of brand matters no less than the choice between them.',
  'протектор {n} °C': 'tread at {n} °C',
  'Протектор працює': 'The tread works at',
  'Новий протектор': 'New tread',
  'Протектор, що відводить воду': 'Tread that drains water',
  'Для кола головне тепло: гума гріється коло за колом, а холодна тримає гірше.': 'On a lap it is the heat that matters: the rubber warms lap after lap, and a cold one holds less.',
  'Подивитися цей тип на час': 'See this type against the clock',

  // The types.
  'Літня шина звичайного авто. Гума в неї тверда, щоб довше служила й легше котилася, посередині суцільні ребра, а між ними чотири канавки для води.':
    'The summer tire of an ordinary car. Its rubber is hard, to last longer and roll more easily, with unbroken ribs in the middle and four grooves for water between them.',
  'Тепла дорога, суха чи мокра: ребра майже не гнуться, і на асфальті працює більше гуми, ніж у зимової.':
    'A warm road, dry or wet: the ribs hardly bend, and more rubber works on the asphalt than a winter tire has.',
  'Холод: гума твердне, і мокру дорогу вона тримає гірше за зимову. На снігу літня майже безпорадна, бо не має ламелей, які чіпляються за сніг.':
    'The cold: the rubber hardens and holds a wet road worse than a winter tire. On snow it is almost helpless, as it has no sipes to catch the snow.',
  'Швидка літня шина: м’якша суміш, ніж у звичайної, широкі суцільні ребра протектора посередині й чотири канавки для води.':
    'A fast summer tire: a softer compound than an ordinary one, wide unbroken ribs in the middle of the tread and four grooves for water.',
  'Тепла дорога, і мокра теж: гума вже тепла без прогріву, тому шина тримає з перших метрів, а канавок у неї досить.':
    'A warm road, and a wet one too: the rubber is warm enough without any warm-up, so the tire grips from the first meters, and it has grooves enough.',
  'Холод і сніг, як у кожної літньої. А на треку вона перегрівається: гума м’якшає, і зчеплення падає.':
    'Cold and snow, like any summer tire. And on a track it overheats: the rubber softens and the grip falls.',
  'Дорожня шина, зроблена для треку: великі блоки й менше канавок. Число 200 — це TREADWEAR з боковини: за американським випробуванням така шина зношується вдвічі повільніше за шину з числом 100. Але число ставить сам виробник, тож це радше назва класу, ніж вимір.':
    'A road tire made for the track: large blocks and fewer grooves. The number 200 is the TREADWEAR on the sidewall: by an American test such a tire wears half as fast as one graded 100. But the maker sets that number itself, so it is the name of a class more than a measurement.',
  'Сухий трек: великі блоки менше гнуться, а гума спокійно працює теплішою за дорожню.': 'A dry track: large blocks bend less, and the rubber is at ease warmer than a street tire’s.',
  'Холод і вода. Поки гума не прогрілась, шина тримає гірше, ніж уміє, а менше канавок означає, що в калюжі вона спливе раніше за дорожню.':
    'Cold and water. Until the rubber is warm the tire holds less than it can, and fewer grooves mean that in a puddle it floats up earlier than a street tire.',
  'Напівслік: шина для треку, на якій можна приїхати туди дорогою. Канавок мало, блоки великі, тож протектор менше гнеться й тримає більше.':
    'A semi-slick: a track tire you may drive to the track on. It has few grooves and large blocks, so the tread bends less and holds more.',
  'Сухий прогрітий трек: тут швидший за неї лише слік.': 'A dry track with warm tires: only a slick is faster here.',
  'Холод і вода. Перші кола гума ще холодна, а на мокрому шина зупиняється далі за добру дорожню.':
    'Cold and water. On the first laps the rubber is still cold, and in the wet the tire stops later than a good street tire.',
  'Слік: протектор без жодної канавки. Уся пляма працює, і блокам нема куди гнутися. Це шина лише для треку.':
    'A slick: a tread without a single groove. The whole patch works, and there are no blocks to bend. It is a tire for the track only.',
  'Суха гаряча траса: найбільше тертя з усіх типів.': 'A dry hot track: the most friction of all the types.',
  'Холодний слік тримає помітно гірше за теплий. А на мокрому воді нема куди дітися, тож він спливає раніше за будь-яку шину з канавками.':
    'A cold slick holds noticeably less than a warm one. And in the wet the water has nowhere to go, so it floats up earlier than any tire with grooves.',
  'А якщо дощ': 'And if it rains',
  'На мокрій трасі сліки міняють на гоночні дощові: м’яка гума, як у сліка, але з глибокими канавками. Сторінки вони тут не мають, бо жодного відкритого тесту з цифрами ми не знайшли. Їхнє тертя на мокрому в моделі, {mu}, — оцінка.':
    'On a wet track slicks are changed for racing wets: soft rubber like a slick’s, but with deep grooves. They have no page here, as we found no open test of them with figures. Their friction in the wet in the model, {mu}, is an estimate.',
  'Одна шина на весь рік: гума м’якша за літню й твердіша за зимову, а на блоках є ламелі. На боковині стоїть сніжинка в горах: шина пройшла випробування на снігу.':
    'One tire for the whole year: rubber softer than a summer tire’s and harder than a winter one’s, with sipes in the blocks. The sidewall carries the snowflake in a mountain: the tire has passed a test on snow.',
  'М’яка зима. На снігу вона поруч із зимовою, а на сухому стоїть між літньою й зимовою.': 'A mild winter. On snow it is close to a winter tire, and in the dry it stands between a summer and a winter one.',
  'Кожен фахівець у своїй погоді кращий за неї: літня на теплому асфальті, зимова на снігу. І марку треба вибирати: на мокрому вони розходяться дуже.':
    'Each specialist beats it in its own weather: the summer tire on warm asphalt, the winter one on snow. And the brand has to be chosen with care: in the wet they stand far apart.',
  'Високий протектор із м’якої гуми, порізаний ламелями: вузькими надрізами, які розкриваються на снігу й чіпляються за нього.':
    'A deep tread of soft rubber cut by sipes: narrow slits that open on snow and catch hold of it.',
  'Сніг і холодна мокра дорога: гума лишається м’якою там, де літня вже твердне.': 'Snow and a cold wet road: the rubber stays soft where a summer tire’s already hardens.',
  'Теплий асфальт, сухий і мокрий: високі м’які блоки гнуться, і гальмівний шлях довший, ніж у літньої.':
    'Warm asphalt, dry and wet: the tall soft blocks bend, and the stopping distance is longer than a summer tire’s.',
  'Зимова шина без шипів для півночі: гума ще м’якша, а ламелей більше, ніж у звичайної зимової. Її називають і «липучкою».':
    'A studless winter tire for the north: softer rubber still, and more sipes than an ordinary winter tire has. It is also called a friction tire.',
  'Лід і накатаний сніг. Що холодніший лід, то краще вона тримає: на ньому менше води.': 'Ice and packed snow. The colder the ice, the better it holds: there is less water on it.',
  'Лід біля нуля: між гумою й льодом стоїть плівка води. А на асфальті такий м’який протектор слабший і за звичайну зимову, на мокрому найбільше.':
    'Ice near its melting point: a film of water stands between the rubber and the ice. And on asphalt so soft a tread is weaker than even an ordinary winter tire, on a wet road the most.',
  'Зимова шина з твердими шипами в блоках. Шип дряпає лід там, де гумі вже нема за що триматися.':
    'A winter tire with hard studs set in its blocks. A stud scratches the ice where the rubber has nothing left to hold.',
  'Мокрий лід біля нуля: тут шипи дають найбільше.': 'Wet ice near its melting point: this is where studs give the most.',
  'На сильному морозі виграш від шипів майже зникає, бо й гума вже тримає. А на сухому асфальті шина з шипами зупиняється далі за фрикційну.':
    'In hard frost the gain from the studs almost disappears, as the rubber holds by then too. And on dry asphalt a studded tire stops farther on than a studless one.',
  'Великі окремі блоки й широкі канавки між ними, щоб чіплятися за ґрунт і викидати його з протектора. Англійською такі шини звуть all-terrain, AT.':
    'Large separate blocks with wide grooves between them, to bite into the ground and throw it out of the tread. Such tires are called all-terrain, or AT.',
  'Каміння: блоки міцніші. У тесті ADAC на гравії легкова всесезонна наприкінці втратила шматки протектора, а позашляхові витримали.':
    'Stones: the blocks are tougher. In the ADAC’s test on gravel the passenger car’s all-season tire had lost pieces of its tread by the end, and the all-terrain ones had held out.',
  'Асфальт, найдужче мокрий. На ґрунті виграш теж малий: на мокрій траві ADAC не помітив кращої тяги, ніж у легкової всесезонної, а на гравії швидше розганялася лише одна з восьми.':
    'Asphalt, most of all when wet. Off the road the gain is small too: on wet grass the ADAC noticed no better traction than from a passenger car’s all-season tire, and on gravel only one of the eight accelerated faster.',
  'Шина старого зразка: вузькі суцільні ребра, висока боковина й гума минулих десятиліть. Каркас у них часто діагональний, його можна поставити внизу «Налаштувати».':
    'A tire of the old kind: narrow unbroken ribs, a tall sidewall and the rubber of decades past. Their carcass is often bias-ply, which you can choose at the bottom of “Setup”.',
  'Старе авто, підвіску й кермо якого робили під таку вузьку шину. За зчепленням вона не виграє ніде.':
    'An old car, whose suspension and steering were made for a tire this narrow. In grip it wins nowhere.',
  'Будь-яка дорога, якщо поруч сучасна шина. Наскільки саме, це наша оцінка.': 'Any road, if there is a modern tire beside it. By how much is our estimate.',

  // What tests measured.
  'На сухому асфальті {road} зупинилась з {v} км/год за {own} м, а зимова за {other} м.': 'On dry asphalt at {road} it stopped from {v} km/h in {own} m, a winter tire in {other} m.',
  'На мокрому з {v} км/год при {cold} їй треба {own} м, зимовій {other} м. При {warm} навпаки: {ownWarm} і {otherWarm} м.':
    'In the wet from {v} km/h at {cold} it needs {own} m, a winter tire {other} m. At {warm} it is the other way round: {ownWarm} and {otherWarm} m.',
  'На мокрому з {v} км/год при {cold} їй треба {own} м, літній {other} м. При {warm} навпаки: {ownWarm} і {otherWarm} м.':
    'In the wet from {v} km/h at {cold} it needs {own} m, a summer tire {other} m. At {warm} it is the other way round: {ownWarm} and {otherWarm} m.',
  'На снігу з {v} км/год: {own} м, а зимова за {other} м.': 'On snow from {v} km/h: {own} m, a winter tire in {other} m.',
  'На мокрому з {v} км/год найкраща дорожня зупинилась за {own} м, напівсліки за {other} м.': 'In the wet from {v} km/h the best street tire stopped in {own} m, semi-slicks in {other} m.',
  'На стенді перегріта шина тримала на {n} % менше, ніж холодна.': 'On a test rig an overheated tire held {n}% less than a cold one.',
  'На мокрому з {v} км/год різні марки одного розміру зупинилися за {n} м.': 'On a wet road from {v} km/h, different brands of one size stopped in {n} m.',
  'На сухому асфальті зупинилася за {own} м, звичайна зимова тієї самої марки за {winter} м, а літня за {summer} м.':
    'On dry asphalt it stopped in {own} m, the same brand’s ordinary winter tire in {winter} m, and its summer tire in {summer} m.',
  'На сухому асфальті зупинилася за {own} м, а шина без шипів тієї самої марки за {other} м.':
    'On dry asphalt it stopped in {own} m, and the same brand’s tire without studs in {other} m.',
  'На сухому вісім позашляхових зупинилися за {own} м, а легкова всесезонна за {other} м.':
    'On a dry road eight off-road tires stopped in {own} m, and a passenger car’s all-season tire in {other} m.',
  'Те саме авто проходить коло на {n} % швидше, ніж на дорожніх.': 'The same car laps {n}% faster than on street tires.',
  'Те саме авто проходить коло на {n} % швидше, ніж на напівсліках.': 'The same car laps {n}% faster than on semi-slicks.',
  'На мокрому з {v} км/год зупиняється за {own} м, а найкраща дорожня за {other} м.': 'In the wet from {v} km/h it stops in {own} m, the best street tire in {other} m.',
  'Гоночний слік із протектором {cold} °C тримає на {n} % менше, ніж на {hot} °C.': 'A racing slick with its tread at {cold} °C holds {n}% less than at {hot} °C.',
  'Тиск {high} бар замість {low} забрав у гоночного сліка {n} % зчеплення.': 'A pressure of {high} bar instead of {low} took {n}% of a racing slick’s grip.',
  'На снігу з {v} км/год: {own} м. Зимовій треба {winter} м, літній {summer} м.': 'On snow from {v} km/h: {own} m. A winter tire needs {winter} m, a summer one {summer} m.',
  'На сухому з {v} км/год: {own} м, між літньою ({summer} м) і зимовою ({winter} м).': 'In the dry from {v} km/h: {own} m, between the summer tire ({summer} m) and the winter one ({winter} m).',
  'На мокрому з {v} км/год найкраща зупинилась за {best} м, найгірша за {worst} м, і при {cold}, і при {warm}.':
    'In the wet from {v} km/h the best one stopped in {best} m and the worst in {worst} m, at {cold} and at {warm} alike.',
  'На снігу з {v} км/год зупинилась за {own} м, а літня за {other} м.': 'On snow from {v} km/h it stopped in {own} m, a summer tire in {other} m.',
  'Літо, гальмування з {v} км/год: де авто на літніх уже стоїть, на зимових воно ще їде {left} км/год.':
    'Summer, a stop from {v} km/h: where a car on summer tires already stands still, on winter ones it is still doing {left} km/h.',
  'На льоду при {road} зимова шина, зроблена під шипи, але без них, мала тертя {mu}.':
    'On ice at {road} a winter tire made for studs, but without them, had a friction of {mu}.',
  'Та сама шина на холоднішому льоду, {road}: {mu}.':
    'The same tire on colder ice, {road}: {mu}.',
  'На льоду при {road} тертя {mu}, а в шини без шипів {other}.': 'On ice at {road} its friction is {mu}, that of the tire without studs {other}.',
  'На холоднішому льоду, {road}, різниця менша: {mu} проти {other}.':
    'On colder ice, {road}, the difference is smaller: {mu} against {other}.',
  'На мокрому з {v} км/год навіть найкраща з восьми зупиняється на {n} м далі, ніж легкова всесезонна.':
    'In the wet from {v} km/h even the best of eight stops {n} m later than a passenger car’s all-season tire.',
  'Найгірша з них із {v} км/год зупинилась аж за {n} м.':
    'The worst of them took as much as {n} m to stop from {v} km/h.',

  // «What is written on a tire».
  'Що написано на шині': 'What is written on a tire',
  'Приклад без марки: всесезонна шина, на якій зібрано всі позначки одразу. Торкнися напису.': 'An example without a brand: an all-season tire that carries every mark at once. Tap one of them.',
  'Боковина шини з написами: {code}': 'The sidewall of a tire and what is written on it: {code}',
  'Напис твоєї шини': 'The code of your tire',
  'Це розмір у дюймах, а тут розбираємо метричний.': 'This is a size in inches; the one read here is metric.',
  'Не схоже на розмір шини. Приклад: {code}': 'This does not look like a tire size. An example: {code}',
  'Решта позначок на малюнку — з прикладу.': 'The other marks on the drawing are the example’s.',
  'Розмір': 'Size',
  'Ширина {width}. Боковина — {aspect} % від неї, тобто {wall} заввишки.': '{width} wide. The sidewall is {aspect}% of that, {wall} high.',
  'Цього відсотка в написі немає: узято звичайний для старих шин.': 'The code does not give that percentage: the usual one of old tires is taken.',
  'Каркас {kind}. Обід {rim}″, тобто {rimMm}, а все колесо {outer} у діаметрі.': 'A {kind} carcass. The rim is {rim}″, that is {rimMm}, and the whole wheel is {outer} across.',
  'радіальний': 'radial',
  'діагональний': 'bias-ply',
  'діагональний із брекером': 'bias-belted',
  'Навантаження і швидкість': 'Load and speed',
  'Таблиці індексів — ETRTO, у переказі Вікіпедії: {link}': 'The tables of the indices are ETRTO’s, as Wikipedia gives them: {link}',
  '{index} — індекс навантаження: {kg} кг на одну шину.': '{index} is the load index: {kg} kg on one tire.',
  'Індексу навантаження {index} немає в нашій таблиці.': 'The load index {index} is not in our table.',
  '{symbol} — індекс швидкості: до {v} км/год.': '{symbol} is the speed rating: up to {v} km/h.',
  '{symbol} — індекс швидкості: понад {v} км/год.': '{symbol} is the speed rating: over {v} km/h.',
  'У цьому написі індексів навантаження й швидкості немає.': 'This code has no load index and no speed rating.',
  'XL означає посилену шину: вона везе більше за звичайну того самого розміру, і це вже враховано в індексі.':
    'XL means a reinforced tire: it carries more than an ordinary one of the same size, and the index already says so.',
  'M+S: болото і сніг': 'M+S: mud and snow',
  'Mud and snow. Каже лише, що протектор крупний. Випробування на снігу за цим знаком немає, тож про зиму він не каже нічого.':
    'It says only that the tread is a coarse one. There is no test on snow behind this mark, so it says nothing about winter.',
  'У Німеччині з 1 жовтня 2024 року самого M+S для снігу й льоду вже не досить: потрібна сніжинка.':
    'In Germany M+S alone has not been enough for snow and ice since October 1, 2024: the snowflake is needed.',
  'Сніжинка в горах (3PMSF)': 'The snowflake in a mountain (3PMSF)',
  'Шина пройшла випробування на снігу проти еталонної. Саме за цим знаком упізнають зимову й справжню всесезонну. Про лід він не каже нічого: для нього в етикетки ЄС є окремий знак.':
    'The tire has passed a test on snow against a reference one. This is the mark that tells a winter tire and a true all-season one. It says nothing about ice: the EU label has a sign of its own for that.',
  'N0, N1…: версія для Porsche': 'N0, N1…: a version for Porsche',
  'Літеру N отримує шина, яку зробили за вимогами Porsche, підігнали під модель авто й перевірили на ній.':
    'The letter N goes to a tire made to Porsche’s requirements, fitted to a model of the car and tested on it.',
  'Цифра, як видно з прикладу, розрізняє версії: 718 Cayman GT4 отримав шини нової специфікації N1, і Porsche писала, що в неї нова суміш протектора, краща на сухому.':
    'The digit, as the example shows, tells versions apart: the 718 Cayman GT4 got tires of the new N1 specification, and Porsche wrote that it has a new tread compound, better in the dry.',
  'DOT: коли зроблено': 'DOT: when it was made',
  'Останні чотири цифри — тиждень і рік. {code}: {week} {year} року. Перед ними стоять код заводу й код, яким виробник позначає шину, а на старіших шинах замість другого код розміру.':
    'The last four digits are the week and the year. {code}: {week} of {year}. Before them stand the code of the plant and the maker’s own code of the tire, or, on older tires, a code of the size instead of the second.',
  '{n}-й тиждень': 'week {n}',
  'TREADWEAR, TRACTION, TEMPERATURE': 'TREADWEAR, TRACTION, TEMPERATURE',
  'Американські оцінки (UTQG). TREADWEAR {n}: на випробувальному маршруті шина зношується в {times} повільніше за шину з числом 100.':
    'The American grades (UTQG). TREADWEAR {n}: on the test course the tire wears {times} more slowly than one graded 100.',
  '{n} раз': '{n} times',
  '{n} рази': '{n} times',
  '{n} разів': '{n} times',
  'TRACTION — тертя заблокованого колеса на мокрому асфальті й мокрому бетоні: AA понад {aa} і {aaConcrete}, A понад {a} і {aConcrete}, B понад {b} і {bConcrete}, інакше C. TEMPERATURE — чи витримує шина нагрів на стенді, від A до C.':
    'TRACTION is the friction of a locked wheel on wet asphalt and on wet concrete: AA over {aa} and {aaConcrete}, A over {a} and {aConcrete}, B over {b} and {bConcrete}, C otherwise. TEMPERATURE is how the tire stands heat on a test wheel, from A to C.',
  'Оцінки ставить сам виробник, а закон вимагає, щоб шина до них дотягувала. Тож число може бути й нижчим за те, на що вона здатна.':
    'The maker grades its own tires, and the law asks that a tire live up to its grades. So a number may also be lower than what the tire can do.',
  'Чого тут немає: поворотів, розгону, спливання на воді й найбільшого зчеплення перед блокуванням. Тож за літерою A не видно, як шина поводиться з ABS. А зимові з глибоким протектором цих оцінок не мають зовсім.':
    'What is left out: cornering, acceleration, aquaplaning and the peak grip before the wheel locks. So the letter A does not show how the tire does with ABS. And deep-tread winter tires have no such grades at all.',
  'Етикетка ЄС': 'The EU label',
  'Це наклейка на новій шині, а не напис на боковині. Обидва головні класи йдуть від A, найкращого, до E.':
    'It is a sticker on a new tire, not something on its sidewall. Both main classes go from A, the best, to E.',
  'Клас': 'Class',
  'Опір кочення, Н на кН ваги': 'Rolling resistance, N per kN of load',
  'Гальмування на мокрому, індекс G': 'Wet braking, index G',
  'до {n}': 'up to {n}',
  'від {n}': 'from {n}',
  'Опір кочення шин цього типу модель бере з класу {id}: це оцінка.': 'For this type the model takes its rolling resistance from class {id}, which is an estimate.',
  'Шум: A, якщо шина принаймні на 3 дБ тихіша за дозволене, B, якщо в межах дозволеного, C, якщо гучніша. Поруч стоять самі децибели.':
    'Noise: A if the tire is at least 3 dB quieter than allowed, B if it is within what is allowed, C if it is louder. The decibels themselves stand beside it.',
  'Сніжинка в горах: шина пройшла випробування на снігу. Окремий знак із льодом: пройшла й на льоду.':
    'The snowflake in a mountain: the tire has passed a test on snow. A separate sign with ice: it has passed one on ice.',
  'Чого на етикетці немає: сухої дороги, поворотів, спливання й того, на скільки кілометрів шини вистачить.':
    'What the label leaves out: a dry road, cornering, aquaplaning and how many kilometers the tire lasts.',

  // «Is there any point to camber and toe».
  'Чи є сенс від розвалу й сходження':
    'Is there any point to camber and toe',
  'Розвал — це нахил колеса до кузова чи від нього. Сходження — це поворот передніх країв коліс одне до одного. Обидва кути малі й міняють лише те, як шина лежить на дорозі. Тому відповідь дає сама шина.':
    'Camber is the lean of a wheel towards the body or away from it. Toe is how far the front edges of the wheels turn towards each other. Both angles are small and change only how the tire lies on the road. So the answer comes from the tire itself.',
  'Що розвал робить із шиною':
    'What camber does to a tire',
  'Нахилене колесо тягне вбік, навіть коли котиться прямо. У моделі цього типу 1° розвалу дає стільки ж сили вбік, скільки {slip}° кута відведення. Підручник для справжніх шин називає від 0,05 до 0,1° ({link}).':
    'A leaning wheel pulls sideways even when it rolls straight. In the model of this type 1° of camber gives as much side force as {slip}° of slip angle. A textbook puts real tires at 0.05 to 0.1° ({link}).',
  'На межі зчеплення розвал міняє найбільшу силу. На 4 кН вона тут {peak} кН, на {angle}° кута відведення. Нахил на 2° у бік сили, як у зовнішнього колеса з негативним розвалом, міняє її на {gain} %, а від сили, як у внутрішнього, на {loss} %. Це наш розрахунок. Знак такий самий, як у вимірах ({link}), а опублікованого числа для дорожньої шини ми не знайшли.':
    'At the limit of grip camber changes the largest force. At 4 kN it is {peak} kN here, at a slip angle of {angle}°. A lean of 2° towards the force, as on an outer wheel with negative camber, changes it by {gain}%, and one away from it, as on the inner wheel, by {loss}%. This is our calculation. The sign is the one measurements show ({link}), but we found no published number for a road tire.',
  'Випробування шести легкових шин показало, що на межі нахил у бік сили міняє її мало ({link}).':
    'A test of six passenger car tires found that at the limit a lean towards the force changes it little ({link}).',
  'Якби колесо було жорстко прикручене до кузова, кожен градус крену забирав би в нього градус розвалу. Стійка Макферсон повертає з цього мало, тож негативний розвал на стоянці найбільше потрібен саме їй. Нерозрізний міст у чистому крені тримає колеса рівно до дороги.':
    'If a wheel were bolted rigidly to the body, every degree of roll would take a degree of camber away. A MacPherson strut wins little of that back, so it needs negative camber at rest the most. A live axle in pure roll keeps its wheels upright to the road.',
  'Платять за розвал гальмами й зносом. Нахилене колесо тисне одним краєм, і той край стирається швидше. Наскільки швидше, виміряних чисел ми не знайшли.':
    'Camber is paid for with braking and wear. A leaning wheel presses on one edge, and that edge wears faster. We found no measured figures for how much faster.',
  'Що робить сходження':
    'What toe does',
  'Колесо зі сходженням весь час котиться трохи боком. 1 мм сумарного сходження на колесах діаметром 653 мм — це {deg}° на кожне. Якби протектор не гнувся, колесо сповзало б убік на {scrub} мм за кілометр. Насправді він гнеться, і гума майже не ковзає. Але шина від сходження таки стирається, і саме тому його виставляють.':
    'A wheel with toe rolls slightly sideways all the time. 1 mm of total toe on wheels 653 mm across is {deg}° on each. If the tread did not bend, the wheel would creep {scrub} mm sideways every kilometer. In truth it bends, and the rubber hardly slides. But toe does wear a tire, and that is the very reason it is set.',
  'Опір від сходження росте з квадратом кута. На 4 кН одне колесо гальмує із силою {d1} Н при 1 мм, {d5} Н при 5 мм і {d10} Н при 10 мм. Котиться воно з опором близько {rolling} Н (оцінка), тож сходження додає до нього {s1}, {s5} і {s10} %. Тому не буває однакової ціни «за кожен міліметр»: десятий коштує набагато дорожче за перший.':
    'The drag of toe grows with the square of the angle. At 4 kN one wheel drags with {d1} N at 1 mm, {d5} N at 5 mm and {d10} N at 10 mm. It rolls with a resistance of about {rolling} N (an estimate), so toe adds {s1}, {s5} and {s10}% to that. So there is no single price “per millimeter”: the tenth one costs far more than the first.',
  'Найкращий справжній вимір зробили на вантажівках: правильні кути зберегли до 2,5 % пального, але наскільки збитими вони були до того, не сказано ({link}).':
    'The best real measurement was made on trucks: the right angles saved up to 2.5% of fuel, but how far out they were before is not said ({link}).',
  'Висновок':
    'Conclusion',
  'Сходження варто виправити, коли воно справді збилося: інакше стирається шина, а пального йде майже стільки ж. Великий негативний розвал має сенс лише на треку, і найбільше зі стійками Макферсон. На дорозі він дає трохи зчеплення на межі й забирає трохи гальм і гуми, тож звичайному авто досить заводських кутів. Це наше судження, а не вимір.':
    'Toe is worth correcting when it has really gone out: otherwise the tire wears away, while the fuel stays nearly the same. A large negative camber makes sense only on a track, and most of all with MacPherson struts. On the road it gives a little grip at the limit and takes a little braking and rubber, so an ordinary car is fine with the factory angles. This is our judgment, not a measurement.',
};
