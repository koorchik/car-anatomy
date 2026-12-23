// Page dct, the dual-clutch transmission (stage K13): Porsche's eight-speed PDK of the 911 Carrera T (992) as the
// base, VW's six-speed DQ250 DSG of the Golf GTD (Mk7) and the seven-speed PDK of the 718 Cayman GT4 (2021 on) as
// variants. The owner asked for both DSG and PDK by name (build-order document, K13 amendments); the plan's rule makes
// the PDK the base because its figures are Porsche's own and the DQ250's could not be checked against VW service data.
//
// What is published:
// - 911 Carrera T (992) PDK: 4.89 / 3.17 / 2.15 / 1.56 / 1.18 / 0.94 / 0.76 / 0.61, reverse 3.99, rear axle 3.39 with a
//   rear constant transaxle ratio of 0.92, clutches 8.7 and 6.6 in: Porsche's US technical specifications of the
//   Carrera T (primary); the 992.2 Carrera's sheet gives the same set. Odd gears and reverse on clutch I, even ones on
//   clutch II: Porsche's PDK article (primary).
// - DQ250: two concentric wet clutches, K1 on the solid shaft with 1, 3, 5 and R, K2 on the hollow shaft with 2, 4, 6;
//   two output shafts, 1-4 on the first and 5, 6, R on the second; a reverse shaft; shared gears 1/R and 4/6; triple-
//   cone synchronisers on 1-3, single on 4-6, double on reverse; 350 N·m: VW's self-study programme 308 (primary).
//   The ratios 3.46 / 2.05 / 1.30 / 0.90 / 0.91 / 0.76 with final drives 4.12 (1-4) and 3.04 (5, 6, R) are secondary
//   and tied to no particular car: SSP 308 has no ratios, and no ETKA or service data was at hand. Reverse 3.987 with
//   the same set (3.462 / 2.050 / 1.300 / 0.902 / 0.914 / 0.756, finals 4.118 / 3.043) for a Passat B6 2.0 TDI: gearbox
//   catalogues seen only as search snippets (gearboxlist.com did not answer), so reverse is unverified too.
// - 718 Cayman GT4 PDK: seventh 0.71 (shorter than the 0.62 of the other 718 PDKs) and the 430 N·m: Porsche's 2020
//   releases (primary). The whole set, 3.91 / 2.29 / 1.65 / 1.30 / 1.08 / 0.88 / 0.71, reverse 3.55 and the total
//   transmission ratio RA 3.62: Porsche's technical data of the 718 Spyder with PDK (primary), the GT4's twin with the
//   same 309 kW engine and box (Porsche's PDK release names the two together). No sheet of the GT4 with PDK itself was
//   found; an owners' forum quotes the same figures for it.
//
// Reconstructed (ours): every tooth count, module, helix, centre distance and shaft angle, the order of the gears along
// the shafts, the clutch plates and their clamp, and for both PDKs that they have two output shafts and a reverse shaft
// like the DQ250 (Porsche does not describe the shafts). The 718's 3.62 is split as the 992's constant pair 23/25 times
// a 59/15 crown wheel, an assumption. The 718 GT4's PDK is that car's gearbox (src/data/drive-cars/porsche-718-cayman-gt4.ts):
// the overview, the drive and the lap drive it. The 911 T's DriveCar is its manual, so the base names no car; the
// cars and engines of the page are in DCT_CARS.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_DCT_ARTICLE_EN, GEARBOX_DCT_EN } from '../../i18n/en/gearbox-dct.ts';
import { locale } from '../../i18n/locale.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';

const PDK_992: GearboxRecord = {
  id: 'dct',
  name: GEARBOX_PAGE_NAMES['dct']!,
  car: null,
  layout: {
    kind: 'dct',
    desc: {
      id: 'dct',
      // Both output shafts below the input, 50° either side of straight down.
      outputs: [{ centreMm: 82, deg: 230 }, { centreMm: 78, deg: 130 }],
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [9, 44], module: 2.75, faceWidth: 26, output: 0, shift: [0.5, -0.5], cones: 3 },
        { teeth: [12, 38], module: 3, faceWidth: 24, output: 0, shift: [0.3, -0.3], cones: 3 },
        { teeth: [20, 43], module: 2.25, faceWidth: 22, output: 0, cones: 2 },
        { teeth: [25, 39], module: 2.25, faceWidth: 20, output: 0, cones: 2 },
        { teeth: [28, 33], module: 2.25, faceWidth: 18, output: 1 },
        { teeth: [35, 33], module: 2, faceWidth: 17, output: 1 },
        { teeth: [41, 31], module: 2, faceWidth: 16, output: 1 },
        { teeth: [44, 27], module: 2, faceWidth: 15, output: 1 },
      ],
      reverse: { shares: 1, teeth: [22, 19, 31], output: 1, module: 2.5, faceWidth: 18, side: -1, cones: 2 },
      sleeves: [
        { id: '2-4', output: 0, front: 2, back: 4 },
        { id: '6-8', output: 1, front: 6, back: 8 },
        { id: 'R-N', output: 1, front: null, back: 'R' },
        { id: '1-3', output: 0, front: 1, back: 3 },
        { id: '5-7', output: 1, front: 5, back: 7 },
      ],
      sleeveWidth: 18,
      stack: [2, '2-4', 4, 6, '6-8', 8, 'R-N', 'R', 1, '1-3', 3, 5, '5-7', 7],
      clutches: { odd: { rIn: 85, rOut: 110.5, faces: 8, clampN: 7100 }, even: { rIn: 62, rOut: 84, faces: 10, clampN: 7600 } },
      final: {
        kind: 'bevel', teeth: [18, 61], module: 3.5, faceWidth: 30, shift: 0.3, side: 1,
        transfer: { teeth: [25, 23], module: 3.5, helix: 25, faceWidth: 24, side: 1 },
      },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [4.89, 3.17, 2.15, 1.56, 1.18, 0.94, 0.76, 0.61], reverse: 3.99, ratedTorqueNm: null, centreMm: null, finalDrive: 3.39 * 0.92 },
  verifyNote:
    'Передаточні числа 4,89 / 3,17 / 2,15 / 1,56 / 1,18 / 0,94 / 0,76 / 0,61, задній хід 3,99, головна передача 3,39 зі сталою парою 0,92 і діаметри зчеплень 221 і 168 мм — з технічних характеристик Porsche для 911 Carrera T із PDK. ' +
    'Що непарні передачі й задній хід сидять на зчепленні I, а парні на зчепленні II, пише Porsche. ' +
    'Вали Porsche не описує, тож два вторинні вали й вал заднього ходу ми взяли за зразком VW DQ250. Зубці, модулі, кути нахилу, міжосьові, порядок шестерень уздовж валів, кількість дисків і сила їх стиснення — наша реконструкція, що відтворює кожне число до опублікованого знака. ' +
    'Стала пара 23/25 дає 0,92, конічна 18/61 дає 3,39.',
  sources: [
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://newsroom.porsche.com/dam/jcr%3A86fc9a9b-ece1-4cca-9930-39a78e89baf3/992.2%20911%20Carrera%20and%20Carrera%20Cabriolet%20Technical%20Specifications.pdf',
    'https://newsroom.porsche.com/en_AU/2019/technology/porsche-dual-clutch-transmission-pdk-18768.html',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'outputs', 'stack', 'sleeves', 'reverse', 'clutches.rIn', 'clutches.faces', 'clutches.clampN', 'final.teeth', 'final.module', 'final.shift', 'final.transfer'],
};

const DQ250_GOLF_GTD: GearboxRecord = {
  id: 'dct/vw-dq250-golf-gtd',
  name: GEARBOX_PAGE_NAMES['dct/vw-dq250-golf-gtd']!,
  car: null,
  layout: {
    kind: 'dct',
    desc: {
      id: 'dct/vw-dq250-golf-gtd',
      outputs: [{ centreMm: 80, deg: 220 }, { centreMm: 74, deg: 130 }],
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [13, 45], module: 2.5, faceWidth: 22, output: 0, cones: 3 },
        { teeth: [21, 43], module: 2.25, faceWidth: 20, output: 0, cones: 3 },
        { teeth: [33, 43], module: 2, faceWidth: 18, output: 0, cones: 3 },
        { teeth: [41, 37], module: 1.75, faceWidth: 17, output: 0 },
        { teeth: [35, 32], module: 2, faceWidth: 16, output: 1 },
        { teeth: [41, 31], module: 1.75, faceWidth: 15, output: 1, shares: 4 },
      ],
      reverse: { shares: 1, teeth: [27, 25, 48], output: 1, module: 2, faceWidth: 16, side: -1, cones: 2 },
      sleeves: [
        { id: '2-4', output: 0, front: 2, back: 4 },
        { id: '6-R', output: 1, front: 6, back: 'R' },
        { id: '1-3', output: 0, front: 1, back: 3 },
        { id: '5-N', output: 1, front: 5, back: null },
      ],
      sleeveWidth: 16,
      stack: [2, '2-4', 4, '6-R', 'R', 1, '1-3', 3, 5, '5-N'],
      clutches: { odd: { rIn: 74, rOut: 94, faces: 10, clampN: 5200 }, even: { rIn: 52, rOut: 72, faces: 12, clampN: 5800 } },
      final: { kind: 'helical', pinions: [17, 23], ring: 70, module: 2.5, helix: 20, faceWidth: 24, side: 1 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.46, 2.05, 1.3, 0.9, 0.91, 0.76], reverse: 3.99, ratedTorqueNm: 350, centreMm: null },
  verifyNote:
    'Будову взято з програми самонавчання VW 308: два концентричні мокрі зчеплення, K1 на суцільному валу з 1-ю, 3-ю, 5-ю й задньою, K2 на порожнистому з 2-ю, 4-ю й 6-ю; два вторинні вали (1–4 на першому, 5, 6 і задня на другому); окремий вал заднього ходу; спільні шестерні 1/R і 4/6; триконусні синхронізатори на 1–3, одноконусні на 4–6, двоконусний на задній; 350 Н·м. ' +
    'Передаточних чисел у програмі 308 немає. Числа 3,46 / 2,05 / 1,30 / 0,90 / 0,91 / 0,76 і дві головні передачі 4,12 (для 1–4) і 3,04 (для 5, 6 і задньої) — із вторинних джерел і не прив’язані до конкретного авто; з ETKA чи сервісними даними VW для Golf GTD ми їх не звірили. ' +
    'Задній хід 3,987 разом із цими ж числами передач (3,462 / 2,050 / 1,300 / 0,902 / 0,914 / 0,756) і головними 4,118 і 3,043 наводять каталоги коробок для Passat B6 2.0 TDI, але ми бачили лише їхні анотації в пошуку, а не самі сторінки; наші пари дають 3,99. ' +
    'Зубці, модулі, кути нахилу, міжосьові, кути валів, порядок шестерень уздовж валів, диски зчеплень і сила їх стиснення — наша реконструкція. Спільна шестерня 4/6 має 41 зубець: тоді 37/41 дає 0,90, а 31/41 дає 0,76, і друга пара доходить до свого вала зі зміщенням профілю. ' +
    'У Golf GTD стоїть потужніша версія EA288, якої в каталозі двигунів сайту немає: звук і лабораторія сторінки йдуть на 2.0 TDI EA288 на 150 к.с. (CRBC), тож моменти на перемиканнях менші, ніж у GTD.',
  sources: ['https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_851403_DSG.pdf', 'https://en.wikipedia.org/wiki/Direct-shift_gearbox'],
  unverified: ['ratios', 'finalDrive', 'reverse', 'teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'outputs', 'stack', 'sleeves', 'clutches', 'final.teeth', 'final.module'],
};

const PDK_718_GT4: GearboxRecord = {
  id: 'dct/porsche-718-cayman-gt4',
  name: GEARBOX_PAGE_NAMES['dct/porsche-718-cayman-gt4']!,
  // The 718 Cayman GT4's own gearbox: its DriveCar drives it in the overview, the drive and the lap.
  car: 'porsche-718-cayman-gt4',
  layout: {
    kind: 'dct',
    desc: {
      id: 'dct/porsche-718-cayman-gt4',
      outputs: [{ centreMm: 86, deg: 230 }, { centreMm: 76, deg: 130 }],
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [11, 43], module: 3, faceWidth: 26, output: 0, shift: [0.4, -0.4], cones: 3 },
        { teeth: [17, 39], module: 2.75, faceWidth: 24, output: 0, cones: 3 },
        { teeth: [26, 43], module: 2.25, faceWidth: 21, output: 0, cones: 2 },
        { teeth: [30, 39], module: 2.25, faceWidth: 19, output: 0, cones: 2 },
        { teeth: [25, 27], module: 2.5, faceWidth: 17, output: 1 },
        { teeth: [33, 29], module: 2.25, faceWidth: 16, output: 1 },
        { teeth: [41, 29], module: 2, faceWidth: 15, output: 1 },
      ],
      reverse: { shares: 1, teeth: [23, 20, 34], output: 1, module: 2.5, faceWidth: 18, side: -1, cones: 2 },
      sleeves: [
        { id: '2-4', output: 0, front: 2, back: 4 },
        { id: '6-R', output: 1, front: 6, back: 'R' },
        { id: '1-3', output: 0, front: 1, back: 3 },
        { id: '5-7', output: 1, front: 5, back: 7 },
      ],
      sleeveWidth: 18,
      stack: [2, '2-4', 4, 6, '6-R', 'R', 1, '1-3', 3, 5, '5-7', 7],
      clutches: { odd: { rIn: 78, rOut: 101, faces: 8, clampN: 7400 }, even: { rIn: 56, rOut: 76.5, faces: 10, clampN: 8000 } },
      final: {
        kind: 'bevel', teeth: [15, 59], module: 3.5, faceWidth: 30, shift: 0.4, side: 1,
        transfer: { teeth: [25, 23], module: 3.5, helix: 25, faceWidth: 24, side: 1 },
      },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.91, 2.29, 1.65, 1.3, 1.08, 0.88, 0.71], reverse: 3.55, ratedTorqueNm: null, centreMm: null, finalDrive: 3.62 },
  verifyNote:
    'Що сьома передача PDK у 718 Cayman GT4 коротша, 0,71 замість 0,62 в інших 718 з PDK, і що момент з PDK зростає до 430 Н·м, пише Porsche. ' +
    'Усі числа 3,91 / 2,29 / 1,65 / 1,30 / 1,08 / 0,88 / 0,71, задній хід 3,55 і загальну головну передачу 3,62 дають технічні дані Porsche для 718 Spyder з PDK — близнюка GT4 з тим самим двигуном на 309 кВт і тією самою коробкою. Окремого аркуша Porsche саме для GT4 з PDK ми не знайшли; форум власників наводить для нього ті самі числа. ' +
    'Як 3,62 ділиться на сталу пару й конічну, Porsche не пише: ми взяли сталу пару 23/25 = 0,92, як у восьмиступінчастій PDK, і конічну 59/15, що разом дають 3,62. ' +
    'Діаметри зчеплень 202 і 153 мм узято, як у PDK 991. Вали, зубці, модулі, кути нахилу, міжосьові й порядок шестерень — наша реконструкція.',
  sources: [
    'https://newsroom.porsche.com/pdf/cee4a944-8383-4aad-91ae-292679f36277',
    'https://newsroom.porsche.com/pdf/ff58c04d-0f94-4c82-a778-be44a0d82653',
    'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    'https://christophorus.porsche.com/en/2021/398/technique-pdk.html',
    'https://newsroom.porsche.com/dam/jcr:e1638451-d7dc-4f0e-a00d-b169cf342b86/2013_911_Technical_Specifications.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:1db20d79-c699-4911-831e-d9045d25157c/PAG_718_Spyder_PDK_EN.pdf',
    'https://rennlist.com/forums/718-gts-4-0-gt4-gt4rs-spyder-25th-anniversary/1291851-gt4rs-pdk-gear-ratios-published.html',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'outputs', 'stack', 'sleeves', 'clutches', 'final.teeth', 'final.module', 'final.shift', 'final.transfer'],
};

/**
 * The car and the engine each box of the page sits behind, for the heading, the sound and the lab. `car` is the shared
 * car id when the site has the car (the 911 T's record describes its manual; its PDK is the option Porsche lists beside
 * it), null when it has none yet.
 */
export interface DctCar {
  name: string;
  car: string | null;
  engine: string;
  /** Odd (0) or even (1): the clutch that carries reverse, as the maker states it. */
  reverseSide: 0 | 1;
  /** Clutch diameters as published, mm; null when estimated. */
  clutchMm: [number, number] | null;
}

export const DCT_CARS: Readonly<Record<string, DctCar>> = {
  dct: { name: 'Porsche 911 Carrera T (992)', car: 'porsche-911-carrera-t-992', engine: 'b6/porsche-992-carrera-3-0', reverseSide: 0, clutchMm: [221, 168] },
  'dct/vw-dq250-golf-gtd': { name: 'Volkswagen Golf GTD (Mk7)', car: null, engine: 'i4d/vw-20-tdi-ea288', reverseSide: 0, clutchMm: null },
  'dct/porsche-718-cayman-gt4': { name: 'Porsche 718 Cayman GT4 (2021)', car: 'porsche-718-cayman-gt4', engine: 'b6/porsche-718-gt4-4-0-pdk', reverseSide: 0, clutchMm: null },
};

// The article (stage K13). Two clutches, two input shafts, the odd and even halves, pre-selection and the clutch-to-
// clutch shift without a break in traction: research §8 (VW SSP 308, Porsche's PDK article, KAIST); a downshift needs
// a blip and an unprepared gear takes about 1.1 s: research §8 [В]; the "brap" of the ignition cut: research §18.3;
// wet against dry clutches: VW SSP 308 and SSP 390 (research §8); the cars: the records' sources.
const ARTICLE: GearboxArticle = {
  lead:
    'Коробка з двома зчепленнями — це дві механічні коробки в одному картері: одна з непарними передачами, друга з парними. Кожна має своє зчеплення, і поки одна везе авто, у другій уже ввімкнено наступну передачу. ' +
    'Перемикання — це не вихід у нейтраль, а обмін: одне зчеплення відпускає, друге стискає, і тяга не переривається. Volkswagen називає таку коробку DSG, Porsche — PDK.',
  how:
    'Двигун крутить кошик двох зчеплень. Зовнішнє (K1) з’єднує його із суцільним внутрішнім первинним валом, на якому сидять шестерні непарних передач і заднього ходу, внутрішнє (K2) — з порожнистим валом довкола нього з парними передачами. ' +
    'Далі все як у механічній коробці: шестерні постійно в зачепленні, вільні шестерні крутяться на вторинних валах, а муфти синхронізаторів з’єднують їх із валом. Але муфти рухає не водій, а гідравліка, і муфти обох половин можуть стояти ввімкненими одночасно. ' +
    'Блок керування вгадує наступну передачу: на 2-й він уже ввімкнув 3-тю, і непарний вал крутиться з її обертами при відкритому K1. Перемикання вгору: K1 стискається й перебирає момент, K2 відпускає, коли його момент доходить до нуля, далі K1 ковзає й тягне двигун до нових обертів. ' +
    'Щоб коробка вийшла коротшою, передачі розносять на два вторинні вали, а одна шестерня первинного вала може крутити дві передачі: у DQ250 спільні шестерні 1/R і 4/6. Задній хід іде через окремий вал заднього ходу.',
  sound:
    'Під час перемикання вгору на повному газу блок керування на мить зрізає запалювання, щоб двигун швидше скинув оберти: у вихлопі чути коротке «брап». ' +
    'Униз коробка сама піддає газу, як водій із підгазовкою. Якщо ж потрібна передача не підготовлена (несподіваний кікдаун через одну), спершу муфта мусить вийти й синхронізатор вирівняти оберти, тож пауза довша.',
  pros: [
    'Тяга не переривається: момент переходить з одного зчеплення на друге',
    'Перемикає за частки секунди й повторює це щоразу однаково',
    'Механічна будова: менше втрат, ніж у гідромеханічного автомата з гідротрансформатором',
  ],
  cons: [
    'Складна й дорога: два зчеплення, мехатроніка, гідравліка',
    'Передача через одну, на яку блок керування не чекав, вмикається помітно довше',
    'Рушання й повзання в заторі — ковзання зчеплення: сухі зчеплення гріються й зношуються, тому потужні коробки мають мокрі',
  ],
  cars: [
    'Porsche 911 Carrera T (992): восьмиступінчаста PDK',
    'Porsche 718 Cayman GT4: семиступінчаста PDK зі скороченою сьомою',
    'Volkswagen Golf GTD (Mk7): шестиступінчаста DSG DQ250 з мокрими зчепленнями',
    'Volkswagen Golf з DQ200: семиступінчаста DSG із сухими зчепленнями для двигунів до 250 Н·м',
  ],
};

export const DCT: GearboxPage = { id: 'dct', base: PDK_992, variants: [DQ250_GOLF_GTD, PDK_718_GT4], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(DCT, GEARBOX_DCT_EN, GEARBOX_DCT_ARTICLE_EN);
