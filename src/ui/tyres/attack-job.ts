// The laps against the clock, worked out for the page: a request of its panel becomes a run of the core
// (src/tyres/attack.ts), and every lap goes to the page the moment it is ready. The same queue serves a worker
// (attack-worker.ts) and, where none can start, the page's own thread (attack-runner.ts). It has one run at a time: a
// later request, a slider that has moved on, takes the place of the one in work.

import { CARS } from '../../data/cars.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { lapAwdDrive, lapCarDrive } from '../../data/car-drive.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { attackSpec } from '../../lubrication/attack-scenario.ts';
import { lapFor, lapPowertrain } from '../../lubrication/scenario.ts';
import type { BarGauge, Celsius, Millimetres, Seconds } from '../../shared/units.ts';
import { AttackRun, lapOnShares, type AttackLap, type AttackPace, type AttackSpec } from '../../tyres/attack.ts';
import { evenShares } from '../../tyres/lap-heat.ts';
import { sizeAt } from '../../tyres/widths.ts';
import type { AxleSizes } from '../../vehicle/car-tyre.ts';
import { vehicleSpec, type CarRecord } from '../../vehicle/car.ts';
import type { LapTrace } from '../../vehicle/lap.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { hasCarLap } from '../car/lap-cars.ts';
import type { CarId } from '../../data/ids.ts';

export interface AttackRequest {
  readonly car: CarId;
  readonly tyre: TyreId;
  /** Width over the factory tyre's. */
  readonly wideFront: Millimetres;
  readonly wideRear: Millimetres;
  /** Cold pressures. */
  readonly front: BarGauge;
  readonly rear: BarGauge;
  readonly air: Celsius;
  readonly road: Celsius;
  readonly laps: number;
  readonly pace: AttackPace;
}

/** What the page has to say of the car of a run and has no other cheap way to know. */
export interface AttackFacts {
  /** The lap shifts the car's own gears; otherwise the site's usual box stands in for them. */
  readonly ownGearbox: boolean;
  /** Its own lap in the overview (hasCarLap), and its place on the oil page. */
  readonly carLap: boolean;
  readonly oilPage: boolean;
}

/** A lap on its way to the page: without the circuit, which the page has. */
export type SentLap = Omit<AttackLap, 'trace'> & { readonly trace: Omit<LapTrace, 'track'> };

export type AttackMessage = { readonly id: number; readonly request: AttackRequest } | { readonly stop: true };
export type AttackAnswer =
  | { readonly id: number; readonly lap: SentLap }
  /** The lap of this car on these tyres when their friction never changes. */
  | { readonly id: number; readonly canonical: Seconds; readonly facts: AttackFacts }
  | { readonly id: number; readonly done: true }
  | { readonly id: number; readonly error: string };

type Powertrain = AttackSpec['car']['powertrain'];
const powertrains = new Map<string, Powertrain>();

function partsOf(car: CarId) {
  const record = CARS[car]!;
  const vehicle = vehicleSpec(record);
  const design = designFromSpec(engineById(record.engine)!);
  const published = engineFacts(record.engine) ?? null;
  return { record, vehicle, design, published };
}

/** The sizes other than the car's own; null where neither axle has one, so that such a run is the car's to the bit. */
function sizesOf({ tyre: { size, sizeRear } }: CarRecord, front: Millimetres, rear: Millimetres): AxleSizes | null {
  if (!front && !rear) return null;
  const on = (made: string, change: Millimetres) => (change ? sizeAt(parseTyreSize(made), change) : null);
  return [on(size, front), on(sizeRear ?? size, rear)];
}

/** The core's spec of a request. */
export function specOf({ car, tyre, wideFront, wideRear, front, rear, ...rest }: AttackRequest): AttackSpec {
  const { record, vehicle, design, published } = partsOf(car);
  let powertrain = powertrains.get(car);
  if (!powertrain) powertrains.set(car, (powertrain = lapPowertrain(design, published, vehicle)));
  return attackSpec(record, vehicle, powertrain, { ...rest, tyre, sizes: sizesOf(record, wideFront, wideRear), pressures: [front, rear], resetAfter: null });
}

/** The time of the lap without heat: on the car's own sizes the canonical one, which the oil page and the suspensions' lap scene have. */
export function canonicalTime(request: AttackRequest): Seconds {
  if (request.wideFront || request.wideRear) {
    const { car } = specOf(request);
    return lapOnShares(car, evenShares(car.track.n, 1)).lapTime as Seconds;
  }
  const { vehicle, design, published } = partsOf(request.car);
  return lapFor(design, published, vehicle, request.tyre).lapTime as Seconds;
}

export const factsOf = (car: CarId): AttackFacts => ({
  ownGearbox: !!(lapCarDrive(car) ?? lapAwdDrive(car)), carLap: hasCarLap(car), oilPage: SUMP_CARS.some((one) => one.car === car),
});

const sent = ({ trace: { track: _track, ...trace }, ...lap }: AttackLap): SentLap => ({ ...lap, trace });

/** Answers requests through `send`, half a lap at a time, hearing its messages in between. */
export function serveAttack(send: (answer: AttackAnswer) => void): (message: AttackMessage) => void {
  let job: { id: number; request: AttackRequest; run: AttackRun | null; told: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const work = (): void => {
    timer = null;
    if (!job) return;
    const { id, request } = job;
    try {
      const run = (job.run ??= new AttackRun(specOf(request)));
      if (job.told > 0 && job.told === run.laps.length && run.done) {
        // Over before it is told: on the page's own thread the answer brings the next run at once.
        job = null;
        send({ id, done: true });
        return;
      }
      run.advance(1);
      if (run.laps.length > job.told) {
        send({ id, lap: sent(run.laps[job.told]!) });
        // The first lap is what the visitor waits for; the line it is held against can come after it.
        if (job.told++ === 0) send({ id, canonical: canonicalTime(request), facts: factsOf(request.car) });
      }
      timer = setTimeout(work, 0);
    } catch (error) {
      job = null;
      send({ id, error: String(error) });
    }
  };

  return (message) => {
    if ('stop' in message) {
      job = null;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      return;
    }
    job = { ...message, run: null, told: 0 };
    timer ??= setTimeout(work, 0);
  };
}
