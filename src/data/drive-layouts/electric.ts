// The article of the page «Electric four-wheel drive» (#/drivetrains/electric), on the Tesla Model 3 Long Range AWD. Its
// sources, read for docs/research/drivetrains.md §6.8 and §7.11, for the car's records and again for this page: Tesla's
// owner's manual of the 2017-2023 Model 3 (the motors' kinds, torques and powers, the 9:1 reductions, the curb mass and
// its split); Porsche's newsroom for the ePTM ("can respond to slip within 10 milliseconds", "around five times faster
// than a conventional hang-on part-time all-wheel-drive system") and the Taycan ("In extreme cases, the Taycan will even
// drive exclusively on the front axle"); Audi's release of February 2020 for the e-tron S, as Automotive World prints it.
// Secondary: the Rivian's motor a wheel and Peugeot's HYbrid4 (Wikipedia and what it cites). Why the front motor has no
// magnets is the usual engineers' account; Tesla's manual does not say it. English: src/i18n/en/drivetrains-electric.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const ELECTRIC_ARTICLE: LayoutArticle = {
  lead: () => t('На кожній осі свій електромотор, а між осями немає жодного вала. Хто скільки тягне, вирішує програма.'),
  how: () =>
    t('Мотор стоїть біля своєї осі й крутить її диференціал через одну понижувальну передачу. Коробки, зчеплення, роздавальної коробки й кардана немає. Момент кожного мотора задає його інвертор, тож частка осі — це число в програмі, а не зубці шестерень. Програма дивиться на прискорення й ковзання коліс і щомиті перераховує поділ. Коли педаль відпущено, обидва мотори гальмують авто й повертають енергію в батарею.'),
  why: () =>
    t('Батарея лежить під підлогою, і до кожної осі від неї йде лише кабель: другий мотор додати простіше, ніж кардан. Мотор відповідає швидше за муфту, бо в нього немає дисків, які треба стиснути. Porsche пише, що її ePTM в електричному Macan відповідає на ковзання за 10 мілісекунд, приблизно вп’ятеро швидше за звичайну муфту.'),
  car: () =>
    t('Посібник Tesla дає передній мотор без магнітів, асинхронний, а задній — синхронний на постійних магнітах, і в обох редуктор 9:1. Вага ділиться майже порівну: 948 кг спереду й 952 кг ззаду. Чому спереду саме асинхронний, посібник не пояснює. Інженери зазвичай кажуть, що без струму такий мотор майже не гальмує, тож на рівній їзді його можна просто вимкнути. Це загальне пояснення, а не слова Tesla.'),
  verify: () =>
    t('Посібник перелічує мотори, але не каже, які саме стоять у Long Range AWD: пару вибрано за потужністю. Диференціали в мостах вважаємо вільними. Справжнє авто ще й підгальмовує колесо, що буксує, а тут цього немає. Програма, що ділить силу за навантаженням, наша, законів Tesla ми не знаємо. Оцінено також запізнення моменту 10 мс, рекуперацію 0,2 g без педалі, найбільшу потужність, яку приймає батарея, ККД мотора з інвертором 90 %, найбільші оберти моторів, піввісі. Скільки батарея віддає, модель не обмежує. Висоту центра мас 0,46 м виведено з коефіцієнта стійкості NHTSA. Мотори Rivian, Audi й Peugeot описано за вторинними джерелами.'),
  pros: [
    () => t('Між осями нічого не крутиться: ні кардана, ні роздавальної коробки, ні міжосьового диференціала'),
    () => t('Поділ може бути будь-яким і змінюється за мілісекунди'),
    () => t('Гальмують теж обидва мотори, тож енергію повертають обидві осі'),
  ],
  cons: [
    () => t('Вісь не отримає більше, ніж дає її власний мотор: потужність другого до неї не дійде'),
    () => t('Поділ не кращий за те, як програма оцінює навантаження й зчеплення'),
    () => t('Два мотори з інверторами й важка батарея'),
  ],
  others: [
    () => t('Porsche Taycan: мотор на кожній осі. У найощаднішому режимі Range авто може їхати лише на передньому'),
    () => t('Porsche Macan Electric: керування ePTM, яке відповідає на ковзання за 10 мілісекунд'),
    () => t('Audi e-tron S 2020 року: три мотори, два з них ззаду, по одному на колесо, тож механічного диференціала там немає'),
    () => t('Rivian R1T Quad: чотири мотори, по одному на кожне колесо'),
    () => t('Peugeot 3008 HYbrid4 2011 року: дизель крутить передні колеса, електромотор задні, а зв’язує їх лише дорога'),
  ],
  seeAlso: ['hang-on', 'hang-on-rear', 'vectoring', 'centre-lsd'],
  sources: [
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-56562137-FC31-4110-A13C-9A9FC6657BF0.html',
    'https://newsroom.porsche.com/en/2025/innovation/porsche-eptm-load-distribution-e-performance-41266.html',
    'https://newsroom.porsche.com/en/products/taycan/powertrain-18555.html',
    'https://www.automotiveworld.com/news/dynamic-agile-and-electric-audi-presents-drive-concept-for-e-tron-s-models/',
    'https://en.wikipedia.org/wiki/Rivian_R1T',
    'https://en.wikipedia.org/wiki/PSA_Hybrid4',
  ],
};
