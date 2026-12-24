// The card of each system of the car in focus (the whole-car plan, what the visitor sees, item 3): what it is in two or
// three sentences and the key figures from its section's data, the same records the section's page reads. A figure
// resting on a field the record marks unverified says so. Every text goes through t(); the English is in en/car.ts.

import { awdCarById } from '../../data/awd-cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { DEG_PER_RAD } from '../../shared/units.ts';
import type { ChassisCar } from '../../suspension/car-chassis.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import { engineFacts } from '../../data/engines.ts';
import { oilMark } from '../../data/stated-systems.ts';
import { gearboxById } from '../../data/gearboxes.ts';
import { gearboxSpec } from '../../drivetrain/catalogue.ts';
import type { DifferentialDef } from '../../drivetrain/spec.ts';
import { systemsOf } from '../../engine/systems-spec.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import { brakeWords } from '../../scene/car/car-brakes.ts';
import { SPLIT_KNUCKLE_DEFAULTS } from '../../suspension/templates/macpherson.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import type { PartInfo } from '../../scene/parts-info.ts';
import { CAR_SYSTEMS, type CarSystem } from '../../vehicle/car-systems.ts';
import { radiatorFarFromEngine, tankAhead } from '../../vehicle/packaging.ts';
import { parseTyreSize, rollingRadiusM } from '../../vehicle/tyre-size.ts';
import { measuredOnNote } from './measured-on.ts';

export interface SystemCard {
  /** The chip's and the card's name. */
  name: string;
  /** A few words about this car's one, after the name in the pointer's hint: "manual, 6-speed". */
  kind: string | null;
  /** Two or three sentences. */
  text: string;
  /** Key figures: a label and its value, as markup (escaped). */
  rows: Array<[string, string]>;
  /** What the figures rest on, when some are estimates or not published. */
  note: string | null;
}

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
/** A ratio to as many places as it was published with, two to three. */
const ratio = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 3, minimumFractionDigits: 2 });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A figure the model estimates, not one from a source. */
const estimate = (value: string): string => t('{value} (оцінка)', { value });
/** An anti-roll bar of the car: its size where a document gives one. */
function barText(chassis: ChassisCar, side: 'front' | 'rear'): string {
  if (!chassis.antiRollBars[side]) return t('немає');
  const size = chassis.barSizes?.[side];
  if (!size) return t('є');
  const mm = num(size.mm, Number.isInteger(size.mm) ? 0 : 1);
  return size.wallMm ? t('{mm} мм, трубчастий', { mm }) : t('{mm} мм', { mm });
}

/** The chips' names, in the plan's words. */
export const systemName = (system: CarSystem): string =>
  ({
    engine: t('Двигун'),
    gearbox: t('Зчеплення й коробка'),
    'final-drive': t('Головна передача й диференціал'),
    halfshafts: t('Піввісі'),
    'front-suspension': t('Передня підвіска'),
    'rear-suspension': t('Задня підвіска'),
    steering: t('Кермо'),
    wheels: t('Колеса й шини'),
    brakes: t('Гальмівна система'),
    exhaust: t('Вихлоп'),
    oil: t('Олива'),
    cooling: t('Охолодження'),
    fuel: t('Паливо'),
    air: t('Повітря'),
    body: t('Кузов'),
  })[system];

const DIFFERENTIAL: Record<DifferentialDef['kind'], () => string> = {
  open: () => t('вільний'),
  plate: () => t('дисковий самоблок'),
  torsen: () => t('самоблок Torsen'),
  helical: () => t('гвинтовий самоблок'),
  viscous: () => t('в’язкісна муфта'),
  locked: () => t('заблокований'),
  coupling: () => t('керована муфта'),
};

const SUSPENSION: Record<string, () => string> = {
  macpherson: () => t('стійка Макферсон'),
  multilink: () => t('багатоважільна'),
  'double-wishbone': () => t('подвійні поперечні важелі'),
  'semi-trailing': () => t('косі важелі'),
};

const SUMP: Record<string, () => string> = {
  wet: () => t('мокрий картер'),
  baffled: () => t('картер з перегородками'),
  'integrated-dry': () => t('інтегрований сухий картер'),
  dry: () => t('сухий картер з окремим баком'),
};

/** How the oil gets back to the pump in each sump, in the words of the oil page's article (src/ui/sump/article.ts). */
const OIL_TEXT: Record<string, () => string> = {
  wet: () =>
    t('Олива стікає в піддон під колінвалом, а насос бере її звідти через забірник. На довгому повороті чи під час гальмування олива хлюпає до стінки піддона, і забірник може хапнути повітря: що з цього виходить на треку, показує сторінка оливи.'),
  baffled: () =>
    t('Олива стікає в піддон, а забірник стоїть у коробі з дверцятами, що відкриваються лише всередину, тож на повороті олива лишається біля нього. Як довго короб утримує оливу, показує сторінка оливи.'),
  'integrated-dry': () =>
    t('Олива лишається в самому двигуні, але окремі ступені насоса відкачують її з головок і картера до камери, де з неї виходить повітря, і насос тиску бере її звідти. Що з нею відбувається на поворотах треку, показує сторінка оливи.'),
  dry: () =>
    t('Ступені відкачування одразу забирають оливу з мілкого піддона в окремий бак, а насос тиску бере її з дна бака, тож нахил йому не страшний. Що з нею відбувається на поворотах треку, показує сторінка оливи.'),
};

const FUEL: Record<string, () => string> = {
  carburettor: () => t('карбюратор'),
  mechanical: () => t('механічне впорскування'),
  port: () => t('впорскування у впускні канали'),
  direct: () => t('безпосереднє впорскування'),
  dual: () => t('впорскування в канали й у циліндри'),
};

/** Built once per car: the figures do not change while the car is shown. */
export function systemCards(car: CarRecord, assembly: CarAssembly): Record<CarSystem, SystemCard> {
  const spec = assembly.engine.spec;
  const facts = engineFacts(car.engine);
  const systems = systemsOf(spec);
  const drive = DRIVE_CARS[car.id];
  const chassis = CHASSIS_CARS[car.id];
  const record = car.gearbox ? gearboxById(car.gearbox) : undefined;
  const box = record ? gearboxSpec(record) : null;
  const anchors = assembly.anchors();
  const transverse = car.mount.axis === 'transverse';
  // A rear engine (the 911) turns several texts round: the gearbox ahead of the engine, the radiators a car's length
  // away, the intercoolers under the engine lid, the tank in the nose.
  const rearward = car.mount.axis === 'longitudinal' && car.mount.front === 'rearward';
  const packaging = car.packaging;
  const farRadiator = radiatorFarFromEngine(car);
  const rearIntercooler = packaging?.intercooler ? packaging.intercooler.at[0] < -car.body.wheelbaseM : false;
  // One intercooler lying on the engine under the bonnet's scoop (the WRX STI's), as the assembly draws it.
  const topIntercooler = assembly.intercooler?.overEngine ?? false;
  const frontTank = tankAhead(car);
  // A gearbox without a final drive sends the power on by a propshaft to a separate rear axle (the E30, stage C8a).
  const axle = assembly.axleModel;
  // Four-wheel drive: a centre unit behind the transaxle and a propshaft to the rear axle (the WRX STI, stage C8b).
  const awd = assembly.awdModel ? awdCarById(car.id) : undefined;
  const card = (system: CarSystem, kind: string | null, text: string, rows: Array<[string, string]> = [], note: string | null = null): SystemCard => ({
    name: system === 'halfshafts' && (axle || awd) ? t('Кардан і піввісі') : systemName(system),
    kind,
    text,
    rows,
    note,
  });

  // ---- Engine ----
  const litres = num(assembly.engine.displacementCc / 1000, 1);
  const power = facts?.powerHp ? (facts.powerRpm ? t('{hp} к. с. при {rpm} об/хв', { hp: num(facts.powerHp), rpm: num(facts.powerRpm) }) : t('{hp} к. с.', { hp: num(facts.powerHp) })) : null;
  const torque = facts?.torqueNm ? (facts.torqueRpm ? t('{nm} Н·м при {rpm} об/хв', { nm: num(facts.torqueNm), rpm: num(facts.torqueRpm) }) : t('{nm} Н·м', { nm: num(facts.torqueNm) })) : null;
  const engineRows: Array<[string, string]> = [
    [t('Робочий об’єм'), t('{litres} л, циліндрів: {n}', { litres, n: spec.cylinders })],
    ...(power ? [[t('Потужність'), power] as [string, string]] : []),
    ...(torque ? [[t('Момент'), torque] as [string, string]] : []),
    [t('Як стоїть'), transverse ? t('поперек, колінвал уздовж осі коліс') : t('уздовж, колінвал уздовж авто')],
  ];
  const engine = card(
    'engine',
    [facts?.engineCode, facts?.powerHp ? t('{hp} к. с.', { hp: num(facts.powerHp) }) : null].filter(Boolean).join(', ') || null,
    transverse
      ? t('Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть поперек, тож коробка прикручена збоку, на одній лінії з колінвалом, і весь силовий агрегат уміщується між передніми колесами, звільняючи салон.')
      : rearward
        ? t('Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж за задньою віссю, шківом назад, а коробка прикручена перед ним, між задніми колесами, на одній лінії з колінвалом.')
        : t('Той самий двигун, що на його сторінці, у тому самому масштабі. Він стоїть уздовж, а коробка прикручена позаду нього, на одній лінії з колінвалом.'),
    engineRows,
  );

  // ---- Gearbox and final drive ----
  const ratios = record?.published.ratios ?? [];
  const manual = box ? box.kind === 'layshaft' || box.kind === 'transaxle' : true;
  const speeds = ratios.length || null;
  const gearbox = card(
    'gearbox',
    speeds
      ? manual
        ? t('механічна, {n}-ступенева', { n: speeds })
        : box?.kind === 'dct'
          ? t('з двома зчепленнями, {n}-ступенева', { n: speeds })
          : t('автоматична, {n}-ступенева', { n: speeds })
      : null,
    box?.kind === 'dct'
      ? t('Маховик крутить кошик двох мокрих зчеплень у картері коробки: одне веде вал непарних передач, друге — вал парних. Поки одне везе авто, на другому валу вже ввімкнено наступну передачу, тож перемикання — це лише перехід з одного зчеплення на інше, без розриву тяги. Головна пара й диференціал у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.')
      : box?.kind === 'transaxle'
      ? t('Зчеплення сидить на маховику, за ним двовальна коробка: первинний вал від зчеплення, вторинний поруч. Головна пара й диференціал стоять у тому самому картері, тож від коробки одразу йдуть піввісі до коліс.')
      : axle
        ? t('Зчеплення сидить на маховику, за ним коробка з проміжним валом. Головної передачі в ній немає: з фланця на її хвості обертання йде карданом до заднього моста.')
        : t('Зчеплення сидить на маховику, за ним коробка передач, від якої обертання йде далі до ведучих коліс.'),
    [
      ...(ratios.length ? [[t('Передатні числа'), ratios.map(ratio).join(' · ')] as [string, string]] : []),
      ...(record?.published.reverse ? [[t('Задній хід'), ratio(record.published.reverse)] as [string, string]] : []),
      ...(record ? [[t('Коробка'), escapeHtml(record.name)] as [string, string]] : []),
    ],
  );
  const finalRatio = drive?.finalDrive.ratio ?? record?.published.finalDrive ?? null;
  const diff = drive?.differential;
  // A plate differential's locking value under power, when the record has it from a source (the E30's 25 %).
  // What describes each kind of lock; a figure the record leaves out is one its maker does not publish.
  type LockField = 'lockDrive' | 'lockCoast' | 'preloadNm' | 'tbr';
  const lockFields: readonly LockField[] = diff?.kind === 'plate' ? ['lockDrive', 'lockCoast', 'preloadNm'] : diff?.kind === 'helical' || diff?.kind === 'torsen' ? ['tbr', 'preloadNm'] : [];
  const known = (field: LockField): boolean => (diff as Partial<Record<LockField, number>> | undefined)?.[field] !== undefined && !drive?.unverified.includes(`differential.${field}`);
  const lockShare = diff?.kind === 'plate' && diff.lockDrive !== undefined && known('lockDrive') ? diff.lockDrive : null;
  // And under engine braking, which its maker may publish too (the 718 GT4's 37 %).
  const coastShare = diff?.kind === 'plate' && diff.lockCoast !== undefined && known('lockCoast') ? diff.lockCoast : null;
  const teeth = drive?.finalDrive.teeth && !drive.unverified.includes('finalDrive.teeth') ? drive.finalDrive.teeth : null;
  const finalDrive = card(
    'final-drive',
    diff ? DIFFERENTIAL[diff.kind]() : null,
    diff?.kind === 'helical' || diff?.kind === 'torsen'
      ? t('Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю на повороті. Гвинтовий самоблок тертям своїх косозубих сателітів передає більше моменту колесу, що тримає дорогу краще. Колесо в повітрі опору не чинить, і тоді його тримає лише попереднє стиснення самоблока.')
      : axle && diff?.kind === 'plate'
        ? t('Головна передача стоїть в окремому картері заднього моста: ведуча шестерня на фланці кардана крутить велике ведене колесо й ще раз зменшує оберти. Диференціал у веденому колесі дає колесам крутитися з різною швидкістю на повороті, а дисковий самоблок завдяки тертю в пакетах дисків подає більше моменту колесу, яке краще тримається дороги.')
        : t('Остання пара шестерень зменшує оберти ще раз перед колесами, а диференціал дає колесам крутитися з різною швидкістю на повороті.'),
    [
      ...(finalRatio ? [[t('Головна передача'), ratio(finalRatio)] as [string, string]] : []),
      ...(teeth ? [[t('Зубці головної передачі'), t('{crown} : {pinion}', { crown: teeth[1], pinion: teeth[0] })] as [string, string]] : []),
      ...(diff ? [[t('Диференціал'), DIFFERENTIAL[diff.kind]()] as [string, string]] : []),
      ...(lockShare !== null ? [[t('Блокування під тягою'), t('{pct} %', { pct: num(lockShare * 100) })] as [string, string]] : []),
      ...(coastShare !== null ? [[t('Блокування під час гальмування двигуном'), t('{pct} %', { pct: num(coastShare * 100) })] as [string, string]] : []),
    ],
    // Only what the record itself holds as an estimate: an open differential has nothing to publish.
    lockFields.every(known)
      ? null
      : lockShare === null
        ? t('Коефіцієнт блокування й попереднє стиснення самоблока виробник не публікує.')
        : coastShare === null
          ? t('Блокування під час гальмування двигуном і попереднього стиснення самоблока виробник не публікує.')
          : t('Попереднє стиснення самоблока виробник не публікує.'),
  );

  // ---- Halfshafts: inner joint to wheel centre, both sides ----
  const end = car.drive === 'rwd' ? 'rear' : 'front';
  const shaftMm = (side: 'left' | 'right'): number | null => {
    const inner = anchors[`${end}.${side}.diffOutput`];
    const wheel = anchors[`${end}.${side}.wheelCentre`];
    return inner && wheel ? inner.distanceTo(wheel) * 100 : null;
  };
  const left = shaftMm('left');
  const right = shaftMm('right');
  const estimatedShafts = drive?.unverified.includes('driveline.diffOutputs') ?? true;
  const shaftValue = (mm: number): string => (estimatedShafts ? estimate(t('{mm} мм', { mm: num(mm) })) : t('{mm} мм', { mm: num(mm) }));
  const shaftRows: Array<[string, string]> = [...(left !== null ? [[t('Ліва, від шарніра до колеса'), shaftValue(left)] as [string, string]] : []), ...(right !== null ? [[t('Права, від шарніра до колеса'), shaftValue(right)] as [string, string]] : [])];
  // The propshaft as drawn: from the gearbox's flange over the centre bearing to the pinion's flange.
  const prop = axle?.layout;
  const span = (a: readonly number[], b: readonly number[]): number => Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
  const propRows: Array<[string, string]> = prop
    ? [
        [t('Кардан, від фланця коробки до фланця головної передачі'), estimate(t('{m} м', { m: num(span(prop.flange, prop.bearing) + span(prop.bearing, prop.centreJoint) + span(prop.centreJoint, prop.rearJoint) + span(prop.rearJoint, prop.pinionFlange), 2) }))],
        [t('Кут кожного карданного шарніра'), estimate(`${num(prop.angles[0] * DEG_PER_RAD, 1)}°`)],
      ]
    : [];
  const halfshafts = card(
    'halfshafts',
    prop ? t('кардан із проміжною опорою') : left !== null && right !== null && Math.abs(left - right) < 5 ? t('однакової довжини') : null,
    prop
      ? t('Кардан передає обертання від коробки до заднього моста. Спереду гумова еластична муфта гасить ривки, посередині вал тримає проміжна опора, а два карданні шарніри дають йому згинатися. Карданний шарнір крутить вал нерівномірно, але два однакові кути з вилками в одній площині цю нерівномірність гасять. Від диференціала до задніх коліс ідуть піввісі з шарнірами рівних кутових швидкостей.')
      : transverse
        ? t('Вали від диференціала до коліс, з шарнірами рівних кутових швидкостей на обох кінцях: внутрішній дає валу ходити разом із підвіскою, зовнішній ще й повертатися з колесом. Диференціал стоїть не посередині, тож без проміжного вала піввісі були б різної довжини, а різні кути шарнірів смикали б кермо під газом.')
        : t('Вали від диференціала до коліс, з шарнірами рівних кутових швидкостей на обох кінцях: вони дають валу ходити разом із підвіскою.'),
    [...propRows, ...shaftRows],
    prop
      ? t('Будову кардана взято з каталогу запчастин BMW, а де стоять опора, шарніри й фланці, оцінено за тим, де стоять двигун, коробка й задній міст.')
      : estimatedShafts
        ? t('Де саме стоять внутрішні шарніри, виробник не публікує: їх виведено з того, де стоїть коробка.')
        : null,
  );

  // ---- Four-wheel drive: the gearbox with the front final drive, three differentials, the propshaft ----
  const fourWheel = awd
    ? (() => {
        const front = awd.centre.frontShare;
        const pct = (share: number): string => num(share * 100);
        const centreKind = front === 0.5 ? t('конічний') : t('планетарний');
        const gearboxCard = card(
          'gearbox',
          gearbox.kind,
          t('Зчеплення сидить на маховику, за ним двовальна коробка. У тому самому картері стоїть передня головна пара з диференціалом, тож від коробки йдуть піввісі до передніх коліс, а з її хвоста обертання йде через міжосьовий диференціал карданом до заднього моста.'),
          gearbox.rows,
        );
        const finalCard = card(
          'final-drive',
          t('три диференціали'),
          t('Диференціалів три. Передній стоїть у картері коробки, задній — в окремому картері заднього моста, а міжосьовий за коробкою ділить момент між осями: його шестерні дають передній осі {front} %, задній {rear} %. Як і диференціали в мостах, він дає валам крутитися з різною швидкістю, тож на повороті трансмісія не закручується. Самоблоки подають більше моменту туди, де зчеплення краще.', { front: pct(front), rear: pct(1 - front) }),
          [
            [t('Головна передача'), awd.rear.finalDrive.pairs ? t('{front} спереду, {transfer} × {own} ззаду', { front: ratio(awd.front.finalDrive.ratio), transfer: ratio(awd.rear.finalDrive.pairs.transfer), own: ratio(awd.rear.finalDrive.pairs.own) }) : awd.front.finalDrive.ratio === awd.rear.finalDrive.ratio ? t('{ratio} спереду й ззаду', { ratio: ratio(awd.front.finalDrive.ratio) }) : t('{front} спереду, {rear} ззаду', { front: ratio(awd.front.finalDrive.ratio), rear: ratio(awd.rear.finalDrive.ratio) })],
            [t('Розподіл моменту між осями'), t('{front} : {rear}', { front: pct(front), rear: pct(1 - front) })],
            [t('Передній диференціал'), DIFFERENTIAL[awd.front.differential.kind]()],
            [t('Міжосьовий диференціал'), awd.centre.lock ? t('{kind}, з блокуванням', { kind: centreKind }) : centreKind],
            [t('Задній диференціал'), DIFFERENTIAL[awd.rear.differential.kind]()],
          ],
          awd.unverified.includes('centre.lock')
            ? t('Коефіцієнтів блокування самоблоків і моментів проміжних рівнів міжосьового диференціала виробник не публікує, тож у моделі це наші оцінки.')
            : t('Коефіцієнтів блокування самоблоків виробник не публікує.'),
        );
        // The propshaft as drawn: from the centre unit over the record's bearing to the rear pinion's flange.
        const line = [assembly.awdCentrePoint(), ...awd.driveline.propshaft!.points.slice(1)];
        const propM = line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1], p[2] - line[i - 1]![2]) : 0), 0);
        const axleShaft = (which: 'front' | 'rear'): number | null => {
          const inner = anchors[`${which}.left.diffOutput`];
          const wheel = anchors[`${which}.left.wheelCentre`];
          return inner && wheel ? inner.distanceTo(wheel) * 100 : null;
        };
        const [frontShaft, rearShaft] = [axleShaft('front'), axleShaft('rear')];
        const shaftCard = card(
          'halfshafts',
          t('кардан і чотири піввісі'),
          t('Кардан передає обертання від міжосьового диференціала за коробкою до заднього моста: посередині його тримає проміжна опора, а карданні шарніри дають валу згинатися. До всіх чотирьох коліс ідуть піввісі з шарнірами рівних кутових швидкостей: передні від диференціала в коробці, задні від заднього моста.'),
          [
            [t('Кардан, від міжосьового до головної передачі заднього моста'), estimate(t('{m} м', { m: num(propM, 2) }))],
            ...(frontShaft !== null ? [[t('Передні піввісі, від шарніра до колеса'), estimate(t('{mm} мм', { mm: num(frontShaft) }))] as [string, string]] : []),
            ...(rearShaft !== null ? [[t('Задні піввісі, від шарніра до колеса'), estimate(t('{mm} мм', { mm: num(rearShaft) }))] as [string, string]] : []),
          ],
          t('Розмірів кардана, розташування його опори й шарнірів, а також внутрішніх шарнірів піввісей виробник не публікує: усе це оцінено за тим, де стоять коробка й мости.'),
        );
        return { gearbox: gearboxCard, 'final-drive': finalCard, halfshafts: shaftCard };
      })()
    : null;

  // ---- Suspension, steering, wheels, brakes ----
  const front = car.suspension?.front;
  const rear = car.suspension?.rear;
  const split = chassis?.front.layout === 'macpherson' && chassis.front.knuckle !== 'plain' ? chassis.front.knuckle : null;
  const frontKind = front ? (split === 'dual-axis' ? t('стійка Макферсон з розщепленою віссю повороту') : (SUSPENSION[front]?.() ?? front)) : null;
  const frontRows: Array<[string, string]> = [];
  if (frontKind) frontRows.push([t('Тип'), frontKind]);
  if (split) {
    frontRows.push(
      [t('Плече осі повороту на висоті центра колеса'), t('звичайна стійка {plain} мм, розщеплені осі {split} мм', { plain: '60–80', split: '20–40' })],
      [t('У моделі'), estimate(t('{mm} мм', { mm: num(SPLIT_KNUCKLE_DEFAULTS[split].kingpinOffsetM * 1000) }))],
    );
  }
  if (chassis) frontRows.push([t('Стабілізатор'), barText(chassis, 'front')]);
  const frontSuspension = card(
    'front-suspension',
    frontKind,
    split
      ? t('У звичайної стійки колесо повертається разом з усією стійкою навколо лінії від верхньої опори до кульової опори, і ця лінія проходить далеко від колеса. Тут поворотний кулак крутиться на власній осі в носії, а стійка лишається нерухомою. Вісь повороту стоїть ближче до середини колеса, тож тяга під газом менше смикає кермо.')
      : car.drive === 'rwd'
        ? t('Підвіска передніх коліс: геометрія та сама, що на сторінці підвісок. Колеса тут лише кермують, піввісей до них немає.')
        : t('Підвіска передніх коліс разом із піввісями: геометрія та сама, що на сторінці підвісок.'),
    frontRows,
    split ? t('Плече звичайної стійки взято з патенту Honda US8205900B1, розщеплених осей з того самого патенту (30–40 мм) і з даних Ford про RevoKnuckle (20–30 мм). Свого числа для Civic Type R Honda не публікує.') : null,
  );
  const rearKind = rear ? (SUSPENSION[rear]?.() ?? rear) : null;
  const rearSuspension = card(
    'rear-suspension',
    rearKind,
    rear === 'multilink'
      ? t('Кожне колесо тримають кілька окремих тяг, і кожна задає свій рух: одні тримають розвал, інша сходження. Так можна налаштувати, як колесо повертається на ході підвіски й під бічною силою, окремо від того, як воно ходить угору й униз.')
      : rear === 'double-wishbone'
        ? t('Кожне колесо тримають два поперечні важелі, верхній коротший за нижній, тож під час ходу підвіски колесо нахиляється верхом усередину й на повороті рівніше тримає шину на дорозі. Сходження задає окрема тяга, а піввісь проходить між важелями.')
      : rear === 'semi-trailing'
        ? t('Кожне колесо тримає один важіль, що хитається на осі, повернутій під кутом до поперечної осі авто. Схема компактна й лишає місце для заднього сидіння й багажника, але під час ходу підвіски колесо трохи змінює розвал і сходження, тож на різкому повороті воно саме підрулює. Піввісь іде від диференціала до колеса поруч із важелем.')
        : t('Підвіска задніх коліс: геометрія та сама, що на сторінці підвісок.'),
    [...(rearKind ? [[t('Тип'), rearKind] as [string, string]] : []), ...(chassis ? [[t('Стабілізатор'), barText(chassis, 'rear')] as [string, string]] : [])],
    rear === 'semi-trailing'
      ? t('Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці косих важелів.')
      : rear === 'double-wishbone'
        ? t('Точок кріплення важелів виробник не публікує: геометрія тут типова, як на сторінці подвійних важелів.')
        : null,
  );
  const lock = assembly.chassisModel.chassis.front.lock;
  const turning = chassis?.turning;
  const steering = card(
    'steering',
    t('рейка'),
    t('Рейка йде поперек авто, а рульові тяги з’єднують її кінці з поворотними кулаками обох коліс. Внутрішнє колесо на повороті повертається на більший кут, ніж зовнішнє, бо описує менше коло.'),
    [
      ...(turning?.kind === 'radius' ? [[t('Радіус розвороту'), t('{m} м', { m: num(turning.m, 1) })] as [string, string]] : []),
      // The outer wheel's lock alone: the published circle fixes how tight both wheels turn the car together
      // (turning-circle.ts), and which of them turns more comes from the typical arms of the suspension's template,
      // which are not the car's and could even contradict the text above.
      ...(lock ? [[t('Повний поворот зовнішнього колеса'), estimate(`${num(lock.outerRad * DEG_PER_RAD, 1)}°`)] as [string, string]] : []),
    ],
    lock ? t('Кут повного повороту виведено з опублікованого радіуса чи діаметра розвороту й колісної бази; рульові важелі типові.') : null,
  );
  const sizeF = car.tyre.size;
  const sizeR = car.tyre.sizeRear ?? car.tyre.size;
  const radiusMm = (size: string): string => num(rollingRadiusM(parseTyreSize(size)) * 1000);
  const wheels = card(
    'wheels',
    sizeF === sizeR ? sizeF : `${sizeF} / ${sizeR}`,
    t('Колесо крутиться на маточині, у ній підшипник. Від розміру шини залежить радіус кочення, а з ним і те, скільки обертів двигуна припадає на кілометр за годину на кожній передачі.'),
    [
      [sizeF === sizeR ? t('Шини') : t('Шини спереду'), escapeHtml(sizeF)],
      ...(sizeF === sizeR ? [] : [[t('Шини ззаду'), escapeHtml(sizeR)] as [string, string]]),
      // Inches, as tyre sizes print them.
      [t('Посадковий діаметр дисків'), `${num(parseTyreSize(sizeF).rimIn)}″${sizeF === sizeR ? '' : ` / ${num(parseTyreSize(sizeR).rimIn)}″`}`],
      [t('Радіус кочення'), sizeF === sizeR ? t('{mm} мм', { mm: radiusMm(sizeF) }) : t('{front} мм спереду, {rear} мм ззаду', { front: radiusMm(sizeF), rear: radiusMm(sizeR) })],
    ],
  );
  const own = assembly.brakesFit ? brakeWords(assembly.brakes) : null;
  const typicalBrakes = !assembly.brakesFit
    ? assembly.brakesDesigned ? t('У колеса такого розміру гальма збірки не вміщаються, тому тут намальовано типові.') : t('У колеса такого розміру власні гальма цього авто не вміщаються, тому тут намальовано типові.')
    : t('Даних про гальма цього авто на сайті ще немає. Які бувають гальма, показує розділ «Гальма».');
  const brakes = card(
    'brakes',
    own?.kind ?? t('дискові'),
    own?.drums === 'all'
      ? t('Робочий циліндр розводить колодки, вони тиснуть зсередини на барабан, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Барабани намальовано за їхнім діаметром і шириною накладок, а стінки й щит типові.')
      : own?.drums === 'some'
      ? t('На одній осі скоба стискає колодками диск, на другій колодки тиснуть зсередини на барабан. І диск, і барабан крутяться разом із колесом, а тертя перетворює рух авто на тепло. Розміри дисків, барабанів і накладок справжні, решта форми типова.')
      : own
      ? assembly.brakesDesigned
        ? t('Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами збірки, скоби — за їхнім видом і поршнями, а решта форми типова.')
        : t('Гальмівна скоба колодками стискає диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Диски намальовано за розмірами цього авто, скоби — за їхнім видом і поршнями, а решта форми типова.')
      : t('Скоба стискає колодками диск, що крутиться разом із колесом, і тертя перетворює рух авто на тепло. Розміри дисків і скоб тут типові.'),
    own?.rows ?? [],
    own ? own.option : typicalBrakes,
  );

  // ---- The car's own bodies ----
  const route = assembly.exhaust.route;
  const pipeM = spec.exhaust.pipeM;
  const exhaust = card(
    'exhaust',
    spec.aspiration === 'turbo' ? t('від турбіни до зрізу') : spec.aspiration === 'twin-turbo' || spec.aspiration === 'quad-turbo' ? t('від турбін до зрізу') : t('від колектора до зрізу'),
    route.muffler.across
      ? t('Двигун стоїть над самим зрізом, тож лінія коротка: від двигуна вниз, назад уздовж його боку, через каталізатор у глушник, що лежить поперек авто між двигуном і зрізом. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.')
      : t('Лінія від двигуна під днищем до зрізу ззаду: каталізатор одразу за двигуном, далі глушник. Довжину труб у синтезі звуку підібрано під звук двигуна, а не під це авто, тож вона розходиться з лінією, яку задає компоновка.'),
    [
      [t('Лінія в авто'), estimate(t('{m} м', { m: num(route.lengthM, 1) }))],
      [t('До глушника в синтезі звуку'), t('{m} м', { m: num(pipeM, 1) })],
      [t('Глушник'), route.muffler.alongPipe ? t('там, де він стоїть у синтезі звуку') : route.muffler.across ? t('поперек авто за двигуном') : t('на своєму місці під задньою частиною')],
    ],
    t('Як вихлоп формує звук, пояснює стаття двигуна.'),
  );
  const mark = oilMark(car.engine);
  const litresOil = t('{litres} л', { litres: num(systems.oilL, systems.oilL % 1 ? 1 : 0) });
  const oil = card(
    'oil',
    SUMP[systems.sump]?.() ?? null,
    OIL_TEXT[systems.sump]?.() ?? OIL_TEXT.wet!(),
    [
      [t('Картер'), SUMP[systems.sump]?.() ?? systems.sump],
      [t('Олива з фільтром'), mark === 'estimate' ? estimate(litresOil) : mark === 'unverified' ? t('{value} (не звірено)', { value: litresOil }) : litresOil],
    ],
  );
  const cooling = card(
    'cooling',
    systems.cooling === 'liquid' ? t('рідинне') : t('повітряне'),
    farRadiator
      ? t('Радіатори стоять спереду, де повітря найбільше, а двигун ззаду, тож рідина йде до них і назад трубами під днищем через усе авто. Розмір радіаторів і те, як проходять труби, тут типові.')
      : t('Радіатор стоїть спереду, де повітря найбільше. Гаряча рідина від двигуна йде верхнім патрубком у радіатор, а охолоджена нижнім повертається до насоса. Розмір радіатора тут типовий.'),
    [[t('Охолодження'), systems.cooling === 'liquid' ? t('рідинне') : t('повітряне')]],
  );
  const air = card(
    'air',
    systems.intercooler > 0 ? t('з інтеркулером') : null,
    rearIntercooler
      ? t('Стиснене турбінами повітря гаряче. Інтеркулери лежать над двигуном під решіткою кришки моторного відсіку, і повітря крізь неї охолоджує їх, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулерів тут типовий, а патрубки до них ще не намальовано.')
      : topIntercooler
        ? t('Стиснене турбіною повітря гаряче. Інтеркулер лежить на двигуні під повітрозабірником капота, і зустрічний потік, що проходить крізь нього, охолоджує стиснене повітря, тож у циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.')
        : t('Стиснене турбіною повітря гаряче. Інтеркулер перед радіатором охолоджує його зустрічним потоком, і в циліндри заходить щільніше повітря, а з ним більше кисню. Розмір інтеркулера тут типовий.'),
    systems.boostBar > 0 ? [[t('Наддув'), t('{bar} бар', { bar: num(systems.boostBar, 1) })]] : [],
  );
  const fuel = card(
    'fuel',
    FUEL[systems.fuelSystem]?.() ?? null,
    frontTank
      ? t('Бак лежить спереду, між передніми колесами, перед салоном: двигун ззаду, тож тут є вільне місце. Насос у баку жене паливо магістраллю під днищем через усе авто до двигуна. Форма бака й шлях магістралі тут умовні.')
      : t('Бак лежить під заднім сидінням, між колесами: там він найкраще захищений від удару і менше зсуває центр мас, коли порожніє. Насос у баку жене паливо магістраллю під днищем до двигуна. Форма бака й шлях магістралі тут умовні.'),
    FUEL[systems.fuelSystem] ? [[t('Подача палива'), FUEL[systems.fuelSystem]!()]] : [],
  );
  const d = car.dimensions;
  // A figure the record lists as unverified (the 911's ground clearance) is our estimate, and the card says so.
  const fig = (paths: string[], value: string): string => (paths.some((p) => car.unverified.includes(p)) ? estimate(value) : value);
  const body = card(
    'body',
    null,
    car.mount.position === 'front'
      ? t('Оболонка за розмірами справжнього авто. Капот побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.')
      : t('Оболонка за розмірами справжнього авто. Кришку двигуна ззаду побудовано з того самого моторного відсіку, за яким перевіряють, чи вміщується двигун, тож картинка й перевірка завжди кажуть одне. Дверей, ручок і фар немає: кузов тут лише показує, де все стоїть.'),
    d
      ? [
          [t('Довжина, ширина, висота'), fig(['dimensions.lengthM', 'dimensions.widthM', 'dimensions.heightM'], t('{l} × {w} × {h} мм', { l: num(d.lengthM * 1000), w: num(d.widthM * 1000), h: num(d.heightM * 1000) }))],
          [t('Колісна база'), fig(['body.wheelbaseM'], t('{mm} мм', { mm: num(car.body.wheelbaseM * 1000) }))],
          [t('Колія спереду, ззаду'), fig(['body.trackFrontM', 'body.trackRearM'], t('{front} мм, {rear} мм', { front: num(car.body.trackFrontM * 1000), rear: num(car.body.trackRearM * 1000) }))],
          [t('Дорожній просвіт'), fig(['dimensions.groundClearanceM'], t('{mm} мм', { mm: num(d.groundClearanceM * 1000) }))],
          [t('Висота центра мас'), fig(['body.cgHeightM'], t('{mm} мм', { mm: num(car.body.cgHeightM * 1000) }))],
          ...(car.body.inertia && car.body.inertia.source !== 'estimate'
            ? [[t('Моменти інерції: крен, тангаж, рискання'), fig(['body.inertia'], t('{ixx}, {iyy}, {izz} кг·м²', { ixx: num(car.body.inertia.ixx), iyy: num(car.body.inertia.iyy), izz: num(car.body.inertia.izz) }))] as [string, string]]
            : []),
        ]
      : [],
    measuredOnNote(car),
  );
  return {
    engine,
    gearbox: fourWheel?.gearbox ?? gearbox,
    'final-drive': fourWheel?.['final-drive'] ?? finalDrive,
    halfshafts: fourWheel?.halfshafts ?? halfshafts,
    'front-suspension': frontSuspension,
    'rear-suspension': rearSuspension,
    steering,
    wheels,
    brakes,
    exhaust,
    oil,
    cooling,
    fuel,
    air,
    body,
  };
}

/** What a part of the car answers with while its system is not in focus (CarAssembly.setCards): the system's name, its kind and its words. */
export const partCards = (cards: Record<CarSystem, SystemCard>): Partial<Record<CarSystem, PartInfo>> =>
  Object.fromEntries(CAR_SYSTEMS.map((s) => [s, { name: cards[s].kind ? `${cards[s].name}: ${escapeHtml(cards[s].kind!)}` : cards[s].name, text: cards[s].text }]));
