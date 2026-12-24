// English of the scene «Water» of a type's page: its controls, figures, chart, the car over it and its article
// (src/ui/tyres/water-*.ts), and the parts of its wheel (src/scene/tyres/water-parts.ts).
export const TYRES_WATER_EN: Record<string, string> = {
  // The scene's tab, its controls and its event.
  'Вода': 'Water',
  'Що ще': 'More',
  'Розігнати': 'Speed it up',
  'Знизу': 'Below',
  'Збоку': 'Side',
  'Звідки дивитися': 'Where to look from',
  'Калюж немає, тож спливати ні на чому.': 'There are no puddles, so there is nothing to float on.',
  'У воді {water} із протектором {tread} шина спливає на {v} (оцінка).': 'In {water} of water with {tread} of tread the tire floats at {v} (estimate).',
  'На справжній швидкості блоки протектора зливаються, тож колесо тут котиться у {n} разів повільніше': 'At its true speed the tread blocks are a blur, so the wheel rolls {n} times slower here',
  'Тут немає двигуна: швидкість задає повзунок': 'There is no engine here: the slider sets the speed',

  // The figures.
  'Ця шина на воді': 'This tire on water',
  'Нова': 'New',
  'Стерта': 'Worn',
  'Спливає на, км/год': 'Floats at, km/h',
  'Суха частина плями, %': 'Dry part of the patch, %',
  'Її довжина, мм': 'Its length, mm',
  'Ваги несе вода, %': 'Load carried by water, %',
  'Тертя, що лишилося': 'Friction that is left',
  'Усі числа тут — оцінка моделі. Стерта: протектор 1,6 мм, найменший за законом.': 'Every number here is the model’s estimate. Worn: a tread of 1.6 mm, the least the law allows.',
  'За правилом Horne гладка шина з таким тиском на глибокій воді спливає на {v}. Проте шини в тестах спливали раніше, ніж каже правило, тож модель бере від нього лише нижню межу: {n} цієї швидкості.': 'By Horne’s rule a smooth tire at this pressure floats at {v} on deep water. Tires in the tests floated sooner than the rule says, though, so the model takes only its lower bound from it: {n} of that speed.',
  'Ця шина вже на цій межі: ширина й ще більша вода тут нічого не міняють.': 'This tire is already at that bound: the width and still more water change nothing here.',
  'Задні колеса цього авто ширші: у такій самій воді вони спливли б раніше, на {v}, і справжнє авто могло б занести.': 'The rear wheels of this car are wider: in the same water they would float sooner, at {v}, and a real car might spin.',
  'Задні колеса цього авто вужчі: у такій самій воді вони спливли б пізніше, на {v}.': 'The rear wheels of this car are narrower: in the same water they would float later, at {v}.',

  // The chart and the line of state.
  'Суха частина плями від швидкості: падає дедалі крутіше й зникає на швидкості спливання': 'Dry part of the patch against speed: it falls ever more steeply and is gone at the speed of floating',
  'літні шини, виміряно у воді {mm}': 'summer tires, measured in {mm} of water',
  'спливає на {v}, оцінка': 'floats at {v}, estimate',
  'без калюж не спливає': 'does not float without puddles',
  '{v}: на дорозі {n} % плями': '{v}: {n} % of the patch is on the road',
  '{v}: шина пливе': '{v}: the tire floats',

  // The car from above.
  'Куди їде авто': 'Where the car goes',
  'Авто згори: кермо повернуто в поворот': 'The car from above: its steering is turned into the bend',
  'Авто стоїть.': 'The car stands still.',
  'Кермо слухається: авто входить у поворот.': 'The steering answers: the car takes the bend.',
  'Тертя замало: авто несе повз поворот.': 'Too little friction: the car runs wide of the bend.',
  'Сухої плями немає: кермо повернуто, а авто їде прямо.': 'No dry patch is left: the wheel is turned, and the car goes straight on.',

  // The article.
  'Що видно під склом': 'What you see under the glass',
  'Колесо котиться по мокрому склу. Канавки приймають воду, яку вичавлюють блоки, і женуть її назад. Поки вони встигають, пляма стоїть на дорозі. Що швидше котиться колесо, то менше на це часу: перед плямою росте водяний клин і заходить під неї спереду.': 'The wheel rolls over wet glass. The grooves take the water the blocks press out and send it back. While they keep up, the patch stands on the road. The faster the wheel rolls, the less time there is for that: a wedge of water grows ahead of the patch and gets under its front.',
  'Тиск води росте як квадрат швидкості. Тому суха частина плями спершу меншає повільно, а що ближче до спливання, то швидше. Далі шина їде по воді: кермо крутиться легко, а авто їде прямо.': 'The pressure of the water grows with the square of the speed. So the dry part of the patch shrinks slowly at first, and faster the closer it is to floating. After that the tire rides on the water: the steering turns lightly, and the car goes straight on.',
  'Що вирішує': 'What decides',
  'Протектор. З того, що залежить від водія, глибина канавок важить найбільше: стерта шина пускає під себе стільки води, скільки нова вивела б.': 'The tread. Of what is up to the driver the depth of the grooves matters most: a worn tire lets under itself the water a new one would have taken away.',
  'Ширина. Ширша шина спливає раніше: води перед нею більше, а пляма коротша.': 'The width. A wider tire floats earlier: there is more water ahead of it, and its patch is shorter.',
  'Тиск. За правилом Horne швидкість спливання росте як корінь із тиску: на 20 % нижчий тиск забирає близько 10 % швидкості.': 'The pressure. By Horne’s rule the speed of floating grows as the square root of the pressure: 20 % less pressure takes about 10 % of the speed.',
  'Вода. Доки її не більше, ніж вміщають канавки, шині майже байдуже. Кожен міліметр понад це знижує швидкість спливання.': 'The water. While there is no more of it than the grooves can hold, the tire hardly notices. Every millimeter beyond that lowers the speed of floating.',
  'Звідки числа й чого модель не знає': 'Where the numbers come from and what the model does not know',
  'Правило з коренем із тиску вивів Horne для гладкої шини на глибокій воді. Залежність від ширини й глибини — з формули Gengenbach. Дві сталі ми підібрали самі, тож швидкість спливання тут — оцінка.': 'Horne derived the square root of the pressure for a smooth tire on deep water. How the width and the depth count is from Gengenbach’s formula. Two constants we fitted ourselves, so the speed of floating here is an estimate.',
  'Синій відрізок на графіку виміряли: літні шини {size} у воді {mm} спливали на {from}–{to} км/год.': 'The blue stretch of the chart is measured: summer tires {size} floated at {from} to {to} km/h in {mm} of water.',
  'Один виміряний випадок модель промахує приблизно на {off} км/год: шина {size} спливла на {measured} км/год, а модель дає {model}. Низького профілю закон не враховує. Глибини води той тест не називає, ми рахували для {mm} мм.': 'The model misses one measured case by about {off} km/h: a {size} tire floated at {measured} km/h, and the model says {model}. The law knows nothing of a low profile. That test does not name the depth of the water; we reckoned with {mm} mm.',
  'Інший тест каже навпаки: всесезонні {size} спливали у воді {mm} лише на {from}–{to} км/год, а модель дає {model}. Тести не сходяться й між собою.': 'Another test says the opposite: all-season tires {size} floated only at {from} to {to} km/h in {mm} of water, and the model says {model}. The tests do not agree with each other either.',
  'Клин заходить під пляму рівною лінією, а бризки й висота клина намальовані. Скільки плями сухо, порахувала модель.': 'The wedge gets under the patch along a straight line, and the spray and the height of the wedge are drawn. How much of the patch is dry is the model’s.',
  'Задні колеса котяться слідом, з якого передні вже вигнали частину води. Модель дає їм ту саму воду.': 'The rear wheels roll in a track the front ones have already cleared of some of the water. The model gives them the same water.',
  'Авто згори їде усталеною дугою, яку ще дають передні шини. Заносу й гальмування тут немає.': 'The car from above follows the steady arc its front tires still give it. There is no slide and no braking here.',
  'стоїть на дорозі': 'stands on the road',
  'вода під гумою': 'water under the rubber',

  // The parts.
  'Вода й водяний клин': 'Water and its wedge',
  'Плівка води на дорозі. Перед шиною вона збирається в клин, і що швидше котиться колесо, то далі клин заходить під пляму й підіймає її. Наскільки далеко, рахує модель, а висоту клина й бризки намальовано.': 'The film of water on the road. Ahead of the tire it heaps up into a wedge, and the faster the wheel rolls, the further the wedge gets under the patch and lifts it. How far is the model’s; the height of the wedge and the spray are drawn.',
  'Суха частина плями': 'Dry part of the patch',
  'Тут гума ще стоїть на дорозі, і лише ця частина тримає авто. Біла рамка — уся пляма колеса, яке стоїть. На швидкості спливання зеленого не лишається зовсім.': 'Here the rubber still stands on the road, and only this part holds the car. The white frame is the whole patch of a standing wheel. At the speed of floating no green is left at all.',
  'Шина без блоків протектора. Канавки — це місце, куди вода встигає втекти з-під плями. У зношеної шини вони мілкі, тож вода лишається під гумою.': 'The tire without its tread blocks. The grooves are the room the water escapes to from under the patch. On a worn tire they are shallow, so the water stays under the rubber.',
  'Блоки вичавлюють воду в канавки, а канавки женуть її назад і вбік. Рисунок показує тип шини, а не виріб якоїсь марки, а глибину задає повзунок «Протектор».': 'The blocks press the water into the grooves, and the grooves send it back and aside. The pattern shows a type of tire, not the product of a brand, and the depth is set by the «Tread» slider.',
  // The chart's axis
  'км/год': 'km/h',
};
