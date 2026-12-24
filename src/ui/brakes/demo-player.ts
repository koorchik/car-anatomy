// Plays the demonstrations of a brakes' page (demos.ts) in the shell's card. A step turns the page to its scene, sets the
// scene's own controls and does what a hand would do (SceneDemo); nothing of it goes into the address, which keeps what
// the visitor had set. Closing the card therefore opens that address anew, and the little it does not carry (the pace,
// a stop half way, the panel) is put back by hand. A visitor who moves a control meanwhile takes the page over: the card
// closes and everything stays as it stands.
//
// The steps, with their words, and the scene both come late, so a step waits in `next` until the frame that has both.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import type { BrakeSceneId } from '../../data/brakes.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { DemoEntry, DemoStep, SectionContext, TimeMode } from '../../shell/section.ts';
import type { DemoAct } from './demo-act.ts';
import { demosOfPage, type BrakeDemo } from './demos.ts';
import type { BrakeScene } from './scene.ts';

type Steps = typeof import('./demo-steps.ts');

/** The page as the player sees it. */
export interface DemoStage {
  readonly ctx: SectionContext;
  /** The page is on the screen. */
  readonly present: boolean;
  readonly scene: BrakeScene;
  /** Writes into the address at once what waits to be written. */
  settle(): void;
  /** Turns the page to a scene and its address to it; `drop` is the demonstration to take out of the address. */
  turnTo(scene: BrakeSceneId, drop: string | null): void;
  /** Puts a step's brakes on the page, over the visitor's; they are gone with the next turn of the page. */
  wear(brakes: DemoAct['brakes']): void;
}

/** What the visitor had before the first step. */
interface Kept {
  readonly scene: BrakeSceneId;
  readonly mode: TimeMode;
  readonly factor: number;
  readonly right: boolean;
  /** Puts back what the scene the visitor was in keeps beside its address. */
  readonly resume: (() => void) | null;
}

/** Between the step asked for and its chunk. */
const LOADING = (): readonly DemoStep[] => [{ title: t('Завантажую…'), text: '' }];
const loadSteps = (): Promise<Steps> => withDictionaries(['brakes-demos'], () => import('./demo-steps.ts'));

export class DemoPlayer {
  private readonly page: DemoStage;
  private steps: Steps | null = null;
  private kept: Kept | null = null;
  private next: { demo: BrakeDemo; step: number; extra: HTMLElement } | null = null;
  private trace: InstanceType<Steps['PedalTrace']> | null = null;
  private readonly load: () => Promise<Steps>;

  constructor(page: DemoStage, load = loadSteps) {
    this.page = page;
    this.load = load;
  }

  /** The page's list for the shell. */
  offer(id: BrakePageId): void {
    this.page.ctx.demos.offer(demosOfPage(id).map((demo) => this.entry(demo)));
  }

  private entry(demo: BrakeDemo): DemoEntry {
    const player = this;
    return {
      id: demo.id,
      title: demo.title(),
      get steps(): readonly DemoStep[] {
        return player.steps?.demoSteps(demo.id) ?? LOADING();
      },
      run: (step, extra) => this.run(demo, step, extra),
      close: () => this.closed(demo),
    };
  }

  private run(demo: BrakeDemo, step: number, extra: HTMLElement): void {
    this.trace = null;
    this.next = { demo, step, extra };
    if (this.steps) return;
    this.load().then(
      (steps) => {
        this.steps = steps;
        const { demos } = this.page.ctx;
        if (demos.current) demos.follow(demos.current.step);
      },
      (error: unknown) => console.error(error),
    );
  }

  /** Every frame of the page: a step that waited for its words or its scene plays now, and the pedal is drawn. */
  frame(): void {
    if (this.next && this.steps) this.play(this.steps, this.next);
    if (this.trace) this.trace.draw(this.page.scene.demo?.pedal?.() ?? null);
  }

  private play(steps: Steps, { demo, step, extra }: NonNullable<DemoPlayer['next']>): void {
    const { page } = this;
    const { time, panels } = page.ctx;
    if (!this.kept) {
      page.settle();
      this.kept = { scene: page.scene.id, mode: time.mode, factor: time.factor, right: panels.isOpen('right'), resume: page.scene.demo?.keep() ?? null };
    }
    if (page.scene.id !== demo.scene) page.turnTo(demo.scene, null);
    const body = page.scene.demo;
    if (!body) return;
    this.next = null;
    const { act, mode, factor, pedal } = steps.demoSteps(demo.id)[step]!;
    time.open(mode, factor);
    page.wear(act.brakes);
    body.play(act);
    if (pedal) this.trace = new steps.PedalTrace(extra);
    // The card takes the room of the panel: the model stands between them otherwise, small.
    if (panels.isOpen('right') && !phoneLayout()) panels.setOpen('right', false);
    panels.relayout();
  }

  /** The card has closed, or gives way to another demonstration. */
  private closed(demo: BrakeDemo): void {
    const { page, kept } = this;
    this.next = null;
    this.trace = null;
    this.kept = null;
    if (!page.present) return;
    const { time, panels } = page.ctx;
    if (kept) {
      page.turnTo(kept.scene, demo.id);
      kept.resume?.();
      time.open(kept.mode, kept.factor);
      this.openRight(kept);
    }
    // The card still stands in the page while it closes.
    queueMicrotask(() => {
      if (page.present) panels.relayout();
    });
  }

  private openRight({ right }: Kept): void {
    if (right && !phoneLayout()) this.page.ctx.panels.setOpen('right', true);
  }

  /**
   * The address leads on under a demonstration: there is no scene to go back to, but its slow motion and the panel it closed
   * do not go along. Gives the pace the visitor had, and in which scene.
   */
  moveOn(): Pick<Kept, 'scene' | 'mode' | 'factor'> | null {
    const { kept } = this;
    this.forget();
    if (kept) this.openRight(kept);
    return kept;
  }

  private forget(): void {
    this.kept = null;
    this.next = null;
  }

  /** A visitor's hand on a control. */
  touched(): void {
    const { demos } = this.page.ctx;
    if (!demos.current) return;
    this.forget();
    demos.open(null);
  }
}

