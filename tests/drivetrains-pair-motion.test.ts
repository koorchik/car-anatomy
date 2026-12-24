// The pair page's two scenes on the move (stage W8), run in Node as the page runs them: both cars get one road, one driver
// and one pedal; what is said of them is what their records hold, the case of no clear difference included; and the result
// does not hang on the step. Which axle lets go first is the model's own answer, stated here with its reason.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { carBodyById } from '../src/data/car-bodies.ts';
import { DEFAULT_PAIR, DRIVELINE_PAIRS, PAIR_CARS, presetOf } from '../src/data/driveline-pairs.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { hasK2Car, k2Build, k2RunOf, onTyresOf } from '../src/data/k2-car.ts';
import { PAIR_EXTRAS } from '../src/data/pair-extras.ts';
import { CORNER_STOCK, CornerPlace, GAS_S } from '../src/drive-layout/corner.ts';
import type { AwdDrive } from '../src/drivetrain/awd.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { K2_STEP_S } from '../src/drive-layout/k2-runs.ts';
import { EVEN_DEG, EVEN_S, firstAxle, firstSlipLasts, gasVerdict, startVerdict, tyrePart } from '../src/drive-layout/pair-motion.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { Strip } from '../src/scene/driveline/launch-lanes.ts';
import { PAIR_SIDES } from '../src/scene/driveline/pair-model.ts';
import { PairMotionModel } from '../src/scene/driveline/pair-motion-model.ts';
import { TurnGround, WheelTrails } from '../src/scene/driveline/turn-ground.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { compareModes, motionSceneOf } from '../src/ui/drivetrains/compare-modes.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { pairHref } from '../src/ui/drivetrains/pages.ts';
import { motionCar } from '../src/ui/drivetrains/pair/motion-cars.ts';
import { canMove, gasOf, MOTION_SCENES, MOTION_START, motionRequests, motionRuns, playedRuns, recordOf, startOf, tyreSwap, type MotionRuns, type PairIds } from '../src/ui/drivetrains/pair/motion-race.ts';
import { answerLine, beforeLine, clampLine, estimateLines, gasVerdictLine, gasWhyLine, idleLine, motionSteps, otherLines, resultLines, slipLine, startVerdictLine, trailLine, tyresLine, verdictLine } from '../src/ui/drivetrains/pair/motion-words.ts';
import { pairWalk } from '../src/ui/drivetrains/pair/words.ts';
import type { CarId } from '../src/data/ids.ts';
import { Degrees, Metres, Radians, Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const RIVALS = DEFAULT_PAIR;
const [Q5, MACAN] = RIVALS;
const Q5_2008 = 'audi-q5-8r';
const STI = 'subaru-wrx-sti-va';
const Q5S: PairIds = [Q5_2008, Q5] as const;
const FAR: PairIds = [STI, Q5_2008] as const;

const race = (scene: 'launch' | 'corner', ids: PairIds, stepS?: number): MotionRuns => motionRuns(motionRequests(scene, ids, MOTION_START).map((r) => k2RunOf(r, stepS).finish()));
const at = (r: K2Record, t: number) => sampleK2(r, Seconds(t), newK2Moment());
/** A number as the captions write it. */
const said = (n: number, digits: number): string => n.toFixed(digits).replace('.', ',');

let start: MotionRuns;
let gas: MotionRuns;
let farStart: MotionRuns;
let farGas: MotionRuns;
beforeAll(() => {
  start = race('launch', RIVALS);
  gas = race('corner', RIVALS);
  farStart = race('launch', FAR);
  farGas = race('corner', FAR);
}, 240_000);

describe('the address of a pair on the move', () => {
  it('is the pair’s with a scene, and the scene stays when the pair changes', () => {
    for (const scene of MOTION_SCENES) {
      const href = pairHref(Q5, MACAN, scene);
      expect(href).toBe(`#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=${scene}`);
      const route = parseRoute(href);
      expect(motionSceneOf(route)).toBe(scene);
      expect(formatRoute(route)).toBe(href);
      for (const step of [pairWalk(presetOf(Q5, MACAN), scene).prev, pairWalk(presetOf(Q5, MACAN), scene).next]) expect(motionSceneOf(parseRoute(step!.href))).toBe(scene);
    }
    expect(motionSceneOf(parseRoute(pairHref(Q5, MACAN)))).toBeNull();
    expect(motionSceneOf(parseRoute('#/drivetrains/pair?s=flow'))).toBeNull();
  });

  it('is offered where both cars have a whole model, and says why where one has none', () => {
    for (const { a, b } of DRIVELINE_PAIRS) expect(canMove([a, b]), `${a} ${b}`).toBe(true);
    const none = PAIR_CARS.find((id) => !hasK2Car(id))!;
    expect(canMove([Q5, none])).toBe(false);
    const tabs = (ids: PairIds) => compareModes('pair', { ids, moves: canMove(ids) }).slice(2);
    for (const tab of tabs(RIVALS)) expect(tab.disabled).toBeUndefined();
    for (const tab of tabs([Q5, none as CarId])) expect(tab.disabled).toMatch(/Повної моделі/);
  });
});

describe('what the two cars are asked', () => {
  it('is one road, one driver and one pedal for both, each on its own drive and weight', () => {
    for (const scene of MOTION_SCENES) {
      const [a, b, again] = motionRequests(scene, RIVALS, MOTION_START);
      const { car: carA, figures: figuresA, ...restA } = a!;
      const { car: carB, figures: figuresB, ...restB } = b!;
      expect([carA, carB]).toEqual(RIVALS);
      expect(restA).toEqual(restB);
      expect(restA.lane).toBe('own');
      // The one figure given beside the car is the height of its own centre of gravity.
      expect([Object.keys(figuresA!), Object.keys(figuresB!)]).toEqual([['cgHeightM'], ['cgHeightM']]);
      // The third run is the Macan once more, on the Q5's tyres and otherwise the same.
      expect(again).toEqual({ ...b, tyresOf: Q5 });
      expect(new Set([a!, b!, again!].map(k2Key)).size).toBe(3);
    }
  });

  it('puts both on the circle at one speed, and floors both pedals at one moment', () => {
    for (const r of [...gas.made, gas.swapped!]) {
      expect(r.steady).toBe(true);
      expect(at(r, GAS_S).v * 3.6).toBeCloseTo(CORNER_STOCK.speedKmh, 0);
      expect(at(r, GAS_S + 0.5).v).toBeGreaterThan(at(r, GAS_S).v);
    }
  });

  it('swaps the tyres of the car with two sizes only, and only for ones that fit it', () => {
    expect(tyreSwap(RIVALS)).toEqual({ side: 1, from: Q5 });
    expect(tyreSwap([MACAN, Q5] as const)).toEqual({ side: 0, from: Q5 });
    expect(tyreSwap(Q5S)).toBeNull();
    expect(tyreSwap(['porsche-718-cayman-gt4', 'luaz-969m'] as const)).toBeNull();
    const on = onTyresOf(recordOf(MACAN), Q5);
    expect(on.tyre).toEqual(recordOf(Q5).tyre);
    expect({ ...on, tyre: 0 }).toEqual({ ...recordOf(MACAN), tyre: 0 });
    // The swapped tyres are smaller across, and the front axle's gearing follows them: rolling straight, the two shafts
    // turn alike on either set, so that no clutch between them is wound up by the swap.
    for (const tyresOf of [undefined, Q5]) {
      const { radius, front, rear } = k2Build({ car: MACAN, lane: 'own', sized: true, ...(tyresOf ? { tyresOf } : {}) }).drive as AwdDrive;
      expect(front.ratio / radius[0]! / (rear.ratio / radius[2]!), tyresOf ?? 'own').toBeCloseTo(1, 3);
    }
  });
});

describe('the slippery start of the Q5 and the Macan', () => {
  // Both couplings are pressed by the pedal before the car moves, so neither axle waits for the other to slip. But while
  // the launch clutch still takes up, the axle the gearbox turns directly gets the rising torque first, and the other one
  // through a coupling and a longer shaft that must wind up: the direct axle passes its tyres' peak first.
  it('lets the always driven axle go first: the front of the Q5, the rear of the Macan', () => {
    const [q5, macan] = [startOf(Q5, start.made[0], 'snow'), startOf(MACAN, start.made[1], 'snow')];
    expect(q5.first).toBe('front');
    expect(macan.first).toBe('rear');
    for (const [id, r] of [[Q5, q5], [MACAN, macan]] as const) {
      const { link } = drivelineById(id)!;
      expect(link?.kind === 'coupling' && link.primary).toBe(r.first);
      expect(r.halfS, 'pressed before the car moves').toBe(0);
      const [direct, joined] = r.first === 'front' ? r.slips : [r.slips[1], r.slips[0]];
      expect(direct!).toBeGreaterThan(0.2);
      expect(direct!).toBeLessThan(0.5);
      expect(joined === null || joined > direct!).toBe(true);
    }
  });

  it('shows no clear difference over 100 m: both pull with all four at the limit of the same tyres', () => {
    const v = startVerdict(start.made)!;
    expect(v.ahead).toBeNull();
    expect(v.gapS).toBeLessThan(EVEN_S);
    for (const [i, id] of RIVALS.entries()) {
      const { frontShare } = startOf(id, start.made[i]!, 'snow');
      expect(frontShare).toBeGreaterThan(0.4);
      expect(frontShare).toBeLessThan(0.6);
    }
  });

  it('keeps both couplings shut all the way: neither slips once it is pressed', () => {
    for (const r of start.made) for (let t = 0; t < 8; t += 0.1) expect(Math.abs(at(r, t).couplingSlip), `${t}`).toBeLessThan(0.05);
  });

  it('is not of the step: one half as long gives the same axles and the same way', () => {
    // Finer, not coarser: the Macan's stable step is just under K2_STEP_S, so a longer one may swing its shafts by itself.
    const halved = race('launch', RIVALS, K2_STEP_S / 2);
    for (const [i, id] of RIVALS.entries()) {
      const [fine, rough] = [halved, start].map((r) => startOf(id, r.made[i]!, 'snow'));
      expect(rough!.first).toBe(fine!.first);
      for (const k of [0, 1]) expect(Math.abs(rough!.slips[k]! - fine!.slips[k]!), `${id} ${k}`).toBeLessThan(0.05);
      expect(Math.abs(rough!.wayS! - fine!.wayS!), id).toBeLessThan(0.02);
    }
  }, 120_000);
});

describe('the gas in the turn of the Q5 and the Macan', () => {
  it('runs both wide by nearly as much: the difference is under the threshold', () => {
    const results = gasOf(RIVALS, gas.made);
    for (const r of results) {
      expect(r.changeDeg).toBeGreaterThan(EVEN_DEG);
      // The reason given: the front axles lose load, and both cars push mostly with the rear.
      expect(r.frontLostN).toBeGreaterThan(200);
      expect(r.thrustN[1]).toBeGreaterThan(r.thrustN[0]);
      expect(r.halfS!).toBeLessThan(0.2);
    }
    expect(gasVerdict(results).wider).toBeNull();
  });

  it('begins with one axle pulling, the front of the Q5 and the rear of the Macan, and the Q5’s other axle cut off', () => {
    const [q5, macan] = gasOf(RIVALS, gas.made);
    expect(q5!.before).toEqual({ frontShare: 1, apart: true });
    expect(macan!.before.frontShare).toBe(0);
    expect(macan!.before.apart).toBe(false);
    expect(beforeLine(Q5, q5!)).toMatch(/лише передня вісь.*кардан стоїть/);
    expect(beforeLine(MACAN, macan!)).toMatch(/лише задня вісь\.$/);
    expect(gasWhyLine(RIVALS, gas.made)).toContain(beforeLine(Q5, q5!)!);
    // A car both of whose axles always pull has nothing to say here.
    expect(beforeLine(STI, gasOf(FAR, farGas.made)[0])).toBeNull();
  });

  it('is not of the step: one half as long gives the same answer', () => {
    const fine = gasOf(RIVALS, race('corner', RIVALS, K2_STEP_S / 2).made);
    for (const [i, r] of gasOf(RIVALS, gas.made).entries()) {
      expect(Math.abs(fine[i]!.changeDeg - r.changeDeg)).toBeLessThan(0.05);
      expect(Math.abs(fine[i]!.offsetM - r.offsetM)).toBeLessThan(0.1);
    }
  }, 120_000);

  it('starts both trails from one point on the circle', () => {
    for (const r of gas.made) {
      const place = new CornerPlace(r, CORNER_STOCK.radiusM);
      const p = place.at(at(r, GAS_S), { x: Metres(0), y: Metres(0), yaw: Radians(0) });
      expect(Math.hypot(p.x, p.y)).toBeLessThan(0.3);
    }
  });
});

describe('what is said of the runs', () => {
  it('gives the figures of the records', () => {
    const [a, b] = RIVALS.map((id, i) => startOf(id, start.made[i]!, 'snow'));
    expect(slipLine(Q5, a!)).toContain(`передня вісь, через ${said(a!.slips[0]!, 2)} с`);
    expect(slipLine(MACAN, b!)).toContain(`задня вісь, через ${said(b!.slips[1]!, 2)} с`);
    // Which axle is the direct one is said before the other axle is named.
    expect(slipLine(Q5, a!)).toMatch(/передня вісь[^.]*\. Саме її коробка крутить безпосередньо\..*Задня — через/);
    const g = gasOf(RIVALS, gas.made);
    for (const [i, id] of RIVALS.entries()) expect(answerLine(id, gas.made[i]!, g[i]!)).toContain(`назовні на ${said(g[i]!.changeDeg, 1)}°`);
  });

  it('says there is no clear difference and names the threshold', () => {
    const line = startVerdictLine(RIVALS, start.made);
    expect(line).toContain(`Різницю, меншу за ${said(EVEN_S, 1)} с, ми не враховуємо`);
    const turn = gasVerdictLine(RIVALS, gas.made);
    expect(turn).toContain(`Різниця між ними ${said(gasVerdict(gasOf(RIVALS, gas.made)).gapDeg, 2)}°`);
    expect(turn).toContain(`Різницю, меншу за ${said(EVEN_DEG, 1)}°, ми не враховуємо`);
  });

  it('names the car ahead where there is one, whichever side it stands on', () => {
    const v = startVerdict(farStart.made)!;
    expect(v.ahead).not.toBeNull();
    const line = startVerdictLine(FAR, farStart.made);
    expect(line).toContain(`на ${said(v.gapS, 2)} с раніше`);
    expect(line).toContain(`${said(v.gapM, 1)} м`);
    const turned = startVerdictLine([FAR[1], FAR[0]], [farStart.made[1], farStart.made[0]]);
    expect(turned).toBe(line);
    const wider = gasVerdict(gasOf(FAR, farGas.made));
    expect(wider.wider).not.toBeNull();
    expect(gasVerdictLine(FAR, farGas.made)).toContain(`різниця ${said(wider.gapDeg, 1)}°`);
  });

  it('gives the reason the WRX STI falls behind: open gears leave its front axle with grip to spare, and says the lock is off', () => {
    const [sti, q5] = FAR.map((id, i) => startOf(id, farStart.made[i]!, 'snow'));
    expect(sti!.use[1]).toBeGreaterThan(0.9);
    expect(sti!.use[0]).toBeLessThan(0.65);
    for (const use of q5!.use) expect(use).toBeGreaterThan(0.9);
    const line = idleLine(STI, sti!)!;
    expect(line).toContain(`передня використовує лише ${Math.round(sti!.use[0] * 100)} % свого`);
    expect(line).toContain('Блокування між осями Subaru WRX STI у заїзді вимкнено');
    expect(estimateLines(FAR).join('\n')).toContain('Блокування між осями');
    expect(idleLine(Q5_2008, q5!)).toBeNull();
    for (const [i, id] of RIVALS.entries()) expect(idleLine(id, startOf(id, start.made[i]!, 'snow'))).toBeNull();
  });

  it('follows the records and not the cars: swapped records swap what is said', () => {
    const [a, b] = [startOf(Q5, start.made[1], 'snow'), startOf(MACAN, start.made[0], 'snow')];
    expect(slipLine(Q5, a)).toContain('задня вісь');
    expect(slipLine(MACAN, b)).toContain('передня вісь');
    expect(firstAxle([null, null])).toBe('none');
    expect(firstAxle([1, 1.02])).toBe('both');
  });

  it('shows how much of the difference the Macan’s two tyre sizes make', () => {
    const [d0, d1] = [gas.made, playedRuns(RIVALS, gas, true)].map((r) => gasVerdict(gasOf(RIVALS, r)).gapDeg);
    // Little: at half a g the wider rear tyres are far from what they hold.
    expect(Math.abs(d0! - d1!)).toBeLessThan(0.1);
    const line = tyresLine('corner', RIVALS, gas)!;
    expect(line).toContain(recordOf(Q5).tyre.size);
    expect(line).toContain(`${said(d1!, 2)}° замість ${said(d0!, 2)}°`);
    expect(tyresLine('launch', RIVALS, start)).toContain('Час на 100 м від цього змінюється');
    expect(tyresLine('corner', FAR, farGas)).toBeNull();
  });

  it('tells the part of the tyres by its sign: they make a difference, hide it or turn it round', () => {
    // On its own tyres, on alike ones, the other car: degrees of running wide.
    expect(tyrePart(Degrees(1), Degrees(0.9), Degrees(0.95)).kind).toBe('none');
    expect(tyrePart(Degrees(0.3), Degrees(-1.2), Degrees(0.3)).kind).toBe('hidden');
    expect(tyrePart(Degrees(1.5), Degrees(1.1), Degrees(0.5))).toEqual({ kind: 'share', partDeg: expect.closeTo(0.4, 6) as number });
    expect(tyrePart(Degrees(-1.5), Degrees(-1.1), Degrees(-0.5))).toEqual({ kind: 'share', partDeg: expect.closeTo(0.4, 6) as number });
    expect(tyrePart(Degrees(-1.2), Degrees(-2.2), Degrees(1.5))).toEqual({ kind: 'less', partDeg: expect.closeTo(-1, 6) as number });
    expect(tyrePart(Degrees(1), Degrees(0.45), Degrees(0.5)).kind).toBe('all');
    expect(tyrePart(Degrees(1), Degrees(0.1), Degrees(0.5)).kind).toBe('turned');
  });

  it('gives no reason and no way for a car that never went round steadily', () => {
    const off = [gas.made[0], { ...gas.made[1], steady: false }] as const;
    expect(gasWhyLine(RIVALS, off)).toBe('');
    expect(trailLine(RIVALS, off)).toBe('');
    const lines = resultLines('corner', RIVALS, MOTION_START, { made: off, swapped: gas.swapped });
    expect(lines[0]).toContain('Порівнювати немає чого');
    expect(lines).toHaveLength(3);
    for (const s of motionSteps('corner', RIVALS)) expect(s.words(RIVALS, MOTION_START, { made: off, swapped: gas.swapped }).text, s.id).toMatch(/\S/);
  });

  it('says how short a first slip is, and from when a clamp is counted', () => {
    // A wheel that catches for one sample has not stopped slipping; a fifth of a second of holding ends the slip.
    const slip = { sampleS: Seconds(0.05), front: Float32Array.of(0, 2, 0, 2, 0, 0, 0, 0, 2), rear: new Float32Array(9) };
    expect(firstSlipLasts(slip)).toEqual([expect.closeTo(0.15, 6), null]);
    const sti = startOf(STI, farStart.made[0], 'snow');
    expect(slipLine(STI, { ...sti, lasts: [Seconds(0.5), Seconds(0.5)] })).not.toContain('Лише на мить');
    const q5 = startOf(Q5, start.made[0], 'snow');
    expect(slipLine(Q5, q5)).toContain(`Лише на мить: через ${said(q5.lasts[0]!, 2)} с`);
    expect(slipLine(Q5, { ...q5, lasts: [Seconds(2), Seconds(1)] })).not.toContain('Лише на мить');
    expect(clampLine(Q5, Seconds(0))).toContain('ще до руху');
    expect(clampLine(Q5, Seconds(0), 'gas')).toContain('ще до газу');
  });

  it('lists what else sets them apart from their papers, and what is our guess', () => {
    const lines = otherLines(RIVALS).join('\n');
    expect(PAIR_EXTRAS[MACAN]!.steeringRatio).toBe(14.3);
    expect(PAIR_EXTRAS[Q5]!.steeringRatio).toBe(15.9);
    expect(lines).toMatch(/15,9:1.*14,3:1/);
    expect(lines).toContain('PTV Plus');
    expect(lines).toContain('Частка ваги спереду майже однакова');
    expect(estimateLines(RIVALS).join('\n')).toMatch(/блок керування стискає муфту.*наша оцінка/);
    // A figure no maker's paper gives says so.
    expect(otherLines(Q5S).join('\n')).toContain('не від виробника');
    for (const [id, { sources, secondary, unverified }] of Object.entries(PAIR_EXTRAS)) expect(sources.length + secondary.length > 0 && unverified.length === 0, id).toBe(true);
  });

  it('goes by steps, and only a pair with a swap has the step of the tyres', () => {
    const ids = (scene: 'launch' | 'corner', pair: PairIds) => motionSteps(scene, pair).map((s) => s.id);
    expect(ids('launch', RIVALS)).toEqual(['slip', 'clamp', 'verdict', 'tyres', 'others']);
    expect(ids('corner', RIVALS)).toEqual(['answer', 'verdict', 'trails', 'tyres', 'others']);
    expect(ids('corner', FAR)).toEqual(['answer', 'verdict', 'trails', 'others']);
    for (const [scene, runs] of [['launch', start], ['corner', gas]] as const) {
      for (const s of motionSteps(scene, RIVALS)) {
        const { title, text } = s.words(RIVALS, MOTION_START, runs);
        expect(title && text, s.id).toBeTruthy();
        expect(`${title} ${text}`, s.id).not.toMatch(/undefined|NaN|\{|null/);
      }
      expect(resultLines(scene, RIVALS, MOTION_START, runs)[0]).toBe(verdictLine(scene, RIVALS, MOTION_START, runs));
    }
  });
});

describe('the pair on the move in 3D', () => {
  const model = (ids: PairIds) => {
    const cars = ids.map((id) => motionCar(id, null));
    return { cars, model: new PairMotionModel({ a: cars[0]!.inputs, b: cars[1]!.inputs }, { a: cars[0]!.overlayCar, b: cars[1]!.overlayCar }, PAIR_CARS.map((id) => carBodyById(id)!), 'low') };
  };

  it('fits a phone with its roads, its trails and its overlays, for every ready pair', () => {
    for (const { a, b } of DRIVELINE_PAIRS) {
      const { cars, model: m } = model([a, b]);
      for (const scene of MOTION_SCENES) {
        const roads = scene === 'launch' ? [new Strip(2, 'snow', 2).group] : PAIR_SIDES.map((side) => {
          const ground = new TurnGround({ radiusM: 40, bare: side === 'b', paint: '#ffffff', mark: { angle: 0, color: '#ffffff' } });
          ground.on.add(new WheelTrails([{ path: Float32Array.of(0, 0, 1, 0, 2, 0), widthM: 0.1 }], { color: '#ffffff' }).mesh);
          return ground.group;
        });
        const calls = roads.reduce((sum, g) => sum + drawCalls(g), 0);
        const frames = { a: newDrivelineFrame(), b: newDrivelineFrame() };
        for (const [i, side] of PAIR_SIDES.entries()) {
          const pose = cars[i]!.pose(scene === 'launch' ? 'start' : 'turn', (scene === 'launch' ? start : gas).made[i]!, { mu: 0.3, name: 'snow' }, m.overlayCar(side));
          pose.read(Seconds(1.5));
          pose.frame(frames[side]);
          pose.overlay(m.overlay(side));
        }
        m.setBeside(calls);
        for (const view of ['xray', 'mechanism', 'solid'] as const) {
          m.setView(view);
          m.update(frames);
          expect(drawCalls(m.group) + calls, `${a} ${b} ${scene} ${view}`).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
        }
      }
      m.dispose();
    }
  });

  it('turns the shafts as the record has them: the Q5’s rear one stands until the gas, and then its clutch lights up', () => {
    const { cars, model: m } = model(RIVALS);
    const frame = newDrivelineFrame();
    const pose = cars[0]!.pose('turn', gas.made[0], { mu: 1, name: 'dry' }, m.overlayCar('a'));
    const turned = (from: number, to: number): { prop: number; wheel: number } => {
      const of = (t: number) => {
        pose.read(Seconds(t));
        pose.frame(frame);
        return { prop: frame.angles.axles[1]!.prop, wheel: frame.angles.wheels[2] };
      };
      const [a, b] = [of(from), of(to)];
      return { prop: b.prop - a.prop, wheel: b.wheel - a.wheel };
    };
    // The record begins as the car has settled on its circle, and the axle may have been let go only that moment: its
    // shaft runs out within a third of a second.
    const before = turned(0.4, 0.9);
    expect(before.wheel).toBeGreaterThan(10);
    expect(Math.abs(before.prop)).toBeLessThan(0.1);
    expect([frame.decoupled, frame.coupling]).toEqual([true, 0]);
    const after = turned(1.5, 2);
    // The left halfshaft is whole and the right one cut and joined again: the pinion turns with the mean of the two.
    expect(after.prop / after.wheel).toBeCloseTo(5.302, 0);
    expect(frame.decoupled).toBe(false);
    expect(frame.coupling).toBeGreaterThan(0.9);
    // The same frame under another car keeps nothing of this one.
    const sti = motionCar(STI, null);
    const other = sti.pose('turn', farGas.made[0], { mu: 1, name: 'dry' }, m.overlayCar('a'));
    other.read(Seconds(2));
    other.frame(frame);
    expect([frame.decoupled, frame.coupling]).toEqual([false, 0]);
    m.dispose();
  });

  it('stands the cars where the way they have gone puts them', () => {
    const { cars, model: m } = model(RIVALS);
    expect(m.middle('a')).toBeLessThan(m.middle('b'));
    m.place('a', 0, { heaveM: 0, pitch: 0 }, cars[0]!.cg);
    m.place('b', -3, { heaveM: 0, pitch: 0 }, cars[1]!.cg);
    m.group.updateMatrixWorld(true);
    // Ahead is −Z, 10 units a metre.
    const z = (side: 'a' | 'b'): number => m.car(side).group.getWorldPosition(m.group.position.clone()).z;
    expect(z('b') - z('a')).toBeCloseTo(30, 0);
    m.dispose();
  });
});
