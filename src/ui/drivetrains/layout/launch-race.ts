// The launch scene of a layout page without the page (stage V5c): which lanes race, and what its steps say. Every number
// of a caption is the model's own, read from the race and the runs the picture plays, so the tests run the steps in Node
// through the same requests (tests/drive-layout-launch-scene.test.ts).
//
// The page's car as made races the same car with front drive, with rear drive and with both axles driven through a locked
// centre (decision 19 of the plan): a tied centre turns both axles alike, so on a straight each takes the thrust its load
// holds, and no mechanism with such a "split" is claimed. The lane that would be the car's own drive once more is left out.

import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { LAUNCH_DISTANCE_M, limitG, newLaunchMoment, type LaunchLane } from '../../../drive-layout/launch-bound.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import type { RaceRuns } from '../../../drive-layout/launch-replay.ts';
import { t } from '../../../i18n/t.ts';
import type { DemoStep } from '../../../shell/section.ts';
import type { CarBody } from '../../../vehicle/car.ts';
import { raceOf, shortOf100, type Race } from '../race.ts';
import { num, pct, TIE_S } from '../words.ts';

export type LaunchSurface = 'dry' | 'snow';

/** How far the variants are driven at least, m. */
const VARIANTS_TO_M: Readonly<Record<LaunchSurface, number>> = { dry: 160, snow: 240 };
/** On its tyres' limit a car's way grows as that limit: the room left over it for the clutch, the gears and the drag. */
const VARIANTS_ROOM = 1.2;

/**
 * How far the variants of a race are driven, m: the best of them must still be under way when the own car crosses 100 m,
 * with whatever share of the weight the visitor left on its driven axle.
 */
export function variantsToM(race: Race): number {
  const best = Math.max(...race.lanes.map((l) => l.limitG));
  return Math.ceil(Math.max(VARIANTS_TO_M[race.setup.surface as LaunchSurface], (VARIANTS_ROOM * LAUNCH_DISTANCE_M * best) / race.lanes[0]!.limitG));
}

/** The variants the page's car is measured against. */
const VARIANTS: readonly LaunchLane[] = ['fwd', 'rwd', 'ideal'];

/** The race of the scene: the car's own drive first, then the variants it has not. */
export function launchRaceOf(carId: string, surface: LaunchSurface, setup: Pick<DrivelineSetup, 'cgHeightM' | 'frontShare'>): Race {
  const race = raceOf(carId, { surface, cgHeightM: setup.cgHeightM, frontShare: setup.frontShare });
  const lanes = [race.own, ...VARIANTS.filter((lane) => lane !== race.own)];
  return { ...race, lanes: lanes.map((lane) => race.lanes.find((l) => l.lane === lane)!) };
}

/** A lane's name; beside an all-wheel drive's own lane the locked centre has to say what it is. */
export const variantName = (lane: LaunchLane, own: LaunchLane): string =>
  ({
    fwd: () => t('Передній'),
    rwd: () => t('Задній'),
    split: () => t('Повний'),
    ideal: () => (own === 'split' ? t('Із замком') : t('Повний')),
  })[lane]();

/** 'with front-wheel drive', for a sentence about the same car. */
const withDrive = (lane: LaunchLane, own: LaunchLane): string =>
  lane === 'fwd' ? t('з переднім приводом') : lane === 'rwd' ? t('із заднім приводом') : own === 'split' ? t('із заблокованим міжосьовим') : t('з повним приводом');

/** How much later than the own drive a lane is over the 100 m strip, s; null when either has not crossed it. */
export function wayDeltaS(runs: RaceRuns, i: number): number | null {
  const [own, it] = [runs.runs[0]!.to100MS, runs.runs[i]!.to100MS];
  return own === null || it === null ? null : it - own;
}

/** The lanes against the own drive, a clause each: 'with front-wheel drive 3.3 s later, with all-wheel drive 1.0 s sooner'. To 100 km/h, or over the strip for a car that never gets there. */
export function gapsText(race: Race, runs: RaceRuns): string {
  const clause = (lane: LaunchLane, i: number): string => {
    const who = withDrive(lane, race.own);
    const d = shortOf100(race) ? wayDeltaS(runs, i) : runs.deltaS[i]!;
    if (runs.runs[i]!.overturned) return t('{who} перекидається', { who });
    // Without a difference one of the two did not get there within the run, and which one is the whole point.
    if (d === null) return runs.runs[i]!.to100KmhS === null ? t('{who} за час заїзду не доходить', { who }) : t('{who} доходить, а свій за час заїзду ні', { who });
    if (Math.abs(d) < TIE_S) return t('{who} так само', { who });
    const s = num(Math.abs(d), Math.abs(d) < 0.05 ? 2 : 1);
    return d > 0 ? t('{who} на {s} с довше', { who, s }) : t('{who} на {s} с швидше', { who, s });
  };
  return race.lanes.slice(1).map(({ lane }, i) => clause(lane, i + 1)).join(', ');
}

/** What the gaps of a race are of, with them. */
const against = (race: Race, runs: RaceRuns): string =>
  shortOf100(race) ? t('Перші 100 м проти свого приводу: {gaps}.', { gaps: gapsText(race, runs) }) : t('Розгін до сотні проти свого приводу: {gaps}.', { gaps: gapsText(race, runs) });

/** Whether a speed lies past what the car can reach, so the crossover never comes. */
const never = (race: Race, kmh: number): boolean => kmh > (race.record.published.vmaxKmh ?? Number.POSITIVE_INFINITY);

/** The two crossovers, km/h; null for one past the car's top speed. */
export const crossoverSpeeds = (race: Race): { awd: number | null; own: number | null } => ({ awd: never(race, race.vAwdKmh) ? null : race.vAwdKmh, own: never(race, race.vOwnKmh) ? null : race.vOwnKmh });

/** Two crossovers this near each other read as one, km/h. */
const CLOSE_KMH = 10;

/** Up to what speed the all-wheel drive leads (research §3.4): computed for this car, never a fixed speed. */
export function crossoverText(race: Race): string {
  const v = { awd: num(race.vAwdKmh), own: num(race.vOwnKmh) };
  if (never(race, race.vOwnKmh)) return t('На такій дорозі потужності вистачає, щоб зривати шини свого приводу до найвищої швидкості авто: повний веде весь час.');
  if (race.own === 'split' && race.vOwnKmh - race.vAwdKmh < CLOSE_KMH) return t('Це авто вже повнопривідне: від {own} км/год його тягу обмежує потужність, а не шини, і заблокований міжосьовий нічого не додає.', v);
  return t('Повний веде, доки тягу обмежують шини. Сам він упирається в потужність від {awd} км/год, а свій привід — від {own} км/год. Там перевага закінчується: далі обидва прискорюються однаково, лише вже набраний відрив лишається.', v);
}

/** A second after the clutch bites the car sits on its tyres, and every car of the site still accelerates hard. */
const LOOK_S = 1;

/** How much of the weight the front axle keeps in the launch, against rest. */
export function transferText(race: Race, runs: RaceRuns): string {
  const m = runs.runs[0]!.at(LOOK_S, newLaunchMoment());
  return t('Розгін переносить вагу назад: за секунду після старту на передній осі {n} % ваги, а в спокої {rest} %.', { n: pct(m.loadF / (m.loadF + m.loadR)), rest: pct(race.car.frontShare) });
}

export interface LaunchStep {
  readonly id: 'dry' | 'snow' | 'crossover' | 'owner';
  readonly surface: LaunchSurface;
  words(race: Race, runs: RaceRuns | null): DemoStep;
}

const working = (): string => t('Рахую заїзд повної моделі…');

const own = (race: Race): string => num(race.lanes[0]!.limitG, 2);
const best = (race: Race): string => num(limitG(race.car, race.lanes.find((l) => l.lane === 'ideal')!.trace.limit), 2);

const snowText = (race: Race): string => {
  const g = { own: own(race), awd: best(race) };
  return race.own === 'split' ? t('Шини тримають до {own} g зі своїм приводом і {awd} g із заблокованим міжосьовим.', g) : t('Шини тримають до {own} g зі своїм приводом і {awd} g з повним.', g);
};

const STEPS: readonly LaunchStep[] = [
  {
    id: 'dry',
    surface: 'dry',
    words: (race, runs) => ({ title: t('Старт на сухому'), text: runs ? `${transferText(race, runs)} ${against(race, runs)}` : working() }),
  },
  {
    id: 'snow',
    surface: 'snow',
    words: (race, runs) => ({
      title: t('Той самий старт на снігу'),
      text: runs ? `${snowText(race)} ${against(race, runs)}` : working(),
    }),
  },
  { id: 'crossover', surface: 'dry', words: (race) => ({ title: t('До якої швидкості веде повний'), text: crossoverText(race) }) },
];

/** The owner's car of the plan: the GT4 with the twin-clutch box against itself on other axles. */
const OWNER_CAR = 'porsche-718-cayman-gt4';
const OWNER: LaunchStep = {
  id: 'owner',
  surface: 'dry',
  words: (race, runs) => ({
    title: t('Авто власника: 718 Cayman GT4 з PDK'),
    text: runs
      ? t('Модель: Porsche такого GT4 не робила. Маса, двигун і PDK ті самі, розгін до сотні проти заднього: {gaps}. Справжній повний був би важчий і виграв би менше.', { gaps: gapsText(race, runs) })
      : working(),
  }),
};

export const launchSteps = (carId: string): readonly LaunchStep[] => (carId === OWNER_CAR ? [...STEPS, OWNER] : STEPS);

/** Where a car's own setup starts, for a race without a page. */
export const stockFigures = (car: CarBody): Pick<DrivelineSetup, 'cgHeightM' | 'frontShare'> => ({ cgHeightM: cgHeightOf(car).m, frontShare: car.body.frontShare });
