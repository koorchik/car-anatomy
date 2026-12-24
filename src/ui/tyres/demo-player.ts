// Plays the demonstrations of a page of the tyres' section (demo-list.ts) in the shell's card. A step sets the page's own
// controls and plays its own event; nothing of it goes into the address, which keeps what the visitor had. Closing the
// card puts the page back as it was before the first step. A visitor who moves a control meanwhile takes the page over:
// the card closes and everything stays as the step had it, with his change.
//
// The steps come with their words in a chunk of their own, so a step waits in `next` for the frame that has them. Some
// words wait longer, for laps that are still being worked out: such a step tells them once the page has them `ready`.

import type { DemoEntry, DemoStep, SectionContext, TimeMode } from '../../shell/section.ts';
import { t } from '../../i18n/t.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { TyreDemo, TyreDemoId } from './demo-list.ts';
import './demo.css';

/** `Act` is what the page is set to, `Heard` what the page works out for the step before the step can say its words. */
export interface TyreDemoStep<Act, Heard = never> extends DemoStep {
  readonly act: Act;
  /** The words once the page has worked out what they speak of; until then the card shows `text`. */
  told?(heard: Heard): string;
}

export interface DemoSteps<Act, Heard = never> {
  /** The steps of a demonstration on the page as it is now. */
  steps(id: TyreDemoId): readonly TyreDemoStep<Act, Heard>[];
}

/** The page as the player sees it. */
export interface DemoStage<Act, Heard = never> {
  readonly ctx: SectionContext;
  /** The page is on the screen. */
  readonly present: boolean;
  /** Before the first step: writes into the address what waits to be written, and gives back what puts the page as it now stands. */
  keep(): () => void;
  perform(act: Act): void;
  /** What the step's words are of; null while it is worked out. */
  ready?(): Heard | null;
  /** Sets the page off once its words are told. */
  setOff?(): void;
}

interface Kept {
  readonly putBack: () => void;
  readonly mode: TimeMode;
  readonly factor: number;
  readonly left: boolean;
  readonly right: boolean;
}

/** The least window that keeps the panel of the controls open beside the card, px. */
const PANEL_FROM = 1200;
const LOADING = (): readonly DemoStep[] => [{ title: t('Завантажую…'), text: '' }];

export class TyreDemoPlayer<Act, Heard = never> {
  private readonly page: DemoStage<Act, Heard>;
  private readonly load: () => Promise<DemoSteps<Act, Heard>>;
  private made: DemoSteps<Act, Heard> | null = null;
  private kept: Kept | null = null;
  private next: { id: TyreDemoId; step: number } | null = null;
  /** The step whose words are still worked out. */
  private untold: { step: TyreDemoStep<Act, Heard>; at: number } | null = null;

  constructor(page: DemoStage<Act, Heard>, load: () => Promise<DemoSteps<Act, Heard>>) {
    this.page = page;
    this.load = load;
  }

  /** A step holds the page: what it shows is not the visitor's. */
  get playing(): boolean {
    return this.kept !== null;
  }

  /** The page's list for the shell. */
  offer(list: readonly TyreDemo[]): void {
    this.page.ctx.demos.offer(list.map((demo) => this.entry(demo)));
  }

  /** The address has set the page anew under a demonstration it still names: the step shown sets it again. */
  resume(named: string | undefined): void {
    const { demos } = this.page.ctx;
    if (demos.current && demos.current.id === named) demos.open(demos.current.id, demos.current.step);
  }

  private entry({ id, title }: TyreDemo): DemoEntry {
    const player = this;
    return {
      id,
      title: title(),
      get steps(): readonly DemoStep[] {
        return player.made?.steps(id) ?? LOADING();
      },
      run: (step) => this.run(id, step),
      close: () => this.closed(),
    };
  }

  private run(id: TyreDemoId, step: number): void {
    this.untold = null;
    this.next = { id, step };
    if (!this.made) this.fetch();
  }

  private readonly fetch = (): void => {
    const { demos, loading } = this.page.ctx;
    const code = this.load();
    // The shell says when it does not come, and asks for it again.
    loading.part(code, this.fetch);
    code.then(
      (made) => {
        this.made = made;
        // Only the card that still waits for it: another page's may stand there by now.
        if (this.next && demos.current) demos.follow(demos.current.step);
      },
      () => undefined,
    );
  };

  /** Every frame of the page: a step that waited for its chunk plays now, and one that waited for its words tells them. */
  frame(): void {
    if (this.next && this.made) this.play(this.made, this.next);
    if (!this.untold) return;
    const heard = this.page.ready?.() ?? null;
    if (heard === null) return;
    const { step, at } = this.untold;
    this.untold = null;
    this.page.ctx.demos.follow(at, { title: step.title, text: step.told!(heard) });
    // The card has grown with its words, and the page beside it gives way.
    this.layOut();
    this.page.setOff?.();
  }

  private play(made: DemoSteps<Act, Heard>, { id, step: at }: NonNullable<TyreDemoPlayer<Act, Heard>['next']>): void {
    const { page } = this;
    const { time, panels } = page.ctx;
    this.next = null;
    if (!this.kept) {
      const { mode, factor } = time;
      this.kept = { putBack: page.keep(), mode, factor, left: panels.isOpen('left'), right: panels.isOpen('right') };
      // The controls stay in sight, for the steps move them; the figures give their room to the card.
      if (!phoneLayout()) {
        panels.setOpen('left', false);
        if (window.innerWidth < PANEL_FROM) panels.setOpen('right', false);
      }
    }
    const step = made.steps(id)[at]!;
    page.perform(step.act);
    if (step.told) this.untold = { step, at };
    this.layOut();
  }

  /** Lays the page out beside the card, which on a phone is a sheet as tall as its words. */
  private layOut(): void {
    this.page.ctx.panels.relayout();
  }

  /** The card has closed, or gives way to another demonstration. */
  private closed(): void {
    const { page } = this;
    const kept = this.forget();
    if (!page.present) return;
    if (kept) {
      kept.putBack();
      page.ctx.time.open(kept.mode, kept.factor);
      this.openPanels(kept);
    }
    // The card still stands in the page while it closes.
    queueMicrotask(() => {
      if (page.present) page.ctx.panels.relayout();
    });
  }

  private openPanels({ left, right }: Kept): void {
    if (phoneLayout()) return;
    this.page.ctx.panels.setOpen('left', left);
    this.page.ctx.panels.setOpen('right', right);
  }

  /** The address leads on, or the page is left, under a demonstration: what the page has is the visitor's again before that. */
  moveOn(): void {
    const kept = this.forget();
    if (!kept) return;
    kept.putBack();
    this.page.ctx.time.open(kept.mode, kept.factor);
    this.openPanels(kept);
  }

  private forget(): Kept | null {
    const { kept } = this;
    this.kept = this.next = this.untold = null;
    return kept;
  }

  /** A visitor's hand on a control. */
  touched(): void {
    const { demos } = this.page.ctx;
    if (!demos.current) return;
    const kept = this.forget();
    demos.open(null);
    if (kept) this.openPanels(kept);
  }
}
