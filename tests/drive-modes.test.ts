// The drive modes (stage W10): what a mode may change and what it may not. The full pedal asks for the same torque in
// every mode; the sportier mode shifts later and calls the other axle sooner; a mode of neutral figures, and a car without
// modes, drive to the last bit as before; a snapshot carries the mode. The Macan's launch control is not slower than the
// foot, and Porsche's two times for 0-100 km/h stand beside the model's as a check, not as an input.
import { beforeAll, describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { carById } from '../src/data/cars.ts';
import { driveModesOfBox, driveModesOfCar, MODE_BOXES } from '../src/data/drive-modes.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { k2Build, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { carChannel, K2_STRIDE, type K2CarChannel, type K2Record } from '../src/drive-layout/k2-record.ts';
import { mapAt } from '../src/drivetrain/control/automatic.ts';
import { CouplingControl, couplingTarget } from '../src/drivetrain/control/coupling.ts';
import { modesOf, NEUTRAL_MODE, pedalThrottle, throttlePedal, withModes } from '../src/drivetrain/control/drive-mode.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { fullLoadNm } from '../src/engine/torque-map.ts';
import { stateSize } from '../src/shared/state.ts';
import { CrankRpm, G, NewtonMetres, Seconds } from '../src/shared/units.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const MACAN = 'porsche-macan-95b';
const Q5 = 'audi-q5-fy';
const DRY: K2Request['surfaceMu'] = [1, 1, 1, 1];
const modesIn = (car: BodyCarId) => driveModesOfCar(car)!.modes;

const at = (r: K2Record, i: number, c: K2CarChannel): number => r.data[i * K2_STRIDE + carChannel(c)]!;
/** Engine speed as each gear is left, rpm: a third of a second before the next one holds. */
function shifts(r: K2Record): number[] {
  const out: number[] = [];
  for (let i = 1, last = 0; i < r.samples; i++) {
    const g = at(r, i, 'gear');
    if (g <= last) continue;
    out.push(at(r, i - 20, 'rpm'));
    last = g;
  }
  return out;
}

describe('the figures of a mode', () => {
  it('leave both ends of the pedal alone, and rise in between', () => {
    for (const box of MODE_BOXES) for (const m of driveModesOfBox(box)!.modes) {
      expect(pedalThrottle(m.pedalPower, 0)).toBe(0);
      expect(pedalThrottle(m.pedalPower, 1)).toBe(1);
      expect(pedalThrottle(m.pedalPower, 0.5)).toBeGreaterThanOrEqual(0.5);
      expect(throttlePedal(m.pedalPower, pedalThrottle(m.pedalPower, 0.37))).toBeCloseTo(0.37, 12);
    }
  });

  it('move every upshift later mode by mode and leave the one at a floored pedal where it is', () => {
    const { map } = k2Build({ car: MACAN, lane: 'own' }).car.load.control.dct!;
    const [normal, sport, plus] = modesOf(modesIn(MACAN), map);
    expect(normal!.map).toBe(map);
    map.up.forEach((_, g) => {
      const up = [normal!, sport!, plus!].map((m) => mapAt(m.map!, m.map!.up[g]!, 0.4));
      const down = [normal!, sport!, plus!].map((m) => mapAt(m.map!, m.map!.down[g]!, 0.4));
      expect(up[0]!).toBeLessThan(up[1]!);
      expect(up[1]!).toBeLessThan(up[2]!);
      // Down earlier, at a higher speed, and still under the way up.
      expect(down[0]!).toBeLessThan(down[1]!);
      expect(down[1]!).toBeLessThan(down[2]!);
      expect(down[2]!).toBeLessThan(0.95 * up[2]!);
      for (const m of [sport!, plus!]) expect(mapAt(m.map!, m.map!.up[g]!, 1)).toBeCloseTo(mapAt(map, map.up[g]!, 1), 9);
    });
  });

  it('are named as published or as ours, and belong to gearboxes of the site', () => {
    for (const box of MODE_BOXES) {
      expect(gearboxById(box), box).toBeDefined();
      const { modes, sources, unverified } = driveModesOfBox(box)!;
      expect(sources.length).toBeGreaterThan(0);
      expect(new Set(modes.map((m) => m.id)).size).toBe(modes.length);
      // Whatever a mode changes is ours, but for the top gear and the kind of start, which the makers do name.
      for (const [i, m] of modes.entries()) {
        const own = (path: string): boolean => unverified.some((u) => u === `modes[${i}].${path}` || u.startsWith(`modes[${i}].${path}.`));
        const differs = {
          pedalPower: m.pedalPower !== 1, coupling: JSON.stringify(m.coupling) !== JSON.stringify(NEUTRAL_MODE.coupling), idleRaiseRpm: m.idleRaiseRpm !== 0,
          'shift.later': m.shift.later !== 0, 'shift.hysteresis': m.shift.hysteresis !== null, 'shift.cornerMs2': m.shift.cornerMs2 !== null, 'shift.time': m.shift.time !== 1,
        };
        for (const [path, changed] of Object.entries(differs)) if (changed) expect(own(path), `${box} ${m.id} ${path}`).toBe(true);
      }
      // The launch control comes with the last mode only.
      expect(modes.slice(0, -1).every((m) => m.launch !== 'control')).toBe(true);
    }
    expect(driveModesOfCar('bmw-m3-e30')).toBeNull();
  });
});

describe('the coupling to the second axle', () => {
  const { load } = k2Build({ car: MACAN, lane: 'own' }).car;
  const own = (mode: number): { nm: (throttle: number) => number; lets: (throttle: number) => boolean } => {
    const steps = (throttle: number) => {
      const vehicle = new VehicleLoad(load).vehicle.solver;
      const c = new CouplingControl(vehicle, load.driveline!.coupling!.def, load.driveline!.coupling!.ids);
      c.mode = modesIn(MACAN)[mode]!.coupling;
      for (let i = 0; i < 3000; i++) c.step(vehicle, Seconds(0.001), throttle);
      return c;
    };
    return { nm: (t) => steps(t).capacity, lets: (t) => steps(t).lettingGo };
  };

  it('lets go of a car being parked in every mode, its kept clamp too', () => {
    const def = { maxNm: NewtonMetres(1000), control: 'predictive' } as const;
    const plus = { preloadNm: NewtonMetres(200), gain: 1.5, wake: 0.5 };
    expect(couplingTarget(def, 0, 0, 0, plus)).toBeCloseTo(200, 9);
    expect(couplingTarget(def, 0, 0.2, 0, plus)).toBeCloseTo(300, 9);
    expect(couplingTarget(def, 0, 0.2, 1, plus)).toBeCloseTo(couplingTarget(def, 0, 0.2, 1), 9);
    expect(couplingTarget({ ...def, control: 'slip' }, 0, 1, 1, plus)).toBeLessThan(100);
  });

  it('clamps harder for the same pedal, wakes on a lighter one and keeps a little clamp in Sport Plus', () => {
    const [normal, sport, plus] = [own(0), own(1), own(2)];
    expect(normal.nm(0.3)).toBeLessThan(sport.nm(0.3));
    expect(sport.nm(0.3)).toBeLessThan(plus.nm(0.3));
    expect([normal.lets(0.2), sport.lets(0.2), plus.lets(0.2)]).toEqual([true, false, false]);
    expect([normal.nm(0), sport.nm(0), Math.round(plus.nm(0))]).toEqual([0, 0, 60]);
    // No more than the clutch holds.
    expect(plus.nm(1)).toBeLessThanOrEqual(500);
  });
});

describe('the Macan with its modes', () => {
  const run = (mode: string | undefined, over: K2Request['run']) => k2RunOf({ car: MACAN, lane: 'own', surfaceMu: DRY, ...(mode ? { mode } : {}), ...(over ? { run: over } : {}) });
  const pedal = new Map<string, K2Record>();
  beforeAll(() => {
    for (const { id } of modesIn(MACAN)) pedal.set(id, run(id, { kind: 'pedal', maxS: Seconds(7) }).finish());
  }, 120_000);

  it('the floored pedal gives the same engine torque at the same speed in every mode', () => {
    const { map, engine, load } = k2Build({ car: MACAN, lane: 'own' }).car;
    const spec = withModes(load, modesIn(MACAN));
    const torque = (mode: string): number => {
      const l = new VehicleLoad(spec);
      l.command({ kind: 'vehicle', action: 'driveMode', mode });
      const sim = new EngineSim(engine);
      const crank = new LoadedCrank(map, l);
      sim.attach(crank);
      sim.startImmediately();
      sim.pedal = 1;
      // Held at 3000 rpm, as on a dyno, until the turbo has all its boost.
      for (let i = 0; i < 30000; i++) {
        sim.rpm = CrankRpm(3000);
        sim.step(Seconds(1 / 3000));
      }
      return crank.snapshot().engineNm;
    };
    // The engine's own full load, not only the same in each.
    for (const { id } of modesIn(MACAN)) expect(torque(id) / fullLoadNm(map, CrankRpm(3000)), id).toBeCloseTo(1, 3);
  });

  it('the same pedal holds each gear to higher revs, mode by mode, and is faster for it', () => {
    const [normal, sport, plus] = ['normal', 'sport', 'sport-plus'].map((id) => pedal.get(id)!);
    const [a, b, c] = [shifts(normal!), shifts(sport!), shifts(plus!)];
    expect(a[0]!).toBeLessThan(2500);
    expect(b[0]!).toBeGreaterThan(a[0]! + 800);
    expect(c[0]!).toBeGreaterThan(b[0]! + 800);
    const end = (r: K2Record) => at(r, r.samples - 1, 'v');
    expect(end(normal!)).toBeLessThan(end(sport!));
    expect(end(sport!)).toBeLessThan(end(plus!));
  });

  it('sends more to the front axle at the same pedal', () => {
    const front = (id: string) => at(pedal.get(id)!, 60, 'shaftFrontNm');
    expect(front('normal')).toBeLessThan(front('sport'));
    expect(front('sport')).toBeLessThan(front('sport-plus'));
  });

  it('idles higher in Sport', () => {
    const { map, engine, load } = k2Build({ car: MACAN, lane: 'own' }).car;
    const idle = (mode: string): number => {
      const l = new VehicleLoad(withModes(load, modesIn(MACAN)));
      l.command({ kind: 'vehicle', action: 'driveMode', mode });
      const sim = new EngineSim(engine);
      sim.attach(new LoadedCrank(map, l));
      sim.startImmediately();
      for (let i = 0; i < 9000; i++) sim.step(Seconds(1 / 3000));
      return sim.rpm;
    };
    expect(idle('normal')).toBeGreaterThan(map.idleRpm - 40);
    expect(idle('sport') - idle('normal')).toBeCloseTo(150, -1);
  });

  it('starts no slower off its launch control, and the gain is of the size Porsche gives', () => {
    const { zeroTo100S, quicker } = carById(MACAN)!.published;
    expect(quicker?.mode).toBe('Sport Plus');
    const time = (mode: string) => run(mode, undefined).finish().to100KmhS!;
    const [normal, plus] = [time('normal'), time('sport-plus')];
    expect(plus).toBeLessThanOrEqual(normal);
    // Porsche: 0.2 s. The model gains more, some 0.4: its turbo is up before the clutch closes, its foot start is a slow one.
    expect(normal - plus).toBeLessThan((zeroTo100S! - quicker!.zeroTo100S) + 0.35);
    for (const [s, own] of [[normal, zeroTo100S!], [plus, quicker!.zeroTo100S]] as const) expect(Math.abs(s / own - 1)).toBeLessThan(0.1);
  }, 120_000);

  it('the Q5 calls its rear axle sooner in its dynamic mode, as Audi says of it', () => {
    const rear = (mode: string) => {
      const r = k2RunOf({ car: Q5, lane: 'own', surfaceMu: DRY, mode, run: { kind: 'pedal', pedal: 0.2, maxS: Seconds(4) } }).finish();
      let sum = 0;
      for (let i = 0; i < r.samples; i++) sum += at(r, i, 'shaftRearNm');
      return sum / r.samples;
    };
    expect(rear('dynamic')).toBeGreaterThan(1.3 * rear('auto'));
  }, 120_000);
});

describe('a car without modes, and one in its own', () => {
  const steps = (spec: VehicleLoadSpec, engine: ConstructorParameters<typeof EngineSim>[0], map: ConstructorParameters<typeof LoadedCrank>[0]) => {
    const load = new VehicleLoad(spec);
    const sim = new EngineSim(engine);
    sim.attach(new LoadedCrank(map, load));
    sim.startImmediately();
    sim.pedal = 0.5;
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let i = 0; i < 9000; i++) sim.step(Seconds(1 / 3000));
    return { load, sim };
  };

  it('drive to the last bit alike: the neutral mode adds only its number to the snapshot', () => {
    const { map, engine, load } = k2Build({ car: MACAN, lane: 'own' }).car;
    const plain = steps(load, engine, map);
    const moded = steps(withModes(load, [{ ...NEUTRAL_MODE, id: 'normal' }]), engine, map);
    expect(moded.sim.rpm).toBe(plain.sim.rpm);
    expect(moded.load.chassis.v).toBe(plain.load.chassis.v);
    const a = plain.load.snapshot().values;
    const b = Array.from(moded.load.snapshot().values);
    expect(b.length).toBe(a.length + 1);
    const line = stateSize(plain.load.driveline!);
    b.splice(b.length - line - 1, 1);
    expect(b).toEqual(Array.from(a));
    expect(plain.load.frame().mode).toBeUndefined();
    // Asked for a mode it has not, a car keeps its own.
    plain.load.command({ kind: 'vehicle', action: 'driveMode', mode: 'sport' });
    expect(plain.load.mode).toBeNull();
  }, 60_000);

  describe('the 718 GT4 in the drive', () => {
    const drive = driveOf(factoryBuild('porsche-718-cayman-gt4'));
    const engine = synthConfig(drive.engine).sim;

    it('comes with its own button and starts in Normal', () => {
      expect(drive.spec.modes!.map((m) => m.id)).toEqual(['normal', 'pdk-sport']);
      expect(new VehicleLoad(structuredClone(drive.spec)).mode!.id).toBe('normal');
    });

    it('hands its mode over beside its hot brakes, each in its own place of the snapshot', () => {
      const { spec } = withOwnBrakes(drive);
      const { load, sim } = steps(spec, engine, drive.map);
      load.command({ kind: 'vehicle', action: 'driveMode', mode: 'pdk-sport' });
      load.command({ kind: 'vehicle', action: 'brake', value: 0.5 });
      sim.pedal = 0;
      for (let i = 0; i < 3000; i++) sim.step(Seconds(1 / 3000));
      const copy = new VehicleLoad(structuredClone(spec));
      copy.restore(structuredClone(load.snapshot()));
      expect(copy.mode!.id).toBe('pdk-sport');
      expect(copy.frame().brakes).toEqual(load.frame().brakes);
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
    }, 60_000);

    it('shifts up at higher revs in PDK Sport, holds its gear in a corner and tells the dash where it will shift', () => {
      const go = (mode: string, sideways: number) => {
        const { load, sim } = steps(drive.spec, engine, drive.map);
        load.command({ kind: 'vehicle', action: 'driveMode', mode });
        const car = (load.chassis as RoadChassis).car;
        // The launch before this was in the car's own mode, so the gear it is in by now counts as the start.
        const from = load.dct!.tcu.gear;
        let top = from;
        for (let i = 0; i < 24000; i++) {
          if (sideways) car.ay = sideways;
          sim.step(Seconds(1 / 3000));
          top = Math.max(top, load.dct!.tcu.gear);
        }
        if (sideways) car.ay = sideways;
        const { upRpm, id } = load.frame().mode!;
        return { from, top, up: upRpm, id };
      };
      const normal = go('normal', 0);
      const sport = go('pdk-sport', 0);
      expect(sport.id).toBe('pdk-sport');
      expect(sport.up).toBeGreaterThan(normal.up + 500);
      expect(sport.top).toBeLessThan(normal.top);
      expect(sport.top).toBeGreaterThan(sport.from);
      const corner = go('pdk-sport', 0.5 * G);
      expect(corner.top).toBe(corner.from);
      expect(go('normal', 0.5 * G).top).toBe(normal.top);
      // The mark goes where the corner holds the gear to.
      expect(corner.up).toBeGreaterThan(sport.up + 500);
    }, 60_000);

    it('shifts on a floored pedal in a corner as on the straight: holding on would leave the engine on its limiter', () => {
      const gears = (sideways: number): number[] => {
        const { load, sim } = steps(drive.spec, engine, drive.map);
        load.command({ kind: 'vehicle', action: 'driveMode', mode: 'pdk-sport' });
        sim.pedal = 1;
        const { car } = load.chassis as RoadChassis;
        const seen: number[] = [];
        for (let i = 0; i < 24000; i++) {
          if (sideways) car.ay = sideways;
          sim.step(Seconds(1 / 3000));
          if (load.dct!.tcu.gear !== seen[seen.length - 1]) seen.push(load.dct!.tcu.gear);
        }
        return seen;
      };
      const corner = gears(0.5 * G);
      expect(corner.length).toBeGreaterThan(2);
      expect(corner).toEqual(gears(0));
    }, 60_000);

    it('keeps no seventh waiting in sixth in PDK Sport, which never takes it by itself; the paddles still may', () => {
      const { load, sim } = steps(drive.spec, engine, drive.map);
      load.command({ kind: 'vehicle', action: 'driveMode', mode: 'pdk-sport' });
      sim.pedal = 1;
      const waits = (seconds: number): Set<number> => {
        const seen = new Set<number>();
        for (let i = 0; i < seconds * 3000; i++) {
          sim.step(Seconds(1 / 3000));
          if (load.dct!.tcu.gear === 5 && load.dct!.tcu.waiting >= 0) seen.add(load.dct!.tcu.waiting);
        }
        return seen;
      };
      // Sixth goes in at some 21 s.
      expect([...waits(30)]).toEqual([4]);
      load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
      expect(waits(2)).toContain(6);
    }, 60_000);
  });
});
