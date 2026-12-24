// What the parts of the car answer a tap with on «How a car works»: a short name and one sentence in the words of the
// route's cards. The parts' own cards (parts-info.ts, gearbox/parts.ts and others) are written for those who came to that
// section; a part without words here answers with its own card where it is lit or in focus, and with its system's else.
// The last step puts other cars in the route's place, a flat six among them, so the words hold for every one of them: no
// piston goes «down» here.

import { t } from '../../i18n/t.ts';
import type { PartDictionary, PartInfo } from '../../scene/parts-registry.ts';

const gear: PartInfo = { name: t('Шестерня'), text: t('Колесо із зубцями. Мала шестерня крутить велику повільніше, зате сильніше.') };
const synchro: PartInfo = { name: t('Синхронізатор'), text: t('Вирівнює швидкість шестерні й вала, а тоді зчіплює їх. Так вмикається передача.') };
const inputShaft: PartInfo = { name: t('Первинний вал'), text: t('Вхід коробки: його крутить диск зчеплення.') };
const outputShaft: PartInfo = { name: t('Вторинний вал'), text: t('Вихід коробки: звідси обертання йде далі, до коліс.') };
const propshaft: PartInfo = { name: t('Кардан'), text: t('Довгий вал під підлогою: несе обертання від коробки до задніх коліс.') };
const crownWheel: PartInfo = { name: t('Ведене колесо'), text: t('Велика шестерня наприкінці шляху до коліс: крутиться ще повільніше й ще сильніше і несе на собі диференціал.') };
const halfshaft: PartInfo = { name: t('Піввісь'), text: t('Вал від диференціала до одного колеса.') };
const damper: PartInfo = { name: t('Амортизатор'), text: t('Гасить гойдання, яке лишає після горба пружина.') };

export const HOW_PARTS: PartDictionary = {
  liner: { name: t('Циліндр'), text: t('Металева труба, у якій ходить поршень.') },
  gas: { name: t('Газ у циліндрі'), text: t('Повітря з бензином, а після іскри розжарений газ. Колір показує, що з ним зараз.') },
  piston: { name: t('Поршень'), text: t('Газ штовхає його, а він через шатун крутить колінвал.') },
  rod: { name: t('Шатун'), text: t('Стрижень між поршнем і колінвалом: робить із руху туди й назад обертання.') },
  crank: { name: t('Колінвал'), text: t('Зігнутий вал: поршні штовхають його по черзі, і він крутиться.') },
  flywheel: { name: t('Маховик'), text: t('Важкий диск на кінці колінвала. До нього притискається диск зчеплення.') },
  'car.clutch-disc': { name: t('Диск зчеплення'), text: t('Сидить на валу коробки. Притиснутий до маховика, він передає обертання двигуна далі, а відсунутий не передає.') },
  'car.clutch-plate': { name: t('Натискний диск'), text: t('Сильна пружина притискає ним диск зчеплення до маховика, а педаль відводить його назад.') },
  'gbx-input': inputShaft,
  'gbx-ta-input': inputShaft,
  'gbx-gear-fixed': gear,
  'gbx-gear-loose': gear,
  'gbx-ta-gear-fixed': gear,
  'gbx-ta-gear-loose': gear,
  'gbx-synchro-hub': synchro,
  'gbx-synchro-sleeve': synchro,
  'gbx-synchro-strut': synchro,
  'gbx-blocker-ring': synchro,
  'gbx-dog-ring': synchro,
  'gbx-ta-synchro-hub': synchro,
  'gbx-countershaft': { name: t('Проміжний вал'), text: t('Несе по шестерні для кожної передачі й крутиться разом із первинним валом.') },
  'gbx-mainshaft': outputShaft,
  'gbx-ta-output': outputShaft,
  'gbx-axle-prop-front': propshaft,
  'gbx-axle-prop-rear': propshaft,
  'gbx-axle-pinion': { name: t('Ведуча шестерня'), text: t('Мала шестерня на кінці кардана. Вона крутить велике ведене колесо.') },
  'gbx-axle-crown': crownWheel,
  'gbx-final-drive': crownWheel,
  'gbx-axle-spider': { name: t('Сателіти'), text: t('Маленькі шестерні всередині диференціала. Завдяки їм одне колесо може обганяти друге.') },
  'gbx-axle-plates': { name: t('Диски самоблока'), text: t('Труться між собою і не дають одному колесу надто обігнати друге.') },
  'gbx-axle-side-gear': { name: t('Шестерня піввісі'), text: t('Віддає обертання одному з коліс.') },
  'gbx-halfshaft': halfshaft,
  ...Object.fromEntries(
    ['front', 'rear'].flatMap((axle) => [
      [`susp.${axle}.halfshaft`, halfshaft],
      [`susp.${axle}.wheel`, { name: t('Колесо'), text: t('Металевий диск, на якому сидить шина. Його крутить піввісь або сама дорога.') }],
      [`susp.${axle}.tyre`, { name: t('Шина'), text: t('Єдине, чим авто торкається дороги.') }],
      [`susp.${axle}.spring`, { name: t('Пружина'), text: t('Стискається на горбі, щоб кузов лишався спокійним.') }],
      [`susp.${axle}.strut`, damper],
      [`susp.${axle}.damper`, damper],
      [`susp.${axle}.damper-rod`, damper],
      [`susp.${axle}.caliper`, { name: t('Супорт'), text: t('Стискає колодками диск, коли водій натискає педаль гальма.') }],
      [`susp.${axle}.brake-disc`, { name: t('Гальмівний диск'), text: t('Крутиться разом із колесом. Колодки труться об нього, і рух стає теплом.') }],
    ]),
  ),
};
