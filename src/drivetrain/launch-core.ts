// The hands and feet of the protocol (launch-protocol.ts) on a whole core: what the scripted driver of runs.ts and
// awd-runs.ts commands of the crank, the clutch, the sleeves and a dual-clutch box in each phase. A step of the run is
//
//   hand.before(time, dt);               a shift that is due begins, and its clutch opens;
//   if (hand.pulls) hand.pull(nm, dt);   the torque the engine and the tyres have, which the run works out in hand.gear;
//   hand.after(wheel);                   the engine matched to the next gear while the clutch is open, and what has come
//                                        about since ends the phase.
//
// Scripts, tests and the pages' recorded runs. No DOM.

import { CrankRadPerS, NewtonMetres, type Newtons, RPM_PER_RAD_S, Seconds, type WheelRadPerS } from '../shared/units.ts';
import { type CarDrive, dctControlSpecOf, isDualClutch } from './car-model.ts';
import { DctControl } from './control/dct.ts';
import { CRANK, DISC, elementIndex, memberIndex } from './core.ts';
import { stribeckMu } from './elements.ts';
import { stubTorque } from './engine-stub.ts';
import { CORE_RULES, launchOmega, LaunchProtocol, RUN, shiftOmega, swapEndOmega } from './launch-protocol.ts';
import { type DrivetrainSolver, LOCKED } from './solver.ts';

/** What of a drive the hand works with: a car with one driven axle and one with two have the same. */
export type LaunchedDrive = Pick<CarDrive, 'box' | 'gears' | 'map' | 'launch'>;

/** @source gearboxes/standing-start */
export class CoreLaunch {
  readonly run: LaunchProtocol;
  /** Engine speed at the start of the step, rad/s. */
  omega = 0;
  private lastOmega = 0;
  /** The box was asked for the next gear on this step: its first step under the swap comes on the next. */
  private asked = false;
  private readonly d: LaunchedDrive;
  private readonly s: DrivetrainSolver;
  private readonly overall: readonly number[];
  private readonly sleeveN: Newtons;
  private readonly crank: number;
  /** The clutch first gear drives through: the one clutch, or a dual-clutch box's odd one. */
  private readonly clutch: number;
  private readonly sleeves: readonly number[];
  private readonly dct: DctControl | null;

  /** Puts the car at the start: the engine held at the launch speed, first gear in. `overall` are the ratios crank to wheel. */
  constructor(d: LaunchedDrive, s: DrivetrainSolver, overall: readonly number[], sleeveN: Newtons) {
    const { core } = s;
    this.d = d;
    this.s = s;
    this.overall = overall;
    this.sleeveN = sleeveN;
    this.crank = memberIndex(core, CRANK);
    this.clutch = elementIndex(core, d.gears[0]!.clutch);
    this.sleeves = d.gears.map((g) => elementIndex(core, g.element));
    this.dct = isDualClutch(d.box) ? new DctControl(dctControlSpecOf(d, core)) : null;
    const gears = d.gears.map(() => ({ shiftOmega: shiftOmega(d), pauseS: Seconds(RUN.shiftS) }));
    this.run = new LaunchProtocol({ launchOmega: launchOmega(d), gears }, this.dct ? { ...CORE_RULES, upshift: 'swap' } : CORE_RULES);
    const held = this.run.spec.launchOmega;
    s.drive[this.crank] = held;
    core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = held;
    });
    s.command[this.sleeves[0]!] = sleeveN;
    // A dual-clutch box has second waiting on the free side from the start.
    if (this.dct && d.gears.length > 1) s.command[this.sleeves[1]!] = this.dct.spec.sleeveN;
  }

  before(time: number, dt: Seconds): void {
    const { run, s, dct } = this;
    run.at(time);
    this.asked = false;
    this.omega = s.memberSpeed(this.crank);
    if (dct && run.phase === 'drive') {
      // Between shifts the box keeps the next gear waiting on the free side.
      dct.step(s, NewtonMetres(s.memberTorque[this.crank]!), dt);
      this.asked = run.revs(swapEndOmega(this.omega as CrankRadPerS, Math.max(0, (this.omega - this.lastOmega) / dt)));
      if (this.asked) dct.request(s, run.gear + 1, NewtonMetres(s.memberTorque[this.crank]!));
    } else run.revs(this.omega);
    if (run.footUp()) {
      s.memberTorque[this.crank] = 0;
      s.command[this.clutch] = 0;
      s.command[this.sleeves[run.gear]!] = 0;
      s.command[this.sleeves[run.next]!] = this.sleeveN;
    }
    this.lastOmega = this.omega;
  }

  /** The driver wants torque on this step. */
  get pulls(): boolean {
    return !this.run.broken && !this.asked;
  }

  /** The gear whose ratio and masses count: past the torque phase of a swap the oncoming clutch carries the drive. */
  get gear(): number {
    const { run, dct } = this;
    return run.phase === 'swap' && (dct!.phase === 'inertia' || dct!.phase === 'finish') ? run.gear + 1 : run.gear;
  }

  /** The speed the engine gives its torque at, rad/s: at the launch the one it is held at. */
  get omegaE(): CrankRadPerS {
    return this.run.phase === 'launch' ? this.run.spec.launchOmega : CrankRadPerS(this.omega);
  }

  /** The torque of the step, N·m: through the slipping clutch at the launch, then the engine's own. */
  pull(nm: number, dt: Seconds): void {
    const { run, s, clutch, crank, d } = this;
    if (run.phase === 'launch') {
      const E = s.core.elements;
      const mu = stribeckMu(E.muStatic[clutch]!, E.muKinetic[clutch]!, E.stribeck[clutch]!, s.slip[clutch]!);
      s.command[clutch] = Math.min(1, Math.max(0, nm) / (mu * E.scale[clutch]!));
      return;
    }
    let most = nm;
    if (run.phase === 'swap') {
      // Under full load, the engine's torque only as low as the box's cut asks.
      this.dct!.step(s, NewtonMetres(s.memberTorque[crank]!), dt);
      most = Math.min(nm, this.dct!.maxNm);
    }
    s.memberTorque[crank] = this.omega * RPM_PER_RAD_S > d.map.limitRpm ? stubTorque(d.map, CrankRadPerS(this.omega), 1) : most;
  }

  /** What the engine brings to the gearbox now, N·m: at the launch through the clutch, whose torque the disc carries. */
  get inputNm(): NewtonMetres {
    return NewtonMetres(this.run.phase === 'launch' ? -this.s.torque[this.clutch]! : this.s.memberTorque[this.crank]!);
  }

  /** `wheel` is the mean speed of the driven wheels. */
  after(wheel: WheelRadPerS): void {
    const { run, s, clutch, crank, dct } = this;
    if (run.broken) {
      // The engine follows the new gear's input speed, so the clutch closes on no slip.
      s.drive[crank] = wheel * this.overall[run.next]!;
      if (run.sleeveIn(s.state[this.sleeves[run.next]!] === LOCKED)) s.command[clutch] = 1;
      if (run.clutchShut(s.state[clutch] === LOCKED)) {
        s.drive[crank] = Number.NaN;
        s.memberTorque[crank] = 0;
      }
    } else if (run.takenUp(s.state[clutch] === LOCKED)) {
      s.drive[crank] = Number.NaN;
      s.command[clutch] = 1;
      dct?.place(s, 0, this.d.gears.length > 1 ? 1 : -1);
    } else if (!this.asked && dct) run.swapped(dct.phase === 'engaged' && dct.gear === run.gear + 1);
  }
}
