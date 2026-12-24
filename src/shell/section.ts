// The contract between the shell and a section of the site (the plan of the whole car, section contract). The shell
// owns what every page shares: the skeleton and its layout, the stage, the sound, the frame loop, the address, the
// keys and the time. A section owns what it shows: its model, panels, dash, article and table.
//
// These are the final interfaces: stages after this one fill in the shell's side (the menu, the help of the keys,
// the slow-down ×k on screen) without changing them, so a section written now keeps working.

import type { Drive, DriveSnapshot } from '../audio/drive.ts';
import type { Engine } from '../engine/kinematics.ts';
import type { ViewMode } from '../scene/model-types.ts';
import type { Stage } from '../scene/stage.ts';
import type { CardRoom } from './demo-room.ts';
import type { FreezeOptions } from './freeze.ts';
import type { Router } from './router.ts';
import type { Route, SectionId } from './routes.ts';
import type { PanelFrameSpec, PanelTab } from './panels.ts';
import type { SoundLevel } from './sound-level.ts';
import type { TitleState } from './title-block.ts';

export type { PanelFrameSpec, Route, SectionId, TitleState };

// ---------------------------------------------------------------------------------------------------------------
// Places in the skeleton

/** A place in the page's skeleton that a section fills. */
export interface Slot {
  /** The element the content goes into. */
  readonly parent: HTMLElement;
  /** Puts markup (parsed in place) or nodes here, after whatever was put here before. */
  add(...content: Array<string | Node>): void;
}

/** The overlay that holds a section's catalogue table. */
export interface TableOverlay {
  /** The heading over the table, before its close button. */
  readonly head: Slot;
  /** The table itself: the section writes it. */
  readonly body: HTMLElement;
  readonly isOpen: boolean;
  /** Shows or hides the table; Esc hides it on every page. */
  open(on: boolean): void;
  /**
   * Writes the table and the dialog's name and shows it, from the top: the overlay is every section's, so a section
   * writes its own table each time it opens it, and the name is what a screen reader announces.
   */
  show(label: string, html: string): void;
}

/** Where a section's content goes. The ids inside are those the page has always had (#ignition, #pedal and so on). */
export interface ShellSlots {
  /** The page root. A section's overlays without a place of their own go at its end. */
  readonly root: HTMLElement;
  /** Behind the 3D picture: a section's emblem, such as the engine's badge. */
  readonly backdrop: Slot;
  /** The section's buttons in the top bar, before the buttons that open the side panels on a phone. */
  readonly actions: Slot;
  /**
   * The row above the stage, for a section not yet on the shared regions: its own name, line, buttons and lists. A
   * section on them says what its page is through SectionContext.title instead, and the shell draws the row.
   */
  readonly title: Slot;
  /**
   * The row of tools under the stage, after the shell's three groups, for a section not yet on the shared regions. A
   * section on them puts its switches in through SectionContext.tools instead.
   */
  readonly tools: Slot;
  /** Lines and cards over the stage, after the scale bar: warnings, status, readouts. */
  readonly status: Slot;
  /** The heading of the right panel: the shell writes it from the layout's rightLabel. */
  readonly panelTitle: HTMLElement;
  /** The right panel under its heading: the section's scrolling bodies (`.panel-scroll`). */
  readonly panel: Slot;
  /** The left panel under its heading. */
  readonly results: Slot;
  /** The bottom dash. */
  readonly dash: Slot;
  /** After the dash: a page's own dash and the lines over it, shown in place of the shared one. */
  readonly afterDash: Slot;
  /** The card a click on a part opens. A section hides it when the model it describes goes away. */
  readonly partCard: HTMLElement;
  /** The tooltip the charts share. */
  readonly tooltip: HTMLElement;
  readonly table: TableOverlay;
}

// ---------------------------------------------------------------------------------------------------------------
// Layout

export interface Viewport {
  width: number;
  height: number;
  /** A phone: the side panels become sheets over the stage. */
  small: boolean;
}

/** What a page needs around the stage. The shell turns it into the stage's insets and the CSS variables. */
export interface PanelSizes {
  /** Width of the right panel while it is open, px. */
  right: number;
  /** Width of the left panel while it is open, px; 0 when the page has none. */
  left: number;
  /**
   * Height of the dash at the bottom, px: a number the page knows (dashHeight, ui/widgets/dash-size.ts), never one
   * measured off the dash. The shell writes it as --dash-h, and nothing else does: the dash itself, both panels, the
   * tool row and the cards stand by it, so it holds for as long as the page is shown and no longer.
   */
  dash: number;
  /**
   * A card of its own the page lays over the stage, as how far it reaches from the window's top, left, right and bottom edges, px
   * (a sheet over the dash is its height and the dash's together): the model is framed beside it. Left out, only the top
   * bar, the open panels and the dash are kept clear. The shell adds a demonstration's card itself (demo-room.ts).
   */
  cover?: { top?: number; left?: number; right?: number; bottom?: number };
  /**
   * On a computer the page's words keep off the model all but a hair, and the camera steps back for it as far as it
   * must: for a page of one model at a time, which no neighbour's size is read against.
   */
  clearOfWords?: boolean;
  /**
   * What a step's card of the page's own has taken of a computer's window, as a demonstration's does (demo-room.ts): the
   * shell folds the tool row beside it and makes it wide by the same rules. The card has the shell's class .demo-card.
   */
  cardRoom?: CardRoom;
  /**
   * The right panel's name: its heading, the buttons that open it on a phone and bring it back on a desktop, and what a
   * screen reader calls it. The shell writes all four; a framed page's comes from its frame (panels.ts). Empty while the
   * page's code is still loading: the shell then names the section.
   */
  rightLabel: string;
}

export type PanelSide = 'right' | 'left';

export interface PanelControl {
  isOpen(side: PanelSide): boolean;
  /**
   * Opens or closes a side panel. The page follows on the next relayout(). While a demonstration's card is open the right
   * one waits closed, and stands as set here once the card closes (demo-room.ts).
   */
  setOpen(side: PanelSide, open: boolean): void;
  /**
   * Opens a side panel for something in it that the page is about to point at (a figure's cause, its slider), and lays
   * the page out. On a phone, where the panels lie over each other, the other one closes. `tab` also turns the framed
   * right panel to the tab the thing is in.
   */
  reveal(side: PanelSide, tab?: PanelTab): void;
  /** Lays the page out again: the panels from Section.layout, the stage's insets, then Section.laidOut. */
  relayout(): void;
  /**
   * Puts the page's panels into the shared frame (panels.ts): 380 px on the right with 'About …' and 'Setup' or
   * 'Parameters', 320 px 'Performance' on the left, and the same names on a phone's buttons. The panel's bodies carry
   * data-panel-tab="about" or "settings". Null gives the page its own sizes and names from Section.layout again.
   */
  frame(spec: PanelFrameSpec | null): void;
  /** Chooses a tab of the framed right panel, as the visitor would: for a page that points at something in it. */
  tab(tab: PanelTab): void;
}

// ---------------------------------------------------------------------------------------------------------------
// View

/** Views a page does not take now, each with the reason a visitor reads. The X-ray is there always: a page goes on in it. */
export type ViewRefusals = Partial<Record<Exclude<ViewMode, 'xray'>, string>>;

export interface ViewControl {
  /** The view chosen now: the model whole (named by Section.solidLabel), in X-ray, or only its mechanism. */
  readonly mode: ViewMode;
  /** Chooses a view, as the control or a key would. Listeners hear it even when it was already chosen. False: the page refuses it. */
  set(mode: ViewMode): boolean;
  /**
   * The views that would show nothing of what the page speaks of now, in place of the last ones; null: none. One shown
   * already gives way to the X-ray and comes back once it is taken again. Lifted when the page is left.
   */
  refuse(views: ViewRefusals | null): void;
  /** Called after every change of the view and every set(). Gives back the function that removes the listener. */
  onChange(listener: (mode: ViewMode) => void): () => void;
}

// ---------------------------------------------------------------------------------------------------------------
// Time (the plan's section on time)

/**
 * 'real': true angles and true time. 'readable': rotation slowed by one factor for the whole assembly. 'slow': the
 * crank held at walking pace, another physical state. 'slowdown' (×k): true physics with fewer steps a frame, a clock
 * on screen and no sound.
 */
export type TimeMode = 'real' | 'readable' | 'slow' | 'slowdown';

/** Which time controls a page offers (Section.time()). */
export interface TimeCapabilities {
  /**
   * The modes this page offers. The control shows all four modes whatever the page offers; none at all (a page
   * where the model stands still) shows the one line 'The model stands still here' instead.
   */
  modes: readonly TimeMode[];
  /**
   * Modes that cannot be chosen, each with the reason the hint on its inactive button gives: offered ones that cannot
   * be chosen right now, and ones the page lacks (else the hint gives a plain reason).
   */
  unavailable?: Partial<Record<TimeMode, string>>;
  /** What a mode does just now where its usual sentence (modeWords in time.ts) would not be true, such as before the engine's start. */
  words?: Partial<Record<TimeMode, string>>;
  /** The factors k the slow-down offers, such as 0.1 for a tenth of real time. */
  slowdown?: readonly number[];
}

export interface TimeControl {
  readonly mode: TimeMode;
  /** The factor of the slow-down; 1 in the other modes. */
  readonly factor: number;
  /**
   * Set while the page is held still for a snapshot (window.__engine.freeze), null otherwise. While it is set the
   * frame's dt is 0. A section shows its model at `theta` and, on the first frame of each new freeze (a new object),
   * calls stage.freeze({ quality, orbit }) once the model stands at that angle, then moves to its page's home view.
   */
  readonly frozen: FreezeOptions | null;
  /**
   * Whether the visitor's system asks for less motion (prefers-reduced-motion). A page then shows nothing moving that
   * nobody asked for: a scene opens on its first frame and waits for its start, a run played once is not played again,
   * a table stands until its engine runs. What the visitor starts, plays as for everyone.
   */
  readonly calm: boolean;
  /** Chooses a mode, as the control would. A mode the page does not offer, or not now, is refused: false. */
  set(mode: TimeMode, factor?: number): boolean;
  /**
   * The speed a scene starts at by itself, before the visitor has chosen one: as set(), but it stays with the section.
   * Another section goes back to the visitor's own choice, and never starts slowed down because this one did.
   */
  open(mode: TimeMode, factor?: number): boolean;
  /**
   * Back to the visitor's own choice, as on coming to another section: a page calls it when what it slowed down by
   * itself closes (a lab, a demonstration, the car). Of the modes the page offers now, the one they chose last.
   */
  restore(): void;
  /** Called after every accepted set(). Gives back the function that removes the listener. */
  onChange(listener: (mode: TimeMode) => void): () => void;
  /**
   * Asks the page for its capabilities again, after something they depend on changed (the dyno went on). The shell
   * asks too when it shows another section. A mode no longer offered gives way to 'readable', 'real' or the page's
   * first mode, through set(), so `mode` is always one the page has.
   */
  refresh(): void;
  /** The simulated time shown beside the slow-down, seconds; null hides it. */
  clock(seconds: number | null): void;
}

// ---------------------------------------------------------------------------------------------------------------
// Keys (the plan's section on keys)

/**
 * Where focus may be for a key to still work. 'page' (the default): anywhere but a text field, a slider or a
 * checkbox. 'controls': on a slider or a checkbox too (the gas on Space). 'always': in a text field too, and while an
 * overlay such as the table is open (Esc). Whatever the reach, the shell leaves Space to a checkbox and to a button or
 * a link the keyboard has reached, and the arrows up and down to a text that scrolls: a binding does not ask for them.
 */
export type KeyReach = 'page' | 'controls' | 'always';

export interface KeyBinding {
  /** KeyboardEvent.code values: 'KeyS', 'Digit1', 'Space', 'ArrowLeft'. */
  codes: readonly string[];
  /**
   * What the key does, through t(), for the help «?». Null leaves the binding out of the help: a key a page only holds
   * back, so that a context under it does not get it (the layer keys on the oil page). The help then lists nothing a
   * context under it binds to that key either.
   */
  label: string | null;
  /** A shorter name for the line of hints over the stage (key-hint.ts), where the label is too long: 'gas'. */
  hint?: string;
  /** Pressed. Return false when the key did nothing after all, and the next context gets it. */
  down(event: KeyboardEvent): boolean | void;
  /**
   * Released, for keys held down such as the gas: called once for each press this binding took, wherever focus and the
   * page are by then, and when the window loses focus with the key down.
   */
  up?(event: Event): void;
  reach?: KeyReach;
}

export interface KeyMap {
  /**
   * Adds bindings under a context: 'shell', a section's id, or a page of it ('engines/sump'). A code bound twice in
   * one context throws. Gives back the function that removes them.
   */
  bind(context: string, bindings: readonly KeyBinding[]): () => void;
  /**
   * The section's contexts that listen now, the most specific first; the shell's own come last. A key goes to the
   * first binding that has its code and reaches where focus is.
   */
  use(contexts: readonly string[]): void;
  /** Every binding with its context, for the help «?». */
  bindings(): ReadonlyArray<{ context: string; binding: KeyBinding }>;
}

// ---------------------------------------------------------------------------------------------------------------
// Services

/** The one Drive of the site: the engine heard and turned. */
export interface AudioHost {
  /** Made by the first call, with this engine. Later calls give the same Drive; changing its engine is the caller's. */
  drive(engine: Engine): Drive;
  /** The Drive, once a section has asked for it. */
  readonly current: Drive | null;
  /** This frame's state of the engine: the shell ticks the Drive once a frame, before the section's frame. */
  readonly snapshot: DriveSnapshot | null;
  /** The volume and the mute, one for every page: a page's sound button and slider change them here and show them. */
  readonly level: SoundLevel;
  /**
   * For a section without an engine (the suspensions): the engine goes quiet at once and its local copy stands still.
   * The next change of section gives the sound back, with the engine off: it never starts by itself.
   */
  suspend(): void;
  /**
   * Gives the sound back to a section that suspended it and now has an engine to hear (the car's lift or its lap after
   * its overview), with the engine off. Nothing when the sound is not suspended.
   */
  resume(): void;
}

/** Work done in pieces inside the frame's budget: laps, oil runs, road segments, sensitivity passes. */
export interface IdleQueue {
  /** `step` does a small piece and returns true when all is done. Gives back the function that drops the work. */
  add(step: () => boolean): () => void;
}

/** Results that outlive a page, such as the last dyno run. */
export interface RunStore {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
}

// ---------------------------------------------------------------------------------------------------------------
// The shared regions over and under the stage (the plan of one layout)

/** The row of tools under the stage (tool-row.ts): 'View', 'Speed', 'Take apart', then the section's switches. */
export interface ToolsControl {
  /**
   * Offers the shell's 'Take apart' slider on this section's pages: `onChange` hears 0 (assembled) to 1. The slider
   * keeps the section's value while another section is shown. Null takes the slider away.
   */
  explode(onChange: ((x: number) => void) | null): void;
  /** Puts the section's switches (markup or nodes) after 'Take apart', in the phone's menu '⋯ Tools'. */
  add(...content: Array<string | Node>): void;
  /** Puts a control of the page's speed (the slow mode's revs) right after the speeds, in the phone's menu 'Speed ▾'. */
  addSpeed(...content: Array<string | Node>): void;
}

/** How a status card reads: news, a warning, or something gone wrong. */
export type StatusTone = 'info' | 'warn' | 'bad';

export interface StatusCardContent {
  title?: string;
  text?: string;
  tone?: StatusTone;
  /** A few short rows between the title and the text: figures before and after. */
  lines?: readonly string[];
  /** What the visitor can do about it. A card with buttons asks for an answer: a phone opens its strip with it. */
  actions?: readonly StatusAction[];
}

export interface StatusAction {
  key: string;
  label: string;
  primary?: boolean;
  run(): void;
}

/** A live card over the stage (status-cards.ts). It starts hidden. */
export interface StatusCard {
  /** The card's element, for a section that draws more than a title and a line into it. */
  readonly el: HTMLElement;
  /** Writes the card's title and line in its tone. Cheap to call every frame: only a change touches the page. */
  set(content: StatusCardContent): void;
  show(on: boolean): void;
}

export interface StatusControl {
  /** The section's card under `id`, made the first time: the same card on every later call. */
  card(id: string): StatusCard;
}

/** A step of a demonstration: what the card says while the section plays it. */
export interface DemoStep {
  title: string;
  text: string;
  /**
   * The step's words send the visitor to the dash (its pedals, a slider, a chart): a phone keeps the dash in sight under
   * the card, which otherwise takes its place (demo-room.ts).
   */
  dash?: boolean;
}

/** A demonstration or a lab the page offers (demos.ts). */
export interface DemoEntry {
  /** The address's ?demo=<id>. */
  id: string;
  title: string;
  steps: readonly DemoStep[];
  /**
   * Plays step `step` from its start: Again plays the same step once more. `extra` is the card's place under the step's
   * text, empty at each step, for a chart or a result.
   */
  run(step: number, extra: HTMLElement): void;
  /** The card closed (its button, Esc, the address, another section): the section puts its page back. */
  close?(): void;
}

export interface DemosControl {
  /** The page's demonstrations; an empty list takes the menu away. Set it on every enter() that changes them. */
  offer(list: readonly DemoEntry[]): void;
  /** Opens a demonstration at a step (the first by default), or closes the one open (null). */
  open(id: string | null, step?: number): void;
  /** The demonstration open and its step, or null. */
  readonly current: { id: string; step: number } | null;
  /**
   * The section moved the demonstration open to `step` itself (a lab's slider jumps to its experiment), or its words
   * changed as it plays (a caption that follows the run): the card follows without playing the step again, and what the
   * section put under the step's text stays. `words` replace the step's title and text; without them the card reads the
   * entry's steps again.
   */
  follow(step: number, words?: DemoStep): void;
}

// ---------------------------------------------------------------------------------------------------------------
// The contract

/**
 * Code of the section still on its way: the shell says that it is loading and, when it does not come, says so and offers
 * to try again, as it does for a whole section. A section passes the promise on every enter() that still waits for it;
 * once the visitor has gone to another address, neither its coming nor its failure says anything.
 */
export interface LoadingControl {
  /** The page of the address: 'Loading…' in place of the title until it is here. Trying again opens the address anew. */
  page(code: Promise<unknown>): void;
  /**
   * A mode or a feature of the page shown (the car, the lift, the dyno, the force arrows): the page and its title stay.
   * Trying again calls `retry`, or without one opens the address anew. Pass the same function each time: it is what
   * tells that a switch pressed again after a failure asks for the same code, and the failure told before goes.
   */
  part(code: Promise<unknown>, retry?: () => void): void;
}

export interface SectionContext {
  stage: Stage;
  audio: AudioHost;
  slots: ShellSlots;
  router: Router;
  idle: IdleQueue;
  runs: RunStore;
  keys: KeyMap;
  time: TimeControl;
  view: ViewControl;
  panels: PanelControl;
  /**
   * The page's name, the line under it, its modes and actions, for the shell's TitleBlock (title-block.ts), which adds
   * the Crumbs, ItemNav and VariantList from the section's catalogue. Null gives the row back to the section's own
   * markup in the title slot. Set on every enter(); it holds for the section until it sets it again.
   */
  title: { set(state: TitleState | null): void };
  /** The row of tools under the stage: the explode slider and the section's switches. */
  tools: ToolsControl;
  /** The live cards of state over the stage. */
  status: StatusControl;
  /**
   * The page's demonstrations: the menu among the TitleBlock's actions and the card of the step. While the card is open
   * the shell folds the title, closes the right panel and frames the model beside the card (demo-room.ts).
   */
  demos: DemosControl;
  /** The section's own code still loading: a page, a mode, a feature. */
  loading: LoadingControl;
}

export interface Section {
  readonly id: SectionId;
  /** What the first view, the model whole, is called on this section's pages, through t(): engine, gearbox, car. */
  readonly solidLabel: string;
  /** Once, before the section is first shown: builds its DOM into the slots, registers its parts and keys. */
  mount(ctx: SectionContext): void;
  /** Every route of this section, the first one included (from is null then). The same route twice changes nothing. */
  enter(route: Route, from: Route | null): void;
  /**
   * Stops timers and sound requests and gives the stage back (Stage.release). Keeps state for coming back. What it put
   * into the shared places the shell hides itself until the section is shown again (section-dom.ts).
   */
  leave(to: Route): void;
  /** Each animation frame while the section is shown, before the stage is drawn. */
  frame(dt: number, now: number): void;
  /** Sizes of its panels; the shell turns them into the stage's insets. */
  layout(viewport: Viewport): PanelSizes;
  /** After the shell has applied the sizes: what fills a panel or the dash takes its new size. */
  laidOut?(): void;
  /** Which time controls the current page offers. */
  time(): TimeCapabilities;
}
