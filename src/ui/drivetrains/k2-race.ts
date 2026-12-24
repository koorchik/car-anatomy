// The race of the comparison page and of the launch scene on the whole car (stage V5c): what runs a race asks the K2
// runner for, and what the page plays once they are here. Until then, or when a car has no such run, it plays the bound
// (race.ts). Pure, so the tests run the same requests in Node.

import type { K2Request } from '../../data/k2-car.ts';
import type { K2Record } from '../../drive-layout/k2-record.ts';
import type { LaunchLane } from '../../drive-layout/launch-bound.ts';
import { roadShareOf, type LaunchSetup } from '../../drive-layout/launch-car.ts';
import { boundRun, raceRuns, recordRun, type RaceRuns } from '../../drive-layout/launch-replay.ts';
import { shortOf100, type Race } from './race.ts';
import { KmPerH, type Metres } from '../../shared/units.ts';

/** The race as the closed form has it: the same differences as race.lanes. */
export const boundRuns = (race: Race): RaceRuns => {
  const runs = race.lanes.map((lane) => boundRun(race.car, lane.trace, race.setup.splitFront));
  return { ...raceRuns(false, runs, null), deltaS: race.lanes.map((lane) => lane.deltaS) };
};

/**
 * Whether the bound's differences may stand on the page until the full runs are here. On tarmac they are the full run's to
 * within the shifts. On snow and ice the whole run is a slide past the tyres' peak, which the bound does not know: it had
 * an all-wheel drive 112 s ahead where the full run says that the car's own drive does not get to 100 at all.
 */
export const boundStandsIn = (race: Race): boolean => race.setup.surface === 'dry' || race.setup.surface === 'wet';

/** The car of a request with the visitor's figures: those of the car as made are left out, but for the section's own height of the centre of mass. */
export function k2Figures(setup: Pick<LaunchSetup, 'massKg' | 'frontShare' | 'cgHeightM'>, factory: Pick<LaunchSetup, 'massKg' | 'frontShare'>): NonNullable<K2Request['figures']> {
  return {
    cgHeightM: setup.cgHeightM,
    ...(setup.massKg === factory.massKg ? {} : { massKg: setup.massKg }),
    ...(setup.frontShare === factory.frontShare ? {} : { frontShare: setup.frontShare }),
  };
}

/**
 * The axles of a lane. At the ends of the slider a fixed split is one driven axle: no differential divides 100:0 (awd.ts
 * throws), and a lane that cannot be built would take the whole race with it. The runner keeps the run it shares with that
 * axle's own lane.
 */
const laneAxles = (lane: LaunchLane, splitFront: number): Pick<K2Request, 'lane' | 'splitFront'> =>
  lane !== 'split' ? { lane } : splitFront <= 0 ? { lane: 'rwd' } : splitFront >= 1 ? { lane: 'fwd' } : { lane, splitFront };

/**
 * The runs of a race: one a lane, the car's own drive first, for the page waits for it the most. An all-wheel drive whose
 * split was moved is measured from the split it was made with, so that one more run is the reference. `othersToM` keeps the
 * other lanes driving that far, m: a run ends at the strip's end by itself, with the own car still on its way.
 */
export function k2RaceRequests(race: Race, othersToM?: Metres): K2Request[] {
  const { setup, factory, own } = race;
  const mu = roadShareOf(race.record, setup);
  const base = { car: race.record.id, figures: k2Figures(setup, factory), surfaceMu: [mu, mu, mu, mu] as K2Request['surfaceMu'] };
  const lanes = [own, ...race.lanes.map((l) => l.lane).filter((l) => l !== own)];
  // A car that never gets to 100 km/h would drive on to the end of the longest run for nothing.
  const speed = shortOf100(race) ? { toKmh: KmPerH(0) } : {};
  const run = (lane: LaunchLane): Pick<K2Request, 'run'> => {
    const asked = { ...speed, ...(othersToM === undefined || lane === own ? {} : { toM: othersToM }) };
    return Object.keys(asked).length ? { run: asked } : {};
  };
  const requests = lanes.map((lane): K2Request => ({ ...base, ...laneAxles(lane, setup.splitFront), ...run(lane) }));
  if (own === 'split' && setup.splitFront !== factory.splitFront) requests.push({ ...base, ...laneAxles('split', factory.splitFront) });
  return requests;
}

/** What the page plays: the records in the order they were asked for. */
export function k2RaceRuns(race: Race, records: readonly K2Record[]): RaceRuns {
  const { own } = race;
  const asked = [own, ...race.lanes.map((l) => l.lane).filter((l) => l !== own)];
  const reference = records[race.lanes.length] ?? records[0]!;
  return raceRuns(true, race.lanes.map(({ lane }) => recordRun(race.car, lane, records[asked.indexOf(lane)]!)), reference.to100KmhS);
}

