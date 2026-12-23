// What a scene of a layout page is (`?s=`, src/data/drive-layouts.ts lists which page shows which). The page owns what
// every scene shares: the car, its 3D with the overlays, the panel's setup and the article; a scene brings its rig or
// its replayed run, its part of the dash and of the left panel, and draws the frame. A new scene is a module with a
// LayoutScene and a row of SCENE_MODULES (scenes.ts), not a branch in the page.

import type { DriveLayoutPage, SceneId } from '../../../data/drive-layouts.ts';
import type { DrivelineChange, DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import type { DrivelineRecords } from '../../../drivetrain/driveline.ts';
import type { SectionContext, TimeCapabilities, TimeMode } from '../../../shell/section.ts';
import type { LayoutStage } from './stage.ts';
import type { SceneVoice } from './voice.ts';

/** The page as a scene sees it. */
export interface SceneHost {
  readonly ctx: SectionContext;
  readonly page: DriveLayoutPage;
  readonly records: DrivelineRecords;
  /** What the visitor set; edit() is the one way to change it. */
  readonly setup: DrivelineSetup;
  readonly stock: DrivelineSetup;
  /** The 3D of the car shown; another car's is another one. */
  readonly stage: LayoutStage;
  /** The page's sound: a scene joins its action column to it and says in frame() what its car sounds like (voice.ts). */
  readonly voice: SceneVoice;
  edit(change: DrivelineChange): void;
  /** An element of the page by id, wherever the page put it. */
  el<T extends HTMLElement = HTMLElement>(id: string): T;
  /** Writes a text only when it changed. */
  put(id: string, text: string): void;
}

export interface LayoutScene {
  readonly id: SceneId;
  /** The pace the scene opens at; absent: the readable one. */
  readonly opens?: TimeMode;
  /** The scene sets the car itself, step by step: the panel's controls stand aside while it is on. */
  readonly bySteps?: boolean;
  /** Columns of the dash, each a `.dash-col`, and the scene's part of the left panel. The page hides them while another scene is on. */
  dash(): string;
  figures(): string;
  /** Once, after the markup is on the page. */
  mount(host: SceneHost): void;
  /** The scene is shown: first, after another one, or with another car. It starts anew. */
  enter(): void;
  leave(): void;
  /** The setup changed, from the page's panel or by the scene's own edit(). */
  edited(was: DrivelineSetup): void;
  /** Draws a frame; `dt` is the page's own, 0 while it is held still. */
  frame(dt: number): void;
  time(): TimeCapabilities;
  /** What Space does. */
  toggle(): void;
}

/** The scene's own elements: markup with this attribute belongs to the scene whose module has this key (scenes.ts). */
export const SCENE_ATTR = 'data-dlp-scene';
