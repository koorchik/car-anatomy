// A slider under a finger that only scrolls. A browser puts a range's thumb under the finger as it lands and says so
// with an input event, before anybody knows whether the finger will drag the slider or scroll the panel under it: a
// swipe over a designer's parameters used to change every slider it began on. Putting the value back afterwards is not
// enough, for one parameter moves others along and takes the design off its factory settings.
//
// So a touched slider's events wait at the window until the gesture has shown what it is. A tap or a sideways drag lets
// them through; a scroll (the browser takes the pointer, or the finger has gone up or down) puts the thumb back, and the
// page never hears of it. A tap that only stops the panel's own run after a flick is a part of the scroll. One handler for every input[type=range] of the site: a page listens to its sliders as ever.

/**
 * How far sideways a finger goes before it drags the slider, px. A browser lets a finger go up to 15 px before it says
 * whether it scrolls, and a thumb that swipes up often starts sideways: told sooner, the page would hear of that start.
 */
const DRAG_PX = 16;

/** How far up or down a finger has gone when it did not mean the slider, px. */
const SCROLL_PX = 8;

/** A panel that scrolled this short a time ago still runs, ms: several frames of a slow phone. */
const RUNNING_MS = 150;

/** How long after the finger has left a scrolled slider its last events may still come, ms. */
const LATE_MS = 300;

interface Touch {
  pointer: number;
  slider: HTMLInputElement;
  x: number;
  y: number;
  /** The value before the finger. */
  before: string;
  /** What the finger has asked for and the page has not heard yet. */
  wanted: string | null;
  /** Undecided, the slider's own drag, or a scroll whose late events are dropped. */
  state: 'waiting' | 'dragging' | 'scrolling';
  /** The panel was still running from a flick as the finger landed: without a drag, it only stopped the panel. */
  stops: boolean;
}

const isSlider = (target: EventTarget | null): target is HTMLInputElement => (target as Partial<HTMLInputElement> | null)?.type === 'range';

export class TouchSliders {
  private touch: Touch | null = null;
  /** What scrolled last, and when. */
  private scrolled: { box: Node; at: number } | null = null;

  /** Hears every slider in `win`, before the page's own listeners. */
  constructor(win: Pick<Window, 'addEventListener' | 'setTimeout'>) {
    const on = <K extends keyof WindowEventMap>(type: K, run: (event: WindowEventMap[K]) => void): void => win.addEventListener(type, run, { capture: true, passive: true });
    on('pointerdown', (event) => this.down(event));
    on('pointermove', (event) => this.move(event));
    on('pointerup', (event) => this.up(event));
    on('pointercancel', (event) => {
      if (event.pointerId === this.touch?.pointer) this.scroll(this.touch);
    });
    on('scroll', (event) => (this.scrolled = { box: event.target as Node, at: event.timeStamp }));
    on('input', (event) => this.hold(event));
    on('change', (event) => this.hold(event));
    // A keyboard may set a slider the finger has just left.
    on('keydown', () => this.forget());
    const lifted = (): void => {
      const { touch } = this;
      if (touch) win.setTimeout(() => touch === this.touch && this.forget(), LATE_MS);
    };
    on('touchend', lifted);
    on('touchcancel', lifted);
  }

  private down(event: PointerEvent): void {
    // Another finger on the same slider changes nothing about the first one's gesture.
    if (this.touch?.state === 'waiting' && !event.isPrimary) return;
    this.touch = null;
    const slider = event.target;
    if (event.pointerType === 'mouse' || !isSlider(slider)) return;
    const { scrolled } = this;
    const stops = scrolled !== null && event.timeStamp - scrolled.at < RUNNING_MS && scrolled.box.contains(slider);
    this.touch = { pointer: event.pointerId, slider, x: event.clientX, y: event.clientY, before: slider.value, wanted: null, state: 'waiting', stops };
  }

  private move(event: PointerEvent): void {
    const { touch } = this;
    if (touch?.state !== 'waiting' || touch.pointer !== event.pointerId) return;
    const across = Math.abs(event.clientX - touch.x);
    if (across >= DRAG_PX && across > Math.abs(event.clientY - touch.y)) this.drag(touch);
  }

  private up(event: PointerEvent): void {
    const { touch } = this;
    if (touch?.state !== 'waiting' || touch.pointer !== event.pointerId) return;
    // Up or down without the browser taking the pointer: where nothing can scroll, or a gesture a tool made.
    const along = Math.abs(event.clientY - touch.y);
    if (touch.stops || (along >= SCROLL_PX && along > Math.abs(event.clientX - touch.x))) this.scroll(touch);
    else this.drag(touch);
  }

  /** The finger means the slider: the page hears what has waited, and all that follows. */
  private drag(touch: Touch): void {
    touch.state = 'dragging';
    if (touch.wanted === null) return;
    this.set(touch.slider, touch.wanted);
    touch.slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** The finger scrolls: the thumb goes back, and a page that has heard of the drag already hears that too. */
  private scroll(touch: Touch): void {
    const heard = touch.state === 'dragging' && touch.slider.value !== touch.before;
    // A finger that landed on the thumb itself has asked for nothing: a slider that follows a clock keeps its place.
    const moved = heard || touch.wanted !== null;
    touch.state = 'scrolling';
    if (moved) this.set(touch.slider, touch.before);
    if (heard) touch.slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** The browser's own events of the slider touched; what the page itself sends passes. */
  private hold(event: Event): void {
    const { touch } = this;
    if (!touch || touch.state === 'dragging' || event.target !== touch.slider || !event.isTrusted) return;
    event.stopImmediatePropagation();
    if (touch.state === 'scrolling') this.set(touch.slider, touch.before);
    else touch.wanted = touch.slider.value;
  }

  private set(slider: HTMLInputElement, value: string): void {
    if (slider.value !== value) slider.value = value;
  }

  private forget(): void {
    if (this.touch?.state !== 'waiting') this.touch = null;
  }
}
