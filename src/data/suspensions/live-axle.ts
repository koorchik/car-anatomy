// Page live-axle (stage P6b): the typical live axle on four parallel links and a Panhard rod, and two real cars, each
// written as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-live-axle.ts.
//
// What is sourced:
// - Ford Mustang GT (S197): Ford's «2005 Mustang Specifications» (the press kit, archived 2006): a reverse-L MacPherson
//   strut in front with a 34 mm tubular bar, a three-link solid axle with coil springs, a Panhard rod and a 20 mm solid
//   bar at the rear; P235/55ZR17 tyres; 107.1 in wheelbase; 62.3/62.5 in tread; a base curb weight of 3483 lb with the
//   manual gearbox, 54/46 front to rear. The independent rear dropped to save about $100 a car (AutoGuide, quoting
//   Motor Trend). Skidpad of the 2011 GT: Edmunds' 0.92 g. The centre of mass follows from NHTSA's rollover risk
//   of the Mustang of 2011-2014, 8.7 %, a static stability factor of 1.53 (cg-height.ts). The front bar's wall is not given,
//   so the design keeps the typical front bar.
// - Jeep Wrangler (YJ): leaf springs as on the CJ but wider, track bars and anti-roll bars, a Dana 30 front axle and a
//   Dana 35 rear one (Wikipedia, «Jeep Wrangler (YJ)»). NHTSA's 1988 Wrangler (Heydinger et al., SAE 1999-01-1336, as
//   the research read it): 2375 mm wheelbase, 1467 mm tracks, 1318 kg with a full tank, 50.8 % on the front axle, the
//   centre of mass at 0.597 m empty, 0.632 m with two occupants and 0.663 m with four. Whether the rear axle has a track
//   bar of its own is not checked, so the design holds it by its leaves; a rear bar is not checked. The tyres:
//   the placard of the 1987 Wrangler 2.5 NHTSA tested.

import { t } from '../../i18n/t.ts';
import { designCorner, figuresDesign, independentTwin, TYPICAL_LIVE_AXLE, type PageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { ssfHeightM } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';

/** 3483 lb, the 2005 GT's base curb weight with the manual gearbox. */
const MUSTANG_KG = 1580;

const MUSTANG: PageCar = {
  link: suspensionCarLink('live-axle', 'ford-mustang-gt-s197')!,
  design: figuresDesign({
    car: 'ford-mustang-gt-s197',
    massKg: MUSTANG_KG + DRIVER_KG,
    frontShare: 0.54,
    cgHeightMm: ssfHeightM(1.582, 1.588, 1.53) * 1000,
    wheelbaseMm: 2720,
    trackMm: [1582, 1588],
    drive: 'rwd',
    tyres: ['235/55 R17', '235/55 R17'],
    layouts: ['macpherson', 'live-axle'],
    axles: [{}, { solidLateral: 'panhard', solidLinks: 'three', barMm: 20, barWallMm: 0 }],
  }),
  engineAt: 'front',
  facts: [
    t('Спереду стійки Макферсон з нижнім важелем у формі оберненої «L», ззаду нерозрізний міст на трьох поздовжніх тягах, з тягою Панара й пружинами. Так пише специфікація Ford на модель 2005 року.'),
    t('У GT стабілізатори спереду трубчастий 34 мм і ззаду суцільний 20 мм, шини P235/55ZR17, база 107,1″ (2720 мм), колія 62,3″ спереду й 62,5″ ззаду, маса з механічною коробкою 3483 фунти (1580 кг), 54 % ваги спереду. Товщини стінки переднього стабілізатора Ford не дає, тож спереду в дизайні типовий.'),
    t('Від незалежної задньої підвіски для цього покоління відмовилися, щоб заощадити близько 100 доларів на кожному авто, за Motor Trend. Наступний Mustang 2015 року отримав незалежну задню підвіску.'),
    t('На скідпеді Edmunds виміряв у GT 2011 року 0,92 g бічного прискорення.'),
  ],
  sources: [
    'https://web.archive.org/web/20061117042515/http://media.ford.com/products/presskit_display.cfm?vehicle_id=1052&press_section_id=398&make_id=92',
    'https://en.wikipedia.org/wiki/Ford_Mustang_(fifth_generation)',
    'https://www.autoguide.com/auto-news/2009/06/independent-rear-scrapped-for-mustang-so-ford-could-save-100-a-car.html',
    'https://www.edmunds.com/car-reviews/track-tests/track-tested-2012-ford-mustang-boss-302-vs-2011-ford-mustang-gt.html',
  ],
  unverified: ['cgHeightMm', 'barMmF'],
};

/** NHTSA's 1988 Wrangler with a full tank and no occupants. */
const WRANGLER_KG = 1318;

const WRANGLER: PageCar = {
  link: suspensionCarLink('live-axle', 'jeep-wrangler-yj')!,
  design: figuresDesign({
    car: 'jeep-wrangler-yj',
    massKg: WRANGLER_KG + DRIVER_KG,
    frontShare: 0.508,
    cgHeightMm: 597,
    wheelbaseMm: 2375,
    trackMm: [1467, 1467],
    drive: 'rwd',
    tyres: ['215/75 R15', '215/75 R15'],
    tyre: 'classic',
    layouts: ['live-axle', 'live-axle'],
    bars: [true, false],
    axles: [{ solidLateral: 'leaf' }, { solidLateral: 'leaf' }],
  }),
  engineAt: 'front',
  facts: [
    t('Ресори спереду й ззаду, як у CJ, але ширші. Перший Wrangler отримав поперечні тяги й стабілізатори, щоб його було важче перекинути. Спереду міст Dana 30, ззаду Dana 35, у деякі роки опцією Dana 44.'),
    t('NHTSA виміряла Wrangler 1988 року: 1318 кг з повним баком, 50,8 % ваги на передній осі, центр мас на висоті 0,597 м. З двома пасажирами він піднявся до 0,632 м, з чотирма до 0,663 м.'),
    t('Передній міст вмикається вручну, тож дизайн їде лише на задньому. Чи має задній міст власну поперечну тягу, сторінка не звірила, і в дизайні його тримають самі ресори. Керований передній міст із сошкою показує сцена «Кермо».'),
  ],
  sources: ['https://en.wikipedia.org/wiki/Jeep_Wrangler_(YJ)', 'https://www.lfs.net/attachment/44487', 'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v01000/v01012R001.pdf'],
  unverified: ['barMmR', 'solidLateralR'],
};

export const LIVE_AXLE_PAGE: SuspensionPage = {
  id: 'live-axle',
  base: { end: 'R', corner: () => designCorner(independentTwin(TYPICAL_LIVE_AXLE, 'R'), 'R'), geometry: 'typical', design: () => TYPICAL_LIVE_AXLE },
  cars: [MUSTANG, WRANGLER],
  solid: true,
};
