// Page trailing-arm (stage P5): the typical trailing arm at the rear of a front-driven car and one real car, written as
// a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-trailing-arm.ts.
//
// What is sourced (docs/suspension-model.md, the pivot pages' section):
// - Citroën 2CV: leading arms in front and trailing arms at the rear on bearings in cross tubes, the front and rear
//   springs of a side in one horizontal cylinder (Wikipedia, «Citroën 2CV», after Reynolds 2005); production 1948–1990
//   and the 2400 mm wheelbase (Wikipedia; Auto Motor und Sport's data as the research cites it); 600 kg ready to
//   drive from February 1970, 535 before (Citroën's repair manual 854). The tracks, no anti-roll bar on either axle, a
//   rack without assist and the front drums on the gearbox: FIA homologation 5033 (2 CV AZ, 1965), whose stabiliser rows
//   name only the inertia damper at each wheel. The weight
//   split (59.1 % in front, 601 kg with half a tank) and the 125-15 Michelin radials: Autocar's test of a 2CV6 (1975);
//   the 80 % sidewall is our reading of a size that prints none. The centre of mass is not checked. The designer has no
//   leading arm: the design's front axle is the typical strut, and the page shows the rear one.

import { t } from '../../i18n/t.ts';
import { designCorner, figuresDesign, TYPICAL_FWD_TRAILING, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

const CITROEN_2CV = pageCar({
  link: suspensionCarLink('trailing-arm', 'citroen-2cv')!,
  design: () => figuresDesign({
    car: 'citroen-2cv',
    massKg: 600 + DRIVER_KG,
    frontShare: 0.591,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2400,
    trackMm: [1260, 1260],
    drive: 'fwd',
    tyres: ['125/80 R15', '125/80 R15'],
    tyre: 'classic',
    camberDeg: [0, 0],
    layouts: ['macpherson', 'trailing-arm'],
    bars: [false, false],
    axles: [{ assist: 'none', brakeInboard: true }, {}],
  }),
  facts: [
    t('Ззаду поздовжні важелі, спереду важелі, що тягнуться від своєї осі вперед. Усі чотири хитаються на великих підшипниках у трубах поперек рами.'),
    t('Пружини переднього й заднього колеса одного боку сидять в одному горизонтальному циліндрі, і тяги з’єднують їх із важелями. Коли переднє колесо наїжджає на горб, циліндр зсувається вперед і притискає заднє колесо того самого боку донизу, тож кузов менше розгойдується вперед і назад.'),
    t('Стабілізаторів поперечної стійкості немає: в омологаційній формі FIA 1965 року Citroën вписав у ці рядки лише інерційні гасителі коливань біля кожного колеса.'),
    t('Передні гальма стоять не в колесах, а на коробці передач, по обидва боки від диференціала, тож їхня маса підресорена. Кермо рейкове, без підсилювача.'),
    t('За посібником Citroën з ремонту, споряджене авто важить 600 кг з лютого 1970 року, а раніше 535 кг. У моделі взято 600 кг.'),
    t('У конструкторі сайту немає важелів, що тягнуться вперед, тому спереду в цьому дизайні стоїть типова стійка, а сторінка показує задню вісь.'),
  ],
  ...statedOf(STATED, 'trailing-arm/citroen-2cv'),
  frontStandIn: true,
});

export const TRAILING_ARM_PAGE: SuspensionPage = {
  id: 'trailing-arm',
  base: { end: 'R', corner: () => designCorner(TYPICAL_FWD_TRAILING, 'R'), geometry: 'typical', design: () => TYPICAL_FWD_TRAILING },
  cars: [CITROEN_2CV],
};
