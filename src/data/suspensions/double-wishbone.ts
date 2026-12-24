// Page double-wishbone (stage P4): the typical double wishbone in front of a rear-driven car and four real cars, each
// written as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-double-wishbone.ts.
//
// What is sourced, car by car (docs/suspension-model.md, the travel scene's section):
// - Mazda MX-5 ND: double wishbones in front and a multilink at the rear (cars.co.za's pre-launch report, secondary);
//   Mazda Motor Europe's 2024 press kit: wheelbase 2310 mm, the 1.5's least kerb mass 1003 kg without a driver, its
//   tracks and tyres, and electric assist by a second pinion (Wikipedia has 990 kg for the lightest early car); Car and
//   Driver's test of a pre-production 2016 MX-5 Club, in a third-party reprint: 0.90 g on a 300 ft skidpad, 70-0 mph in
//   158 ft. The weight split is not checked (Mazda
//   USA's 52:48 is the 2.0's).
// - Porsche 911 GT3 (992): the double wishbone front axle, the first on a production 911, taken from the 911 RSR
//   (Porsche's 2021 release); tyres 255/35 ZR 20 and 315/30 ZR 21, and the 992.2's shorter bump stops giving 27 mm more
//   travel in front and 24 mm at the rear (Porsche's press kit); wheelbase 2457 mm; 1435 kg from Wikipedia, for no document
//   of the 992.1 kept here prints it, and the 1462 kg of Porsche's sheet is the later 992.2 with the manual; tracks
//   1601 and 1553 mm from auto motor und sport's data sheet of the 992.1, the same as on Porsche's sheet of the 992.2;
//   60.5 % of the weight at the rear on Car and Driver's scales.
// - Chevrolet Corvette Z06 (C8): the shared car record (src/data/cars/chevrolet-corvette-z06-c8.ts); unequal-length
//   forged aluminum wishbones front and rear and coilovers in place of the earlier cars' transverse leaf at the rear
//   (Wikipedia). GM's 2021 release gives the tracks, and calls its 1561 kg a dry weight; the record's 1714 kg is
//   Chevrolet Europe's mass in running order less the driver.
// - Subaru BRZ (ZD8): a strut in front and double wishbones at the rear (Wikipedia, «Toyota 86»); wheelbase 2575 mm,
//   tracks and tyres: Subaru Australia's MY22 sheet; the curb weight of the lightest car, 2820 lb (1279 kg), and the
//   centre of mass, 17.95 in, Subaru of America's 2025 specifications, which do not name the load of the latter. The weight split is not checked.

import { CAR as CORVETTE_Z06 } from '../cars/chevrolet-corvette-z06-c8.ts';
import { t } from '../../i18n/t.ts';
import { figuresDesign, recordFigures, TYPICAL_RWD, designCorner, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

const MX5_ND = pageCar({
  link: suspensionCarLink('double-wishbone', 'mazda-mx5-nd')!,
  design: () => figuresDesign({
    car: 'mazda-mx5-nd',
    massKg: 1003 + DRIVER_KG,
    frontShare: 0.5,
    cgHeightMm: CG_CLASS_M.sports * 1000,
    wheelbaseMm: 2310,
    trackMm: [1495, 1505],
    drive: 'rwd',
    tyres: ['195/50 R16', '195/50 R16'],
    // The road test's 0.90 g and 48 m from 70 mph, 1.04 g on average, are what this type holds, not a sports tyre's 1.14.
    tyre: 'touring',
    layouts: ['double-wishbone', 'multilink'],
    axles: [{ assist: 'electric-pinion' }, {}],
  }),
  engineAt: 'front',
  facts: [
    t('Спереду подвійні поперечні важелі, ззаду багатоважільна підвіска.'),
    t('Тест Car and Driver на передсерійному MX-5 Club 2016 року: 0,90 g на колі діаметром 300 футів (91 м), гальмування з 70 миль/год до зупинки за 158 футів (48 м).'),
  ],
  ...statedOf(STATED, 'double-wishbone/mazda-mx5-nd'),
});

const GT3_992 = pageCar({
  link: suspensionCarLink('double-wishbone', 'porsche-911-gt3-992')!,
  design: () => figuresDesign({
    car: 'porsche-911-gt3-992',
    massKg: 1435 + DRIVER_KG,
    frontShare: 0.395,
    cgHeightMm: CG_CLASS_M.sports * 1000,
    wheelbaseMm: 2457,
    trackMm: [1601, 1553],
    drive: 'rwd',
    tyres: ['255/35 ZR20', '315/30 ZR21'],
    layouts: ['double-wishbone', 'multilink'],
  }),
  engineAt: 'rear',
  facts: [
    t('Перший серійний 911 з подвійними поперечними важелями спереду замість стійок Макферсон. Таку передню підвіску Porsche перенесла з гоночного 911 RSR: кулак тримають два важелі, тож розвал набирається на всьому ході, і амортизатор уже не мусить тримати ще й колесо.'),
    t('На оновленому 992.2 коротші відбійники додали 27 мм ходу спереду й 24 мм ззаду.'),
  ],
  ...statedOf(STATED, 'double-wishbone/porsche-911-gt3-992'),
});

const CORVETTE = pageCar({
  link: suspensionCarLink('double-wishbone', 'chevrolet-corvette-z06-c8')!,
  design: () => figuresDesign(recordFigures(CORVETTE_Z06, ['double-wishbone', 'double-wishbone'])),
  facts: [
    t('Спереду й ззаду подвійні поперечні важелі різної довжини з кованого алюмінію.'),
    t('Ззаду гвинтові пружини на амортизаторах замість поперечної ресори, яку мали попередні Corvette. На Z06 адаптивні магнітні амортизатори стоять серійно.'),
  ],
  ...statedOf(STATED, 'double-wishbone/chevrolet-corvette-z06-c8'),
});

const BRZ_ZD8 = pageCar({
  link: suspensionCarLink('double-wishbone', 'subaru-brz-zd8')!,
  design: () => figuresDesign({
    car: 'subaru-brz-zd8',
    massKg: 1279 + DRIVER_KG,
    frontShare: 0.53,
    cgHeightMm: 456,
    wheelbaseMm: 2575,
    trackMm: [1520, 1550],
    drive: 'rwd',
    tyres: ['215/40 R18', '215/40 R18'],
    layouts: ['macpherson', 'double-wishbone'],
  }),
  engineAt: 'front',
  facts: [
    t('Спереду стійки Макферсон, ззаду подвійні поперечні важелі: сторінка показує задню вісь. Те саме шасі має Toyota GR86.'),
    t('Опозитний двигун лежить низько, тож і центр мас низько: 17,95 дюйма (456 мм) над дорогою, за даними Subaru для американської версії 2025 року.'),
  ],
  ...statedOf(STATED, 'double-wishbone/subaru-brz-zd8'),
});

export const DOUBLE_WISHBONE_PAGE: SuspensionPage = {
  id: 'double-wishbone',
  base: { end: 'F', corner: () => designCorner(TYPICAL_RWD, 'F'), geometry: 'typical' },
  cars: [MX5_ND, GT3_992, CORVETTE, BRZ_ZD8],
};
