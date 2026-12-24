// The heat of a brake: what physics asks of the scheme, the descent its constants were fitted on, and the ten stops
// that none of them has seen. Where the figures come from: docs/brake-model.md, under heat.
import { describe, expect, it } from 'vitest';
import { boilingPoint, BOILING, vapourInCircuits, vapourVolume, VAPOUR_MAX, WET_WATER } from '../src/brakes/fluid.ts';
import { COLD_MU, padMu, WheelFriction } from '../src/brakes/friction.ts';
import { ALPINE_DESCENT, DESCENT_DISC, runDescent, runTenStops, SMALL_CAR_DISC, TEN_STOPS, TEN_STOPS_MEASURED, vaneShare, type StopsRun } from '../src/brakes/heat-benchmarks.ts';
import { Hydraulics, newHydraulicState, noFaults } from '../src/brakes/hydraulics.ts';
import type { DiscBrake, PadCompound } from '../src/brakes/spec.ts';
import { DISC_LIMITS, DUCT_FACTOR, forcedConvection, heatBody, HeatedBrake, type CooledSurface, type HeatOptions } from '../src/brakes/thermal.ts';
import { Celsius, Kg, M, M3, Ms, N, Pa, RadS, S, W } from '../src/brakes/units.ts';
import { heatRunOf } from '../src/data/brake-heat.ts';
import { BRAKE_RECORDS, brakesOf } from '../src/data/brake-records.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { BRAKE_RAMP_S } from '../src/suspension/braking-peak.ts';
import { FL } from '../src/vehicle/wheel-bus.ts';
import { importsOf } from './import-graph.ts';

const E30 = brakesOf('bmw-m3-e30')!.spec;
const GT4 = brakesOf('porsche-718-cayman-gt4')!;
/** The site's car wears the ceramic discs; the iron ones it comes with as standard are the option. */
const CERAMIC = GT4.spec;
const IRON = GT4.options.find((o) => o.id === 'iron')!.spec;
const LUAZ = brakesOf('luaz-969m')!.spec;
const FRONT = E30.front as DiscBrake;
/** The table's wheel turns so at 100 km/h. */
const AT_100 = RadS((((213.63 * Math.PI) / 30) * 100) / 30);
const DT = S(0.01);

/** One hard stop: the power falls in a straight line from `peak` to nothing. */
function stop(brake: HeatedBrake, peak: number, seconds = 2.8): number {
  let hottest = brake.surface as number;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const left = 1 - (i + 0.5) / steps;
    brake.step(W(peak * left), RadS(AT_100 * left), DT);
    hottest = Math.max(hottest, brake.surface);
  }
  return hottest;
}

describe('the scheme', () => {
  it('keeps every joule when nothing cools the brake', () => {
    for (const spec of [FRONT, CERAMIC.front, LUAZ.front]) {
      const brake = new HeatedBrake(spec, { insulated: true });
      const before = brake.stored;
      let put = 0;
      for (let i = 0; i < 6000; i++) {
        const power = i % 1500 < 400 ? 60_000 : 0;
        brake.step(W(power), AT_100, DT);
        put += power * DT;
      }
      expect(Math.abs((brake.stored - before) / put - 1)).toBeLessThan(1e-6);
    }
  });

  it('settles where the cooling equals the power', () => {
    const brake = new HeatedBrake(FRONT);
    const power = 5000;
    for (let t = 0; t < 3000; t++) brake.step(W(power), AT_100, S(1));
    const { vanes, inner, outer, rest, radiation, hub, pads } = brake.flows;
    expect(Math.abs((vanes + inner + outer + rest + radiation + hub + pads) / power - 1)).toBeLessThan(1e-3);
    expect(brake.surface).toBeGreaterThan(brake.air + 100);
  });

  it('needs no more than its 8 nodes: 16 move the surface by less than 5 K', () => {
    // The hardest stop of each disc, W at its start: 1 g for the E30, 1.25 g from 200 km/h for the GT4. The power comes as
    // fast as the site's drivers press; one that jumped to its height would ask for the first millimetre alone.
    const hardest = [[FRONT, 125_000], [E30.rear, 60_000], [IRON.front, 300_000], [CERAMIC.front, 300_000]] as const;
    for (const [spec, peak] of hardest) {
      const coarse = new HeatedBrake(spec, { start: Celsius(200) });
      const fine = new HeatedBrake(spec, { start: Celsius(200), nodes: 16 });
      let most = 0;
      for (let i = 0; i < 280; i++) {
        const left = 1 - i / 280;
        const pressed = Math.min(1, (i * DT) / BRAKE_RAMP_S);
        for (const b of [coarse, fine]) b.step(W(peak * left * pressed), RadS(AT_100 * left), DT);
        most = Math.max(most, Math.abs(coarse.surface - fine.surface));
      }
      expect(most).toBeLessThan(5);
    }
  });

  it('says its own stable step, about 30 ms at nodes of 1.2 mm, and divides a longer one', () => {
    const disc: DiscBrake = { ...FRONT, thicknessM: M(0.028), cheekM: M(0.0096) };
    const brake = new HeatedBrake(disc);
    expect(brake.stableStep).toBeGreaterThan(0.025);
    expect(brake.stableStep).toBeLessThan(0.035);
    const long = new HeatedBrake(disc);
    for (let i = 0; i < 10; i++) long.step(W(100_000), AT_100, S(0.5));
    for (let i = 0; i < 500; i++) brake.step(W(100_000), AT_100, DT);
    expect(Math.abs(long.surface - brake.surface)).toBeLessThan(1);
  });

  it('goes on from a snapshot bit for bit', () => {
    const one = new HeatedBrake(IRON.front);
    stop(one, 250_000, 1.4);
    const two = new HeatedBrake(IRON.front);
    setState(two, stateOf(one));
    for (const b of [one, two]) stop(b, 180_000);
    expect(stateOf(two)).toEqual(stateOf(one));
    expect(two.surface).toBe(one.surface);
    expect(two.hottest).toBe(one.hottest);
  });
});

describe('the convection', () => {
  it('is the table at its own points', () => {
    const at = (surface: CooledSurface, kmh: number, temp: number): number => forcedConvection(surface, RadS((AT_100 * kmh) / 100), Celsius(temp));
    expect(at('vanes', 30, 500)).toBeCloseTo(19.21, 6);
    expect(at('inner', 130, 500)).toBeCloseTo(40.96, 6);
    expect(at('outer', 280, 500)).toBeCloseTo(52.7, 6);
    expect(at('vanes', 180, 30)).toBeCloseTo(78.03, 6);
    expect(at('vanes', 180, 800)).toBeCloseTo(65.78, 6);
    expect(at('outer', 30, 300)).toBeCloseTo(16.35, 6);
    expect(at('vanes', 0, 500)).toBe(0);
    // It joins its ends without a step and grows with the speed everywhere.
    for (const surface of ['vanes', 'inner', 'outer'] as const) {
      for (let v = 1; v < 330; v++) expect(at(surface, v + 1, 500)).toBeGreaterThan(at(surface, v, 500));
      expect(at(surface, 30.001, 500) / at(surface, 29.999, 500)).toBeCloseTo(1, 3);
    }
  });

  it('gives a vented disc more than a solid one of the same iron, the more the faster', () => {
    const vented = heatBody(FRONT);
    const cheek = vented.mass / (vented.material.density * vented.rubbed);
    const solid: DiscBrake = { ...FRONT, vanes: 0, thicknessM: M(2 * cheek), cheekM: M(cheek) };
    expect(heatBody(solid).mass).toBeCloseTo(vented.mass, 9);
    const lost = (disc: DiscBrake, kmh: number): number => {
      const brake = new HeatedBrake(disc, { start: Celsius(400) });
      brake.step(W(0), RadS((AT_100 * kmh) / 100), DT);
      const { vanes, inner, outer, rest } = brake.flows;
      return vanes + inner + outer + rest;
    };
    let gap = 0;
    let share = 0;
    for (const kmh of [30, 60, 100, 150, 200, 250]) {
      const next = lost(FRONT, kmh) - lost(solid, kmh);
      expect(next).toBeGreaterThan(gap);
      gap = next;
      const brake = new HeatedBrake(FRONT, { start: Celsius(400) });
      brake.step(W(0), RadS((AT_100 * kmh) / 100), DT);
      expect(vaneShare(brake.flows)).toBeGreaterThan(share - 0.005);
      share = vaneShare(brake.flows);
    }
  });

  it('is natural alone at a standstill, and far weaker', () => {
    const lost = (omega: number): number => {
      const brake = new HeatedBrake(DESCENT_DISC, { start: Celsius(480) });
      brake.step(W(0), RadS(omega), DT);
      return brake.flows.vanes + brake.flows.inner + brake.flows.outer;
    };
    expect(lost(0) / lost(29.4)).toBeLessThan(0.3);
    expect(lost(0)).toBeGreaterThan(0);
  });

  it('grows with ducts and with holes, the ducts only on a wheel that turns', () => {
    const cooled = (disc: DiscBrake, options: HeatOptions, omega: number): number => {
      const brake = new HeatedBrake(disc, { start: Celsius(400), ...options });
      for (let i = 0; i < 2000; i++) brake.step(W(0), RadS(omega), DT);
      return 400 - brake.bulk;
    };
    expect(cooled(FRONT, { airflow: DUCT_FACTOR }, AT_100)).toBeGreaterThan(cooled(FRONT, {}, AT_100) * 1.2);
    expect(cooled(FRONT, { airflow: DUCT_FACTOR }, 0)).toBeCloseTo(cooled(FRONT, {}, 0), 9);
    expect(cooled({ ...FRONT, face: 'drilled' }, {}, AT_100)).toBeGreaterThan(cooled(FRONT, {}, AT_100));
  });
});

describe('the Alpine Descent of Volvo, on which the constants were fitted', () => {
  const at = new Map<number, { surface: number; fluid: number }>();
  let share = 0;
  let pads = 0;
  let first = 0;
  runDescent(DESCENT_DISC, (s, brake) => {
    at.set(s, { surface: brake.surface, fluid: brake.fluid });
    if (s === 1) first = brake.flows.pads / ALPINE_DESCENT.power;
    if (s === ALPINE_DESCENT.stopsAt) {
      share = vaneShare(brake.flows);
      pads = brake.flows.pads / ALPINE_DESCENT.power;
    }
  });

  it('heats and cools the disc within 30 K', () => {
    for (const [s, measured] of ALPINE_DESCENT.disc) expect(Math.abs(at.get(s)!.surface - measured), `at ${s} s`).toBeLessThan(30);
  });

  it('warms the fluid within 10 K, and most after the car has stopped', () => {
    for (const [s, measured] of ALPINE_DESCENT.fluid) expect(Math.abs(at.get(s)!.fluid - measured), `at ${s} s`).toBeLessThan(10);
    const peak = [...at].reduce((best, now) => (now[1].fluid > best[1].fluid ? now : best))[0];
    expect(peak).toBeGreaterThan(ALPINE_DESCENT.stopsAt + 300);
    expect(peak).toBeLessThan(2900);
  });

  it('cools through the vanes by half, and gives the pads 6.5 % once settled, nothing at first', () => {
    expect(Math.abs(share - ALPINE_DESCENT.vaneShare)).toBeLessThan(0.08);
    expect(first).toBeLessThan(0.01);
    expect(Math.abs(pads - ALPINE_DESCENT.padShare)).toBeLessThan(0.02);
  });

  it('is as much hotter with its vanes stopped up as the paper\'s simulation, which nothing was fitted on', () => {
    let blocked = 0;
    runDescent(DESCENT_DISC, (s, brake) => void (s === ALPINE_DESCENT.stopsAt && (blocked = brake.surface)), { blockedVanes: true });
    const hotter = blocked - at.get(ALPINE_DESCENT.stopsAt)!.surface;
    expect(Math.abs(hotter / ALPINE_DESCENT.blockedHotter - 1)).toBeLessThan(0.3);
  });
});

describe('ten stops of a light car, which the constants have not seen', () => {
  const stops = runTenStops();

  it('end between 620 and 740 °C with some 30 K lost between two', () => {
    const end = stops[stops.length - 1]!;
    expect(end.after).toBeGreaterThan(TEN_STOPS_MEASURED.ends.min);
    expect(end.after).toBeLessThan(TEN_STOPS_MEASURED.ends.max);
    expect(end.face).toBeLessThan(TEN_STOPS_MEASURED.ends.max);
    const lost = stops.slice(1).map((s, i) => stops[i]!.after - s.before);
    const mean = lost.reduce((a, b) => a + b, 0) / lost.length;
    expect(Math.abs(mean - TEN_STOPS_MEASURED.lostBetween)).toBeLessThan(10);
  });

  it('heat the disc by the energy of the car, not by how hard it stops', () => {
    const rise = (car: Partial<StopsRun>): number => {
      const [first] = runTenStops(SMALL_CAR_DISC, { ...car, stops: 1 });
      return first!.after - first!.before;
    };
    const whole = rise({});
    // Within the little that the heat of iron grows and the air takes during the stop itself.
    expect(Math.abs(rise({ mass: Kg(TEN_STOPS.mass / 2) }) / (whole / 2) - 1)).toBeLessThan(0.05);
    expect(Math.abs(rise({ decelG: TEN_STOPS.decelG / 2 }) / whole - 1)).toBeLessThan(0.08);
  });

  it('make each stop on a disc of half the mass swing twice as far', () => {
    const swing = (disc: DiscBrake): number => {
      const brake = new HeatedBrake(disc, { start: Celsius(200) });
      const before = brake.bulk;
      stop(brake, 100_000);
      return brake.bulk - before;
    };
    const whole: DiscBrake = { ...SMALL_CAR_DISC, vanes: 0, thicknessM: M(0.02), cheekM: M(0.01) };
    const half: DiscBrake = { ...whole, thicknessM: M(0.01), cheekM: M(0.005) };
    expect(heatBody(half).mass / heatBody(whole).mass).toBeCloseTo(0.5, 9);
    const ratio = swing(half) / swing(whole);
    expect(ratio).toBeGreaterThan(1.85);
    expect(ratio).toBeLessThan(2.1);
  });

  it('swing the light ceramic of the GT4 further than its iron at every stop', () => {
    const iron = new HeatedBrake(IRON.front);
    const ceramic = new HeatedBrake(CERAMIC.front);
    for (const b of [iron, ceramic]) stop(b, 300_000);
    expect(ceramic.bulk).toBeGreaterThan(iron.bulk * 1.1);
  });
});

describe('the paint and the warnings', () => {
  it('remember the hottest bulk, not the face', () => {
    const brake = new HeatedBrake(SMALL_CAR_DISC, { start: Celsius(400) });
    const face = stop(brake, 200_000);
    const hottest = brake.hottest;
    expect(hottest).toBeLessThan(face);
    expect(hottest).toBeGreaterThan(DISC_LIMITS.paint.green);
    for (let i = 0; i < 300; i++) brake.step(W(0), AT_100, S(1));
    expect(brake.bulk).toBeLessThan(DISC_LIMITS.paint.green);
    expect(brake.hottest).toBe(hottest);
  });
});

describe('the drum', () => {
  it('heats through its wall and cools only outside', () => {
    const brake = new HeatedBrake(LUAZ.front);
    stop(brake, 60_000);
    expect(brake.surface).toBeGreaterThan(brake.air);
    expect(brake.flows.vanes + brake.flows.inner).toBe(0);
    expect(brake.flows.outer).toBeGreaterThan(0);
  });

  it('is closed, so ducts cool it no faster', () => {
    const cooled = (options: HeatOptions): number => {
      const brake = new HeatedBrake(LUAZ.front, { start: Celsius(200), ...options });
      for (let i = 0; i < 2000; i++) brake.step(W(0), AT_100, DT);
      return brake.bulk;
    };
    expect(cooled({ airflow: DUCT_FACTOR })).toBe(cooled({}));
  });
});

describe('the friction of the pads', () => {
  const mu = (pad: PadCompound, temp: number, slide = 8): number => padMu(pad, Celsius(temp), Ms(slide));

  it('starts at the cold figure and follows the makers\' charts', () => {
    for (const pad of ['street', 'track-day', 'race', 'lining'] as const) expect(mu(pad, 20)).toBeCloseTo(COLD_MU[pad], 9);
    // Ferodo: 0.41 over 0–500 °C. Pagid RST 3: 0.40, a peak of 0.48 near 500 °C, 0.42 at 700 °C.
    for (const temp of [0, 137, 300, 500]) expect(mu('track-day', temp)).toBeCloseTo(0.41, 9);
    expect(mu('race', 100)).toBeCloseTo(0.4, 9);
    expect(mu('race', 500)).toBeCloseTo(0.48, 9);
    expect(mu('race', 700)).toBeCloseTo(0.42, 9);
  });

  it('fades on a street pad past some 350 °C, less on a worked face, and drops with the speed', () => {
    expect(mu('street', 300)).toBeGreaterThanOrEqual(mu('street', 20));
    expect(mu('street', 600)).toBeLessThan(0.7 * mu('street', 300));
    expect(mu('street', 600)).toBeLessThan(mu('race', 600));
    expect(padMu('street', Celsius(600), Ms(8), 'grooved')).toBeGreaterThan(mu('street', 600));
    expect(padMu('street', Celsius(200), Ms(8), 'drilled')).toBe(mu('street', 200));
    expect(mu('street', 200, 16)).toBeLessThan(mu('street', 200, 4));
    expect(mu('street', 5000, 500)).toBeGreaterThan(0.1);
  });
});

describe('the road pad of a carbon-ceramic disc', () => {
  // The estimate it stands on: a racing pad for such discs is sold with an even friction from 100 to 700–800 °C, and the
  // discs by the braking they keep under a long load.
  it('holds from cold to 700 °C, where the one of an iron disc has faded', () => {
    const at = (temp: number, material: 'iron' | 'carbon-ceramic'): number => padMu('street', Celsius(temp), Ms(8), 'drilled', material);
    for (const temp of [100, 300, 500, 700]) expect(Math.abs(at(temp, 'carbon-ceramic') / at(20, 'carbon-ceramic') - 1)).toBeLessThan(0.05);
    expect(at(700, 'iron')).toBeLessThan(0.7 * at(700, 'carbon-ceramic'));
    expect(at(20, 'carbon-ceramic')).toBe(at(20, 'iron'));
    // Past that it falls too, and a racing pad is the same on either disc.
    expect(at(1000, 'carbon-ceramic')).toBeLessThan(0.8 * at(700, 'carbon-ceramic'));
    expect(padMu('race', Celsius(600), Ms(8), 'plain', 'carbon-ceramic')).toBe(padMu('race', Celsius(600), Ms(8)));
  });

  it('keeps the GT4 on its ceramic brakes stopping through fifteen stops from 200 km/h, longer than on its iron ones', () => {
    const stops = (option: string | null) =>
      heatRunOf({ car: 'porsche-718-cayman-gt4', option, tyre: 'semi', run: { kind: 'stops', stops: 15, from: Ms(200 / 3.6) } }).finish().result.stops;
    const [ceramic, iron] = [stops(null), stops('iron')];
    const faded = (all: typeof iron): number => {
      const k = all.findIndex((s) => s.metres > 1.01 * all[0]!.metres);
      return k < 0 ? Infinity : k;
    };
    expect(faded(iron)).toBeLessThan(15);
    expect(faded(ceramic)).toBeGreaterThan(faded(iron));
  });
});

describe('the fluid', () => {
  it('boils between the dry and the wet minima of the standard, the wet one sooner', () => {
    for (const kind of ['DOT 3', 'DOT 4', 'DOT 5.1'] as const) {
      expect(boilingPoint({ kind, water: 0 })).toBeCloseTo(BOILING[kind].dry, 9);
      expect(boilingPoint({ kind, water: WET_WATER })).toBeCloseTo(BOILING[kind].wet, 9);
      let last = Infinity;
      for (let water = 0; water <= 0.1; water += 0.005) {
        const boils = boilingPoint({ kind, water });
        expect(boils).toBeLessThan(last);
        expect(boils).toBeGreaterThan(100);
        last = boils;
      }
    }
  });

  it('puts vapour only into the circuit that is hot, and no more than a calliper holds', () => {
    const boils = boilingPoint({ kind: 'DOT 4', water: WET_WATER });
    const out: [M3, M3] = [M3(0), M3(0)];
    expect(vapourVolume(boils, boils)).toBe(0);
    expect(vapourVolume(Celsius(1000), boils)).toBe(VAPOUR_MAX);
    vapourInCircuits([170, 165, 90, 90], boils, 'front-rear', out);
    expect(out[0]).toBeCloseTo(25e-6, 12);
    expect(out[1]).toBe(0);
    vapourInCircuits([170, 165, 90, 90], boils, 'diagonal', out);
    expect(out[0]).toBeCloseTo(15e-6, 12);
    expect(out[1]).toBeCloseTo(10e-6, 12);
  });

  it('loses the pedal when it boils; a pad that fades leaves it firm', () => {
    const hydraulics = new Hydraulics(E30);
    const foot = N(300);
    const sound = hydraulics.solve(foot, newHydraulicState());
    const wheel = new WheelFriction(E30.front);
    const p = Pa(sound.pressure[FL]!);

    // The same calliper, 185 °C: fresh fluid stands it, old fluid does not.
    const temps = [185, 185, 90, 90];
    const pressed = (water: number) => {
      const faults = noFaults();
      vapourInCircuits(temps, boilingPoint({ kind: 'DOT 4', water }), E30.circuits, faults.airM3);
      return hydraulics.solve(foot, newHydraulicState(), faults);
    };
    expect(pressed(0).pressure[FL]).toBe(p);
    const boiled = pressed(WET_WATER);
    expect(boiled.pressure[FL]!).toBeLessThan(0.5 * p);
    expect(boiled.pedalTravelM).toBeGreaterThan(sound.pedalTravelM);

    // A pad at 600 °C: the pressure and the travel are the sound ones, only the torque is less.
    const cold = wheel.torque(p, padMu('street', Celsius(100), Ms(8)), true);
    const hot = wheel.torque(p, padMu('street', Celsius(600), Ms(8)), true);
    expect(hot).toBeLessThan(0.7 * cold);
    expect(hydraulics.solve(foot, newHydraulicState()).pedalTravelM).toBe(sound.pedalTravelM);
  });
});

describe('the records and the core', () => {
  it('give every brake of every record a sound body', () => {
    for (const record of BRAKE_RECORDS) {
      for (const spec of [record.spec, ...record.options.map((o) => o.spec)]) {
        for (const brake of [spec.front, spec.rear]) {
          const body = heatBody(brake);
          expect(body.mass).toBeGreaterThan(1.5);
          expect(body.mass).toBeLessThan(13);
          const heated = new HeatedBrake(brake);
          stop(heated, 80_000);
          for (const value of stateOf(heated)) expect(Number.isFinite(value)).toBe(true);
          expect(heated.surface).toBeGreaterThan(20);
        }
      }
    }
    // A ring of iron and one of the ceramic of the same car: about half (owners weigh 10.9 and 6.8 kg with the hats).
    const share = heatBody(CERAMIC.front).mass / heatBody(IRON.front).mass;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });

  it('reach no page, scene, sound or text', () => {
    const seen = new Set<string>();
    const walk = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const edge of importsOf(file)) walk(edge.to);
    };
    for (const file of ['thermal', 'fluid', 'heat-benchmarks']) walk(`src/brakes/${file}.ts`);
    expect([...seen].filter((f) => !/^src\/(brakes|vehicle|shared)\//.test(f))).toEqual([]);
  });
});
