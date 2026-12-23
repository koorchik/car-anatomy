// Page manual-transaxle, the two-shaft manual with the final drive and the differential in its case: Honda Civic
// Type R FK8 (the base), Porsche 911 Carrera T (992) with the seven-speed manual and Ford Focus RS Mk3 (variants).
//
// What is published (docs/gearbox-model.md, the manual-transaxle section):
// - Civic: 3.625 / 2.115 / 1.529 / 1.125 / 0.911 / 0.734, reverse 3.757, final drive 4.111 and the helical limited-slip
//   differential, from Honda Europe's 2017 release (primary). Honda's US release of 2017 gives sixth as 0.735 and reverse
//   as 3.758 (primary); the Civic Type R FL5 has the same set with a 3.842 final drive (Honda, primary).
// - 911 Carrera T: 3.91 / 2.29 / 1.58 / 1.18 / 0.94 / 0.79 / 0.62, reverse 3.55, final drive 3.56 and the 9.0 in
//   (229 mm) clutch, from Porsche's US technical specifications (primary).
// - Focus RS: 3.231 / 1.952 / 1.321 / 1.029 through a 4.063 final drive, 1.129 / 0.943 through a 2.955 one, and reverse as
//   the product 1.423 × 3.231 × 2.955, from Ford of Europe's technical specifications (primary).
//
// Reconstructed (ours): every tooth count, module, helix and centre distance. We read Honda Europe's figures as tooth
// ratios cut after three places rather than rounded, since Honda in the US prints 0.735 and 3.758 where it prints
// 0.734 and 3.757; the Civic's teeth give both (sixth 36/49 = 0.73469, reverse 3.7579). The final drive 18/74 shares
// its tooth sum 92 with the FL5's 19/73 = 3.842, so both run on one centre distance in one case. No single reverse
// idler between shafts 80 mm apart gives 3.757, so the Civic's reverse runs through a compound idler; so does the
// 911's, since a single idler reaches 3.55 at 85 mm only with a 1.5 mm module, too fine for 450 N·m (docs/gearbox-model.md). The 911's pairs reproduce Porsche's two places; its 9/32 crown wheel and pinion matches the 991 manual's
// 3.44 = 31/9. The Focus RS's MMT6 has two output shafts, each with its pinion on the one ring gear: 65/16 = 4.0625
// and 65/22 = 2.9545 give both of Ford's final drives with one 65-tooth ring. The record has one output shaft, as the
// GR Yaris's does (awd.ts), so fifth, sixth and reverse are toothed for their overall ratio over the first final drive
// (published.secondFinalDrive). Reverse is synchronised in the first three: Ford's by Motorsport Australia's
// recognition document 3-17-007 (reverse 4.60 there); the Civic's 3-21-001 marks none, one letter in a form the
// federation fills in itself, so ours stays until a Honda service manual settles it. Shaft positions, face widths,
// hands, the sleeves' order and the differential's place are layout estimates.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_MANUAL_TRANSAXLE_ARTICLE_EN, GEARBOX_MANUAL_TRANSAXLE_EN } from '../../i18n/en/gearbox-manual-transaxle.ts';
import { locale } from '../../i18n/locale.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';

const CIVIC_FK8: GearboxRecord = {
  id: 'manual-transaxle',
  name: GEARBOX_PAGE_NAMES['manual-transaxle']!,
  car: 'civic-type-r-fk8',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'manual-transaxle',
      centreMm: 80,
      // The countershaft behind and below the mainshaft, the differential further back on the front axle's line.
      outputDeg: 216,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [16, 58], module: 2, faceWidth: 22 },
        { teeth: [26, 55], module: 1.75, faceWidth: 20 },
        { teeth: [34, 52], module: 1.75, faceWidth: 18 },
        { teeth: [40, 45], module: 1.75, faceWidth: 17 },
        { teeth: [45, 41], module: 1.75, faceWidth: 16 },
        { teeth: [49, 36], module: 1.75, faceWidth: 15 },
      ],
      reverse: { teeth: [19, 34, 20, 42], module: 2.75, helix: 0, faceWidth: 18, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: '5-6', shaft: 'input', front: 5, back: 6 },
        { id: 'R', shaft: 'output', front: 'R', back: null },
      ],
      sleeveWidth: 18,
      final: { kind: 'helical', teeth: [18, 74], module: 2.5, faceWidth: 28, centreMm: 130, deg: 261 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.625, 2.115, 1.529, 1.125, 0.911, 0.734], reverse: 3.757, ratedTorqueNm: null, centreMm: null, finalDrive: 4.111 },
  verifyNote:
    'Передаточні числа 3,625 / 2,115 / 1,529 / 1,125 / 0,911 / 0,734, задній хід 3,757 і головна передача 4,111 — з технічних характеристик Honda Europe для Civic Type R 2017 року. ' +
    'Зубці, модулі, кути нахилу й міжосьові відстані — наша реконструкція. Honda Europe обрізає числа після третього знака, а не округлює: для того самого авто Honda у США дає шосту 0,735 і задній хід 3,758. Наші 36/49 = 0,73469 і 3,7579 дають обидва записи. ' +
    'Головну пару 18/74 підказує Civic Type R FL5 з головною передачею 3,842 = 73/19: сума зубців та сама (92), тож у тому самому картері обидві пари стоять на одній міжосьовій. ' +
    'Задній хід 3,757 не дає жодна пара через одну проміжну шестерню, що вміщується між валами за 80 мм, тож ми взяли подвійну проміжну шестерню (19 → 34 і 20 → 42). Чи має він синхронізатор, точно не відомо: у моделі він є, а картка, яку австралійська автоспортивна федерація склала на це авто, позначає, що немає. ' +
    'Міжосьова 80 мм, розташування валів, ширини вінців, напрям нахилу зубців, порядок муфт (1–2 на вторинному валу, 3–4 і 5–6 на первинному) і місце диференціала — оцінка.',
  sources: [
    'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
    'https://hondanews.com/en-US/honda-automobiles/releases/2023-honda-civic-type-r-specifications-features',
    'https://hondanews.com/en-US/honda-automobiles/releases/2017-civic-type-r-specifications-features',
    'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-21-001-honda-civic-typer-fk8.pdf',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.centreMm', 'final.deg'],
};

const PORSCHE_992_CARRERA_T: GearboxRecord = {
  id: 'manual-transaxle/porsche-911-carrera-t-992',
  name: GEARBOX_PAGE_NAMES['manual-transaxle/porsche-911-carrera-t-992']!,
  car: 'porsche-911-carrera-t-992',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'manual-transaxle/porsche-911-carrera-t-992',
      centreMm: 85,
      // The pinion shaft under the input shaft, which passes over the differential to the clutch.
      outputDeg: 180,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [11, 43], module: 3, faceWidth: 26, shift: [0.4, -0.4] },
        { teeth: [17, 39], module: 2.75, faceWidth: 24 },
        { teeth: [26, 41], module: 2.25, faceWidth: 22 },
        { teeth: [28, 33], module: 2.5, faceWidth: 20 },
        { teeth: [35, 33], module: 2.25, faceWidth: 18 },
        { teeth: [43, 34], module: 2, faceWidth: 17 },
        { teeth: [50, 31], module: 2, faceWidth: 16 },
      ],
      reverse: { teeth: [18, 25, 18, 46], module: 2.75, helix: 0, faceWidth: 18, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: '5-6', shaft: 'input', front: 5, back: 6 },
        { id: '7-R', shaft: 'output', front: 7, back: 'R' },
      ],
      sleeveWidth: 20,
      // −1: with the crank turning clockwise seen from its front (kinematics.ts) the car then moves forward.
      final: { kind: 'bevel', teeth: [9, 32], module: 6.5, faceWidth: 32, shift: 0.5, side: -1 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.91, 2.29, 1.58, 1.18, 0.94, 0.79, 0.62], reverse: 3.55, ratedTorqueNm: null, centreMm: null, finalDrive: 3.56 },
  verifyNote:
    'Передаточні числа 3,91 / 2,29 / 1,58 / 1,18 / 0,94 / 0,79 / 0,62, задній хід 3,55 і головна передача 3,56 — з технічних характеристик Porsche для 911 Carrera T із семиступінчастою механікою. ' +
    'Зубці, модулі, кути нахилу й міжосьова відстань — наша реконструкція, що відтворює кожне число до опублікованого знака. ' +
    'Головна пара 9/32 дає 3,556; механічна 911 покоління 991 мала головну передачу 3,44 = 31/9, тож ведуча шестерня на 9 зубців правдоподібна. ' +
    'Головна пара конічна, бо піввісі йдуть поперек валів коробки, але чи вона гіпоїдна, Porsche не пише; ми намалювали її прямозубою. ' +
    'Задній хід 3,55 через одну проміжну шестерню між валами за 85 мм дає лише дуже дрібний модуль, тож ми взяли подвійну проміжну шестерню (18 → 25 і 18 → 46). ' +
    'Міжосьова 85 мм, порядок муфт, ширини вінців і місце диференціала — оцінка.',
  sources: [
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://newsroom.porsche.com/dam/jcr:e1638451-d7dc-4f0e-a00d-b169cf342b86/2013_911_Technical_Specifications.pdf.PDF',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.shift', 'final.side'],
};

// The LuAZ-969M's box (stage V4b): the two-shaft box of the rear-engined Zaporozhets turned round to stand behind an
// engine ahead of the front axle, with a creeper and the rear drive's dog in a case of their own at the back. The
// published figures are the 969A's, from the chief designer's articles, the creeper's 7.2 beside them in the same table.
// Ukrainian Wikipedia prints the 969M's own to three places (3.8, 2.118, 1.409, 0.964, reverse 4.156, creeper 7.2), and
// the teeth are picked to give both sets: 36/17, 31/22 and 27/28 are the fractions behind those decimals.
const LUAZ_969M: GearboxRecord = {
  id: 'manual-transaxle/luaz-969m',
  name: GEARBOX_PAGE_NAMES['manual-transaxle/luaz-969m']!,
  car: 'luaz-969m',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'manual-transaxle/luaz-969m',
      centreMm: 76,
      // The pinion shaft under the input shaft, as in the 911's box.
      outputDeg: 180,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [10, 38], module: 3, faceWidth: 20, shift: [0.45, -0.45] },
        { teeth: [17, 36], module: 2.75, faceWidth: 18 },
        { teeth: [22, 31], module: 2.75, faceWidth: 17 },
        { teeth: [28, 27], module: 2.5, faceWidth: 16 },
      ],
      reverse: { teeth: [18, 29, 19, 49], module: 2, helix: 0, faceWidth: 14, side: 1, engage: 'dog' },
      crawler: { teeth: [10, 72], module: 1.75, faceWidth: 18, shift: [0.45, -0.45] },
      sleeves: [
        { id: 'R', shaft: 'output', front: null, back: 'R' },
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: 'L', shaft: 'output', front: null, back: 'L' },
      ],
      sleeveWidth: 18,
      final: { kind: 'bevel', teeth: [8, 33], module: 4.5, faceWidth: 24, shift: 0.55, side: 1 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.8, 2.12, 1.41, 0.96], reverse: 4.15, crawler: 7.2, ratedTorqueNm: null, centreMm: null, finalDrive: 4.125 },
  verifyNote:
    'Передаточні числа 3,8 / 2,12 / 1,41 / 0,96, задній хід 4,15 і головна передача 4,125 — зі статей головного конструктора ЛуАЗ Л. Переля (1975, 1978). Вони описують коробку ЛуАЗ-969А, яку успадкував ЛуАЗ-969М. ' +
    'Для самого ЛуАЗ-969М українська Вікіпедія наводить ті самі передачі точніше, 2,118 / 1,409 / 0,964, задній хід 4,156 і знижувальну 7,2, але заводського джерела саме для нього ми не знайшли. ' +
    'Зубці, модулі, кути нахилу й міжосьова відстань — наша реконструкція, що дає ці числа. ' +
    'У справжній коробці знижувальна передача має кілька зачеплень у власному картері позаду; скільки там зубців, не опубліковано, тож у моделі це одна пара 10/72 з тим самим числом. ' +
    'За описом синхронізатори є на всіх чотирьох передачах, а задній хід і знижувальну вмикають без них, стоячи. ' +
    'Головну пару справжнього авто зроблено зі спіральними зубцями, ми намалювали її прямозубою. ' +
    'Ще множать момент колісні редуктори 1,294: вони стоять біля маточин, тож у числах коробки їх немає, але швидкості в таблиці їх ураховують. ' +
    'Порядок муфт, ширини вінців і місце диференціала — оцінка.',
  sources: ['https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969%D0%9C'],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'crawler', 'sleeves', 'final.teeth', 'final.module', 'final.shift', 'final.side'],
};

const FORD_FOCUS_RS_MK3: GearboxRecord = {
  id: 'manual-transaxle/ford-focus-rs-mk3',
  name: GEARBOX_PAGE_NAMES['manual-transaxle/ford-focus-rs-mk3']!,
  car: 'ford-focus-rs-mk3',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'manual-transaxle/ford-focus-rs-mk3',
      centreMm: 82,
      outputDeg: 216,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [13, 42], module: 2.75, faceWidth: 24, shift: [0.3, -0.3] },
        { teeth: [21, 41], module: 2.5, faceWidth: 22 },
        { teeth: [28, 37], module: 2.25, faceWidth: 20 },
        { teeth: [34, 35], module: 2.25, faceWidth: 18 },
        // On the second output shaft in the real box: 1.129 × 2.955 / 4.063 and 0.943 × 2.955 / 4.063.
        { teeth: [28, 23], module: 2.75, faceWidth: 17 },
        { teeth: [35, 24], module: 2.5, faceWidth: 16 },
      ],
      // 1.423 × 3.231 × 2.955 / 4.063 = 3.344.
      reverse: { teeth: [17, 30, 19, 36], module: 2.75, helix: 0, faceWidth: 20, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: '5-6', shaft: 'input', front: 5, back: 6 },
        { id: 'R', shaft: 'output', front: 'R', back: null },
      ],
      sleeveWidth: 18,
      final: { kind: 'helical', teeth: [16, 65], module: 3, faceWidth: 30, centreMm: 130, deg: 261 },
      meshEfficiency: 0.99,
    },
  },
  published: {
    ratios: [3.231, 1.952, 1.321, 1.029, 1.129, 0.943],
    reverse: 4.598,
    ratedTorqueNm: null,
    centreMm: null,
    finalDrive: 4.063,
    secondFinalDrive: { ratio: 2.955, speeds: [5, 6, 'R'] },
  },
  verifyNote:
    'Передаточні числа 3,231 / 1,952 / 1,321 / 1,029 / 1,129 / 0,943, дві головні передачі 4,063 і 2,955 та задній хід 1,423 × 3,231 — з технічних характеристик Ford of Europe для Focus RS. ' +
    'П’ята, шоста й задній хід ідуть через другу головну передачу, 2,955, тож у справжній коробці два вторинні вали, кожен зі своєю ведучою шестернею на спільному веденому колесі. Обидва числа дає одне колесо на 65 зубців: 65/16 = 4,063 і 65/22 = 2,955. ' +
    'Тут вторинний вал один, а п’ята, шоста й задній хід дістали зубці, що з першою головною передачею дають те саме загальне число. ' +
    'Зубці, модулі, кути нахилу, міжосьова 82 мм, розташування валів, ширини вінців, порядок муфт, подвійна проміжна шестерня заднього ходу (17 → 30 і 19 → 36) і місце диференціала — наша реконструкція.',
  sources: [
    'https://web.archive.org/web/20220323235442/https://media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Focus%20RS/FocusRS_TechnicalSpecifications_EU.pdf',
    'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-17-007-ford-focus-rs.pdf',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.centreMm', 'final.deg'],
};

// The article (stage K6a-geom). The layout, one mesh per speed and no direct drive: research §3.1; the helical final
// drive of a transverse box and the bevel one of a longitudinal box: research §13; loaded meshes whine and an unloaded
// direct drive does not: research §18.1; the cars: the records' sources (Honda Europe, Honda US for the FL5, Porsche, Ford);
// the ZAZ-1102 Tavria's MeMZ-245 with its gearbox ratios and final drive in one table: the plant's data, build-order
// document («Що відкладено»).
const ARTICLE: GearboxArticle = {
  lead:
    'Двовальна механічна коробка стоїть там, де двигун і ведучі колеса поруч: збоку від поперечного двигуна переднопривідного авто або біля ведучої осі задньомоторного авто. ' +
    'У ній лише два вали, первинний і вторинний, а головна передача й диференціал лежать у тому самому картері, тож з коробки одразу виходять піввісі до коліс.',
  how:
    'Кожна передача — одна пара шестерень: одна на первинному валу, друга на вторинному, і число передачі — це відношення їхніх зубців. ' +
    'Як і в коробці з проміжним валом, усі пари постійно в зачепленні, а одна з шестерень кожної пари крутиться на своєму валу вільно, доки муфта синхронізатора не з’єднає її з валом. ' +
    'Муфти стоять на обох валах: шестерню низької передачі на первинному валу роблять малою, просто на самому валу, тож вільною буває її пара на вторинному. ' +
    'Шестерня на кінці вторинного вала з боку двигуна постійно крутить ведене колесо головної передачі на корпусі диференціала. У поперечній коробці це косозуба циліндрична пара, а коли вали коробки йдуть уздовж авто, як у Porsche 911, — конічна пара, бо піввісі йдуть поперек. ' +
    'Тому в будь-якій передачі світяться дві пари: пара передачі й головна. Прямої передачі тут немає. Задній хід іде через проміжну шестерню, яка розвертає напрям.',
  sound:
    'Шестерні передач косозубі, тож пари тихіші за прямозубі. Завивають переважно навантажені зачеплення, а тут навантажені завжди дві пари, і тихої прямої передачі, як у коробці з проміжним валом, немає. ' +
    'Завивання шестерень чути в режимі «В авто», демонстрація «Звук зубців».',
  pros: [
    'Кожна передача проходить одне зачеплення, а не два, як непряма в коробці з проміжним валом',
    'Коробка, головна передача й диференціал в одному картері: ні кардана, ні окремого моста',
    'Пасує поперечному двигуну з переднім приводом і задньомоторному авто',
  ],
  cons: [
    'Прямої передачі немає: навіть на найвищій момент іде через дві пари',
    'Головну передачу не поміняти окремо від коробки, вона в тому самому картері',
    'Поперечний двигун разом із коробкою мусить уміститися між колесами, тож шість передач на двох валах — це вже тісно',
  ],
  cars: [
    'Honda Civic Type R (FK8), 2017–2021: шість передач, гвинтовий самоблок',
    'Honda Civic Type R (FL5): той самий набір шестерень з головною передачею 3,842',
    'Porsche 911 Carrera T (992): сім передач, конічна головна пара',
    'Ford Focus RS Mk3: шість передач, дві ведучі шестерні на одному веденому колесі, а далі ще й привід на задню вісь',
    'ЗАЗ-1102 «Таврія»: поперечний МеМЗ-245, коробка з головною передачею в одному картері',
    'ЛуАЗ-969М: двигун перед передньою віссю, чотири передачі, а ще знижувальна 7,2 для бездоріжжя',
  ],
};

export const MANUAL_TRANSAXLE: GearboxPage = { id: 'manual-transaxle', base: CIVIC_FK8, variants: [PORSCHE_992_CARRERA_T, LUAZ_969M, FORD_FOCUS_RS_MK3], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(MANUAL_TRANSAXLE, GEARBOX_MANUAL_TRANSAXLE_EN, GEARBOX_MANUAL_TRANSAXLE_ARTICLE_EN);
