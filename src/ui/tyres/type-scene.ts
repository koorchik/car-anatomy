// What a scene of a type's page is (`?s=`, src/data/tyres.ts lists which page shows which). The page (type-page.ts) owns
// the tyre: its type, its car, every setting of the address, the panel's tabs with the article, the title, the view and
// the strip of effects. A scene brings its model for the stage, its order of the panel's controls and its own ones, its
// part of the left panel and of the dash, and draws the frame. A new scene is a module with a TypeScene and a row of
// TYPE_SCENES (type-scenes.ts), not a branch in the page.

import type { TyreSceneId } from '../../data/tyres.ts';
import type { SceneModel } from '../../scene/model-types.ts';
import type { ModelOptions } from '../../scene/stage.ts';
import type { PanelSizes, SectionContext, TimeCapabilities, TimeMode, Viewport } from '../../shell/section.ts';
import type { MetresPerS } from '../../shared/units.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { Control } from './chain-pick.ts';
import type { CompareState, queryOf } from './state.ts';
import type { QueryText } from '../../shell/routes.ts';

/** The page as a scene sees it. */
export interface TypeHost {
  readonly ctx: SectionContext;
  readonly phone: boolean;
  /** Something of the scene's own controls moved; `control` is what the strip of effects follows from now on. */
  edit(change: Partial<CompareState>, control?: Control | null): void;
  /** Puts the scene's model on the stage in place of whatever stands there, in the view and pulled apart as the visitor has it. */
  show(model: SceneModel<never>, options: ModelOptions): void;
  /** An element of the page by id, wherever the page put it. */
  el<T extends HTMLElement = HTMLElement>(id: string): T;
  /** Writes a text only when it changed. */
  put(id: string, text: string): void;
}

export interface TypeScene {
  readonly id: TyreSceneId;
  readonly opens: TimeMode;
  /** The panel's 'Setup' in the scene's own order (settingHtml of setup-panel.ts for the shared controls), the scene's part of the article, of the left panel and columns of the dash, each a `.dash-col`. The page hides them while another scene is on. */
  setup(): string;
  about(): string;
  figures(): string;
  dash(): string;
  /** Once, after the markup is on the page. */
  mount(host: TypeHost): void;
  /** The tyre of an address and the address's own keys of a tyre, for a scene on another road than the dry one or that opens on settings of its own (encode in state-code.ts). */
  stateOf?(type: TyreId, query: QueryText): CompareState;
  queryOf?(state: CompareState, now: QueryText): ReturnType<typeof queryOf>;
  /** The visitor chooses the scene's road, so `g` of the address is the scene's; without it the page leaves that key as it stands. */
  readonly ownRoad?: true;
  /** The speed the strip of effects tells of; without it, the one that tells tyres apart on a dry road. */
  chainSpeed?(state: CompareState): MetresPerS;
  /** The scene's own card says what a change does, so the strip of effects stays away: both do not fit beside the model. */
  readonly ownWords?: true;
  /** The scene is shown: first, after another one, or anew. It puts its model on the stage. */
  enter(state: CompareState): void;
  /** The tyre changed: by a control, by the address, or into another type. */
  change(state: CompareState): void;
  /** Another scene, page or section comes. The page takes the model off the stage. */
  leave(): void;
  /** Draws a frame; `dt` is 0 while the page is held still. */
  frame(dt: number): void;
  /** After every layout: the canvases take their new sizes. */
  laidOut(): void;
  time(): TimeCapabilities;
  /** What the scene's labels keep of the stage; without it the shell's own framing holds. */
  cover?(viewport: Viewport): PanelSizes['cover'];
  /** What Space and the dash's button do. */
  go(): void;
  /** Ends the event in play, where the scene has one that moves its settings. */
  rest?(): void;
  readonly goLabel: string;
}

/** The scene's own elements: markup with this attribute belongs to the scene of this id. */
export const SCENE_ATTR = 'data-ty-scene';
