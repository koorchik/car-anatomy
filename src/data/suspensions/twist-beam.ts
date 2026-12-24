// Page twist-beam (stage P6a): the typical twist beam at the rear of a compact front-driven car and three real cars,
// each written as a design (src/suspension-designer/page-cars.ts). The page shows the beam itself
// (src/suspension-designer/beam-page.ts), not a corner. English: src/i18n/en/suspension-twist-beam.ts.
//
// What is sourced (docs/suspension-model.md, the twist-beam page's section):
// - Volkswagen Golf 7 1.2 TSI: versions under 90 kW / 122 PS have the 38 kg light rear axle, «a transverse profile open
//   at the bottom» with an insert plate welded in at its outer ends, whose length sets the torsion rate: «a
//   considerable weight advantage compared to a welded-in tubular anti-roll bar», so the axle has no bar; 11 kg lighter
//   than the modular multilink of the stronger versions (VW newsroom). ADAC's test of the 1.2 TSI BMT Comfortline (77
//   kW, five doors) calls that rear axle a Verbundlenkerachse (twist beam), found no real drawback to it against the
//   stronger Golfs, and gives 1260 kg unladen and 205/55 R16 tyres as standard. The wheelbase is Wikipedia's (2637 mm
//   before the facelift). The tracks are one figure for every launch version in Volkswagen's press kit of 2012. ADAC
//   weighed the 1260 kg itself, and no driver is in it: with the 470 kg of payload it makes 1730 kg, a gross mass like
//   the 1720 kg the press kit gives the 63 kW car, whose own mass and payload count the driver twice (1205 + 590 − 75).
//   So the design adds one. The weight split is not checked; the centre of mass, from NHTSA's rating of the
//   body, is the multilink page's Golf 7's.
// - Volkswagen Golf 3: a twist beam (Verbundlenkerachse) at the rear and struts in front (de.wikipedia, «VW Golf III»);
//   the workshop manual's alignment of the beam, camber −1°30′ ±10′ and toe +20′ ±10′ in total, as the research cites
//   it (docs/suspension-research/real_car_data.md). ADAC's data of the 1.4 (44 kW, three doors, 03/96–08/97): 1075 kg EU
//   unladen mass (which holds a 75 kg driver), 2475 mm wheelbase, 175/70 R13. The weight split, the centre of mass and
//   the tracks are not checked; the tracks are an estimate. The design's beam has no static camber: the template's stub
//   axle is square, so the article gives the manual's camber in words.
// - ZAZ-1102 Tavria (A1 of the build order): MacPherson struts in front, a semi-independent rear axle with a
//   stabilising cross beam, rack-and-pinion steering, wheelbase 2320 mm, tracks 1314 / 1306 mm, 745 kg, 155/70 R13
//   (the Ukrainian Wikipedia's ZAZ-1102 article, a secondary source); no factory anti-roll bar (a Zaporizhzhia
//   Polytechnic study, read for this page: «the original suspension» has none; it does not name the axle). Whether the
//   745 kg is the unladen mass, the weight split and the centre of mass are not checked.
//   The hardpoints are typical, as on every page but the JTEKT strut's.

import { t } from '../../i18n/t.ts';
import { Metres } from '../../shared/units.ts';
import { designCorner, figuresDesign, TYPICAL_FWD_TWIST, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { heaveTwin } from '../../suspension-designer/beam-page.ts';
import { CG_CLASS_M, ssfHeightM } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

const GOLF_7 = pageCar({
  link: suspensionCarLink('twist-beam', 'vw-golf-7-12-tsi')!,
  design: () => figuresDesign({
    car: 'vw-golf-7-12-tsi',
    massKg: 1260 + DRIVER_KG,
    frontShare: 0.615,
    cgHeightMm: ssfHeightM(Metres(1.549), Metres(1.52), 1.4) * 1000,
    wheelbaseMm: 2637,
    trackMm: [1549, 1520],
    drive: 'fwd',
    tyres: ['205/55 R16', '205/55 R16'],
    tyre: 'touring',
    layouts: ['macpherson', 'twist-beam'],
    // VW: the insert plates are lighter than a welded-in tubular anti-roll bar, so the light axle has none.
    bars: [true, false],
  }),
  facts: [
    t('Версії, слабші за 90 кВт (122 к. с.), мають легку задню вісь вагою 38 кг, на 11 кг легшу за багатоважільну вісь потужніших версій. VW описує її як поперечний профіль, відкритий донизу, у кінці якого вварено пластину-вставку. Довжиною цієї вставки виробник задає жорсткість на кручення для різних версій.'),
    t('За словами VW, такі вставки значно легші за вварений у балку трубчастий стабілізатор, тож окремого стабілізатора ця вісь не має.'),
    t('ADAC випробував Golf 1.2 TSI на 77 кВт і написав, що скручувана балка, яку часто критикують, у тестах не показала помітних недоліків порівняно з потужнішими Golf із багатоважільною віссю.'),
  ],
  ...statedOf(STATED, 'twist-beam/vw-golf-7-12-tsi'),
});

const GOLF_3 = pageCar({
  link: suspensionCarLink('twist-beam', 'vw-golf-3')!,
  design: () => figuresDesign({
    car: 'vw-golf-3',
    // ADAC's EU unladen mass already holds a 75 kg driver.
    massKg: 1075,
    frontShare: 0.62,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2475,
    trackMm: [1450, 1420],
    drive: 'fwd',
    tyres: ['175/70 R13', '175/70 R13'],
    tyre: 'classic',
    layouts: ['macpherson', 'twist-beam'],
  }),
  facts: [
    t('Спереду стійки Макферсон, ззаду скручувана балка на гвинтових пружинах. Повнопривідний Golf Syncro мав натомість косі важелі.'),
    t('Регулювати на балці нічого: розвал і сходження задано кутом цапф, приварених до важелів. За таблицею посібника з ремонту розвал −1°30′ ±10′, сумарне сходження +20′ ±10′ (порядок колонок таблиці ще не звірено). У моделі сайту цапфи стоять рівно, тож цей розвал вона не показує.'),
  ],
  ...statedOf(STATED, 'twist-beam/vw-golf-3'),
});

const TAVRIA = pageCar({
  link: suspensionCarLink('twist-beam', 'zaz-1102')!,
  design: () => figuresDesign({
    car: 'zaz-1102',
    massKg: 745 + DRIVER_KG,
    frontShare: 0.6,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2320,
    trackMm: [1314, 1306],
    drive: 'fwd',
    tyres: ['155/70 R13', '155/70 R13'],
    tyre: 'classic',
    layouts: ['macpherson', 'twist-beam'],
    bars: [false, false],
  }),
  facts: [
    t('Спереду стійки Макферсон і рейкове кермо, ззаду напівнезалежна підвіска з поперечною балкою, що працює стабілізатором.'),
    t('Окремого стабілізатора поперечної стійкості з заводу немає: дослідники Запорізької політехніки випробовували на стенді стабілізатор від іншого авто як доробку.'),
    t('Цифри авто (база 2320 мм, колії 1314 і 1306 мм, 745 кг, шини 155/70 R13) взято з української Вікіпедії, а не із заводської інструкції.'),
  ],
  ...statedOf(STATED, 'twist-beam/zaz-1102'),
});

export const TWIST_BEAM_PAGE: SuspensionPage = {
  id: 'twist-beam',
  // The page's own corner, for the scenes that need one, is the beam's heave twin (beam-page.ts).
  base: { end: 'R', corner: () => designCorner(heaveTwin(TYPICAL_FWD_TWIST, 'R'), 'R'), geometry: 'typical', design: () => TYPICAL_FWD_TWIST },
  cars: [GOLF_7, GOLF_3, TAVRIA],
  beam: true,
};
