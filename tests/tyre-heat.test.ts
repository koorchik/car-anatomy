// The heat, the pressure and the wear of a tyre (src/tyres/thermal.ts, wear.ts, car-heat.ts): no joule is lost, the step
// does not matter, the gas keeps its law, a car whose tyres have no heat runs as it did, and the audio thread can pay.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { CARS } from '../src/data/cars.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { BarGauge, Celsius, Joules, Metres, MetresPerS, Millimetres, Newtons, Seconds, SquareMetres, Watts } from '../src/shared/units.ts';
import { chassisFromCore } from '../src/suspension/chassis-core.ts';
import { FreeCar } from '../src/suspension/free-car.ts';
import { lapSlipPower } from '../src/suspension/lap-slip.ts';
import { newWheelGrip } from '../src/suspension/lap-wheels.ts';
import { gripChassisFor } from '../src/suspension/lap.ts';
import { CarHeat, HEAT_STEP_S, type CarHeatSpec } from '../src/tyres/car-heat.ts';
import { surfaceShare } from '../src/tyres/grip.ts';
import { openAccount, storedJ, type HeatAccount } from '../src/tyres/heat-account.ts';
import { rubberOf } from '../src/tyres/rubber.ts';
import { pressureStiffness } from '../src/tyres/size.ts';
import { slipAtUsage, slipPower } from '../src/tyres/slip-power.ts';
import { hotPressure, TyreHeat, type HeatedTyre } from '../src/tyres/thermal.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { treadLost, treadWorn, wornDryPeak, wornOnSnow, wornStiffness } from '../src/tyres/wear.ts';
import { sampleDt } from '../src/vehicle/lap.ts';
import type { RoadSpec } from '../src/vehicle/road-chassis.ts';
import { brushForce } from '../src/vehicle/tyre.ts';
import { BRUSH_SLIP_STIFFNESS } from '../src/vehicle/tyre-data.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { newWheelBus, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';

const AIR = Celsius(20);
const tyre = (type: TyreId, widthMm = 245, radius = 0.33): HeatedTyre => ({ rubber: rubberOf(type), width: Millimetres(widthMm), radius: Metres(radius), pressure: BarGauge(2.3) });
const GT4_FRONT = tyre('semi', 245, 0.34);
const GT4_REAR = tyre('semi', 295, 0.342);
const specOf = (type: TyreId, change: Partial<CarHeatSpec> = {}): CarHeatSpec => ({ front: tyre(type), rear: tyre(type), air: AIR, road: Celsius(30), ...change });

/** The GT4 on semi-slicks on its canonical lap: the slip of every sample at every wheel. */
const lap = (() => {
  const id = 'porsche-718-cayman-gt4';
  const scene = SUMP_CARS.find((c) => c.vehicle.carId === id)!;
  const trace = lapFor(designFromSpec(engineById(scene.engineId)!), engineFacts(scene.engineId) ?? null, scene.vehicle, 'semi');
  const gc = gripChassisFor(CARS[id]!, TYRES.semi);
  const grip = newWheelGrip();
  return Array.from(trace.t, (_, i) => {
    const power = lapSlipPower(gc, trace, i, new Float64Array(WHEELS), grip);
    return { dt: sampleDt(trace, i), v: MetresPerS(trace.v[i]!), power, fz: Float64Array.from(grip.fz) };
  });
})();

/** The four tyres over laps of it, in steps of at most `stepS`; `each` sees them at the end of every sample. */
function heatOver(laps: number, stepS: number, each: (heat: TyreHeat, sample: number) => void = () => undefined): TyreHeat & { made: HeatAccount } {
  const heat = new TyreHeat([GT4_FRONT, GT4_FRONT, GT4_REAR, GT4_REAR], AIR, Celsius(30));
  const made = openAccount(heat);
  for (let n = 0; n < laps; n++)
    lap.forEach(({ dt, v, power, fz }, i) => {
      const steps = Math.max(1, Math.ceil(dt / stepS));
      for (let k = 0; k < steps; k++) for (let w = 0; w < WHEELS; w++) heat.step(Seconds(dt / steps), w, Watts(power[w]!), Newtons(fz[w]!), v, v, 'dry');
      each(heat, i);
    });
  return Object.assign(heat, { made });
}

describe('the heat of a tyre', () => {
  it('goes to the road, to the air and into the tyre, and not a thousandth of it elsewhere', () => {
    const heat = heatOver(2, 0.01);
    for (let w = 0; w < WHEELS; w++) {
      const { slipJ, rollingJ, roadJ, airJ } = heat.made;
      const made = slipJ[w]! + rollingJ[w]!;
      expect(made).toBeGreaterThan(5e5);
      expect(Math.abs((roadJ[w]! + airJ[w]! + storedJ(heat, w)) / made - 1)).toBeLessThan(1e-3);
    }
  });

  it('is gone in the end from a tyre that stands: every node comes to the air', () => {
    const heat = new TyreHeat([tyre('street')], AIR, AIR);
    heat.surface[0] = 140;
    heat.bulk[0] = 90;
    heat.gas[0] = 60;
    for (let t = 0; t < 6 * 3600; t += 0.5) heat.step(Seconds(0.5), 0, Watts(0), Newtons(4000), MetresPerS(0), MetresPerS(0), 'dry');
    for (const node of [heat.surface, heat.bulk, heat.gas]) expect(node[0]).toBeCloseTo(AIR, 1);
  });

  it('comes out the same from steps of 5 and of 10 ms, within half a degree all round a lap', () => {
    const coarse: number[] = [];
    const nodes = (heat: TyreHeat): number[] => [...heat.surface, ...heat.bulk, ...heat.gas];
    heatOver(1, 0.01, (heat) => coarse.push(...nodes(heat)));
    let at = 0;
    let worst = 0;
    heatOver(1, 0.005, (heat) => nodes(heat).forEach((T) => (worst = Math.max(worst, Math.abs(T - coarse[at++]!)))));
    expect(at).toBe(coarse.length);
    expect(worst).toBeLessThan(0.5);
  });

  it('brings the rear of the GT4 on semi-slicks to 80–95 °C within ten canonical laps, and not in the first', () => {
    const rears: number[] = [];
    heatOver(10, 0.02, (heat, i) => {
      if (i === lap.length - 1) rears.push(Math.max(heat.bulk[RL]!, heat.bulk[RR]!));
    });
    expect(rears[0]).toBeLessThan(45);
    for (let n = 1; n < rears.length; n++) expect(rears[n]).toBeGreaterThan(rears[n - 1]!);
    expect(rears.at(-1)).toBeGreaterThan(80);
    expect(rears.at(-1)).toBeLessThan(95);
  });

  it('is washed off by water: the tread stays near the road’s temperature where dry asphalt lets it heat', () => {
    const warmed = (on: 'dry' | 'wet'): number => {
      const heat = new TyreHeat([tyre('street')], Celsius(16), Celsius(16));
      for (let t = 0; t < 60; t += 0.01) heat.step(Seconds(0.01), 0, Watts(4000), Newtons(4000), MetresPerS(25), MetresPerS(25), on);
      return heat.surface[0]! - 16;
    };
    expect(warmed('wet')).toBeLessThan(10);
    expect(warmed('dry')).toBeGreaterThan(2 * warmed('wet'));
  });
});

describe('the friction of a car that has rolled for half an hour', () => {
  /** What is left of the friction it set off with, the road and the air at one temperature. */
  const after = (type: TyreId, on: 'dry' | 'wet' | 'snow' | 'ice', at: number): number => {
    const heat = new CarHeat(specOf(type, { air: Celsius(at), road: Celsius(at), surface: [on, on, on, on] }));
    const bus = newWheelBus();
    bus.vx.fill(20);
    bus.rEff.fill(0.33);
    bus.omega.fill(20 / 0.33);
    bus.fz.fill(4000);
    const [before] = heat.share;
    for (let t = 0; t < 1800; t += HEAT_STEP_S) heat.after(bus, HEAT_STEP_S);
    expect(heat.heat.bulk[0]).toBeGreaterThan(at + 10);
    return heat.share[0]! / before!;
  };

  it('is on ice what the ice’s own temperature gives: a tread warm inside melts none of it', () => {
    for (const type of ['nordic', 'studded', 'winter'] as const) expect(after(type, 'ice', -10)).toBe(1);
  });

  it('stays in the wet and on snow near what the tests found at that temperature of the road', () => {
    // The TCS stops at 7 and at 16 °C were made on tyres that had rolled too: the winter tyre is the better one at 7 °C.
    for (const type of ['touring', 'winter'] as const) for (const at of [7, 16]) expect(Math.abs(after(type, 'wet', at) - 1), `${type} ${at}`).toBeLessThan(0.05);
    expect(after('winter', 'snow', -3)).toBe(1);
  });
});

describe('the gas', () => {
  it('keeps the law of a closed volume: the absolute pressure goes as the absolute temperature', () => {
    for (const cold of [1.6, 2.3, 3]) for (const air of [-10, 20, 35]) for (const gas of [-10, 20, 60, 90]) {
      const law = ((cold + 1.013) * (gas + 273.15)) / (air + 273.15) - 1.013;
      expect(hotPressure(BarGauge(cold), Celsius(gas), Celsius(air))).toBeCloseTo(law, 12);
    }
    // Cold gas has the cold pressure to the last bit, or a tyre at its reference would not be exactly the car's own.
    for (let bar = 1; bar < 4; bar += 0.1) for (const air of [-7.3, 20, 33.1]) expect(hotPressure(BarGauge(bar), Celsius(air), Celsius(air))).toBe(bar);
    // What a track day sees: some 0.4 bar from 20 to 60 °C.
    expect(hotPressure(BarGauge(2.3), Celsius(60), AIR) - 2.3).toBeCloseTo(0.452, 3);
  });
});

describe('the slip where only the force is known', () => {
  it('is the brush form turned round', () => {
    for (const id of ['street', 'semi', 'slick'] as const) for (const usage of [0.1, 0.5, 0.9, 0.999]) {
      const mu = TYRES[id].mu;
      expect(brushForce(BRUSH_SLIP_STIFFNESS[id] * 4000, mu * 4000, slipAtUsage(id, mu, usage)) / (mu * 4000)).toBeCloseTo(usage, 9);
    }
    expect(slipPower('street', Newtons(0), 0, Newtons(4000), MetresPerS(30))).toBe(0);
    expect(slipPower('street', Newtons(4000), 1, Newtons(4000), MetresPerS(30))).toBeCloseTo((4000 * 30 * 3) / 22, 6);
  });
});

describe('the wear', () => {
  it('gives the Flat-Trac’s worn tyre and the ADAC’s on snow, and nothing on a new one', () => {
    const lost = treadLost(rubberOf('street'), Millimetres(0.4 * 8));
    expect(lost).toBeCloseTo(0.6, 12);
    expect(wornStiffness(lost)).toBeCloseTo(1.3, 12);
    expect(wornDryPeak(lost)).toBeCloseTo(1.1, 12);
    // Five winter tyres: 12.4 % more way with half of the tread and 20.5 % with a quarter; the pull lost 8.8 and 15.9 %.
    expect(1 / wornOnSnow(0.5)).toBeCloseTo(1.124, 1);
    expect(wornOnSnow(0.5)).toBeCloseTo(1 - 0.088, 1);
    expect(1 / wornOnSnow(0.75)).toBeCloseTo(1.205, 1);
    expect(wornOnSnow(0.75)).toBeCloseTo(1 - 0.159, 1);
    // A bald tyre is a slick.
    expect(wornOnSnow(1)).toBeCloseTo(0.24, 12);
    for (let lost = 0; lost < 1; lost += 0.05) expect(wornOnSnow(lost + 0.05)).toBeLessThan(wornOnSnow(lost));
    for (const id of Object.keys(TYRES) as TyreId[]) {
      const none = treadLost(rubberOf(id), TYRE_TYPES[id].tread.value);
      expect([wornStiffness(none), wornDryPeak(none), wornOnSnow(none)]).toEqual([1, 1, 1]);
    }
  });

  it('takes the tread by the work on its area, a semi-slick some hundredths of a millimetre a lap', () => {
    const one = treadWorn(rubberOf('semi'), Joules(1e6), SquareMetres(0.6));
    expect(treadWorn(rubberOf('semi'), Joules(2e6), SquareMetres(0.6))).toBeCloseTo(2 * one, 12);
    expect(treadWorn(rubberOf('semi'), Joules(1e6), SquareMetres(1.2))).toBeCloseTo(one / 2, 12);
    const heat = heatOver(1, 0.02);
    for (let w = 0; w < WHEELS; w++) {
      const worn = treadWorn(rubberOf('semi'), Joules(heat.made.slipJ[w]!), SquareMetres(heat.area[w]!));
      expect(worn).toBeGreaterThan(0.01);
      expect(worn).toBeLessThan(0.1);
    }
  });

  it('lets water lift a worn tyre earlier', () => {
    const share = (treadMm: number): number => {
      const worn = { ...tyre('street'), tread: Millimetres(treadMm) };
      const heat = new CarHeat(specOf('street', { front: worn, rear: worn, surface: ['wet', 'wet', 'wet', 'wet'], water: Millimetres(4) }));
      const bus = newWheelBus();
      bus.vx.fill(20);
      bus.rEff.fill(0.33);
      bus.omega.fill(20 / 0.33);
      bus.fz.fill(4000);
      heat.after(bus, HEAT_STEP_S);
      return heat.share[0]!;
    };
    expect(share(3)).toBeLessThan(share(8) - 0.05);
  });
});

describe('a car with it', () => {
  const drive = driveOf(factoryBuild('civic-type-r-fk8'));
  const core = drive.spec.chassis.core as RoadSpec;
  const carWith = (heat?: CarHeatSpec | null): FreeCar => new FreeCar(chassisFromCore(core.chassis), { tyre: core.tyre, heat });
  /** Into a bend and on the brakes. */
  const run = (car: FreeCar, seconds: number): void => {
    for (let i = 0, n = Math.round(seconds * 1000); i < n; i++) {
      car.steer = 0.04;
      car.setDrive(car.t < 1 ? 2 : -4);
      car.step(0.001);
    }
  };

  it('runs as it did where the heat is off', () => {
    const [without, off] = [carWith(), carWith(null)];
    for (const car of [without, off]) {
      car.place(0, 0, 0, 25, 0);
      run(car, 3);
    }
    expect(off.snapshotSize()).toBe(without.snapshotSize());
    const values = (car: FreeCar): Float64Array => {
      const out = new Float64Array(car.snapshotSize());
      car.snapshot(out, 0);
      return out;
    };
    expect(values(off)).toEqual(values(without));
    expect([...without.bus.surfaceMu]).toEqual([1, 1, 1, 1]);
  });

  it('touches no bit of the first step on tyres at their reference: every factor is exactly 1', () => {
    const reference = TYRE_TYPES.street.dry.reference;
    const [cold, warm] = [carWith(), carWith(specOf('street', { air: reference, road: reference }))];
    for (const car of [cold, warm]) {
      car.place(0, 0, 0, 25, 0);
      car.steer = 0.04;
      car.setDrive(-4);
      for (let i = 0; i < 9; i++) car.step(0.001);
    }
    expect([warm.x, warm.y, warm.yaw, warm.u, warm.v, warm.r]).toEqual([cold.x, cold.y, cold.yaw, cold.u, cold.v, cold.r]);
  });

  it('writes each wheel’s share by its own temperature, and its tyre by its own pressure', () => {
    const car = carWith(specOf('semi', { air: Celsius(5), road: Celsius(5) }));
    const { slipJ } = openAccount(car.heat!.heat);
    car.place(0, 0, 0, 30, 0);
    const heat = car.heat!;
    expect(heat.share[0]).toBe(surfaceShare('semi', 'dry', Celsius(5)));
    for (let i = 0; i < 4000; i++) {
      car.steer = 0.02;
      car.step(0.001);
    }
    for (let w = 0; w < WHEELS; w++) {
      expect(heat.heat.surface[w]).toBeGreaterThan(5);
      expect(heat.share[w]).toBeCloseTo(surfaceShare('semi', 'dry', heat.heat.gripTemperature(w, 'dry')) * wornDryPeak(treadLost(rubberOf('semi'), Millimetres(heat.tread[w]!))), 12);
      const stiffer = pressureStiffness(heat.heat.pressure(w) / 2.3) * wornStiffness(treadLost(rubberOf('semi'), Millimetres(heat.tread[w]!)));
      expect(heat.tyre(w).set.PKY1 / car.tyres[w < RL ? 0 : 1].set.PKY1).toBeCloseTo(stiffer, 12);
    }
    // The bend loads the outer front wheel, the one that slides away the most.
    expect(slipJ[1]).toBeGreaterThan(slipJ[0]!);
    expect(Math.min(...heat.share)).not.toBe(Math.max(...heat.share));
  });

  it('heats a locked wheel’s tyre by all of its way, once', () => {
    const car = carWith(specOf('street'));
    const { slipJ, rollingJ } = openAccount(car.heat!.heat);
    car.place(0, 0, 0, 30, 0);
    for (let i = 0; i < 2000; i++) {
      car.setDrive(-30);
      car.step(0.001);
    }
    const lostJ = (car.chassis.massKg / 2) * (30 ** 2 - car.u ** 2);
    // The tyres have what the body lost, less the air's and the rolling's part and the little the brakes took first.
    const share = slipJ.reduce((sum, J) => sum + J, 0) / lostJ;
    expect(share).toBeGreaterThan(0.85);
    expect(share).toBeLessThan(1);
    // A tyre that does not turn does not flex: the discs' first moments are all the rolling there is.
    for (let w = 0; w < WHEELS; w++) expect(rollingJ[w]! / slipJ[w]!).toBeLessThan(0.01);
  });

  it('costs the audio thread less than a hundredth of a block', () => {
    const heat = new CarHeat(specOf('semi', { surface: ['wet', 'wet', 'wet', 'wet'], water: Millimetres(1) }), carWith().tyres);
    const bus = newWheelBus();
    bus.vx.fill(30);
    bus.rEff.fill(0.33);
    bus.omega.fill(88);
    bus.fz.fill(4000);
    bus.fx.fill(-3000);
    // A block of 128 samples at 48 kHz in steps of 16, as the worklet takes them.
    const blockUs = (128 / 48000) * 1e6;
    const steps = 8;
    const once = (blocks: number): number => {
      const from = performance.now();
      for (let k = 0; k < blocks * steps; k++) {
        bus.surfaceMu.fill(1);
        heat.onRoad(bus);
        heat.after(bus, 16 / 48000);
      }
      return ((performance.now() - from) * 1000) / blocks;
    };
    once(5000);
    expect(Math.min(...Array.from({ length: 5 }, () => once(2000)))).toBeLessThan(0.01 * blockUs);
  });
});

describe('what the audio thread carries of it', () => {
  it('is the rubber of the car, not the table of every type', () => {
    for (const file of ['car-heat', 'thermal', 'wear', 'friction', 'water', 'size']) {
      const source = readFileSync(new URL(`../src/tyres/${file}.ts`, import.meta.url), 'utf8');
      const taken = [...source.matchAll(/^import (?!type )[^;]*?from '([^']+)'/gm)].map((m) => m[1]);
      for (const table of ['./types.ts', './rubber.ts', './grip.ts']) expect(taken, file).not.toContain(table);
    }
  });
});
