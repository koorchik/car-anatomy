// Page swing-axle (stage P5): the typical swing axle at the rear of a rear-engined car and three real cars, each written
// as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-swing-axle.ts.
//
// What is sourced (docs/suspension-model.md, the pivot pages' section):
// - Chevrolet Corvair (1960–1963): rear engine and a rear swing axle; a front anti-roll bar as an option for 1962 and
//   standard for 1964, when a transverse leaf between the rear wheels began to limit their camber; a new independent
//   rear in 1965, like the Corvette's, its half-axles jointed at both ends and the roll centre at half its height; 108
//   in (2743 mm) wheelbase (Wikipedia, «Chevrolet Corvair»; its 2270–2305 lb are nearer to the shipping weights).
//   Chevrolet's 1961 shop manual: a curb weight of 2422 lb for the lightest car, 54 in of tread on both axles, 6.50-13
//   four-ply tyres, long and short control arms on ball joints in front; its section 12: at the front wheels 2° of
//   caster, ½° of camber and 7° of steering axis inclination, a recirculating-ball gear of 18:1, 23.5:1 over
//   all with a parallel relay linkage ahead of the wheels and two tie rods, 4.60 turns between the wheel stops, the outer
//   wheel at 18.03° with the inner one at 20°, and 39.5 ft from curb to curb, which gives the design its lock. NHTSA's 1972 report (DOT HS-820 198, as the
//   research read it): understeer to about 0.4 g, the turn through neutral to oversteer between 0.4 and 0.5 g, a limit
//   of control near 0.6 g, and no abnormal potential for loss of control, stable oversteer from 0.5 to 0.6 g; the tests
//   ran from 1970 to the summer of 1972 on an early Corvair, a 1962 Falcon, a 1960 Valiant, a 1962 Beetle, a 1963
//   Renault and a 1967 Corvair, the 0.6 g limit being GM's data and an expert witness's testimony as the report cites
//   them (Ate Up With Motor, quoting the report with its page numbers). The weight split and the centre of mass are not
//   checked.
// - Volkswagen Beetle: a swing axle at the rear on torsion bars (Wikipedia, «Swing axle») and trailing arms in front
//   (Wikipedia, «Volkswagen Beetle»); the tyre-pressure split it shared with the Corvair and the Dauphine
//   (Wikipedia, «Swing axle»). Which later versions changed the rear and when is not checked, so the page stops at
//   1967. The owner's manual of January 1963: tracks 1305 and 1288 mm, 5.60-15 tyres, a stabiliser between the lower
//   torsion arms, a roller steering gear, 2.6 turns from lock to lock and a turning circle of about 11 m. FIA form
//   1269 (the 1200 from August 1963): a worm-and-roller gear of 19.4, 14.34 over all, two tie rods, and 760 kg DIN with a full tank, 730 without fuel. FIA form
//   5189 (model year 1968, still a swing axle, the same weight): 310 kg of the 760 in front, a 12 mm front bar, which
//   stands in the design on the typical strut's arms. The centre of mass is NHTSA's 1971 Beetle (research), which the
//   research warns is not a confirmed swing axle: it stands as an estimate. The designer has no front trailing arms.
// - Tatra 11 (1923–1927): the first Tatra with a backbone tube, swing half-axles and an air-cooled engine; the final
//   drive bolted to the tube lets the half-axles swing without flexible joints; a beam axle on a transverse leaf in
//   front; wheelbase 2635 mm and 680–900 kg (Wikipedia, «Tatra 11», a page flagged as resting on one source). The Czech
//   magazine THauto (06/2017) gives 690–800 kg by the body, from 680, tracks of 1200 mm and «4,00-18 (710 x 90)» tyres.
//   The two sizes are not one tyre: 4 in of sidewall on an 18 in rim stand about 650 mm tall, not 710. The design takes
//   the first, and the size stays unverified, as do the weight split and the centre of mass.

import { t } from '../../i18n/t.ts';
import { designCorner, figuresDesign, TYPICAL_REAR_ENGINE, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

const CORVAIR = pageCar({
  link: suspensionCarLink('swing-axle', 'chevrolet-corvair')!,
  design: () => figuresDesign({
    car: 'chevrolet-corvair',
    massKg: 1099 + DRIVER_KG,
    frontShare: 0.38,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2743,
    trackMm: [1372, 1372],
    drive: 'rwd',
    tyres: ['6.50-13', '6.50-13'],
    tyre: 'classic',
    camberDeg: [0.5, 0],
    layouts: ['double-wishbone', 'swing-axle'],
    bars: [false, false],
    axles: [{ kpiDeg: 7, casterDeg: 2, steeringGear: 'recirculating-ball', boxRatio: 18, assist: 'none', steerArmAhead: true, lockDeg: 33.8 }, {}],
  }),
  engineAt: 'rear',
  facts: [
    t('Двигун ззаду, ззаду хитний міст. NHTSA у 1970–1972 роках випробувала ранній Corvair разом із Ford Falcon 1962 року, Plymouth Valiant 1960 року, VW Beetle 1962 року, Renault 1963 року й Corvair другого покоління 1967 року. До 0,4 g бічного прискорення ранній Corvair має недостатню поворотність, як звичайні авто, між 0,4 і 0,5 g переходить через нейтральну до надмірної, від 0,5 до 0,6 g надмірна поворотність лишається сталою, а межа керованості близько 0,6 g.'),
    t('Висновок звіту 1972 року: за керованістю й стійкістю Corvair 1960–1963 років не має ненормальної схильності до втрати керування чи перекидання, і він не гірший за деякі тогочасні авто.'),
    t('У 1962 році передній стабілізатор з’явився як опція, у 1964-му став серійним, а між задніми колесами поставили поперечну ресору, яка обмежує їхній розвал. З 1965 року задня підвіска зовсім нова, як у Corvette: піввісі мають шарніри з обох кінців, а центр крену вдвічі нижчий.'),
    t('За керівництвом Chevrolet 1961 року, найлегше споряджене авто важить 2422 фунти (1099 кг), колія на обох осях 54 дюйми (1372 мм), а шини діагональні, 6.50-13. Висоти боковини таке позначення не містить, тож у моделі взято 95 % ширини, і це оцінка.'),
    t('Те саме керівництво дає кути передніх коліс: нахил осі повороту 7°, поздовжній нахил 2°, додатний розвал пів градуса. Кермо має не рейку, а механізм із кульовою гайкою, 18 : 1. Його сошка й маятниковий важіль ведуть середню тягу перед колесами, а від неї йдуть дві рульові тяги. Загальне передатне число 23,5 : 1, від упору до упору 4,6 оберта. Коли внутрішнє колесо повернуте на 20°, зовнішнє повернуте на 18°.'),
  ],
  steering: { ratio: 23.5, turns: 4.6 },
  ...statedOf(STATED, 'swing-axle/chevrolet-corvair'),
});

const BEETLE = pageCar({
  link: suspensionCarLink('swing-axle', 'vw-beetle')!,
  design: () => figuresDesign({
    car: 'vw-beetle',
    massKg: 760 + DRIVER_KG,
    frontShare: 0.408,
    cgHeightMm: 499,
    wheelbaseMm: 2400,
    trackMm: [1305, 1288],
    drive: 'rwd',
    tyres: ['5.60-15', '5.60-15'],
    tyre: 'classic',
    camberDeg: [0, 0],
    layouts: ['macpherson', 'swing-axle'],
    bars: [true, false],
    axles: [{ barMm: 12, steeringGear: 'worm-roller', boxRatio: 19.4, lockDeg: 32.7 }, {}],
  }),
  engineAt: 'rear',
  facts: [
    t('Двигун ззаду, ззаду хитний міст на торсіонах. Спереду з кожного боку два поздовжні важелі, теж на торсіонах.'),
    t('Як і Corvair, ранній Beetle покладався на різний тиск у шинах: менший спереду й більший ззаду, щоб авто не мало надмірної поворотності. Коли всі шини накачували однаково, вона з’являлася знову.'),
    t('За омологаційними формами FIA, споряджений Volkswagen 1200 важить 760 кг, і 41 % цієї ваги припадає на передню вісь. Посібник власника 1963 року дає колію 1305 мм спереду й 1288 мм ззаду та діагональні шини 5.60-15. Спереду стоїть стабілізатор; його 12 мм узято з форми на 1968 модельний рік.'),
    t('Кермо не рейкове: черв’як з роликом і сошка, 2,6 оберта від упору до упору, а діаметр розвороту близько 11 м, за тим самим посібником. Омологаційна форма FIA 1963 року додає передатні числа: 19,4 : 1 у самому механізмі й 14,34 : 1 від керма до коліс.'),
    t('Пізніші версії отримали іншу задню підвіску; яку саме й з якого року, не звірено, тому сторінка показує авто до 1967 року. Центр мас NHTSA виміряла на Beetle 1971 року, тож для раннього авто це лише орієнтир. Конструктор не має передніх поздовжніх важелів, тому спереду в моделі типова стійка.'),
  ],
  steering: { ratio: 14.34, turns: 2.6 },
  ...statedOf(STATED, 'swing-axle/vw-beetle'),
  frontStandIn: true,
});

const TATRA_11 = pageCar({
  link: suspensionCarLink('swing-axle', 'tatra-11')!,
  design: () => figuresDesign({
    car: 'tatra-11',
    massKg: 680 + DRIVER_KG,
    frontShare: 0.5,
    cgHeightMm: CG_CLASS_M.passenger * 1000,
    wheelbaseMm: 2635,
    trackMm: [1200, 1200],
    drive: 'rwd',
    tyres: ['4.00-18', '4.00-18'],
    tyre: 'classic',
    camberDeg: [0, 0],
    layouts: ['live-axle', 'swing-axle'],
    bars: [false, false],
  }),
  engineAt: 'front',
  facts: [
    t('Перша Tatra з хребтовою рамою-трубою, хитними піввісями й двигуном повітряного охолодження. Конструктор — Ганс Ледвінка.'),
    t('Ззаду до труби прикручено головну передачу: її шестерні дають піввісям хитатися без гнучких шарнірів у приводі. Спереду нерозрізна балка на поперечній ресорі.'),
    t('Tatra досі ставить хитні піввісі на хребтову трубу своїх вантажівок. Виробник каже, що така рама жорсткіша і з нею вантажівка краще йде поганими дорогами та бездоріжжям, особливо довга, з трьома й більше осями.'),
    t('Чеський журнал THauto пише, що з найлегшим кузовом авто важило 680 кг, а зазвичай 690–800 кг, і мало колію 1200 мм на обох осях. Розмірів шин там два, 4.00-18 і 710 × 90, але зовнішні діаметри в них різні. У моделі взято перший.'),
  ],
  ...statedOf(STATED, 'swing-axle/tatra-11'),
});

export const SWING_AXLE_PAGE: SuspensionPage = {
  id: 'swing-axle',
  base: { end: 'R', corner: () => designCorner(TYPICAL_REAR_ENGINE, 'R'), geometry: 'typical', design: () => TYPICAL_REAR_ENGINE },
  cars: [CORVAIR, BEETLE, TATRA_11],
};
