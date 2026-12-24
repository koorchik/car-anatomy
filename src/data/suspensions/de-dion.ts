// Page de-dion (stage P6b): the typical de Dion tube on Watt's linkage with the differential on the body, and two real
// cars, each written as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-de-dion.ts.
//
// What is sourced:
// - Alfa Romeo 75 (1985–1992): the gearbox and clutch at the rear with the differential (a transaxle), so the weight is
//   almost evenly split; torsion bars in front; a de Dion tube at the rear; the rear discs inboard by the differential;
//   2510 mm wheelbase; 1100–1300 kg (Wikipedia, «Alfa Romeo 75»). The Alfetta family (Alfetta, GTV, 90, 75): double
//   wishbones and torsion bars in front, the transaxle and the de Dion tube (Wikipedia, «Alfa Romeo Alfetta» and «De
//   Dion suspension»; neither names the lateral locator). Watt's linkage on the 75: FISA's homologation form 5326. A
//   rear bar and the tracks by engine, from an aggregator (cars-data): 2.0 1368/1358 mm, 3.0 V6 1396/1382 mm, the
//   design takes the 2.0's. The mass the design takes (1200 kg, the middle of the range), the exact split, the centre
//   of mass, the tyres and how the tube is held along the car are not checked.
// - Smart Fortwo (451, 2006–2014): engine at the rear, rear-wheel drive, a de Dion rear axle; 1867 mm wheelbase;
//   750–795 kg for the coupé; the lightest production car on sale in Europe (Wikipedia, «Smart Fortwo»). smart's
//   service introduction of the series (2007): tracks 1283 and 1385 mm, struts in front, and the tube held by one
//   centre bearing on the subframe and two bar links that meet in the middle of a crossmember, a layout the designer
//   does not have. NHTSA's side-impact test of a 2008 car: 43.0 % of the weight in front, 155/60 R15 and 175/55 R15
//   tyres. The centre of mass is derived from NHTSA's static stability factor of 1.16 (2011 and 2012 cars): h = track /
//   (2·SSF), 0.58 m to a centimetre (cg-height.ts); in what load NHTSA rates the car was not read, so it stays marked.

import { t } from '../../i18n/t.ts';
import { designCorner, figuresDesign, independentTwin, TYPICAL_DE_DION, type PageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { CG_CLASS_M, ssfHeightM } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';

const ALFA_75: PageCar = {
  link: suspensionCarLink('de-dion', 'alfa-romeo-75')!,
  design: figuresDesign({
    car: 'alfa-romeo-75',
    massKg: 1200 + DRIVER_KG,
    frontShare: 0.5,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2510,
    trackMm: [1368, 1358],
    drive: 'rwd',
    tyres: ['195/60 R14', '195/60 R14'],
    tyre: 'classic',
    layouts: ['double-wishbone', 'de-dion'],
    axles: [{}, { solidLateral: 'watt', brakeInboard: true }],
  }),
  engineAt: 'front',
  facts: [
    t('Коробка передач і зчеплення стоять ззаду в одному блоці з диференціалом, тож вага розподілена між осями майже порівну. Задні гальмівні диски сидять біля диференціала, а не в колесах, і не додають непідресореної маси.'),
    t('Ззаду труба де Діона, спереду подвійні важелі з торсіонами: так влаштована вся родина Alfetta, від Alfetta й GTV до 90 і 75. Упоперек трубу 75-ї тримає механізм Ватта: так у її формі омологації FISA.'),
    t('База 2510 мм, маса 1100–1300 кг залежно від версії, дизайн бере 1200 кг. Колія 1368/1358 мм у версії 2.0 і 1396/1382 мм у 3.0 V6 за агрегатором cars-data, дизайн бере 2.0. Як труба тримається вздовж авто, сторінка не звірила: у дизайні чотири типові тяги.'),
  ],
  sources: ['https://en.wikipedia.org/wiki/Alfa_Romeo_75', 'https://en.wikipedia.org/wiki/Alfa_Romeo_Alfetta', 'https://cars-data.com/en/alfa-romeo/75/1985/3-0-v6--3407/specs', 'https://historicdb.fia.com/sites/default/files/car_attachment/1601058301/homologation_form_number_5326_group_a.pdf'],
  unverified: ['massKg', 'frontShare', 'cgHeightMm', 'trackMmF', 'trackMmR', 'tyre size', 'solidLinksR'],
};

const SMART_FORTWO: PageCar = {
  link: suspensionCarLink('de-dion', 'smart-fortwo-451')!,
  design: figuresDesign({
    car: 'smart-fortwo-451',
    massKg: 750 + DRIVER_KG,
    frontShare: 0.43,
    cgHeightMm: ssfHeightM(1.283, 1.385, 1.16) * 1000,
    wheelbaseMm: 1867,
    trackMm: [1283, 1385],
    drive: 'rwd',
    tyres: ['155/60 R15', '175/55 R15'],
    tyre: 'touring',
    layouts: ['macpherson', 'de-dion'],
  }),
  engineAt: 'rear',
  facts: [
    t('Двигун ззаду, привід на задні колеса, ззаду труба де Діона: як у кожного де Діона, диференціал не на трубі, а на підресореній частині авто, і труба лише тримає маточини.'),
    t('База 1867 мм, маса купе 750–795 кг. Друге покоління лишалося найлегшим серійним авто в продажу в Європі.'),
    t('За посібником smart, трубу тримають центральний шарнір на підрамнику й дві тяги, що сходяться посередині поперечини. Такої схеми конструктор не має, тож у дизайні типовий механізм Ватта з чотирма тягами.'),
    t('NHTSA зважила авто 2008 року: 43 % ваги спереду. Висоту центра мас, 575 мм, виведено з її коефіцієнта статичної стійкості 1,16 і колії, а не виміряно.'),
  ],
  sources: [
    'https://en.wikipedia.org/wiki/Smart_Fortwo',
    'https://en.wikipedia.org/wiki/De_Dion_tube',
    'https://www.evilution.co.uk/wp-content/uploads/smartmanuals/brochures/2008fortwotech.pdf',
    'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v06300/v06334R001.pdf',
    'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
  ],
  unverified: ['cgHeightMm'],
};

export const DE_DION_PAGE: SuspensionPage = {
  id: 'de-dion',
  base: { end: 'R', corner: () => designCorner(independentTwin(TYPICAL_DE_DION, 'R'), 'R'), geometry: 'typical', design: () => TYPICAL_DE_DION },
  cars: [ALFA_75, SMART_FORTWO],
  solid: true,
};
