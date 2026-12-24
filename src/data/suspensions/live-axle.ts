// Page live-axle (stage P6b): the typical live axle on four parallel links and a Panhard rod, and two real cars, each
// written as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-live-axle.ts.
//
// What is sourced:
// - Ford Mustang GT (S197): Ford's «2005 Mustang Specifications» (the press kit, archived 2006): a reverse-L MacPherson
//   strut in front with a 34 mm tubular bar, a three-link solid axle with coil springs, a Panhard rod and a 20 mm solid
//   bar at the rear; P235/55ZR17 tyres; 107.1 in wheelbase; 62.3/62.5 in tread; a base curb weight of 3483 lb with the
//   manual gearbox, 54/46 front to rear. The independent rear dropped to save about $100 a car (AutoGuide, quoting
//   Motor Trend). Skidpad of the 2011 GT: Edmunds' 0.92 g. The centre of mass follows from NHTSA's rollover risk
//   of the Mustang of 2011-2014, 8.7 %, a static stability factor of 1.53 (cg-height.ts). The final drive of the GT with the
//   manual gearbox is 3.55. The front bar's wall is not given: 5 mm in the design is an estimate.
// - Jeep Wrangler (YJ): leaf springs as on the CJ but wider, track bars and anti-roll bars, a Dana 30 front axle and a
//   Dana 35 rear one (Wikipedia, «Jeep Wrangler (YJ)»). NHTSA's 1988 Wrangler (Heydinger et al., SAE 1999-01-1336, as
//   the research read it): 2375 mm wheelbase, 1467 mm tracks, 1318 kg with a full tank, 50.8 % on the front axle, the
//   centre of mass at 0.597 m empty, 0.632 m with two occupants and 0.663 m with four. Whether the rear axle has a track
//   bar of its own is not checked, so the design holds it by its leaves; a rear bar is not checked. The tyres:
//   the placard of the 1987 Wrangler 2.5 NHTSA tested.

import { t } from '../../i18n/t.ts';
import { Metres } from '../../shared/units.ts';
import { designCorner, figuresDesign, independentTwin, TYPICAL_LIVE_AXLE, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { ssfHeightM } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

/** 3483 lb, the 2005 GT's base curb weight with the manual gearbox. */
const MUSTANG_KG = 1580;
/** Wall of the GT's 34 mm tubular front bar, mm: an estimate. Ford gives none; Honda's 29 mm tube of the Civic Type R has
 *  5 mm. */
const MUSTANG_BAR_WALL_MM = 5;

const MUSTANG = pageCar({
  link: suspensionCarLink('live-axle', 'ford-mustang-gt-s197')!,
  design: () => figuresDesign({
    car: 'ford-mustang-gt-s197',
    massKg: MUSTANG_KG + DRIVER_KG,
    frontShare: 0.54,
    cgHeightMm: ssfHeightM(Metres(1.582), Metres(1.588), 1.53) * 1000,
    wheelbaseMm: 2720,
    trackMm: [1582, 1588],
    drive: 'rwd',
    tyres: ['235/55 R17', '235/55 R17'],
    layouts: ['macpherson', 'live-axle'],
    finalDrive: 3.55,
    axles: [{ barMm: 34, barWallMm: MUSTANG_BAR_WALL_MM }, { solidLateral: 'panhard', solidLinks: 'three', barMm: 20, barWallMm: 0 }],
  }),
  engineAt: 'front',
  facts: [
    t('Спереду стійки Макферсон з нижнім важелем у формі оберненої «L», ззаду нерозрізний міст на трьох поздовжніх тягах, з тягою Панара й пружинами. Так зазначено в специфікації Ford на модель 2005 року.'),
    t('У GT передній стабілізатор трубчастий, 34 мм, а задній суцільний, 20 мм; шини P235/55ZR17, база 107,1″ (2720 мм), колія 62,3″ спереду й 62,5″ ззаду, маса з механічною коробкою 3483 фунти (1580 кг), 54 % ваги спереду. Головна передача 3,55. Товщини стінки переднього стабілізатора Ford не наводить, тож 5 мм у моделі — оцінка.'),
    t('За даними Motor Trend, від незалежної задньої підвіски для цього покоління відмовилися, щоб заощадити близько 100 доларів на кожному авто. Наступний Mustang 2015 року отримав незалежну задню підвіску.'),
    t('На скідпеді Edmunds виміряв у GT 2011 року 0,92 g бічного прискорення.'),
  ],
  ...statedOf(STATED, 'live-axle/ford-mustang-gt-s197'),
});

/** NHTSA's 1988 Wrangler with a full tank and no occupants. */
const WRANGLER_KG = 1318;

const WRANGLER = pageCar({
  link: suspensionCarLink('live-axle', 'jeep-wrangler-yj')!,
  design: () => figuresDesign({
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
    t('NHTSA виміряла Wrangler 1988 року: 1318 кг з повним баком, 50,8 % ваги на передній осі, центр мас на висоті 0,597 м. З двома людьми в авто він піднявся до 0,632 м, з чотирма — до 0,663 м.'),
    t('Передній міст вмикається вручну, тож у моделі тягне лише задній. Чи має задній міст власну поперечну тягу, не звірено, тому в моделі його тримають самі ресори. Керований передній міст із сошкою показує сцена «Кермо».'),
  ],
  ...statedOf(STATED, 'live-axle/jeep-wrangler-yj'),
});

export const LIVE_AXLE_PAGE: SuspensionPage = {
  id: 'live-axle',
  base: { end: 'R', corner: () => designCorner(independentTwin(TYPICAL_LIVE_AXLE, 'R'), 'R'), geometry: 'typical', design: () => TYPICAL_LIVE_AXLE },
  cars: [MUSTANG, WRANGLER],
  solid: true,
};
