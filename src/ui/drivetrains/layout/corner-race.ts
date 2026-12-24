// The scene of the gas in a turn without the page (stage V5d): which cars go round the circle, and what the steps say.
// Every number of a caption is read from the runs the picture plays, so the tests run the steps in Node through the same
// requests (tests/drive-layout-corner.test.ts).
//
// Two comparisons. 'drives': the page's car against itself with front, rear and all-wheel drive; one with a single driven
// axle gets the WRX STI's 41:59, one with both driven keeps its own link. 'device': the same car on the same axle with an
// open differential, or with a plate pack where the visitor's own is the open one.

import { buildOf } from '../../../drive-layout/edit-awd.ts';
import { defOf, DEVICE_NUMBERS, type AxleDeviceKind, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { ANSWER_S, circleStart, CORNER_SPLIT, cornerRun, GAS_S, gripTaken, innerSpins, lateralG, meanDriveYawNm, understeerChange, type CornerSetup } from '../../../drive-layout/corner.ts';
import type { LaunchLane } from '../../../drive-layout/launch-bound.ts';
import { k2Duration, type K2Record } from '../../../drive-layout/k2-record.ts';
import type { K2Request } from '../../../data/k2-car.ts';
import { twoAxleDrive, type DrivelineRecords } from '../../../drivetrain/driveline.ts';
import type { DifferentialDef } from '../../../drivetrain/spec.ts';
import { t } from '../../../i18n/t.ts';
import { DEG_PER_RAD, type Metres, Seconds } from '../../../shared/units.ts';
import type { DemoStep } from '../../../shell/section.ts';
import { shodShare } from '../../../tyres/shoes.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { num, pct, splitLabel } from '../words.ts';
import { deviceName } from './setup-panel.ts';

export type CornerCompare = 'drives' | 'device';

export interface CornerLane {
  readonly id: 'own' | 'fwd' | 'rwd' | 'split' | 'device';
  /** The axles it drives. */
  readonly drive: LaunchLane;
  /** Whose colour it has on the page. */
  readonly color: LaunchLane;
  readonly name: string;
  /** The name at the end of its line in the chart. */
  readonly short: string;
  readonly request: K2Request;
}

export interface CornerRace {
  readonly records: DrivelineRecords;
  readonly corner: CornerSetup;
  readonly compare: CornerCompare;
  /** What the dry road holds under the tyres chosen, as a share of the car's own dry friction: 1 on its own. */
  readonly share: number;
  /** What stands between the driven wheels of the page's car; null with both axles driven. */
  readonly device: AxleDeviceKind | null;
  /** The page's car first. */
  readonly lanes: readonly CornerLane[];
}

const OPEN: DifferentialDef = { kind: 'open' };
/** A pack for a car whose own differential is open: the middle of the road cars' published locking values. */
const PLATE: DifferentialDef = { kind: 'plate', lockDrive: 0.3, lockCoast: 0.3 };

const sameDevice = (a: DrivelineSetup, b: DrivelineSetup): boolean => a.device === b.device && DEVICE_NUMBERS[a.device].every((k) => a[k] === b[k]);

/** The differential the visitor put in the driven axle, whichever that is in a lane; nothing for the car's own. */
export const ownDeviceOf = (setup: DrivelineSetup, stock: DrivelineSetup): Pick<K2Request, 'devices'> => {
  if (sameDevice(setup, stock)) return {};
  const def = defOf(setup);
  return { devices: { front: def, rear: def } };
};

/** 'All-wheel 41:59': the drive by its name; the page's own four-wheel drive has whatever link it has. */
const driveName = (lane: 'fwd' | 'rwd' | 'split', split?: number): string => (lane === 'fwd' ? t('Передній') : lane === 'rwd' ? t('Задній') : split === undefined ? t('Повний') : t('Повний {split}', { split: splitLabel(split) }));

const named = (name: string): Pick<CornerLane, 'name' | 'short'> => ({ name, short: name });

/** The runs of the scene for the car as the visitor set it. */
export function cornerRace(records: DrivelineRecords, setup: DrivelineSetup, stock: DrivelineSetup, corner: CornerSetup, compare: CornerCompare): CornerRace {
  const { car, driveline } = records;
  const own: 'fwd' | 'rwd' | 'split' = driveline.driven === 'both' ? 'split' : driveline.driven === 'front' ? 'fwd' : 'rwd';
  const share = shodShare(setup.tyre ?? 'weather', 'dry', car.tyre.id);
  const base = {
    car: car.id, surfaceMu: [share, share, share, share] as K2Request['surfaceMu'], run: cornerRun(corner),
    figures: { cgHeightM: setup.cgHeightM, ...(setup.frontShare === stock.frontShare ? {} : { frontShare: setup.frontShare }) },
  };
  const called = (name: string): string => t('{drive}, власний', { drive: name });
  if (setup.four) {
    const build = buildOf(setup.four, twoAxleDrive(records), stock.four!);
    const { centre, frontDifferential: front, rearDifferential: rear, rearUnit } = build.options;
    // The clutches of the rear wheels need the shaft from the front axle: a car on other axles has them not.
    const axles = { ...(front ? { front } : {}), ...(rear ? { rear } : {}) };
    const own4 = { ...axles, ...(rearUnit ? { rear: rearUnit } : {}), ...(centre && Object.keys(centre).length ? { centre } : {}) };
    const { brakeVectoring } = setup.four;
    const brakes = brakeVectoring === stock.four!.brakeVectoring ? {} : { brakes: { edl: driveline.brake?.edl ?? false, vectoring: brakeVectoring } };
    const other = (lane: 'fwd' | 'rwd'): CornerLane => ({ id: lane, drive: lane, color: lane, ...named(driveName(lane)), request: { ...base, lane, devices: axles, ...brakes } });
    const request: K2Request = { ...base, lane: 'own', devices: own4, ...brakes, ...(build.mode === 'locked' && !setup.four.car.twinClutch ? { lockCentre: true } : {}), ...(build.level > 0 ? { centreClutch: build.level } : {}) };
    return { records, corner, share, compare: 'drives', device: null, lanes: [{ id: 'own', drive: own, color: own, name: called(driveName(own)), short: driveName(own), request }, other('fwd'), other('rwd')] };
  }
  /** The device goes with the drive to whichever axle a lane has. */
  const on = (def: DifferentialDef): Pick<K2Request, 'devices'> => ({ devices: { front: def, rear: def } });
  const devices = ownDeviceOf(setup, stock);
  const mine: CornerLane = { id: 'own', drive: own, color: own, ...(compare === 'device' ? named(deviceName(setup.device)) : { name: called(driveName(own)), short: driveName(own) }), request: { ...base, lane: 'own', ...devices } };
  if (compare === 'device') {
    const [kind, def]: [AxleDeviceKind, DifferentialDef] = setup.device !== 'open' ? ['open', OPEN] : stock.device === 'open' ? ['plate', PLATE] : [stock.device, defOf(stock)];
    return { records, corner, share, compare, device: setup.device, lanes: [mine, { id: 'device', drive: own, color: 'ideal', ...named(deviceName(kind)), request: { ...base, lane: 'own', ...on(def) } }] };
  }
  const others = (['fwd', 'rwd', 'split'] as const).filter((lane) => lane !== own);
  return {
    records, corner, share, compare, device: setup.device,
    lanes: [mine, ...others.map((lane): CornerLane => ({ id: lane, drive: lane, color: lane, ...named(driveName(lane, lane === 'split' ? CORNER_SPLIT : undefined)), request: { ...base, lane, ...devices, ...(lane === 'split' ? { splitFront: CORNER_SPLIT } : {}) } }))],
  };
}

/** Less than this no driver would call running wide or turning in, degrees. */
const HARDLY_DEG = 0.3;
/** A car that answered one way and later went this far the other way is said to, degrees. */
const TURNED_DEG = 1;

export type CornerAnswer = 'wide' | 'in' | 'even';
export const answerOf = (changeRad: number): CornerAnswer => (Math.abs(changeRad) * DEG_PER_RAD < HARDLY_DEG ? 'even' : changeRad > 0 ? 'wide' : 'in');
export const answerWord = (a: CornerAnswer): string => ({ wide: () => t('виносить'), in: () => t('закручує'), even: () => t('майже рівно') })[a]();

/** Why a car's run says nothing about the gas: it did not go round steadily before it. Null for one that did. */
export function startText(record: K2Record): string | null {
  return {
    steady: () => null,
    left: () => t('На цьому колі авто не втримало такої швидкості: шинам або вивороту коліс забракло запасу, і воно зійшло з кола ще до газу.'),
    uneven: () => t('На цьому колі авто не пішло рівно з такою швидкістю, тож газ тут порівняти ні з чим.'),
  }[circleStart(record)]();
}

/** What a car did with the gas, a sentence on its own; the angle is of the front wheels, which stand still. */
export function answerText(record: K2Record): string {
  const unsteady = startText(record);
  if (unsteady) return unsteady;
  if (record.overturned) return t('Авто перекинулося: його центр мас зависоко для такого повороту.');
  const change = understeerChange(record);
  const n = num(Math.abs(change) * DEG_PER_RAD, 1);
  const said = {
    wide: () => t('Через секунду авто повертає так, ніби передні колеса випрямили на {n}°: його виносить назовні.', { n }),
    in: () => t('Через секунду авто повертає так, ніби передні колеса довернули ще на {n}°: його закручує всередину.', { n }),
    even: () => t('Через секунду поворот майже не змінився: різниця {n}°.', { n }),
  }[answerOf(change)]();
  const goneS = k2Duration(record) - GAS_S;
  const s = num(goneS, 1);
  if (record.spun) return `${said} ${t('Через {s} с після газу воно вже стоїть боком.', { s })}`;
  const last = understeerChange(record, Seconds(goneS));
  if (Math.abs(last) * DEG_PER_RAD < TURNED_DEG || Math.sign(last) === Math.sign(change)) return said;
  return `${said} ${last < 0 ? t('Але далі зад не тримає: через {s} с після газу авто вже закручує.', { s }) : t('Але далі перед не тримає: через {s} с після газу авто вже виносить.', { s })}`;
}

/** 'The gas to the floor', or how much of it. */
const gasText = ({ pedal }: CornerSetup): string => (pedal === 1 ? t('газ до підлоги') : t('газ на {n} %', { n: pct(pedal) }));

/** The turn every car starts in. */
export const turnText = (corner: CornerSetup): string =>
  t('Коло {r} м, {v} км/год, {g} g убік. На помаранчевій смузі {gas}, а кермо стоїть.', { r: num(corner.radiusM), v: num(corner.speedKmh), g: num(lateralG(corner), 2), gas: gasText(corner) });

/** What the drive takes of each axle's lateral grip a second after the gas (research §3.3). */
export function gripText(race: CornerRace, record: K2Record): string {
  const unsteady = startText(record);
  if (unsteady) return unsteady;
  const { car, driveline } = race.records;
  const { set } = tyreFor(car);
  const at = Math.min(k2Duration(record), GAS_S + ANSWER_S);
  const [front, rear] = [gripTaken(record, Seconds(at), set, 0, race.share), gripTaken(record, Seconds(at), set, 1, race.share)].map((v) => pct(v)) as [string, string];
  const rule = t('Шина має одне зчеплення на обидва напрямки: що пішло в тягу, того бракує вбік.');
  const answer = answerOf(understeerChange(record));
  const said =
    driveline.driven === 'both'
      ? t('Тяга ділиться на дві осі: за секунду після газу вона забрала {front} % бічного зчеплення передньої та {rear} % задньої.', { front, rear })
      : driveline.driven === 'front'
        ? t('За секунду після газу тяга забрала {front} % бічного зчеплення передньої осі, а задньої — {rear} %.', { front, rear })
        : t('За секунду після газу тяга забрала {rear} % бічного зчеплення задньої осі, а передньої — {front} %.', { front, rear });
  // The rule of thumb, where the run bears it out: on a tight circle at a crawl a front drive may pull its nose in.
  const so = driveline.driven === 'front' && answer === 'wide' ? ` ${t('Перед тримає гірше, і авто виносить.')}` : driveline.driven === 'rear' && answer === 'in' ? ` ${t('Зад тримає гірше, і авто закручує.')}` : '';
  return `${rule} ${said}${so} ${t('Дивись на кола тертя: стрілка тяги росте, і вбік місця лишається менше.')}`;
}

/** The yaw moment of the drive with its way: 'into the turn' or 'out of it'. */
export const yawText = (nm: number): string => {
  const n = num(Math.round(Math.abs(nm) / 10) * 10);
  return n === num(0) ? t('майже нуль') : nm > 0 ? t('{n} Н·м у поворот', { n }) : t('{n} Н·м з повороту', { n });
};

const tracksOf = (race: CornerRace): [Metres, Metres] => [race.records.car.body.trackFrontM, race.records.car.body.trackRearM];

/** Mean yaw moment of the drive over the first second of the gas, N·m, a lane. */
export const yawOf = (race: CornerRace, record: K2Record): number => meanDriveYawNm(record, tracksOf(race));

/** The two devices against each other, by the moment each gave and by what it came from. */
export function deviceText(race: CornerRace, runs: readonly K2Record[]): string {
  const unsteady = startText(runs[0]!) ?? startText(runs[1]!);
  if (unsteady) return unsteady;
  const [a, b] = [yawOf(race, runs[0]!), yawOf(race, runs[1]!)];
  const [mine, other] = race.lanes;
  const said = t('Різна тяга коліс повертає авто: це момент рискання. Середній за секунду: {a} — {na}, {b} — {nb}.', { a: mine!.name.toLowerCase(), na: yawText(a), b: other!.name.toLowerCase(), nb: yawText(b) });
  if (race.device !== 'plate' && race.device !== 'helical') return said;
  const why = a > Math.max(0, b)
    ? innerSpins(runs[0]!, Seconds(GAS_S + ANSWER_S), tyreFor(race.records.car).set, race.records.driveline.driven === 'front' ? 0 : 1, race.share)
      ? t('Внутрішнє колесо розвантажене й прокручується, тож самоблок віддає більше моменту зовнішньому.')
      : t('Внутрішнє колесо розвантажене й тримає менше, тож самоблок віддає більше моменту зовнішньому.')
    : a < Math.min(0, b)
      ? t('Колеса ще тримають, внутрішнє йде коротшим шляхом і крутиться повільніше, тож самоблок віддає більше моменту йому й випрямляє авто.')
      : '';
  return why ? `${why} ${said}` : said;
}

export interface CornerStep {
  readonly id: 'fwd' | 'rwd' | 'awd' | 'grip' | 'device' | 'light';
  readonly compare: CornerCompare;
  readonly pedal: number;
  /** The one other car in the picture; 'own' has the page's car alone, null all of them. */
  readonly only: CornerLane['id'] | null;
  words(race: CornerRace, runs: readonly K2Record[] | null): DemoStep;
}

/** Enough gas to pull, and too little for the inner wheel to spin on the stock circle. */
export const LIGHT_PEDAL = 0.4;

const working = (): string => t('Рахую поворот повної моделі…');

const driveStep = (id: 'fwd' | 'rwd' | 'awd', own: LaunchLane): CornerStep => {
  const lane = id === 'awd' ? 'split' : id;
  const mine = lane === own;
  const title = (): string => (id === 'fwd' ? t('Передній привід під газом') : id === 'rwd' ? t('Задній привід під газом') : t('Повний привід під газом'));
  return {
    id, compare: 'drives', pedal: 1, only: mine ? 'own' : lane,
    words: (race, runs) => {
      const i = mine ? 0 : race.lanes.findIndex((l) => l.id === lane);
      const run = runs?.[i];
      const turn = mine ? turnText(race.corner) : `${t('Те саме авто з іншим приводом.')} ${turnText(race.corner)}`;
      return { title: title(), text: `${turn} ${run ? answerText(run) : working()}` };
    },
  };
};

/** The steps of a page: the three drives, where the grip goes, and the differential of a car with one driven axle. */
export function cornerSteps(records: DrivelineRecords): readonly CornerStep[] {
  const { driven } = records.driveline;
  const own: LaunchLane = driven === 'both' ? 'split' : driven === 'front' ? 'fwd' : 'rwd';
  const steps: CornerStep[] = [
    driveStep('fwd', own),
    driveStep('rwd', own),
    driveStep('awd', own),
    { id: 'grip', compare: 'drives', pedal: 1, only: 'own', words: (race, runs) => ({ title: t('Скільки бічного зчеплення забирає тяга'), text: runs ? gripText(race, runs[0]!) : working() }) },
  ];
  if (driven === 'both') return steps;
  return [
    ...steps,
    { id: 'device', compare: 'device', pedal: 1, only: null, words: (race, runs) => ({ title: t('Самоблок на виході з повороту'), text: runs ? deviceText(race, runs) : working() }) },
    { id: 'light', compare: 'device', pedal: LIGHT_PEDAL, only: null, words: (race, runs) => ({ title: t('Той самий вихід на малому газі'), text: runs ? `${t('Газ лише на {n} %.', { n: pct(race.corner.pedal) })} ${deviceText(race, runs)}` : working() }) },
  ];
}
