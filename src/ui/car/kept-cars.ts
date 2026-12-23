// Which cars the car section keeps built while they are off the stage. A car takes a while to build and holds some 13 MB
// of vertices, and as much again on the GPU. The site's own cars are few, so on a desktop each stays once it was opened
// and coming back is instant; on a phone only the car shown and the one before it do. A build of the car builder is
// another car each time a part changes, and a visitor may try any number of them: only the last one stays.

interface Built {
  model: { dispose(): void };
}

/** Cars kept on a phone, the one shown included. */
const PHONE_CARS = 2;

export class KeptCars<T extends Built> {
  /** The one shown last at the end. */
  private readonly cars = new Map<string, { car: T; build: boolean }>();

  /** How many are kept, for checks. */
  get size(): number {
    return this.cars.size;
  }

  /** The car of `key`, if it was kept, or a new one from `make`; `build` marks a build of the car builder. */
  take(key: string, build: boolean, make: () => T): T {
    const kept = this.cars.get(key) ?? { car: make(), build };
    this.cars.delete(key);
    this.cars.set(key, kept);
    return kept.car;
  }

  /** Frees what is not worth keeping now that the car taken last is on the stage and every other one off it. */
  trim(phone: boolean): void {
    let stay = 0;
    let builds = 0;
    for (const [key, { car, build }] of [...this.cars].reverse()) {
      if (!(phone && stay >= PHONE_CARS) && !(build && builds > 0)) {
        stay++;
        if (build) builds++;
        continue;
      }
      this.cars.delete(key);
      car.model.dispose();
    }
  }
}
