// The planetary automatic's shifts (stage K12b): the gearbox plan's drivetrain-dynamics 12 for the automatic (in the
// shift-quality lab, the same control as the car's) and drivetrain-vehicle 2–3 for the GR Supra on its automatic with
// the real engine, the shift map from the torque map, the selector, the kickdown and the hand-over between threads.
// The shift's duration is not tested: the control sets it, and the test would check the control against itself.
import { describe, expect, it } from 'vitest';
import { buildAutomaticDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { shiftLabInput } from '../src/data/converter-lab-input.ts';
import { engineById } from '../src/data/engines.ts';
import { AUTOMATIC_SPIN_LOSS, withPlanetaryFriction } from '../src/drivetrain/automatic.ts';
import { automaticLoadSpec, slipInertia } from '../src/drivetrain/automatic-car.ts';
import { automaticRig, automaticRun, runAutomatic } from '../src/drivetrain/automatic-runs.ts';
import { HYSTERESIS, LIGHT_RPM, LIMIT_MARGIN_RPM, mapAt } from '../src/drivetrain/control/automatic.ts';
import { pedalThrottle } from '../src/drivetrain/control/pedal-demand.ts';
import { PUMP_INERTIA, TURBINE_INERTIA } from '../src/drivetrain/converter.ts';
import { runShiftLab, SHIFT_LAB_CASES, type ShiftLabCaseId, type ShiftLabInput } from '../src/drivetrain/lab/shift-quality.ts';
import { LOCKED } from '../src/drivetrain/solver.ts';
import { fullLoadNm } from '../src/engine/torque-map.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { CrankRpm, KilogramSquareMetres, MetresPerS, NewtonMetresPerRad, RAD_S_PER_RPM, Radians, Seconds } from '../src/shared/units.ts';
import { nonEpaRule, roadLoadCoeffs, roadLoadN, roadLoadRule } from '../src/vehicle/road-load.ts';
import { AutomaticLoad } from '../src/vehicle/automatic-load.ts';
import { gripBoundS } from './grip-bound.ts';

const CAR = 'toyota-gr-supra-a90';
const car = carById(CAR)!;
const engine = engineById(car.engine)!;
const ad = buildAutomaticDrive(CAR);
const input = shiftLabInput();
const caseOf = (id: ShiftLabCaseId) => SHIFT_LAB_CASES.find((c) => c.id === id)!;
const lab = Object.fromEntries(SHIFT_LAB_CASES.map((c) => [c.id, runShiftLab(input, c)])) as Record<ShiftLabCaseId, ReturnType<typeof runShiftLab>>;

/** The lab with the output all but held: a car 200 times heavier on halfshafts ten times stiffer, so the input's own acceleration is gone. */
const held: ShiftLabInput = { ...input, load: { ...input.load, wheelInertia: KilogramSquareMetres(input.load.wheelInertia * 200) }, halfshaftNmPerRad: NewtonMetresPerRad(input.halfshaftNmPerRad * 10) };
const spinNm = (rpm: number) => AUTOMATIC_SPIN_LOSS.a + AUTOMATIC_SPIN_LOSS.b * rpm * RAD_S_PER_RPM;
const frameAt = (run: { frameS: number }, t: number) => Math.round(t / run.frameS);

describe('the shift map, from the torque map', () => {
  const map = ad.shiftMap;
  const ratios = ad.gears.map((g) => g.ratio);
  const rpmAt = (v: number, g: number) => (v * ratios[g]! * ad.axle.ratio) / (ad.radius[ad.driven[0]]! * RAD_S_PER_RPM);

  it('upshifts a floored pedal where the next gear pulls as hard at the wheels, or at the limit less 200 rpm', () => {
    for (let g = 0; g < ratios.length - 1; g++) {
      const full = map.up[g]!.at(-1)!;
      const rpm = rpmAt(full, g);
      if (map.crossover[g]) {
        const pull = (gear: number) => fullLoadNm(ad.map, CrankRpm(rpmAt(full, gear))) * ratios[gear]! * ad.gears[gear]!.efficiency;
        expect(pull(g + 1)).toBeGreaterThanOrEqual(pull(g) * 0.999);
      } else {
        expect(Math.abs(rpm - (ad.map.limitRpm - LIMIT_MARGIN_RPM))).toBeLessThan(1);
      }
    }
  });

  it('upshifts a light pedal at 1500 rpm unless the next gear would lug, and its lines rise with the pedal', () => {
    for (let g = 0; g < ratios.length - 1; g++) {
      const light = rpmAt(map.up[g]![0]!, g);
      expect(light).toBeGreaterThanOrEqual(LIGHT_RPM[0] - 1);
      expect((light * ratios[g + 1]!) / ratios[g]!).toBeGreaterThanOrEqual(ad.map.idleRpm);
      for (let k = 1; k < map.pedals.length; k++) expect(map.up[g]![k]!).toBeGreaterThanOrEqual(map.up[g]![k - 1]!);
    }
  });

  it('downshifts 15 % slower than the upshift line of the gear below, at every pedal', () => {
    for (let g = 0; g < ratios.length - 1; g++) for (const p of [0, 0.4, 0.8, 1]) expect(mapAt(map, map.down[g]!, p)).toBeCloseTo((1 - HYSTERESIS) * mapAt(map, map.up[g]!, p), 9);
  });
});

describe('12. the automatic (drivetrain-dynamics, in the shift-quality lab)', () => {
  it('in the torque phase the output falls by (i_old − i_new)·T_in to 10 %, with the output held', () => {
    const { run } = runShiftLab(held, caseOf('normal'));
    const [t0, t1] = run.torquePhase!;
    const a = frameAt(run, t0) - 1;
    const b = frameAt(run, t1) - 1;
    const tIn = run.engineNm[a]! - spinNm(run.engineRpm[a]!);
    const dip = run.outputNm[a]! - run.outputNm[b]!;
    expect(Math.abs(dip / ((run.ratioFrom - run.ratioTo) * tIn) - 1)).toBeLessThan(0.1);
  });

  it('in the inertia phase without the engine\'s cut the output is i_new·(T_e + J_e·|ω̇_e|) to 5 %, with the output held', () => {
    const { run } = runShiftLab(held, caseOf('no-cut'));
    const box = buildGearbox(withPlanetaryFriction(input.spec, input.ratedInputNm));
    // Everything the input's speed carries with the lock-up shut: the engine, the pump, the turbine and the box with
    // the two elements that stay closed (A and B, from first to second).
    // The box's cross term (slipInertia) is what part of its slowing the box's members keep from the output.
    const slip = slipInertia(box, ['A', 'B']);
    const je = input.map.inertia + PUMP_INERTIA + TURBINE_INERTIA + slip.input + slip.cross / run.ratioTo;
    const [i0, i1] = run.inertiaPhase!;
    for (const f of [0.3, 0.5, 0.7]) {
      const k = frameAt(run, i0 + f * (i1 - i0));
      const wdot = ((run.engineRpm[k + 2]! - run.engineRpm[k - 2]!) * RAD_S_PER_RPM) / (4 * run.frameS);
      expect(wdot).toBeLessThan(0);
      // No gear holds while the oncoming element slips, so the mesh losses are out (core.ts, gearLossDraft).
      const want = run.ratioTo * (run.engineNm[k]! - spinNm(run.engineRpm[k]!) + je * Math.abs(wdot));
      expect(Math.abs(run.outputNm[k]! / want - 1)).toBeLessThan(0.05);
      expect(run.outputNm[k]!).toBeGreaterThan(run.ratioTo * run.engineNm[k]!);
    }
  });

  it.each(SHIFT_LAB_CASES.map((c) => [c.id] as const))('%s: the slip heat ∫T_c·Δω dt of the solver is the energy balance to 1 %', (id) => {
    const e = lab[id].energy;
    expect(e.slipJ).toBeGreaterThan(1000);
    expect(Math.abs((e.engineJ - e.kineticJ - e.springJ - e.lossJ) / e.slipJ - 1)).toBeLessThan(0.01);
  });

  it('an early release flares the engine above the old gear\'s speed; a late one fights the elements into a deeper dip', () => {
    expect(lab.normal.run.figures.flareRpm).toBeLessThan(20);
    expect(lab.early.run.figures.flareRpm).toBeGreaterThan(200);
    expect(lab.late.run.figures.flareRpm).toBeLessThan(20);
    expect(lab.late.run.figures.dipNm).toBeGreaterThan(1.3 * lab.normal.run.figures.dipNm);
  });

  it.each(SHIFT_LAB_CASES.map((c) => [c.id] as const))('%s: the oncoming clamp only rises and the offgoing one only falls through the shift', (id) => {
    const { onCommand, offCommand } = lab[id];
    expect(onCommand.length).toBeGreaterThan(100);
    for (let i = 1; i < onCommand.length; i++) {
      expect(onCommand[i]!).toBeGreaterThanOrEqual(onCommand[i - 1]! - 1e-12);
      expect(offCommand[i]!).toBeLessThanOrEqual(offCommand[i - 1]! + 1e-12);
      expect(onCommand[i]!).toBeGreaterThanOrEqual(0);
      expect(offCommand[i]!).toBeGreaterThanOrEqual(0);
    }
  });

  it.each(['normal', 'comfort', 'fast'] as const)('acceptance, %s: an upshift without a flare and without a dip beyond the torque phase', (id) => {
    const f = lab[id].run.figures;
    expect(f.flareRpm).toBeLessThan(20);
    expect(f.beyondNm).toBeLessThan(0.05 * f.torqueEndNm);
  });

  it('a quick shift jerks harder and heats the elements less than a comfortable one, as in KAIST\'s table', () => {
    const comfort = lab.comfort.run.figures;
    const fast = lab.fast.run.figures;
    expect(fast.jerk).toBeGreaterThan(comfort.jerk);
    expect(fast.heatKJ).toBeLessThan(comfort.heatKJ);
    expect(fast.timeS).toBeLessThan(comfort.timeS);
  });

  it('a comfortable shift is one that jerks less than the ordinary shift: a tenth at least, for more heat', () => {
    const { normal, comfort } = { normal: lab.normal.run.figures, comfort: lab.comfort.run.figures };
    expect(comfort.jerk).toBeLessThan(0.9 * normal.jerk);
    expect(comfort.dipNm).toBeLessThan(1.02 * normal.dipNm);
    expect(comfort.heatKJ).toBeGreaterThan(normal.heatKJ);
  });
});

describe('the GR Supra in the car', () => {
  it('pulls away in D, upshifts through the gears in order with the pedal floored and never passes the rev limit', () => {
    const run = automaticRun(ad, engine, { seconds: Seconds(15) });
    expect(run.gears.slice(0, 5)).toEqual(['1', '2', '3', '4', '5']);
    expect(run.maxRpm).toBeLessThan(ad.map.limitRpm + 50);
  }, 60_000);

  it('acceptance in the car: an upshift whose engine torque is cut keeps the torque phase\'s output through the inertia phase', () => {
    // The box's members between the oncoming element and the output take part of the input's slowing on their way
    // (the cross term of slipInertia: −0.26 kg·m² for 2→3 and 3→4, −0.23 for 5→6 and 6→7). A cut by the whole
    // swinging inertia leaves the output 40–55 % under the torque phase's; the right cut keeps it.
    const shifts: { name: string; torqueEnd: number; low: number }[] = [];
    let cur: { name: string; torqueEnd: number; low: number; cut: boolean } | null = null;
    automaticRun(ad, engine, {
      seconds: Seconds(18),
      observe: (r) => {
        const c = r.load.control;
        const s = r.load.vehicle.solver;
        const out = s.springApplied[r.load.spec.propshaft]!;
        if (c.phase === 'torque' && c.target > c.from) cur = { name: `${c.from + 1}→${c.target + 1}`, torqueEnd: out, low: out, cut: false };
        else if (cur && c.phase === 'inertia') {
          cur.low = Math.min(cur.low, out);
          // The cut works only with the lock-up shut (the engine on the input).
          cur.cut ||= s.state[c.spec.lockup] === LOCKED;
        } else if (cur && c.phase !== 'torque') {
          if (cur.cut) shifts.push(cur);
          cur = null;
        }
      },
    });
    expect(shifts.map((s) => s.name)).toEqual(expect.arrayContaining(['3→4', '4→5', '5→6']));
    for (const s of shifts) expect(s.low, s.name).toBeGreaterThan(0.9 * s.torqueEnd);
  }, 60_000);

  it('kicks down at a floored pedal in fourth, by the map', () => {
    const r = automaticRig(ad, engine);
    const c = r.load.control;
    r.sim.pedal = 0.45;
    runAutomatic(r, Seconds(20), () => c.gearIn(r.load.vehicle.solver) === '4');
    expect(c.gearIn(r.load.vehicle.solver)).toBe('4');
    r.sim.pedal = 1;
    let kicked = false;
    runAutomatic(r, Seconds(1.5), () => void (kicked ||= c.kickdown));
    expect(kicked).toBe(true);
    expect(Number(c.gearName(c.target))).toBeLessThan(4);
    runAutomatic(r, Seconds(1.5));
    expect(Number(c.gearIn(r.load.vehicle.solver))).toBeLessThan(4);
  }, 60_000);

  it('every bit of pedal past the take-up drives the car faster than its creep: the first tenth is not dead', () => {
    const steady = (pedal: number): number => {
      const r = automaticRig(ad, engine);
      r.sim.pedal = pedal;
      runAutomatic(r, Seconds(40));
      return r.load.chassis.v * 3.6;
    };
    const creep = steady(0);
    // A torque converter creeps at 5–10 km/h on the level (idle against the open converter).
    expect(creep).toBeGreaterThan(5);
    expect(creep).toBeLessThan(10);
    const light = [0.05, 0.08, 0.1].map(steady);
    expect(light[0]).toBeGreaterThan(creep + 1.5);
    expect(light[1]).toBeGreaterThan(light[0]! + 5);
    expect(light[2]).toBeGreaterThan(light[1]! + 5);
  }, 120_000);

  it('the ends of the pedal stay where they were: shut at 0, full load at 1, and it only rises between them', () => {
    for (const rpm of [ad.map.idleRpm, 2000, 4000, ad.map.limitRpm]) {
      expect(pedalThrottle(ad.map, CrankRpm(rpm), 0)).toBe(0);
      expect(pedalThrottle(ad.map, CrankRpm(rpm), 1)).toBeCloseTo(1, 12);
      for (let i = 1; i <= 50; i++) expect(pedalThrottle(ad.map, CrankRpm(rpm), i / 50)).toBeGreaterThan(pedalThrottle(ad.map, CrankRpm(rpm), (i - 1) / 50));
    }
  });

  it('climbs a steady grade at a steady pedal in one gear: after the first minute it does not hunt', () => {
    for (const [grade, pedal] of [[0.05, 0.2], [0.06, 0.25], [0.08, 0.3], [0.1, 0.25], [0.1, 0.35]] as const) {
      const r = automaticRig(ad, engine);
      const c = r.load.control;
      r.sim.pedal = pedal;
      r.load.command({ kind: 'automatic', action: 'road', gradeRad: Radians(Math.atan(grade)), surfaceMu: [1, 1, 1, 1] });
      runAutomatic(r, Seconds(60));
      let gear = c.target;
      let shifts = 0;
      runAutomatic(r, Seconds(45), () => {
        if (c.target !== gear) shifts++;
        gear = c.target;
      });
      expect(shifts, `${grade * 100} % at pedal ${pedal}`).toBe(0);
    }
  }, 240_000);

  it('the selector: R backs the car, N and P leave it standing, and P is refused on the move', () => {
    const r = automaticRig(ad, engine, { selector: 'R' });
    const s = r.load.vehicle.solver;
    r.sim.pedal = 0.2;
    runAutomatic(r, Seconds(3));
    expect(r.load.chassis.v).toBeLessThan(-0.5);
    r.sim.pedal = 0;
    r.load.control.brake = 1;
    runAutomatic(r, Seconds(3));
    r.load.control.brake = 0;
    r.load.control.select('P', s);
    expect(r.load.control.selector).toBe('P');
    r.sim.pedal = 0.5;
    runAutomatic(r, Seconds(2));
    expect(Math.abs(r.load.chassis.v)).toBeLessThan(0.05);
    r.load.control.select('D', s);
    runAutomatic(r, Seconds(3));
    expect(r.load.chassis.v).toBeGreaterThan(3);
    r.load.control.select('P', s);
    expect(r.load.control.selector).toBe('D');
  }, 60_000);

  it('M holds its gear to the limiter, refuses a downshift past it and shifts on a tap', () => {
    const r = automaticRig(ad, engine);
    const c = r.load.control;
    const s = r.load.vehicle.solver;
    c.select('M', s);
    r.sim.pedal = 1;
    runAutomatic(r, Seconds(6));
    expect(c.gearIn(s)).toBe('1');
    expect(r.sim.rpm).toBeGreaterThan(ad.map.limitRpm - 400);
    c.tap(-1, s);
    expect(c.phase).toBe('engaged');
    c.tap(1, s);
    runAutomatic(r, Seconds(1));
    expect(c.gearIn(s)).toBe('2');
  }, 60_000);

  it('hands its whole state over between threads: a restored copy goes on as the original does', () => {
    const a = automaticRig(ad, engine);
    a.sim.pedal = 0.6;
    runAutomatic(a, Seconds(4));
    const b = new AutomaticLoad(automaticLoadSpec(ad));
    b.restore(structuredClone(a.load.snapshot()));
    expect(b.chassis.v).toBe(a.load.chassis.v);
    expect(b.control.gearIn(b.vehicle.solver)).toBe(a.load.control.gearIn(a.load.vehicle.solver));
    expect(b.control.selector).toBe('D');
    expect(Array.from(b.snapshot().values)).toEqual(Array.from(a.load.snapshot().values));
  }, 60_000);
});

describe('2–3. the GR Supra (drivetrain-vehicle)', () => {
  it('2. limited: without the limiter it passes the published 250 km/h, with it it stands there (±1 km/h); C_dA is not solved from it', () => {
    expect(car.published.vmaxLimited).toBe(true);
    expect(roadLoadRule(car)).toBe('epa');
    expect(nonEpaRule(car)).not.toBe('vmax');
    const free = automaticRun(ad, engine, { cap: false, seconds: Seconds(60) });
    expect(free.endKmh).toBeGreaterThanOrEqual(car.published.vmaxKmh);
    const capped = automaticRun(ad, engine, { cap: true, seconds: Seconds(60) });
    expect(Math.abs(capped.endKmh - car.published.vmaxKmh)).toBeLessThan(1);
    expect(Math.abs(capped.driftKmh)).toBeLessThan(0.5);
  }, 120_000);

  it('3. 0–100 km/h within ±15 % of the published 4.3 s, which its tyres allow (its top speed is limited, so the ±7 % check of v_max does not apply)', () => {
    // The site's street tyre and a traction control stand in for the car's Michelin Pilot Super Sport and its launch
    // control, so the model is the slower one.
    const run = automaticRun(ad, engine, { seconds: Seconds(10) });
    expect(car.published.zeroTo100S!).toBeGreaterThan(gripBoundS(car));
    expect(run.zeroTo100S!).toBeGreaterThan(car.published.zeroTo100S!);
    expect(run.zeroTo100S! / car.published.zeroTo100S! - 1).toBeLessThan(0.15);
  }, 60_000);

  it('4. the chassis pushes against the EPA row of vehicle W047372: 46.2 + 0·v + 0.01991·v² lbf, ±1 N at 100 km/h', () => {
    const rl = automaticLoadSpec(ad).chassis.core.roadLoad;
    expect(rl).toEqual(roadLoadCoeffs(car));
    const mph = 100 / 1.609344;
    expect(Math.abs(roadLoadN(rl, MetresPerS(100 / 3.6), Radians(0)) - (46.2 + 0.01991 * mph * mph) * 4.4482216152605)).toBeLessThan(1);
  });

  it('runs on the final drive Toyota GB and the EPA list both give: 3.15', () => {
    expect(ad.axle.ratio).toBe(3.15);
    expect(automaticLoadSpec(ad).control.finalDrive).toBe(3.15);
  });
});
