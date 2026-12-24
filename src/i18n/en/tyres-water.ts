// English of the scene «Water» of a type's page: its controls, figures, chart, the car over it and its article
// (src/ui/tyres/water-*.ts), and the parts of its wheel (src/scene/tyres/water-parts.ts).
export const TYRES_WATER_EN: Record<string, string> = {
  // The scene's tab, its controls and its event.
  'Вода': 'Water',
  'Що ще': 'More',
  'Розігнати': 'Speed it up',
  'Знизу': 'From below',
  'Збоку': 'Side',
  'Звідки дивитися': 'View from',
  'Калюж немає, тож спливати ні на чому.': 'There are no puddles, so there is nothing to hydroplane on.',
  'У воді завглибшки {water}, із протектором {tread} шина спливає на {v} (оцінка).': 'In water {water} deep, with {tread} of tread, the tire hydroplanes at {v} (an estimate).',
  'На справжній швидкості блоки протектора зливаються, тож колесо тут котиться у {n} разів повільніше': 'At real speed the tread blocks are a blur, so here the wheel rolls {n} times slower',
  'Тут немає двигуна: швидкість задає повзунок': 'There is no engine here: the slider sets the speed',

  // The figures.
  'Ця шина на воді': 'This tire on water',
  'Нова': 'New',
  'Стерта': 'Worn',
  'Спливає, км/год': 'Hydroplanes, km/h',
  'Суха частина плями, %': 'Dry part of the patch, %',
  'Її довжина, мм': 'Its length, mm',
  'Частка ваги на воді, %': 'Load carried by water, %',
  'Тертя, що лишилося': 'Friction that is left',
  'Усі числа тут — оцінка моделі. Стерта — це протектор 1,6 мм, найменший, який дозволяє закон.': 'Every number here is the model’s estimate. Worn means a tread of 1.6 mm, the least the law allows.',
  'За правилом Horne гладка шина з таким тиском на глибокій воді спливає на {v}. Проте шини в тестах спливали раніше, ніж випливає з правила, тож модель бере від нього лише нижню межу: {n} цієї швидкості.': 'By Horne’s rule a smooth tire at this pressure hydroplanes at {v} in deep water. But the tires in the tests hydroplaned sooner than the rule says, so the model takes only a lower bound from it: {n} of that speed.',
  'Ця шина вже на цій межі: ні ширина, ні глибша вода тут нічого не міняють.': 'This tire is already at that bound: neither the width nor deeper water changes anything here.',
  'Задні колеса цього авто ширші: у такій самій воді вони спливли б раніше, на {v}, і справжнє авто могло б занести.': 'The rear wheels of this car are wider: in the same water they would hydroplane sooner, at {v}, and a real car might spin.',
  'Задні колеса цього авто вужчі: у такій самій воді вони спливли б пізніше, на {v}.': 'The rear wheels of this car are narrower: in the same water they would hydroplane later, at {v}.',

  // The chart and the line of state.
  'Суха частина плями залежно від швидкості: падає дедалі крутіше й зникає на швидкості спливання': 'Dry part of the patch against speed: it falls more and more steeply and vanishes at the hydroplaning speed',
  'літні шини, виміряно у воді {mm}': 'summer tires, measured in {mm} of water',
  'спливає на {v}, оцінка': 'hydroplanes at {v}, estimate',
  'без калюж не спливає': 'no hydroplaning without puddles',
  '{v}: на дорозі {n} % плями': '{v}: {n}% of the patch is on the road',
  '{v}: шина пливе': '{v}: the tire hydroplanes',

  // The car from above.
  'Куди їде авто': 'Where the car goes',
  'Авто згори: кермо повернуто в поворот': 'The car from above: the steering is turned into the bend',
  'Авто стоїть.': 'The car stands still.',
  'Авто слухається керма: воно входить у поворот.': 'The car answers the steering: it takes the bend.',
  'Тертя замало: авто виносить із повороту.': 'Too little friction: the car runs wide in the bend.',
  'Сухої плями немає: кермо повернуто, а авто їде прямо.': 'No dry patch is left: the wheel is turned, but the car goes straight on.',

  // The article.
  'Що видно під склом': 'What you see under the glass',
  'Колесо котиться по мокрому склу. Канавки приймають воду, яку вичавлюють блоки, і женуть її назад. Поки вони встигають, пляма стоїть на дорозі. Що швидше котиться колесо, то менше на це часу: перед плямою росте водяний клин і заходить під неї спереду.': 'The wheel rolls over wet glass. The grooves take in the water that the blocks press out and send it back. As long as they keep up, the patch stands on the road. The faster the wheel rolls, the less time there is for that: a wedge of water grows ahead of the patch and gets under its front.',
  'Тиск води росте як квадрат швидкості. Тому суха частина плями спершу меншає повільно, а що ближче до спливання, то швидше. Далі шина їде по воді: це аквапланування. Кермо крутиться легко, а авто їде прямо.': 'Water pressure grows with the square of the speed. So the dry part of the patch shrinks slowly at first, and faster the closer the tire gets to hydroplaning. After that the tire rides on the water: the steering turns lightly, but the car goes straight on.',
  'Що вирішує': 'What matters',
  'Протектор. З того, що залежить від водія, глибина канавок важить найбільше: стерта шина пускає під себе воду, яку нова відвела б.': 'The tread. Of everything that is up to the driver, groove depth matters most: a worn tire lets the water under itself that a new one would carry away.',
  'Ширина. Ширша шина спливає раніше: води перед нею більше, а пляма коротша.': 'Width. A wider tire hydroplanes sooner: there is more water ahead of it, and its patch is shorter.',
  'Тиск. За правилом Horne швидкість спливання росте як корінь із тиску: на 20 % нижчий тиск забирає близько 10 % швидкості.': 'Pressure. By Horne’s rule the hydroplaning speed grows as the square root of the pressure: 20% less pressure takes away about 10% of the speed.',
  'Вода. Доки її не більше, ніж вміщають канавки, шині вона майже не заважає. Кожен міліметр понад це знижує швидкість спливання.': 'Water. As long as there is no more of it than the grooves can hold, it hardly bothers the tire. Every millimeter beyond that lowers the hydroplaning speed.',
  'Звідки числа й чого модель не враховує': 'Where the numbers come from and what the model leaves out',
  'Правило з коренем із тиску вивів Horne для гладкої шини на глибокій воді. Залежність від ширини й глибини — з формули Gengenbach. Дві сталі ми підібрали самі, тож швидкість спливання тут — оцінка.': 'Horne derived the square-root rule for a smooth tire in deep water. The effect of width and depth comes from Gengenbach’s formula. We fitted two constants ourselves, so the hydroplaning speed here is an estimate.',
  'Синій відрізок на графіку виміряли: літні шини {size} у воді {mm} спливали на {from}–{to} км/год.': 'The blue stretch of the chart was measured: summer tires {size} hydroplaned at {from} to {to} km/h in {mm} of water.',
  'В одному виміряному випадку модель помиляється приблизно на {off} км/год: шина {size} спливла на {measured} км/год, а модель дає {model}. Низького профілю формула не враховує. Глибини води в тому тесті не названо, ми рахували для {mm} мм.': 'In one measured case the model is off by about {off} km/h: a {size} tire hydroplaned at {measured} km/h, and the model gives {model}. The formula does not account for a low profile. That test does not give the water depth; we calculated for {mm} mm.',
  'Інший тест каже навпаки: всесезонні {size} спливали у воді {mm} лише на {from}–{to} км/год, а модель дає {model}. Тести й між собою не сходяться.': 'Another test says the opposite: all-season tires {size} hydroplaned only at {from} to {to} km/h in {mm} of water, and the model gives {model}. The tests do not agree with each other either.',
  'Клин заходить під пляму рівною лінією, а бризки й висота клина намальовані. Яка частина плями суха, порахувала модель.': 'The wedge gets under the patch along a straight line, and the spray and the height of the wedge are drawn. How much of the patch is dry is calculated by the model.',
  'Задні колеса котяться слідом, з якого передні вже вигнали частину води. У моделі вони котяться по такій самій воді, як і передні.': 'The rear wheels roll in a track that the front ones have already cleared of some of the water. In the model they meet the same water as the front ones.',
  'Авто згори їде усталеною дугою, яку ще дають передні шини. Заносу й гальмування тут немає.': 'The car from above follows the steady arc its front tires still allow. There is no skid and no braking here.',
  'стоїть на дорозі': 'stands on the road',
  'вода під гумою': 'water under the rubber',

  // The parts.
  'Вода й водяний клин': 'Water and the water wedge',
  'Плівка води на дорозі. Перед шиною вона збирається в клин, і що швидше котиться колесо, то далі клин заходить під пляму й підіймає її. Наскільки далеко, рахує модель, а висоту клина й бризки намальовано.': 'The film of water on the road. Ahead of the tire it piles up into a wedge, and the faster the wheel rolls, the farther the wedge gets under the patch and lifts it. The model calculates how far; the height of the wedge and the spray are drawn.',
  'Суха частина плями': 'Dry part of the patch',
  'Тут гума ще стоїть на дорозі, і лише ця частина тримає авто. Біла рамка — уся пляма колеса, яке стоїть. На швидкості спливання зеленого не лишається зовсім.': 'Here the rubber still stands on the road, and only this part holds the car. The white frame is the whole patch of a wheel at rest. At the hydroplaning speed no green is left at all.',
  'Шина без блоків протектора. Канавки — це місце, куди вода встигає втекти з-під плями. У зношеної шини вони мілкі, тож вода лишається під гумою.': 'The tire without its tread blocks. The grooves are where the water escapes to from under the patch. On a worn tire they are shallow, so the water stays under the rubber.',
  'Блоки вичавлюють воду в канавки, а канавки женуть її назад і вбік. Рисунок показує тип шини, а не виріб якоїсь марки, а глибину задає повзунок «Протектор».': 'The blocks press the water into the grooves, and the grooves send it back and to the sides. The pattern shows a type of tire, not a particular brand’s product, and the “Tread” slider sets the depth.',
  // The chart's axis
  'км/год': 'km/h',
};
