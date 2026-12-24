// Page multilink (stage P4): the typical five-link at the rear of a rear-driven car and three real cars, each written
// as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-multilink.ts.
//
// What is sourced, car by car (docs/suspension-model.md, the travel scene's section):
// - Mercedes-Benz 190 (W201): the five-link rear it introduced (Wikipedia, after von der Ohe, SAE 831045, 1983); NHTSA's
//   measurement of a 1987 190 (Heydinger et al. 1999, through a copy, docs/suspension-research/real_car_data.md): 1302
//   kg on the test, 54.4 % in front, centre of mass 0.559 m up, wheelbase 2664 mm, tracks 1438 and 1417 mm. The
//   tyre size: the placard of the 1990 190E 2.6 NHTSA tested.
// - Toyota GR Supra (A90): wheelbase 2470 mm and 1410–1520 kg (Wikipedia). The strut in front and the five links at the
//   rear, the tracks and the tyres are Toyota GB's technical specifications, which also give the 3.0 automatic's 1495
//   kg without a driver, as the shared record has it; 50:50 is Toyota's own rounded claim (press pack), the centre of
//   mass Car and Driver's measurement (19.5 in): all of it is in the shared record.
// - Volkswagen Golf 7: the «modular performance suspension» at the rear, 49 kg, on the stronger versions (a trailing
//   link, the spring link, the upper transverse link and the tie rod: four links, as the launch text names them), and
//   the 38 kg «modular lightweight» axle, a transverse profile with torsion inserts (a twist beam), on those under 90
//   kW (Volkswagen's 2012 launch text; another page of it puts the line at 110 kW, which the 2.0 TDI's 110 kW meets
//   either way); wheelbase 2637 mm (Wikipedia). The mass is the five-door 2.0 TDI Highline's as ADAC weighed it with
//   its options: 1385 kg, which with the 475 kg of payload makes the 1860 kg gross mass, so no driver is in it; the
//   standard tyres are the same sheet's, the tracks Volkswagen's press kit of 2012. The weight split is the Mk6 GTI's
//   from Car and Driver. The centre of mass follows from NHTSA's rollover risk of the three-door Golf of 2015 and 2016,
//   11.1 %, a static stability factor of 1.40 (cg-height.ts). Its 13.4 % of the five-door would make 0.58 m, but one
//   figure stands there for the five-door, the R and the SportWagen estate alike, so it is not the hatchback's own.
// - Honda Civic Type R (FK8): the car of the overview, so that its rear suspension leads here. Its design is the
//   catalogue's own, as on the macpherson page. The rear multi-link with upper, lower and trailing arms unique to the
//   Type R, and the stability under braking with less roll, are Honda Europe's 2017 press text; the hardpoints are the
//   template's, as for every car of this page.

import { CAR as SUPRA } from '../cars/toyota-gr-supra-a90.ts';
import { t } from '../../i18n/t.ts';
import { catalogueEntry } from '../../suspension-designer/catalogue.ts';
import { figuresDesign, recordFigures, TYPICAL_RWD, designCorner, type PageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { ssfHeightM } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';

const W201: PageCar = {
  link: suspensionCarLink('multilink', 'mercedes-190-w201')!,
  design: figuresDesign({
    car: 'mercedes-190-w201',
    massKg: 1302,
    frontShare: 0.544,
    cgHeightMm: 559,
    wheelbaseMm: 2664,
    trackMm: [1438, 1417],
    drive: 'rwd',
    tyres: ['185/65 R15', '185/65 R15'],
    tyre: 'classic',
    layouts: ['macpherson', 'multilink'],
  }),
  engineAt: 'front',
  facts: [
    t('Перша серійна п’ятиважільна задня підвіска (1982). Кожна з п’яти тяг має кульові шарніри або сайлентблоки на обох кінцях і працює лише на розтяг і стиск, а разом вони лишають колесу один рух — хід угору-вниз.'),
    t('NHTSA зважила й виміряла 190 1987 року: 1302 кг, 54,4 % ваги спереду, центр мас на висоті 0,559 м.'),
  ],
  sources: ['https://en.wikipedia.org/wiki/Mercedes-Benz_W201', 'https://www.lfs.net/attachment/44487', 'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v01400/v01459R001.pdf'],
  unverified: [],
};

const SUPRA_A90: PageCar = {
  link: suspensionCarLink('multilink', 'toyota-gr-supra-a90')!,
  design: figuresDesign(recordFigures(SUPRA, ['macpherson', 'multilink'])),
  facts: [
    t('Спереду стійка Макферсон із подвійним шарніром унизу, ззаду п’ять тяг, важелі алюмінієві.'),
    t('Car and Driver виміряв висоту центра мас: 19,5 дюйма (495 мм). Розподіл ваги 50:50 заявляє сама Toyota, і це округлена цифра.'),
  ],
  sources: [
    'https://en.wikipedia.org/wiki/Toyota_GR_Supra',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Tech-Specs.pdf',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Press-Pack.pdf',
    'https://news.yahoo.com/no-toyota-supras-center-gravity-154000724.html',
  ],
  unverified: [],
};

const GOLF_7: PageCar = {
  link: suspensionCarLink('multilink', 'vw-golf-7')!,
  design: figuresDesign({
    car: 'vw-golf-7',
    massKg: 1385 + DRIVER_KG,
    frontShare: 0.615,
    cgHeightMm: ssfHeightM(1.549, 1.52, 1.4) * 1000,
    wheelbaseMm: 2637,
    trackMm: [1549, 1520],
    drive: 'fwd',
    tyres: ['225/45 R17', '225/45 R17'],
    tyre: 'touring',
    layouts: ['macpherson', 'multilink'],
  }),
  facts: [
    t('Ззаду «модульна спортивна» багаторичажна вісь вагою 49 кг: поздовжній важіль і три поперечні тяги — нижня, на яку спирається пружина, верхня й тяга сходження. Тяг тут чотири, а сторінка показує типову п’ятиважільну геометрію.'),
    t('Версії слабші за 90 кВт мають іншу задню вісь вагою 38 кг: поперечний профіль, що працює на скручування, тобто скручувану балку. Тож одна модель авто їздить на двох різних задніх підвісках.'),
    t('ADAC зважив п’ятидверний Golf 2.0 TDI Highline разом з опціями: 1385 кг.'),
  ],
  sources: [
    'https://www.volkswagen-newsroom.com/en/the-new-golf-das-auto-international-driving-presentation-2797/the-new-golf-running-gear-suspensions-2847',
    'https://en.wikipedia.org/wiki/Volkswagen_Golf_Mk7',
    'https://assets.adac.de/image/upload/Autodatenbank/Autotest/AT4849_VW_Golf_2_0_TDI_BMT_Highline_DPF/VW_Golf_2_0_TDI_BMT_Highline_DPF.pdf',
    'https://volkswagen-newsroom.com/de/der-neue-golf-das-auto-internationale-fahrvorstellung-2797/download',
  ],
  unverified: ['frontShare', 'cgHeightMm'],
};

const CIVIC_FK8: PageCar = {
  link: suspensionCarLink('multilink', 'civic-type-r-fk8')!,
  design: catalogueEntry('civic-type-r-fk8')!.design,
  facts: [
    t('Ззаду нова для Type R багаторичажна вісь: верхні, нижні й поздовжні важелі — жорсткі деталі, зроблені лише для цього авто.'),
    t('За словами Honda, ця вісь робить авто стійкішим на гальмуванні й зменшує загальний крен кузова, а разом із нижчим центром мас і ширшою колією дає змогу гальмувати пізніше й проходити повороти швидше.'),
  ],
  sources: [
    'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
    'https://hondanews.com/en-US/releases/release-76077cde3e21424d8dc94793aa0807d4-2018-civic-type-r-specifications-features',
  ],
  // The weight split is the shared record's; Honda's US sheets give 61.8 to 62.1 % in front. The centre of mass is the
  // record's estimate.
  unverified: ['cgHeightMm'],
};

export const MULTILINK_PAGE: SuspensionPage = {
  id: 'multilink',
  base: { end: 'R', corner: () => designCorner(TYPICAL_RWD, 'R'), geometry: 'typical' },
  cars: [W201, SUPRA_A90, GOLF_7, CIVIC_FK8],
};
