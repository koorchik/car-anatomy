// Every word of the drivetrain designer's page (stage V9b): the names of a design's fields and options, how their
// numbers read, the figures, the findings and the runs. The model (src/drive-layout/designer/) has ids and numbers only.
// Each list is typed by the model's own ids, so a new field, option, figure or finding does not compile without its words.

import type { BodyCarId } from '../../../data/ids.ts';
import { donorOf } from '../../../drive-layout/designer/donors.ts';
import type { ControlGroup } from '../../../drive-layout/designer/controls.ts';
import type { AxleDeviceId, CentreDeviceId, CouplingMode, DesignKey, DriveClass, DrivelineDesign, NumberKey } from '../../../drive-layout/designer/design.ts';
import { hangsOnCoupling, hasCentreGears, twinClutchAxle } from '../../../drive-layout/designer/design.ts';
import type { Finding, FindingCode, Severity } from '../../../drive-layout/designer/diagnostics.ts';
import type { DriveMetricId } from '../../../drive-layout/designer/sensitivity.ts';
import { engineAxisOf, forcedAxle, type EngineAxis } from '../../../drive-layout/designer/engine-axis.ts';
import type { AskedPresetId, DrivelinePreset } from '../../../drive-layout/designer/presets.ts';
import type { DesignRunKind, RunProblem } from '../../../drive-layout/designer/runnable.ts';
import type { AxleName, CouplingPlace } from '../../../drivetrain/awd-car.ts';
import type { DrivenAxles } from '../../../drivetrain/driveline-record.ts';
import { t } from '../../../i18n/t.ts';
import { withUnit } from '../../../i18n/units.ts';
import type { AddedPart } from '../../../scene/driveline/design-inputs.ts';
import { num, splitLabel } from '../words.ts';

type Word = () => string;

export const donorName = (id: string): string => donorOf(id).car.name;

// ---- The design's fields ----

export const GROUP_NAMES: Record<ControlGroup, Word> = {
  car: () => t('З чого починаєш'),
  layout: () => t('Які колеса тягнуть'),
  centre: () => t('Міжосьовий диференціал'),
  coupling: () => t('Муфта другої осі'),
  front: () => t('Передня вісь'),
  rear: () => t('Задня вісь'),
  brakes: () => t('Гальма замість замків'),
  gears: () => t('Знижувальні передачі'),
  motors: () => t('Електромотори'),
};

export const GROUP_INTROS: Partial<Record<ControlGroup, Word>> = {
  car: () => t('Кузов, двигун, коробка й шини лишаються від цього авто. Усе за коробкою збираєш ти.'),
  brakes: () => t('Гальмо тримає колесо, що буксує, і завдяки цьому момент отримує й друге колесо.'),
  gears: () => t('Одиниця означає, що такої передачі немає.'),
};

export const FIELD_NAMES: Record<DesignKey, Word> = {
  donor: () => t('Авто-донор'),
  cgHeightM: () => t('Висота центра мас'),
  driven: () => t('Ведучі осі'),
  cls: () => t('Чим з’єднано осі'),
  primary: () => t('Головна вісь'),
  dogEngaged: () => t('Другу вісь підключено'),
  centreDevice: () => t('Який міжосьовий диференціал'),
  centreSplit: () => t('Частка передньої осі'),
  centreLock: () => t('Блокування міжосьового'),
  lockPlus: () => t('Може додати передній осі'),
  lockMinus: () => t('Може забрати в передньої осі'),
  centrePreload: () => t('Попереднє стиснення'),
  centreViscous: () => t('Опір в’язкої рідини'),
  centreClutchNm: () => t('Керована муфта на міжосьовому'),
  couplingNm: () => t('Ємність муфти'),
  couplingLagS: () => t('Запізнення муфти'),
  couplingMode: () => t('Що стискає муфту'),
  overspeed: () => t('Випередження другої осі'),
  couplingPlace: () => t('Де стоїть муфта'),
  decoupler: () => t('Кулачкова муфта в піввісі від’єднує другу вісь'),
  deviceF: () => t('Що між передніми колесами'),
  deviceR: () => t('Що між задніми колесами'),
  lockDriveF: () => t('Блокування під тягою'),
  lockDriveR: () => t('Блокування під тягою'),
  lockCoastF: () => t('Блокування під час гальмування двигуном'),
  lockCoastR: () => t('Блокування під час гальмування двигуном'),
  preloadF: () => t('Попереднє стиснення'),
  preloadR: () => t('Попереднє стиснення'),
  tbrF: () => t('Відношення моментів TBR'),
  tbrR: () => t('Відношення моментів TBR'),
  clutchNmF: () => t('Ємність муфти колеса'),
  clutchNmR: () => t('Ємність муфти колеса'),
  stageF: () => t('Випередження прискорювального ступеня'),
  stageR: () => t('Випередження прискорювального ступеня'),
  edl: () => t('Гальма тримають колесо, що буксує'),
  brakeVectoring: () => t('Гальма сповільнюють внутрішнє колесо на повороті'),
  low: () => t('Знижена передача роздавальної'),
  hub: () => t('Колісні редуктори'),
  motorNmF: () => t('Момент переднього мотора'),
  motorNmR: () => t('Момент заднього мотора'),
  motorKwF: () => t('Потужність переднього мотора'),
  motorKwR: () => t('Потужність заднього мотора'),
};

const LOCK_SHARE: Word = () => t('Яку частку моменту осі самоблок може перекинути між колесами. З більшим блокуванням авто краще рушає, коли одне колесо на льоду, але колесам важче проходити різний шлях на повороті.');
const PRELOAD: Word = () => t('Момент, який самоблок тримає й без навантаження. Без нього колесо, що висить у повітрі, лишає без тяги й друге.');
const TBR: Word = () => t('У скільки разів більший момент отримує колесо, що тримає, ніж те, що ковзає. Нуль, помножений на будь-що, лишається нулем.');
const CLUTCH: Word = () => t('Скільки моменту передасть муфта колеса, перш ніж проковзне.');
const STAGE: Word = () => t('Наскільки швидше за диференціал обертається ступінь, що штовхає зовнішнє колесо. Від цього й залежить, на якому найкрутішому повороті це ще вдається.');
const DEVICE: Word = () => t('Вільний диференціал ділить момент порівну, тож слабше колесо обмежує обидва. Решта пристроїв віддає більше тому колесу, що тримає.');
const MOTOR_NM: Word = () => t('Від нього залежить тяга з місця й до швидкості, на якій мотор виходить на найбільшу потужність.');
const MOTOR_KW: Word = () => t('Обмежує тягу на швидкості: що швидше їде авто, то менша сила за тієї самої потужності.');

/** A field's name in a design: two units of a kind read one field, and mean another thing by it. */
export const fieldName = (d: DrivelineDesign, key: DesignKey): string =>
  isDifference(d, key) ? t('Найбільша різниця моментів коліс') : FIELD_NAMES[key]();
/** What the field is for, likewise. */
export const fieldHelp = (d: DrivelineDesign, key: DesignKey): string =>
  isDifference(d, key) ? t('Наскільки більший момент ступені можуть дати одному колесу, ніж другому. Решту моменту диференціал ділить порівну, тож тягу осі це не обмежує.') : FIELD_HELP[key]();
/** The clutches of a superposition unit carry a difference between the wheels, not the drive of one. */
const isDifference = (d: DrivelineDesign, key: DesignKey): boolean => (key === 'clutchNmF' && d.deviceF === 'superposition') || (key === 'clutchNmR' && d.deviceR === 'superposition');

export const FIELD_HELP: Record<DesignKey, Word> = {
  donor: () => t('Двигун стоїть там, де його поставив виробник. Поперечний завжди крутить передні колеса, бо коробка лежить біля них.'),
  cgHeightM: () => t('Вищий центр мас сильніше довантажує задні колеса під час розгону й розвантажує передні.'),
  driven: () => t('Дві ведучі осі ділять тягу між чотирма шинами. Ціна — маса, втрати й потреба якось дати осям змогу проходити різний шлях на повороті.'),
  cls: () => t('Осі проходять на повороті різну відстань. Диференціал дає їм крутитися по-різному, муфта проковзує, а жорстке з’єднання, яке вмикає водій, цього не дозволяє.'),
  primary: () => t('Цю вісь двигун крутить завжди. Другу вмикає водій або муфта.'),
  dogEngaged: () => t('Жорстке з’єднання осей. На слизькому тягнуть усі чотири колеса, а на сухому асфальті вали закручуються на кожному повороті.'),
  centreDevice: () => t('Вільний завжди ділить однаково. Самоблокувальний додає моменту осі, що краще тримає. В’язкісна муфта тягне повільнішу вісь, коли осі вже крутяться по-різному.'),
  centreSplit: () => t('Скільки моменту йде вперед, поки ніхто не буксує. Найвигідніша частка залежить від ваги на осях і зчеплення.'),
  centreLock: () => t('Водій може жорстко з’єднати осі. Для бездоріжжя, а не для асфальту.'),
  lockPlus: () => t('Наскільки самоблокувальний диференціал може збільшити частку передньої осі, коли буксує задня.'),
  lockMinus: () => t('Наскільки він може зменшити її, коли буксує передня.'),
  centrePreload: PRELOAD,
  centreViscous: () => t('Момент на кожен радіан за секунду різниці обертів. Густіша рідина тягне другу вісь раніше, але дужче закручує вали на повороті.'),
  centreClutchNm: () => t('Багатодискова муфта, яку стискає електроніка, стоїть паралельно до шестерень диференціала. На старті й на льоду вона замкнена, а на повороті під газом розімкнена. Якщо лишити її замкненою, вали закручуються. Нуль означає, що муфти немає.'),
  couplingNm: () => t('Найбільший момент, який муфта передасть другій осі. Далі вона проковзує.'),
  couplingLagS: () => t('Скільки часу минає від команди до зусилля. За цей час перша вісь уже встигає пробуксувати.'),
  couplingMode: () => t('Насос чекає на проковзування. Електроніка стискає муфту за положенням педалі газу, ще до проковзування. В’язка рідина не чекає команд узагалі.'),
  overspeed: () => t('Шестерні крутять другу вісь трохи швидше, тож вона починає тягнути, щойно стиснуто диски. Невелику різницю беруть на себе шини, а диски не проковзують. Що більше випередження, то дужче осі тягнуть одна проти одної на рівній дорозі, а слабка муфта проковзує й гріється.'),
  couplingPlace: () => t('Якщо муфта стоїть за коробкою, то розімкнена вона відпускає весь вал до другої осі, і разом із кулачковою муфтою в піввісі це дає йому зупинитися. Біля моста вал завжди крутиться разом із коробкою. Момент через муфту той самий.'),
  decoupler: () => t('Коли друга вісь не потрібна, кулачкова муфта роз’єднує одну піввісь, і головна передача стоїть, а якщо основна муфта за коробкою, стоїть і вал. Втрати менші, але, щоб знову ввімкнути вісь, їх треба спершу розкрутити. Із самоблоком це не допомогло б: головну передачу крутила б друга, ціла піввісь. З колісними редукторами й випередженням модель цього не рахує.'),
  deviceF: DEVICE, deviceR: DEVICE,
  lockDriveF: LOCK_SHARE, lockDriveR: LOCK_SHARE,
  lockCoastF: () => t('Діє, коли колеса крутять двигун: авто на спуску або без газу. На цифри ліворуч не впливає.'),
  lockCoastR: () => t('Діє, коли колеса крутять двигун: авто на спуску або без газу. На цифри ліворуч не впливає.'),
  preloadF: PRELOAD, preloadR: PRELOAD,
  tbrF: TBR, tbrR: TBR,
  clutchNmF: CLUTCH, clutchNmR: CLUTCH,
  stageF: STAGE, stageR: STAGE,
  edl: () => t('Електроніка пригальмовує колесо, що буксує. Частину тяги з’їдає гальмо, зате це діє й з вільним диференціалом.'),
  brakeVectoring: () => t('Гальмо на внутрішньому колесі довертає авто в поворот. Тяги від цього менше, а не більше.'),
  low: () => t('У скільки разів знижена передача збільшує момент. З нею авто повзе повільніше й тягне дужче; розгін до 100 км/год від неї не залежить.'),
  hub: () => t('Пара шестерень у маточині. Вони множать момент уже біля колеса й піднімають міст над дорогою.'),
  motorNmF: MOTOR_NM, motorNmR: MOTOR_NM,
  motorKwF: MOTOR_KW, motorKwR: MOTOR_KW,
};

const DRIVEN: Record<DrivenAxles, Word> = { front: () => t('Передня'), rear: () => t('Задня'), both: () => t('Обидві') };
const CLASSES: Record<DriveClass, Word> = {
  'part-time': () => t('Кулачки, підключає водій'),
  permanent: () => t('Диференціал, завжди'),
  coupling: () => t('Муфта, за потреби'),
  electric: () => t('Нічим: у кожної свій мотор'),
};
const CENTRES: Record<CentreDeviceId, Word> = { open: () => t('Вільний'), 'self-locking': () => t('Самоблокувальний'), viscous: () => t('З в’язкісною муфтою') };
const MODES: Record<CouplingMode, Word> = { slip: () => t('Насос, що працює від проковзування'), predictive: () => t('Електроніка за положенням педалі'), viscous: () => t('В’язка рідина') };
const DEVICES: Record<AxleDeviceId, Word> = {
  open: () => t('Вільний диференціал'),
  plate: () => t('Дисковий самоблок'),
  helical: () => t('Гвинтовий самоблок'),
  torsen: () => t('Torsen'),
  locked: () => t('Без диференціала: колеса на одному валу'),
  dog: () => t('Вільний диференціал із замком'),
  'twin-clutch': () => t('Дві муфти замість диференціала'),
  superposition: () => t('Диференціал із прискорювальними ступенями'),
};

const PLACES: Record<CouplingPlace, Word> = { gearbox: () => t('За коробкою'), axle: () => t('Біля моста') };

/** The words of an option of a field; the donor's options are its own names. */
export function optionName(key: DesignKey, value: string): string {
  const list = (key === 'driven' || key === 'primary' ? DRIVEN : key === 'cls' ? CLASSES : key === 'centreDevice' ? CENTRES : key === 'couplingMode' ? MODES : key === 'couplingPlace' ? PLACES : DEVICES) as Record<string, Word>;
  return key === 'donor' ? donorName(value) : list[value]!();
}

/** How a number of a design reads: `by` turns the model's value into the shown one. */
export interface NumberLook {
  by: number;
  digits: number;
  unit: string;
  /** What the lowest value means, where it is no value at all. */
  none?: Word;
}

const PERCENT: NumberLook = { by: 100, digits: 0, unit: '%' };
const torque = (none?: Word): NumberLook => ({ by: 1, digits: 0, unit: t('Н·м'), ...(none ? { none } : {}) });
const TIMES = (none: Word): NumberLook => ({ by: 1, digits: 2, unit: '×', none });

export const NUMBER_LOOKS: Record<NumberKey, NumberLook> = {
  cgHeightM: { by: 1, digits: 2, unit: t('м') },
  centreSplit: PERCENT, lockPlus: PERCENT, lockMinus: PERCENT,
  centrePreload: torque(), centreClutchNm: torque(() => t('немає')),
  centreViscous: { by: 1, digits: 0, unit: t('Н·м·с/рад') },
  couplingNm: torque(),
  couplingLagS: { by: 1, digits: 3, unit: t('с') },
  overspeed: { by: 100, digits: 1, unit: '%' },
  lockDriveF: PERCENT, lockDriveR: PERCENT, lockCoastF: PERCENT, lockCoastR: PERCENT,
  preloadF: torque(), preloadR: torque(),
  tbrF: { by: 1, digits: 1, unit: '' }, tbrR: { by: 1, digits: 1, unit: '' },
  clutchNmF: torque(), clutchNmR: torque(),
  stageF: { by: 100, digits: 1, unit: '%' }, stageR: { by: 100, digits: 1, unit: '%' },
  low: TIMES(() => t('немає')), hub: TIMES(() => t('немає')),
  motorNmF: torque(), motorNmR: torque(),
  motorKwF: { by: 1, digits: 0, unit: t('кВт') }, motorKwR: { by: 1, digits: 0, unit: t('кВт') },
};

/** A number of a design with its unit. */
export function valueText(key: NumberKey, value: number): string {
  const look = NUMBER_LOOKS[key];
  return withUnit(num(value * look.by, look.digits), look.unit);
}

// ---- The design in a line ----

const axleWord: Record<AxleName, Word> = { front: () => t('передня вісь'), rear: () => t('задня вісь') };

/** The drive in a few words: 'all-wheel, center differential 41:59'. */
export function driveText(d: DrivelineDesign): string {
  if (d.driven !== 'both') return d.driven === 'front' ? t('передній привід') : t('задній привід');
  if (d.cls === 'electric') return t('повний привід, мотор на кожній осі');
  if (d.cls === 'part-time') return t('повний привід, другу вісь підключає водій');
  if (d.cls === 'permanent') return t('повний привід, міжосьовий диференціал {split}', { split: splitLabel(d.centreSplit) });
  if (twinClutchAxle(d)) return t('повний привід, дві муфти на другій осі');
  return hangsOnCoupling(d) && d.couplingMode === 'viscous' ? t('повний привід, в’язкісна муфта') : t('повний привід, муфта другої осі');
}

/** Every drive no maker built has its words; a car as made may do with its name. */
type PresetWords = Record<AskedPresetId, Word> & Partial<Record<BodyCarId, Word>>;
const PRESETS: PresetWords = {
  'gt4-fwd': () => t('718 Cayman GT4 з переднім приводом'),
  'civic-awd-30-70': () => t('Civic Type R з повним приводом 30:70'),
  'luaz-full-time': () => t('ЛуАЗ із міжосьовим диференціалом'),
  // Cars as made whose drive says more than their name.
  'audi-q5-8r': () => t('Audi Q5 2008'),
  'audi-q5-fy': () => t('Як в Audi Q5 ultra'),
  'porsche-macan-95b': () => t('Як у Porsche Macan'),
};
const PRESET_NOTES: PresetWords = {
  'gt4-fwd': () => t('Двигун у базі, а тягнуть передні колеса: під час розгону вага тікає саме з них.'),
  'civic-awd-30-70': () => t('Передньопривідне авто дістало задній міст і вільний міжосьовий диференціал, який більше моменту віддає назад.'),
  'luaz-full-time': () => t('Замість кулачків — вільний міжосьовий із замком: з чотирма ведучими колесами можна їхати й по асфальту.'),
  'audi-q5-8r': () => t('За коробкою стоїть самоблокувальний міжосьовий диференціал: усі чотири колеса тягнуть завжди, 40:60.'),
  'audi-q5-fy': () => t('Тягнуть передні колеса. Муфта за коробкою підключає задні, а завдяки кулачковій муфті в задній піввісі кардан стоїть, коли вони не потрібні.'),
  'porsche-macan-95b': () => t('Тягнуть задні колеса, а муфта за коробкою підключає передні. Вал до них крутиться завжди.'),
};
export const presetName = (p: DrivelinePreset): string => PRESETS[p.id]?.() ?? donorName(p.id);
export const presetNote = (p: DrivelinePreset): string => PRESET_NOTES[p.id]?.() ?? t('Привід цього авто, яким його зробив виробник.');

// ---- Which way the engine lies ----

export const AXIS_NAMES: Record<EngineAxis, Word> = { longitudinal: () => t('Уздовж'), transverse: () => t('Поперек') };
export const ENGINE_NAME: Word = () => t('Двигун');
export const ENGINE_HELP: Word = () =>
  t('Двигун у своєму авто не повернеш, тому конструктор бере інше: те, де двигун стоїть саме так, а привід найближчий до твого. Якщо двигун стоїть уздовж, коробка лежить на осі авто, і вал до другої осі виходить просто з неї. Якщо поперек, коробка лежить біля передніх коліс, і для вала назад потрібна ще конічна пара.');
/** Why the front axle of a car with its engine across cannot be left without drive. */
export const TRANSVERSE_NOTE: Word = () => t('Двигун стоїть поперек, і коробка лежить біля передніх коліс. Тому передня вісь завжди ведуча й головна, а задню можна лише додати.');

/** What turning the engine did, in a sentence; `back`: to the design it was turned from. */
export function turnNote(was: DrivelineDesign, now: DrivelineDesign, back = false): string {
  const car = donorName(now.donor);
  if (back) return t('Двигун стоїть, як стояв: знову {car} з тим самим приводом.', { car });
  const forced = forcedAxle(was, now);
  if (forced?.as === 'driven') return t('Поперек двигун стоїть у {car}: його коробка лежить біля передніх коліс, тож тепер тягнуть вони.', { car });
  if (forced) return t('Поперек двигун стоїть у {car}: його коробка лежить біля передніх коліс, тож головною стала передня вісь.', { car });
  return engineAxisOf(now) === 'transverse'
    ? t('Поперек двигун стоїть у {car}, тож тепер це твоє авто, і твій привід поставлено на нього.', { car })
    : t('Уздовж двигун стоїть у {car}, тож тепер це твоє авто, і твій привід поставлено на нього.', { car });
}

// ---- Figures ----

export interface MetricLook {
  name: string;
  digits: number;
  unit: string;
  /** Whether more is better; null: neither. */
  more: boolean | null;
}

export const METRICS: Record<DriveMetricId, MetricLook> = {
  dry100: { name: t('0–100 км/год на сухому'), digits: 1, unit: t('с'), more: false },
  snow100: { name: t('0–100 км/год на снігу'), digits: 1, unit: t('с'), more: false },
  dry5s: { name: t('Швидкість через 5 с на сухому'), digits: 0, unit: t('км/год'), more: true },
  snow5s: { name: t('Швидкість через 5 с на снігу'), digits: 0, unit: t('км/год'), more: true },
  ice: { name: t('Ухил з одним колесом на льоду'), digits: 0, unit: '%', more: true },
  pull: { name: t('Тяга на найнижчій передачі, у вагах авто'), digits: 2, unit: '', more: true },
  crawl: { name: t('Швидкість повзіння за 1000 об/хв'), digits: 1, unit: t('км/год'), more: null },
  gas: { name: t('Поворотність від газу'), digits: 1, unit: '°', more: null },
  windup: { name: t('Закручування валів на радіусі 6 м'), digits: 0, unit: t('Н·м'), more: false },
  clutchHold: { name: t('Момент, який тримає муфта'), digits: 0, unit: t('Н·м'), more: null },
  clutchReady: { name: t('Муфта готова за'), digits: 2, unit: t('с'), more: false },
  clutchHeat: { name: t('Тепло муфти на трасі'), digits: 0, unit: t('Вт'), more: false },
  leadLoss: { name: t('Тепло в шинах від випередження осі'), digits: 0, unit: t('Вт'), more: false },
  deadRadius: { name: t('Довертає на поворотах, ширших за'), digits: 0, unit: t('м'), more: false },
  yaw: { name: t('Довертальний момент на радіусі 40 м'), digits: 0, unit: t('Н·м'), more: true },
  efficiency: { name: t('Частка моменту, що рухає авто'), digits: 1, unit: '%', more: true },
  mass: { name: t('Маса з водієм'), digits: 0, unit: t('кг'), more: false },
  frontWeight: { name: t('Вага на передній осі'), digits: 1, unit: '%', more: null },
};

export const METRIC_NOTES: Partial<Record<DriveMetricId, Word>> = {
  ice: () => t('найгірше колесо на льоду, решта на сухому'),
  gas: () => t('повний газ на колі радіусом 40 м: плюс веде назовні, мінус закручує всередину'),
  windup: () => t('момент на колесах, яким осі опираються одна одній на сухому асфальті'),
  leadLoss: () => t('на 130 км/год, коли друга вісь крутиться швидше, ніж котиться авто, а диски її тримають'),
  deadRadius: () => t('колеса котяться без тяги'),
  yaw: () => t('повний газ, момент усередину повороту'),
};

export const metricText = (id: DriveMetricId, value: number): string => {
  const { digits, unit } = METRICS[id];
  return withUnit(num(value, digits), unit);
};

// ---- Findings ----

export const SEVERITY_NAMES: Record<Severity, Word> = { fatal: () => t('Не поїде'), warning: () => t('Увага'), note: () => t('Примітка') };

interface FindingWords {
  title(f: Finding): string;
  text(f: Finding): string;
  /** What helps; absent where the finding is only a price worth knowing. */
  fix?(f: Finding): string;
}

const axleOf = (f: Finding): string => (f.axle ? axleWord[f.axle]() : '');
const pc = (share: number, digits = 0): string => num(100 * share, digits);

export const FINDINGS: Record<FindingCode, FindingWords> = {
  'windup-dog': {
    title: ({ values: v }) => (v.lock ? t('Із замком осі зв’язано жорстко') : t('Осі зв’язано жорстко')),
    text: ({ values: v }) => t('На повороті радіусом {r} м на сухому асфальті вали закручуються до {nm} Н·м на колесах, і шини мусять проковзнути. На снігу чи ґрунті це не заважає.', { r: num(v.radius!), nm: num(v.nm!) }),
    fix: ({ values: v }) => (v.lock ? t('Замикай міжосьовий лише на слизькому.') : t('Підключай другу вісь лише на слизькому або постав міжосьовий диференціал.')),
  },
  'windup-clutch': {
    title: () => t('Муфта опирається повороту'),
    text: ({ values: v }) => t('На повороті радіусом {r} м осям треба крутитися по-різному, а муфта весь час їх стримує: {nm} Н·м на колесах. Вона не відпускає осей, хоч обидві тримають дорогу.', { r: num(v.radius!), nm: num(v.nm!) }),
  },
  'lifted-wheel': {
    title: (f) => t('Колесо в повітрі зупиняє вісь: {axle}', { axle: axleOf(f) }),
    text: () => t('Самоблок множить момент слабшого колеса. Колесо, що висить, не бере нічого, тож і друге майже не тягне.'),
    fix: () => t('Допоможе попереднє стиснення, блокування або гальма, що тримають колесо.'),
  },
  'lifted-axle': {
    title: () => t('Вісь без зчеплення зупиняє авто'),
    text: () => t('Самоблокувальний міжосьовий ділить лише той момент, який тримає слабша вісь. Якщо обидва її колеса на льоду, ділити майже нічого.'),
    fix: () => t('Допоможе блокування міжосьового, попереднє стиснення або гальма, що тримають колеса.'),
  },
  spool: {
    title: (f) => t('Без диференціала: {axle}', { axle: axleOf(f) }),
    text: () => t('Обидва колеса обертаються однаково, а на повороті мають пройти різний шлях. Шини проковзують на кожному повороті, і авто опирається керму.'),
  },
  'vectoring-no-overspeed': {
    title: () => t('Муфти не штовхають зовнішнє колесо'),
    text: () => t('Поки передні й задні колеса просто котяться, вхід муфти на повороті крутиться повільніше за зовнішнє колесо, тож муфта його гальмує, а не тягне. Без випередження допомагає лише проковзування коліс головної осі під газом: тоді вхід крутиться швидше.'),
    fix: () => t('Дай другій осі випередження.'),
  },
  'vectoring-radius': {
    title: () => t('На крутих поворотах не довертає'),
    text: ({ values: v }) =>
      v.from! > 0
        ? [
            t('Без газу на поворотах радіусом від {from} до {to} м зовнішнє колесо крутиться швидше за вхід муфти, і штовхнути його нічим.', { from: num(v.from!), to: num(v.to!) }),
            v.gasTo! > 0
              ? t('На повному газі колеса головної осі проковзують і крутять вхід швидше, тож муфти не довертають лише на радіусах від {from} до {to} м.', { from: num(v.gasFrom!), to: num(v.gasTo!) })
              : t('На повному газі колеса головної осі проковзують і крутять вхід швидше, тож муфти довертають авто на будь-якому повороті.'),
          ].join(' ')
        : t('На поворотах, крутіших за {to} м, зовнішнє колесо біжить швидше за ступінь, і штовхнути його нічим.', { to: num(v.to!) }),
    fix: () => t('Більше випередження зсуває цю межу до крутіших поворотів, але додає тертя.'),
  },
  'clutch-short': {
    title: () => t('Муфта замала для старту'),
    text: ({ values: v }) => t('Щоб друга вісь використала свої шини, муфта мала б тримати {need} Н·м, а тримає {capacity}. Друга вісь отримує {share} % тяги замість {ideal} %.', { need: num(v.need!), capacity: num(v.capacity!), share: pc(v.share!), ideal: pc(v.ideal!) }),
    fix: () => t('Збільш ємність муфти.'),
  },
  'coupling-no-lead': {
    title: () => t('Замкнена муфта не керує поділом'),
    text: () => t('Осі обертаються однаково, тож стиснута муфта просто замикається. Далі поділ моменту визначає вага на шинах, а не ємність муфти.'),
  },
  'coupling-heat': {
    title: () => t('Муфта гріється на трасі'),
    text: ({ values: v }) => t('Друга вісь крутиться на {lead} % швидше, ніж котиться авто, а диски слабші за шини, тож весь час проковзують: {watts} Вт тепла.', { lead: pc(v.lead!, 1), watts: num(v.watts!) }),
    fix: () => t('Зменш випередження.'),
  },
  'lead-scrub': {
    title: () => t('Осі тягнуть одна проти одної'),
    text: ({ values: v }) => t('Друга вісь крутиться на {lead} % швидше, ніж котиться авто, а стиснуті диски її не відпускають. Різницю беруть на себе шини: на трасі вони перетворюють на тепло {watts} Вт. Разом із дисками це {share} % потужності, потрібної для руху.', { lead: pc(v.lead!, 1), watts: num(v.watts!), share: pc(v.share!) }),
    fix: () => t('Зменш випередження.'),
  },
  'split-far': {
    title: () => t('Поділ далекий від вигідного'),
    text: ({ values: v }) => t('Диференціал дає вперед {split} % моменту, а обидві осі дійшли б до межі зчеплення одночасно за {ideal} % на сухому й {snow} % на снігу. Через це розгін на сухому на {cost} % довший.', { split: pc(v.split!), ideal: pc(v.ideal!), snow: pc(v.snow!), cost: pc(v.cost!) }),
    fix: () => t('Зміни частку передньої осі або зв’яжи осі міцніше: самоблокувальним диференціалом, в’язкісною чи керованою муфтою.'),
  },
  'ice-stuck': {
    title: () => t('Одне колесо на льоду — і авто стоїть'),
    text: (f) => t('Найгірше, коли колесо на льоду має {axle}. Тоді авто не рушить навіть на рівному.', { axle: axleOf(f) }),
    fix: () => t('Допоможе самоблок, блокування або гальма, що тримають колесо.'),
  },
  'ice-weak': {
    title: () => t('Одне колесо на льоду майже зупиняє авто'),
    text: ({ values: v, ...f }) => t('Коли колесо на льоду має {axle}, авто виїде лише на ухил {grade} %.', { axle: axleOf({ ...f, values: v }), grade: pc(v.grade!, 1) }),
    fix: () => t('Допоможе самоблок, блокування або гальма, що тримають колесо.'),
  },
  'no-pull': {
    title: () => t('Замало тяги, щоб рушити на підйомі'),
    text: ({ values: v }) => t('На найнижчій передачі сила на колесах дорівнює {pull} % ваги авто.', { pull: pc(v.pull!) }),
    fix: () => t('Допоможе знижена передача, колісні редуктори або сильніші мотори.'),
  },
};

/** The verdict over the figures, by the worst finding. */
export const VERDICTS: Record<Severity | 'clean', Word> = {
  fatal: () => t('Так авто не поїде'),
  warning: () => t('Їде, але має слабке місце'),
  note: () => t('Привід робочий'),
  clean: () => t('Привід без зауважень'),
};

// ---- Runs ----

export const RUN_NAMES: Record<DesignRunKind, Word> = { launch: () => t('Старт'), circle: () => t('Газ у повороті') };
/** What a run is; the circle's words name the speed it starts at. */
export const RUN_NOTES: Record<DesignRunKind, (kmh: number) => string> = {
  launch: () => t('Повний газ із місця до 100 км/год.'),
  circle: (kmh) => t('Коло радіусом 40 м зі сталою швидкістю {v} км/год, через секунду — повний газ. Кермо нерухоме.', { v: num(kmh) }),
};
/** The run's words for a design: its driver leaves a centre lock open, and the electronics shut a clutch beside the gears only to pull away. */
export const runNote = (d: DrivelineDesign, kind: DesignRunKind, kmh: number): string =>
  [
    RUN_NOTES[kind](kmh),
    hasCentreGears(d) && d.centreLock ? t('Блокування міжосьового вимкнено.') : '',
    hasCentreGears(d) && d.centreClutchNm > 0 ? (kind === 'launch' ? t('Муфта на міжосьовому замкнена.') : t('Муфта на міжосьовому розімкнена.')) : '',
  ].filter(Boolean).join(' ');
export const PROBLEMS: Record<RunProblem, Word> = {
  motors: () => t('Для авто з моторами на осях поки є лише прогін «Старт».'),
};

export const ADDED: Record<AddedPart, Word> = { 'front-axle': () => t('передній міст'), 'rear-axle': () => t('задній міст'), shaft: () => t('вал уздовж авто') };
