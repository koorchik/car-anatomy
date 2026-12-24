// English for the comparison’s chart of the water (src/ui/tyres/water-panel.ts), which comes the first time it is shown.
export const TYRES_WATER_CHART_EN: Record<string, string> = {
  'спливає і їде прямо': 'hydroplanes straight on',
  'тримає поворот': 'holds the bend',
  'тест шини {size}: {a}–{b}': 'test of a {size}: {a}–{b}',
  'зараз без води, а лінії — для мокрої дороги': 'now no water; the lines are for a wet road',
  'зараз без води': 'now no water',
  'зараз {at}': 'now {at}',
  'зараз тонка плівка': 'now a thin film',
  'Найбільша швидкість у повороті й швидкість спливання залежно від глибини води: {list}':
    'Highest speed in the bend and hydroplaning speed against water depth: {list}',
  // Why the lanes came out so (src/ui/tyres/lane-reason.ts)
  'У воді завглибшки {water} ширша програє: вузька шина спливає на {a}, найширша вже на {b}. На сухому вона виграла б, але зовсім трохи.':
    'In water {water} deep the wider tire loses: the narrow one hydroplanes at {a}, the widest already at {b}. On a dry road it would win, but only just.',
  'Площа плями в усіх однакова, міняється лише форма. Чи допомагає ширина на снігу й льоду, модель не знає: різницю в {gain} км/год дає правило для сухої дороги (оцінка). У тесті зимових шин на снігу, який ми читали, найшвидшими були не найширші, а завширшки 225 мм.':
    'The area of the patch is the same for all; only its shape changes. The model does not know whether width helps on snow and ice: the {gain} km/h difference comes from the dry-road rule (an estimate). In a test of winter tires on snow that we read, the fastest were not the widest but the 225 mm ones.',
  '{water} води канавки ще відводять, тож ширша тримає на {gain} км/год більше. Але спливе вона раніше: на {b} проти {a}.':
    'The grooves still carry away {water} of water, so the wider tire holds {gain} km/h more. But it will hydroplane sooner: at {b} against {a}.',
  'Площа плями в усіх однакова: її задають вага й тиск. Ширша шина робить пляму коротшою й ширшою, тож гума в ній менше ковзає й гріється, і виходить лише на {gain} км/год більше.':
    'The area of the patch is the same for all: the weight and the pressure set it. A wider tire makes the patch shorter and wider, so the rubber in it slides less and heats up less, and that gives only {gain} km/h more.',
  'Вищий тиск сильніше видавлює воду з-під шини: з тиском {first} вона спливає на {a}, а з {last} — на {b}.':
    'Higher pressure squeezes the water out from under the tire harder: at {first} it hydroplanes at {a}, and at {last} at {b}.',
  'Найбільшого тертя тиск тут не міняє: на стенді він на нього теж майже не впливав. Міняються довжина плями, просідання й відгук на кермо. Помітна різниця з’являється в калюжі.':
    'Pressure does not change the peak friction here: on a test rig it hardly affected it either. What changes is the length of the patch, the sag and the steering response. The difference becomes noticeable in a puddle.',
  'У сліка канавок немає, тож глибина його гуми води не відводить: і новий, і стертий спливають на {a}.':
    'A slick has no grooves, so the depth of its rubber carries no water away: new or worn, it hydroplanes at {a}.',
  'На сухому стертий слік у моделі тримає трохи більше, на {gain} км/год: тонша гума менше гнеться (оцінка за виміром дорожньої шини).':
    'On a dry road a worn slick holds a little more in the model, by {gain} km/h: thinner rubber bends less (an estimate from a measured road tire).',
  'На сухому стерта шина тримає трохи більше, на {gain} км/год: нижчі блоки протектора менше гнуться. Так виміряли на стенді одну дорожню шину. Але в калюжі ця сама шина спливе на {b}, а нова на {a}.':
    'On a dry road a worn tire holds a little more, by {gain} km/h: lower tread blocks bend less. That was measured on a test rig with one road tire. But in a puddle this same tire hydroplanes at {b}, and a new one at {a}.',
  'У сліка канавок немає, тож на такій дорозі глибина його гуми в моделі нічого не міняє.':
    'A slick has no grooves, so on such a road the depth of its rubber changes nothing in the model.',
  '{water} води відводять навіть стерті канавки. Додай води, і різниця з’явиться.': 'Even worn grooves carry away {water} of water. Add water, and the difference will show.',
  'Для {water} води замало й нових канавок: нова шина спливає на {a}, а стерта до {last} — на {b}.':
    'For {water} of water even new grooves are not enough: a new tire hydroplanes at {a}, one worn to {last} at {b}.',
  '{water} води відводять канавки: нова шина спливає на {a}, а стерта до {last} — вже на {b}. Гума в них та сама.':
    'It is the grooves that carry away {water} of water: a new tire hydroplanes at {a}, one worn to {last} already at {b}. Their rubber is the same.',
  'Насправді стерта шина на снігу тримає гірше, бо їй нема чим зачепитися. Ні цього, ні зносу на льоду порівняння ще не враховує.':
    'In reality a worn tire grips worse on snow, because it has nothing to bite with. This comparison does not yet account for that or for wear on ice.',
  'На мокрій дорозі без калюж глибина канавок у моделі нічого не міняє. Додай води, і різниця з’явиться.':
    'On a wet road without puddles the depth of the grooves changes nothing in the model. Add water, and the difference will show.',
};
