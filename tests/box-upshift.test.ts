// A box that picks its gears by itself does not leave the engine on its limiter. The map reads the road's speed, and a
// floored engine is ahead of it by whatever the driving tyres slip: the 718 Cayman GT4's PDK stayed in fifth at 248 km/h for
// good on winter tyres. So the engine calls the next gear too, once it has held the map's line for a moment
// (control/dct-car.ts). Wheels that spin at the start must not run the box up its gears for that.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { withStability } from '../src/car-designer/drive-stability.ts';
import { onTyres } from '../src/car-designer/drive-tyres.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { buildAutomaticDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { driveModesOfCar } from '../src/data/drive-modes.ts';
import { engineById } from '../src/data/engines.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { k2Build } from '../src/data/k2-car.ts';
import { automaticRig, runAutomatic } from '../src/drivetrain/automatic-runs.ts';
import { withModes } from '../src/drivetrain/control/drive-mode.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim, type SimParams } from '../src/engine/sim.ts';
import type { EngineTorqueMap } from '../src/engine/torque-map.ts';
import { KMH_PER_MPS, Seconds } from '../src/shared/units.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { SURFACE_MU, type RoadSurfaceId } from '../src/vehicle/surface.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { TYRE_IDS, type TyreId } from '../src/vehicle/vehicle.ts';

const GT4 = 'porsche-718-cayman-gt4';
const MACAN = 'porsche-macan-95b';
/** The cars whose box shifts itself by the map of control/dct-car.ts: the PDKs and the S tronics. */
const BOXES = [GT4, MACAN, 'audi-q5-fy', 'audi-q5-8r'] as const satisfies readonly BodyCarId[];
/** The engine stands on its limiter from here, rpm under it: fuel comes back 180 rpm down (loaded-crank.ts). */
const NEAR = 100;
const OFF = 200;

interface Car {
  engine: SimParams;
  map: EngineTorqueMap;
  load: VehicleLoadSpec;
}

/** The car on a tyre: the GT4 as the drive of the overview has it, with its stability control, the others as the drivetrain section. */
function carOn(id: BodyCarId, tyre: TyreId): Car {
  if (id === GT4) {
    const d = withStability(withOwnBrakes(driveOf(onTyres(factoryBuild(id), { id: tyre }))));
    return { engine: synthConfig(d.engine).sim, map: d.map, load: d.spec };
  }
  const { car: { engine, map, load } } = k2Build({ car: id, lane: 'own' });
  const record = carById(id)!;
  const { chassis } = load;
  if (chassis.kind !== 'road') throw new Error('no whole chassis');
  const other = tyreFor({ ...record, tyre: { ...record.tyre, id: tyre } });
  return { engine, map, load: withModes({ ...load, tyres: load.tyres.map(() => other), chassis: { ...chassis, core: { ...chassis.core, tyre: other } } }, driveModesOfCar(id)?.modes) };
}

class InD {
  readonly sim: EngineSim;
  readonly load: VehicleLoad;
  readonly dt: Seconds;
  t = 0;
  /** The longest the engine stood on its limiter with a higher gear left, s. */
  worst = 0;
  /** Seconds to 100 km/h. */
  to100 = 0;
  /** Every upshift: the gear it left, from 0, and the road's speed, m/s. */
  readonly ups: Array<{ gear: number; v: number }> = [];
  private spell = 0;
  private readonly limit: number;
  private readonly top: number;

  constructor({ engine, map, load }: Car, o: { mode?: string; road?: RoadSurfaceId; esp?: boolean } = {}) {
    this.sim = new EngineSim(engine);
    this.load = new VehicleLoad(structuredClone(load));
    this.sim.attach(new LoadedCrank(map, this.load));
    this.sim.startImmediately();
    this.dt = Seconds(Math.min(1 / 3000, this.load.maxStepS()));
    this.limit = map.limitRpm;
    const mode = load.modes?.find((m) => m.id === o.mode);
    this.top = Math.min(this.load.dct!.spec.gears.length, mode?.shift.topGear ?? Infinity) - 1;
    this.road.surfaceMu.fill(SURFACE_MU[o.road ?? 'dry']);
    if (mode) this.load.command({ kind: 'vehicle', action: 'driveMode', mode: mode.id });
    this.load.command({ kind: 'vehicle', action: 'esp', on: o.esp ?? true });
    this.load.command({ kind: 'vehicle', action: 'dctAuto', on: true });
    this.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let t = 0; t < 1; t += this.dt) this.sim.step(this.dt);
    this.sim.pedal = 1;
  }

  get road(): RoadChassis {
    return this.load.chassis as RoadChassis;
  }

  get gear(): number {
    return this.load.dct!.spec.manual.indexOf(this.load.control.sleeve);
  }

  run(seconds: number): this {
    for (let i = Math.round(seconds / this.dt); i > 0; i--) {
      const was = this.gear;
      this.sim.step(this.dt);
      this.t += this.dt;
      const { gear, sim: { rpm } } = this;
      const { v } = this.road;
      if (gear > was) this.ups.push({ gear: was, v });
      if (this.to100 === 0 && v * KMH_PER_MPS >= 100) this.to100 = this.t;
      if (gear < this.top && rpm > this.limit - NEAR) this.worst = Math.max(this.worst, this.spell += this.dt);
      else if (rpm < this.limit - OFF) this.spell = 0;
    }
    return this;
  }
}

/** The lowest road speed at which the car's own map leaves a gear, whatever the pedal, m/s. */
const lightest = (r: InD, gear: number): number => r.load.dct!.spec.map.up[gear]![0]!;

/** No gear is taken before the road is at the speed where the car's own map would use the next one, however the wheels spin. */
function slowlyUp(run: InD): void {
  expect(run.ups.length).toBeGreaterThan(0);
  for (const { gear, v } of run.ups) expect(v, `gear ${gear + 1}`).toBeGreaterThanOrEqual(lightest(run, gear));
}

describe('a box in D with the pedal floored', () => {
  it.each(BOXES.flatMap((id) => TYRE_IDS.map((tyre) => [id, tyre] as const)))('%s on %s tyres does not stand on the limiter with a gear left', (id, tyre) => {
    const run = new InD(carOn(id, tyre)).run(35);
    expect(run.worst).toBeLessThan(1);
    expect(run.gear).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it.each(BOXES.flatMap((id) => (driveModesOfCar(id)?.modes ?? []).slice(1).flatMap(({ id: mode }) => (['winter', 'slick'] as const).map((tyre) => [id, mode, tyre] as const))))(
    '%s in %s on %s tyres neither', (id, mode, tyre) => {
      expect(new InD(carOn(id, tyre), { mode }).run(35).worst).toBeLessThan(1);
    }, 60_000);

  it.each([[GT4, 'winter', 'wet'], [GT4, 'semi', 'wet'], [GT4, 'winter', 'snow'], [GT4, 'semi', 'snow'], [MACAN, 'winter', 'wet'], ['audi-q5-fy', 'winter', 'wet']] as const)('%s on %s tyres on a road with %s neither, and its wheels do not run it up', (id, tyre, road) => {
    const run = new InD(carOn(id, tyre), { road }).run(30);
    expect(run.worst).toBeLessThan(1);
    slowlyUp(run);
  }, 60_000);

  it('takes the GT4 on winter tyres past the 248 km/h it was held at', () => {
    const run = new InD(carOn(GT4, 'winter')).run(60);
    expect(run.gear).toBe(5);
    expect(run.road.v * KMH_PER_MPS).toBeGreaterThan(290);
  }, 60_000);

  it('holds the eight-speed automatic off the limiter on every tyre', () => {
    const own = buildAutomaticDrive('toyota-gr-supra-a90');
    const { car } = own;
    for (const id of TYRE_IDS) {
      const ad = { ...own, tyre: tyreFor({ ...car, tyre: { ...car.tyre, id } }) };
      const rig = automaticRig(ad, engineById(car.engine)!);
      rig.sim.pedal = 1;
      let [spell, worst] = [0, 0];
      runAutomatic(rig, Seconds(30), ({ sim, load: { control }, dt }) => {
        if (control.gear < control.spec.gears.length - 1 && sim.rpm > ad.map.limitRpm - NEAR) worst = Math.max(worst, spell += dt);
        else if (sim.rpm < ad.map.limitRpm - OFF) spell = 0;
      });
      expect(worst, id).toBeLessThan(1);
    }
  }, 60_000);
});

describe('the engine\'s call', () => {
  it.each([[GT4, false], [MACAN, true], ['audi-q5-fy', true]] as const)('%s on snow without a traction control takes no gear before the road is fast enough for it', (id, esp) => {
    slowlyUp(new InD(carOn(id, 'winter'), { road: 'snow', esp }).run(12));
  }, 60_000);

  it('is handed over between the threads in the middle of its wait', () => {
    const car = carOn(GT4, 'winter');
    const one = new InD(car);
    const called = (r: InD): number => (r.load.dct as unknown as { called: number }).called;
    while (called(one) < 0.1 && one.t < 20) one.run(one.dt);
    expect(called(one)).toBeGreaterThan(0);
    const two = new InD(car);
    two.sim.restore(one.sim.snapshot());
    two.sim.pedal = 1;
    expect(called(two)).toBe(called(one));
    for (const r of [one, two]) r.run(1);
    expect(two.gear).toBe(one.gear);
    expect(two.sim.rpm).toBe(one.sim.rpm);
  }, 60_000);
});
