// What the gearbox section needs of a lab that takes over its stage (the synchroniser's, stage K4; the tooth lab,
// stage K8): its controls and figures in the `gbx-lab` host, which stands in the shell's DemoCard under the step's
// words (demo-card.ts), a model of its own on the stage, its own time. The card's Back, Again and Next drive the lab's
// steps (go); a control moved takes the lab to its free step by itself, and the lab tells the card (told). Each lab
// module exports `LAB_SLOWDOWN` and `openPageLab`, which gives null when the page's box cannot have that lab.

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
  /** The step shown and its words, whenever the lab moves to a step or its words change. */
  told: (step: number, words: { title: string; text: string }) => void;
}

export interface PageLab {
  /** The steps' words, for the card. */
  readonly stepWords: ReadonlyArray<{ title: string; text: string }>;
  /** The step shown. */
  readonly step: number;
  /** Shows a step from its start, once the page offers the lab's time modes; `again` plays the step shown once more. */
  go(index: number, again: boolean): void;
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
