// What a scene of a brakes page is (`?s=`, src/data/brakes.ts lists which page shows which). The page owns what every
// scene shares: the car, the panel's tabs with the article, the title, the time and the view. A scene brings its own
// model for the stage, its panel, its part of the left panel and of the dash, and its own keys of the address, and draws
// the frame. A new scene is a module with a BrakeScene and a row of SCENE_MODULES (scenes.ts), not a branch in the page.

import type { BrakePage, BrakeSceneId } from '../../data/brakes.ts';
import type { ModelOptions } from '../../scene/stage.ts';
import type { SceneModel } from '../../scene/model-types.ts';
import type { PanelSizes, SectionContext, StatusCard, TimeCapabilities, TimeMode, Viewport } from '../../shell/section.ts';
import type { CarBody } from '../../vehicle/car.ts';
import type { BrakeDesign } from '../../brake-designer/design.ts';
import type { DemoAct } from './demo-act.ts';
import type { Query } from './page-brakes.ts';

/** The page as a scene sees it. */
export interface SceneHost {
  readonly ctx: SectionContext;
  readonly page: BrakePage;
  readonly car: CarBody;
  readonly phone: boolean;
  /** The brakes the page wears: the visitor's of the panel, or a demonstration's (page-brakes.ts). */
  readonly brakes: BrakeDesign;
  /** The address with what waits to be written into it. */
  readonly query: Query;
  /** The address with the car remembered as A in place of the one there now; null while nothing is compared. */
  readonly a: Query | null;
  /** Puts the scene's model on the stage in place of whatever stands there, in the view and pulled apart as the visitor has it. */
  show(model: BrakeModel, options: ModelOptions): void;
  /** Writes keys of the scene into the address, a moment after the last change: null drops a key. Only a visitor's hand calls it: it takes the scene over from a demonstration. */
  record(query: Record<string, string | null>): void;
  /** An element of the page by id, wherever the page put it. */
  el<T extends HTMLElement = HTMLElement>(id: string): T;
  /** Writes a text only when it changed. */
  put: (id: string, text: string) => void;
}

export type BrakeModel = SceneModel<unknown> & {
  /** The forces over the model, on or off. */
  setOverlays(on: boolean): void;
};

/** The pedal under a foot that holds it, for the card of a demonstration: the height of its curve over the last `span` of what it goes by. */
export interface PedalCurve {
  /** Now, in what the curve goes by: seconds, or turns of the wheel. */
  readonly at: number;
  readonly span: number;
  /** Height of the pedal, mm, up from where it is at `lo`. */
  height(x: number): number;
  readonly lo: number;
  readonly hi: number;
  /** What it reads now, and what the curve goes by. */
  readonly now: string;
  readonly axis: string;
}

/** What a demonstration (demo-player.ts) does with a scene. */
export interface SceneDemo {
  /** Sets the visitor's own controls over the car as made and does what a hand would do then. Writes nothing into the address. */
  play(act: DemoAct): void;
  /** What of the scene now its address does not carry: the function given puts it back after open() has taken the address. */
  keep(): () => void;
  /** The pedal for the card, while there is something to draw. */
  pedal?(): PedalCurve | null;
}

export interface BrakeScene {
  readonly id: BrakeSceneId;
  /** The pace the scene opens at. */
  readonly opens: TimeMode;
  /** The panel's 'Setup', the scene's part of the left panel, and columns of the dash, each a `.dash-col`. The page hides them while another scene is on. */
  panel(): string;
  figures(): string;
  dash(): string;
  /** Once, after the markup is on the page. */
  mount(host: SceneHost): void;
  /** The scene is shown: first, after another one, or on another page. It takes its keys from the address and shows its model. */
  enter(query: Readonly<Record<string, string>>): void;
  /** The same page and scene with another address, or the brakes changed in the page's panel, or A: it takes its keys, the page's brakes and A anew. */
  open(query: Readonly<Record<string, string>>): void;
  /** The scene's keys of the address for what it shows now, a demonstration's settings too: what it would record. */
  address(): Record<string, string | null>;
  /** Another scene, page or section comes: the scene lets go of everything held. The page takes its model off the stage. */
  leave(): void;
  /** Draws a frame; `dt` is 0 while the page is held still. */
  frame(dt: number): void;
  time(): TimeCapabilities;
  /** What the scene's labels and the page's title keep of the stage, so that the model stands clear of them; without it the shell's own framing holds. */
  cover?(viewport: Viewport): PanelSizes['cover'];
  /** After every layout, which frames the whole model anew: a scene with a look of its own takes it again. */
  laidOut?(): void;
  /** What Space does while it is held. */
  press(on: boolean): void;
  /** What the shared switch over the model shows here, and what the help says of Space; without them the forces, and the brake held. */
  overlays?(): { label: string; title: string } | undefined;
  spaceLabel?(): string | undefined;
  /** Null while the scene's code has not come; undefined where no demonstration plays in it. */
  readonly demo?: SceneDemo | null;
}

/** The left panel of a brakes' page, px. */
export const LEFT_PX = 320;

/** How far a status card reaches from the window's right edge where a long title has pushed it down beside the model, px; 0 up beside the title, and on a phone, where the cards are a strip. */
export function cardReachPx(host: SceneHost, card: StatusCard): number {
  if (host.phone) return 0;
  const box = card.el.getBoundingClientRect();
  return box.height > 0 && box.top > host.ctx.slots.title.parent.getBoundingClientRect().bottom ? Math.ceil(window.innerWidth - box.left) : 0;
}

/** The scene's own elements: markup with this attribute belongs to the scene of this id. */
export const SCENE_ATTR = 'data-brk-scene';
