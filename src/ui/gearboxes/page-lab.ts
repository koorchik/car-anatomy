// What the gearbox section needs of a lab that takes over its stage (the synchroniser's, stage K4; the tooth lab,
// stage K8): a card in the `gbx-lab` host, a model of its own on the stage, its own time. Each lab module exports
// `LAB_SLOWDOWN` and `openPageLab`, which gives null when the page's box cannot have that lab.

import type { Gearbox } from '../../drivetrain/topology.ts';
import type { SceneModel, ViewMode } from '../../scene/model-types.ts';
import type { Stage } from '../../scene/stage.ts';
import type { TimeControl } from '../../shell/section.ts';

export interface PageLabHost {
  stage: Stage;
  time: TimeControl;
  view: () => ViewMode;
  /** Sound off on the page. */
  muted: () => boolean;
  volume: () => number;
  /** The visitor closed the lab. */
  close: () => void;
}

export interface PageLab {
  /** Shows the first step, once the page offers the lab's time modes. */
  begin(): void;
  /** Moves on by `dt` real seconds at the shell's time, and draws. */
  update(dt: number): void;
  setView(view: ViewMode): void;
  dispose(): void;
  /** The lab's model on the stage. */
  readonly sceneModel: SceneModel<unknown> | null;
}

export interface PageLabModule {
  LAB_SLOWDOWN: readonly number[];
  openPageLab(root: HTMLElement, box: Gearbox, host: PageLabHost): PageLab | null;
}
