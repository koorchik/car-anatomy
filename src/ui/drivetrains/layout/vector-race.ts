// The scene 'Vector in a turn' without the page (stage V8c): which cars go round the circle, what they are called, and
// what the steps say. Every number of a caption is read from the runs the picture plays, so the tests run the steps in
// Node through the same requests (tests/drive-layout-vector.test.ts).
//
// On the Focus RS every device drives the same car on the same chassis. The clutches carry Ford's own example, 55 % to the
// rear and 90 % of it to the outer wheel. The others need a differential between the axles to share the thrust alike, so
// they get an open one that sends the same 55 % to the rear; what is compared is only how the rear wheels share it. The
// brakes' own part, which the real car has beside its clutches, stands in a lane of its own.
//
// A car with a self-locking differential and Porsche's PTV (the 718 Cayman GT4) goes against itself without the brakes.

import type { K2Devices, K2Request } from '../../../data/k2-car.ts';
import { tightestRadiusM } from '../../../data/tight-turns.ts';
import { buildOf } from '../../../drive-layout/edit-awd.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { circleStart } from '../../../drive-layout/corner.ts';
import type { LaunchLane } from '../../../drive-layout/launch-bound.ts';
import type { K2Record } from '../../../drive-layout/k2-record.ts';
import { arcOf, brakeYawNm, fordSplit, FORD_SPLIT, superpositionYawNm, twinClutchYawNm, VECTOR_LATERAL_G, VECTOR_RANGES, vectorFigures, vectorRun, vectorSpeedKmh, type VectorCar, type VectorFigures, type VectorSetup } from '../../../drive-layout/vector.ts';
import { superpositionMinRadius, twinClutchNoDrive, type NoDriveInterval, type TwinClutchGeometry } from '../../../drive-layout/vectoring-limits.ts';
import { twoAxleDrive, type DrivelineRecords } from '../../../drivetrain/driveline.ts';
import type { VectoringUnit } from '../../../drivetrain/vectoring-axle.ts';
import { t } from '../../../i18n/t.ts';
import { DEG_PER_RAD, KMH_PER_MPS, Metres, NewtonMetres } from '../../../shared/units.ts';
import type { DemoStep } from '../../../shell/section.ts';
import { tyreRadiiM } from '../../../vehicle/car.ts';
import { roadLoadCoeffs } from '../../../vehicle/road-load.ts';
import { num, pct } from '../words.ts';
import { ownDeviceOf, yawText } from './corner-race.ts';

export type VectorLaneId = 'clutches' | 'open' | 'stage' | 'brakes';

export interface VectorLane {
  readonly id: VectorLaneId;
  readonly name: string;
  /** The name at the end of its line in the chart. */
  readonly short: string;
  readonly color: LaunchLane;
  readonly request: K2Request;
  /** Its yaw moment on a circle by the formula, N·m; null where there is none (the self-locking differential). */
  readonly formula: ((radiusM: number) => number) | null;
}

export interface VectorRace {
  readonly records: DrivelineRecords;
  readonly vector: VectorSetup;
  readonly lanes: readonly VectorLane[];
  /** The housing's lead over the front axle, and the radii between which that is not enough; null on a car without the clutches. */
  readonly overspeed: number | null;
  readonly dead: NoDriveInterval | null;
}

/** Audi's sport differential (its technology portal): 10 % faster than the case, 1800 N·m between the wheels at the most. */
export const AUDI_STAGE: Extract<VectoringUnit, { kind: 'superposition' }> = { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) };

const NO_BRAKES = { edl: false, vectoring: false };
const BRAKES = { edl: false, vectoring: true };

export function vectorRace(records: DrivelineRecords, setup: DrivelineSetup, stock: DrivelineSetup, vector: VectorSetup): VectorRace {
  const { car, driveline } = records;
  const body: VectorCar = { massKg: roadLoadCoeffs(car).massKg, wheelbaseM: car.body.wheelbaseM, trackM: car.body.trackRearM, radiusM: tyreRadiiM(car).rear };
  const base = {
    car: car.id, lane: 'own' as const, surfaceMu: [1, 1, 1, 1] as K2Request['surfaceMu'], run: vectorRun(vector),
    figures: { cgHeightM: setup.cgHeightM, ...(setup.frontShare === stock.frontShare ? {} : { frontShare: setup.frontShare }) },
  };
  const brakes = { id: 'brakes' as const, name: t('Гальмо внутрішнього колеса'), short: t('Гальма'), color: 'rwd' as const, formula: () => brakeYawNm(body) };
  const unit = driveline.rear?.device;
  if (!setup.four || unit?.kind !== 'twin-clutch') {
    const device = ownDeviceOf(setup, stock);
    return {
      records, vector, overspeed: null, dead: null,
      lanes: [
        { ...brakes, request: { ...base, ...device, brakes: BRAKES } },
        { id: 'open', name: t('Без допомоги гальм'), short: t('Без гальма'), color: 'ideal', formula: null, request: { ...base, ...device, brakes: NO_BRAKES } },
      ],
    };
  }
  const { lead } = setup.four;
  const front = buildOf(setup.four, twoAxleDrive(records), stock.four!).options.frontDifferential;
  const geometry: TwinClutchGeometry = { overspeed: lead, trackM: body.trackM, wheelbaseM: body.wheelbaseM };
  const on = (rear: K2Devices['rear'], centre?: K2Devices['centre']): Pick<K2Request, 'devices'> => ({ devices: { ...(front ? { front } : {}), rear, ...(centre ? { centre } : {}) } });
  const centre: K2Devices['centre'] = { device: { kind: 'open' }, frontShare: Number((1 - FORD_SPLIT.share).toFixed(6)) };
  return {
    records, vector, overspeed: lead, dead: twinClutchNoDrive(geometry),
    lanes: [
      {
        id: 'clutches', name: t('Муфта на кожне колесо'), short: t('Муфти'), color: 'split', formula: (r) => twinClutchYawNm(body, geometry, vector, Metres(r)),
        request: { ...base, ...on({ ...unit, overspeed: lead }), brakes: NO_BRAKES, sideSplit: fordSplit(vector.hold) },
      },
      { id: 'open', name: t('Вільний диференціал'), short: t('Вільний'), color: 'fwd', formula: () => 0, request: { ...base, ...on({ kind: 'open' }, centre), brakes: NO_BRAKES } },
      { id: 'stage', name: t('Прискорювальний ступінь'), short: t('Ступінь'), color: 'ideal', formula: (r) => superpositionYawNm(body, AUDI_STAGE, Metres(r)), request: { ...base, ...on(AUDI_STAGE, centre), brakes: NO_BRAKES } },
      { ...brakes, request: { ...base, ...on({ kind: 'open' }, centre), brakes: BRAKES } },
    ],
  };
}

const tracksOf = ({ records: { car } }: VectorRace): [Metres, Metres] => [car.body.trackFrontM, car.body.trackRearM];

/** The figures of every lane over the way the shortest of them went; null for one that left the circle before the gas. */
export function figuresOf(race: VectorRace, runs: readonly K2Record[]): Array<VectorFigures | null> {
  const arc = Math.min(...runs.map(arcOf));
  return runs.map((r) => (circleStart(r) === 'left' ? null : vectorFigures(r, tracksOf(race), Metres(arc))));
}


/** Where the housing leads the outer wheel, by the formula, in a sentence. */
export function limitsText({ overspeed, dead }: VectorRace): string {
  if (overspeed === null) return '';
  const o = num(100 * overspeed, 1);
  if (!dead) return t('Якщо не враховувати ковзання шин, з випередженням {o} % корпус муфт крутиться швидше за зовнішнє колесо на будь-якому радіусі.', { o });
  return dead.to === Number.POSITIVE_INFINITY
    ? t('Якщо не враховувати ковзання шин, без випередження зовнішнє колесо переганяє корпус муфт на будь-якому радіусі, більшому за {from} м.', { from: num(dead.from, 1) })
    : t('Якщо не враховувати ковзання шин, з випередженням {o} % зовнішнє колесо переганяє корпус муфт на радіусах від {from} до {to} м.', { o, from: num(dead.from, 1), to: num(dead.to) });
}

/** A radius of the slider, to its half metre. */
export const radiusText = (r: number): string => num(r, Number.isInteger(r) ? 0 : 1);

/** That the circle is tighter than the steering of the real car goes, if it is; the model's wheels turn further. */
export function lockText({ records, vector }: VectorRace): string {
  const least = tightestRadiusM(records.car.id);
  // Half a step of the slider: the radius the maker's figure gives lies between two of its places.
  return least === null || vector.radiusM > least - VECTOR_RANGES.radiusM.step / 2
    ? ''
    : t('Справжнє авто так тісно не повертає: радіус його найменшого кола — близько {r} м, якщо міряти по середині задньої осі.', { r: num(least, 1) });
}

/** The turn every lane starts in. */
export const vectorTurnText = ({ vector }: VectorRace): string =>
  t('Коло радіусом {r} м, {v} км/год, {g} g убік, тяга {pull} g.', { r: radiusText(vector.radiusM), v: num(vectorSpeedKmh(vector.radiusM)), g: num(VECTOR_LATERAL_G, 1), pull: num(vector.pullG, 2) });

export interface VectorStep {
  readonly id: 'push' | 'let-go' | 'held' | 'tight' | 'stage' | 'brakes' | 'plates' | 'ptv';
  /** The device whose arrows the step shows, and the circle. */
  readonly lane: VectorLaneId;
  readonly vector: Partial<VectorSetup>;
  words(race: VectorRace, runs: readonly K2Record[] | null): DemoStep;
}

/** A turn every device answers in: under it the clutches push, between the roots they cannot, and on the tightest circle
 *  the Focus RS can turn (tightestRadiusM), just under the lower root, they can again. */
export const WIDE_M = 50;
export const DEAD_M = 15;
export const TIGHT_M = 4.5;

type Said = (f: (id: VectorLaneId) => VectorFigures, race: VectorRace) => string;

function step(id: VectorStep['id'], lane: VectorLaneId, vector: Partial<VectorSetup>, title: () => string, said: Said): VectorStep {
  return {
    id, lane, vector,
    words: (race, runs) => {
      const all = runs && figuresOf(race, runs);
      const turn = vectorTurnText(race);
      if (!all) return { title: title(), text: `${turn} ${t('Рахую поворот повної моделі…')}` };
      if (all.includes(null)) return { title: title(), text: `${turn} ${t('Одне з авто зійшло з кола ще до того, як водій додав газу, тож порівнювати немає з чим.')}` };
      return { title: title(), text: `${turn} ${said((x) => all[race.lanes.findIndex((l) => l.id === x)]!, race)}` };
    },
  };
}

const deg = (rad: number): string => num(rad * DEG_PER_RAD, 1);

const CLUTCH_STEPS: readonly VectorStep[] = [
  step('push', 'clutches', { radiusM: Metres(WIDE_M), hold: false }, () => t('Муфта штовхає зовнішнє колесо'), (f) =>
    t('Назад іде {share} % моменту, з них {outer} % — на зовнішнє колесо. Момент рискання: {nm}. Кут недостатньої поворотності — {a}° проти {b}° з вільним диференціалом: що він менший, то охочіше авто повертає.', { share: pct(FORD_SPLIT.share), outer: pct(FORD_SPLIT.outer), nm: yawText(f('clutches').yawNm), a: deg(f('clutches').understeer), b: deg(f('open').understeer) })),
  step('let-go', 'clutches', { radiusM: Metres(DEAD_M), hold: false }, () => t('Тут штовхати нічим'), (f, race) =>
    `${limitsText(race)} ${t('Електроніка відпускає муфти, і момент рискання спадає: {nm}. Авто їде як передньопривідне.', { nm: yawText(f('clutches').yawNm) })}`),
  step('held', 'clutches', { radiusM: Metres(DEAD_M), hold: true }, () => t('А якщо муфту не відпустити'), (f) =>
    t('Стиснута муфта гальмує зовнішнє колесо, бо корпус крутиться повільніше за нього. Момент рискання міняє напрям: {nm}. Саме тому електроніка муфту відпускає.', { nm: yawText(f('clutches').yawNm) })),
  step('tight', 'clutches', { radiusM: Metres(TIGHT_M), hold: false }, () => t('На найтіснішому колі муфта знову штовхає'), (f) =>
    t('Передні колеса тут проходять значно довший шлях, ніж задні, і кардан крутиться швидше. Корпус муфт знову переганяє зовнішнє колесо: {nm}. Тісніше Focus RS уже не повертає.', { nm: yawText(f('clutches').yawNm) })),
  step('stage', 'stage', { radiusM: Metres(DEAD_M), hold: false }, () => t('Прискорювальний ступінь Audi'), (f, { records }) =>
    t('Він крутиться на 10 % швидше за корпус свого диференціала, тож штовхає зовнішнє колесо на всіх радіусах, більших за {r} м. Тут момент рискання {nm}, а з муфтами — {clutches}. Це модель: ступінь поставлено на шасі того самого авто.', { r: num(superpositionMinRadius(AUDI_STAGE.ratio, records.car.body.trackRearM), 1), nm: yawText(f('stage').yawNm), clutches: yawText(f('clutches').yawNm) })),
  step('brakes', 'brakes', { radiusM: Metres(WIDE_M), hold: false }, () => t('Те саме за допомогою гальма'), (f) =>
    t('Гальмо тримає внутрішнє колесо, і вільний диференціал віддає більше моменту зовнішньому. Момент рискання {nm}, але той самий шлях авто закінчує на {v} км/год повільніше, ніж із муфтами, а в гальмі виділилося {kj} кДж тепла. Закон роботи гальма ілюстративний.', { nm: yawText(f('brakes').yawNm), v: num((f('clutches').speedMs - f('brakes').speedMs) * KMH_PER_MPS, 1), kj: num(f('brakes').brakeJ / 1000) })),
];

const PTV_STEPS: readonly VectorStep[] = [
  step('plates', 'open', { radiusM: Metres(WIDE_M) }, () => t('Самоблок без гальм випрямляє авто'), (f) =>
    t('Внутрішнє заднє колесо проходить коротший шлях і крутиться повільніше, тож самоблок віддає більше моменту саме йому. Момент рискання: {nm}.', { nm: yawText(f('open').yawNm) })),
  step('ptv', 'brakes', { radiusM: Metres(WIDE_M) }, () => t('Гальмо допомагає повернути'), (f) =>
    t('Porsche Torque Vectoring пригальмовує внутрішнє заднє колесо. Момент рискання стає {nm}, кут недостатньої поворотності — {a}° замість {b}°. Той самий шлях авто закінчує на {v} км/год повільніше, а в гальмі виділилося {kj} кДж тепла. Закон роботи гальма ілюстративний: свого Porsche не публікує.', { nm: yawText(f('brakes').yawNm), a: deg(f('brakes').understeer), b: deg(f('open').understeer), v: num((f('open').speedMs - f('brakes').speedMs) * KMH_PER_MPS, 1), kj: num(f('brakes').brakeJ / 1000) })),
  step('ptv', 'brakes', { radiusM: Metres(DEAD_M) }, () => t('На тіснішому повороті'), (f) =>
    t('Гальму випередження не потрібне, тож воно працює на кожному радіусі: {nm} проти {open} без нього.', { nm: yawText(f('brakes').yawNm), open: yawText(f('open').yawNm) })),
];

export const vectorSteps = (records: DrivelineRecords): readonly VectorStep[] => (records.driveline.rear?.device.kind === 'twin-clutch' ? CLUTCH_STEPS : PTV_STEPS);
