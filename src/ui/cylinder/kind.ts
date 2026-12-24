// What the page needs of a cylinder that burns petrol and of one that burns diesel fuel: a setup the visitor changes, a run
// that works its cycles out, the controls, the demonstrations and the words for it. The page reads only this; each kind's
// own modules (run.ts and diesel-run.ts and their neighbours) know the rest. Types alone, and the two kinds together.

import type { CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder } from '../../combustion/cylinder.ts';
import type { Knock } from '../../combustion/knock.ts';
import type { Design } from '../../designer/design.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { CrankDegrees, CrankRpm, Joules, Metres } from '../../shared/units.ts';
import type { Closeup } from './charts.ts';
import type { LiftKey, ValveKey } from './setup.ts';

export type KindId = 'petrol' | 'diesel';

/** What every cylinder is set to. */
export interface PageSetup {
  rpm: CrankRpm;
  compression: number;
  lambda: number;
}

/** A computed cycle with the setup it is for. */
export interface PageCycle<S extends PageSetup = PageSetup> {
  setup: S;
  record: CycleRecord;
  /** Of a petrol charge; a diesel's air has nothing to knock. */
  knock: Knock | null;
}

/** The cycles of one engine's cylinder. What takes more than one is a generator that yields between them. */
export interface PageRun<S extends PageSetup = PageSetup> {
  readonly engine: Engine;
  /** As the engine left the factory: what the page opens with, once prepared. */
  readonly own: Cylinder;
  readonly factory: S;
  /** What the visitor asks for. */
  setup: S;
  /** The cycle on show, and the one before the visitor's last move. */
  shown: PageCycle<S> | null;
  before: PageCycle<S> | null;
  /** The work of a cycle as the page opens: the 100 % of share(), where the engine works at all. */
  factoryWork: Joules | null;
  /** The cycle on show is not this setup's own yet. */
  readonly searching: boolean;
  /** What a petrol engine's controls show besides the setup: its sparks, once found. */
  readonly sparks?: object | null;
  /** A petrol engine whose fuel comes with the air: it has no injector to draw. */
  readonly carburettor?: boolean;
  /** Bore of a hole in a diesel's nozzle. */
  readonly hole?: Metres;
  /** As the page opens: nothing to put back. */
  readonly isFactory: boolean;
  prepare(): Generator<void, void, void>;
  change(asked: S, fresh: boolean): Generator<void, void, void>;
  compare(asked: S, against: S | null): Generator<void, void, void>;
  /** Null until the page knows what to compare with, and where the engine as it is does not work. */
  share(cycle: PageCycle<S> | null): number | null;
}

export type ControlKey = 'spark' | 'throttle' | 'boost' | 'compression' | 'lambda' | 'fuel' | 'direct' | 'prechamber' | 'rpm' | ValveKey | LiftKey | 'start' | 'pilot';

/** A control: what it sets, how it reads and what it has to say. control.ts draws it. */
export interface PageControl<S extends PageSetup = PageSetup, R extends PageRun<S> = PageRun<S>> {
  key: ControlKey;
  /** The panel shows it on the dial of the valves (valve-dial.ts) in place of a slider. */
  onDial?: 'intake' | 'exhaust';
  label: string;
  /** Words at the ends of the slider. */
  ends?: readonly [string, string];
  /** Names in place of a slider; the value is then a place in this list. */
  options?: readonly string[];
  range(run: R): { from: number; to: number; step: number };
  /** Of the setup asked for, or what the page itself has chosen where that is left to it. */
  value(run: R): number;
  /** Pointed at over the slider: the page's own choice, or the value the engine left the factory with. */
  mark(run: R): number | null;
  text(value: number, run: R): string;
  with(setup: S, value: number, run: R): S;
  /** What the control has to say at this setup: a limit of the model, or why it changes nothing. */
  note(run: R): string | null;
}

/** What of the cycle a step plays: signed degrees from firing TDC, −360 to 360; one over the overlap ends past 360. */
export interface Stretch {
  from: number;
  to: number;
  /** Again and again; otherwise the crank stops at the end of it. */
  loop: boolean;
  /** Of the page's readable speed. */
  pace: number;
  /** The angle that says the most to a visitor who asked for less motion, where it is not the peak. */
  still?: number;
}

export type DemoId = 'cycle' | 'spark' | 'knock' | 'compression' | 'throttle' | 'mixture' | 'valves' | 'boost' | 'injection' | 'prechamber' | 'diesel';

export interface PageStep<S extends PageSetup = PageSetup, R extends PageRun<S> = PageRun<S>> {
  title: string;
  text: string;
  /** Changes to the factory's setup, and those of the pale cycle beside it. */
  setup(run: R): Partial<S>;
  against?(run: R): Partial<S>;
  stretch?: Stretch;
  /** In its place, one that follows the cycle: asked for again once the step's own is there. */
  along?(run: R): Stretch;
  /** The dot draws the curve as it goes. */
  draws?: boolean;
  /** The camera goes to the chamber for it, and back to where it was with the demonstration. */
  closeUp?: boolean;
  /** The volume chart's bottom close by, and only the volume chart on a phone. */
  look?: Closeup;
  byVolume?: boolean;
  /** Something the setup needs that takes more than a cycle to find: kept on the run (run.earlyClosing). */
  finds?(run: R): Generator<void, void, void>;
  /** Its knock may be heard. */
  heard?: boolean;
  /** Where to stand for a visitor who asked for less motion; the end of the stretch or its peak otherwise. */
  still?(run: R): CrankDegrees;
  /** The figures under the words, once the cycles are there. */
  found(run: R, shown: PageCycle<S>, before: PageCycle<S> | null): string;
}

export interface PageDemo<S extends PageSetup = PageSetup, R extends PageRun<S> = PageRun<S>> {
  id: DemoId;
  title: string;
  /** What a phone's dash offers while it is open. */
  controls: readonly ControlKey[];
  steps: readonly PageStep<S, R>[];
}

export interface LinePart {
  text: string;
  bad?: boolean;
}

/** All of a kind, as the page takes it. */
export interface CylinderKind<S extends PageSetup = PageSetup, R extends PageRun<S> = PageRun<S>> {
  id: KindId;
  controls: readonly PageControl<S, R>[];
  /** What a phone's dash offers while no demonstration is open. */
  phone: readonly ControlKey[];
  demos: readonly PageDemo<S, R>[];
  /** `design` is what the performance model knows the engine by. */
  run(engine: Engine, design: Design): R;
  /** The line under the charts; `loop` speaks of the gas exchange, for the chart that shows its loop close by. */
  result(run: R, short: boolean, loop: boolean): LinePart[];
  /** What sets the real engine apart from the cylinder shown, or null. */
  aside(run: R): string | null;
  /** The fuel, the mixture, the air and the revs, for the line under the page's name. */
  point(run: R): string;
}
