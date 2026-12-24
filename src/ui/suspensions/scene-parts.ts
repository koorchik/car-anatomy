// What the chunk of each scene (scene-chunks.ts) puts into the page when it comes: its switches for the ToolRow, its
// controls and its article for the panel, its columns for the dash. The section's own markup keeps a place for each
// (markup.ts), so the page reads the same whichever scene was opened first. And, for the scenes with a model of their own
// in place of the page's corner, how the section runs each and where the camera stands.

import type { SceneModel, ViewMode } from '../../scene/model-types.ts';
import type { PitchView } from '../../scene/suspension/pitch-model.ts';
import type { RollView } from '../../scene/suspension/roll-model.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { QueryTo } from '../../shell/routes.ts';
import type { ChassisDesign } from '../../suspension-designer/design.ts';
import type { HandlingScene } from './handling-scene.ts';
import type { LapScene } from './lap-scene.ts';
import type { PageChoice } from './pages.ts';
import type { PitchScene } from './pitch-scene.ts';
import type { RollScene } from './roll-scene.ts';
import type { SceneChunkId, SceneCode } from './scene-chunks.ts';
import type { SceneId } from './scenes.ts';
import type { SolidScene } from './solid-scene.ts';
import type { SteeringScene } from './steering-scene.ts';

/** The places the section's markup keeps for a scene. */
export type ScenePart = 'tools' | 'settings' | 'about';
/** The footer of a scene's dash: the section makes it, hidden and empty, and the scene's chunk fills it. */
export interface SceneDash {
  scene: SceneId;
  chunk: SceneChunkId;
  id: string;
  className: string;
}

export const SCENE_DASHES: readonly SceneDash[] = [
  { scene: 'road', chunk: 'ride', id: 'susp-road-dash', className: 'susp-dash susp-ride-dash' },
  { scene: 'shaker', chunk: 'ride', id: 'susp-shaker-dash', className: 'susp-dash susp-shaker-dash' },
  { scene: 'springs', chunk: 'stands', id: 'susp-springs-dash', className: 'susp-dash susp-pair-dash' },
  { scene: 'active', chunk: 'stands', id: 'susp-active-dash', className: 'susp-dash susp-pair-dash' },
  { scene: 'travel', chunk: 'travel', id: 'susp-travel-dash', className: 'susp-dash susp-travel-dash' },
  { scene: 'travel', chunk: 'beam', id: 'susp-beam-dash', className: 'susp-dash susp-travel-dash susp-beam-dash' },
  { scene: 'roll', chunk: 'roll', id: 'susp-roll-dash', className: 'susp-dash susp-roll-dash' },
  { scene: 'pitch', chunk: 'pitch', id: 'susp-pitch-dash', className: 'susp-dash susp-pitch-dash' },
  { scene: 'lap', chunk: 'lap', id: 'susp-lap-dash', className: 'susp-dash susp-lap-dash' },
  { scene: 'axle', chunk: 'axle', id: 'susp-solid-dash', className: 'susp-dash susp-solid-dash' },
  { scene: 'handling', chunk: 'handling', id: 'susp-handling-dash', className: 'susp-dash susp-handling-dash' },
  { scene: 'steering', chunk: 'steering', id: 'susp-steer-dash', className: 'susp-dash susp-steer-dash' },
];

/** The markup of a chunk by the place it goes to, and its dashes by the footer's id. */
export interface SceneMarkup extends Partial<Record<ScenePart, string>> {
  dashes: Readonly<Record<string, string>>;
}

const MARKUP: { readonly [Id in SceneChunkId]: (code: SceneCode<Id>) => SceneMarkup } = {
  travel: (m) => ({ settings: m.travelControlsHtml(), dashes: { 'susp-travel-dash': m.travelDashHtml() } }),
  ride: (m) => ({
    settings: m.roadPanelHtml() + m.shakerPanelHtml() + m.rideWheelHtml(),
    about: m.rideArticleHtml(),
    dashes: { 'susp-road-dash': m.roadDashHtml(), 'susp-shaker-dash': m.shakerDashHtml() },
  }),
  stands: (m) => ({
    settings: m.springsPanelHtml() + m.activePanelHtml(),
    about: m.springsArticleHtml(),
    dashes: { 'susp-springs-dash': m.springsDashHtml(), 'susp-active-dash': m.activeDashHtml() },
  }),
  beam: (m) => ({ settings: m.beamPanelHtml(), dashes: { 'susp-beam-dash': m.beamDashHtml() } }),
  roll: (m) => ({ tools: m.rollToolsHtml(), settings: m.rollPanelHtml(), about: m.rollAboutHtml(), dashes: { 'susp-roll-dash': m.rollDashHtml() } }),
  pitch: (m) => ({ tools: m.pitchToolsHtml(), settings: m.pitchPanelHtml(), dashes: { 'susp-pitch-dash': m.pitchDashHtml() } }),
  lap: (m) => ({ settings: m.lapPanelHtml(), about: m.lapAboutHtml(), dashes: { 'susp-lap-dash': m.lapDashHtml() } }),
  axle: (m) => ({ tools: m.solidToolsHtml(), settings: m.solidPanelHtml(), dashes: { 'susp-solid-dash': m.solidDashHtml() } }),
  handling: (m) => ({ tools: m.handlingToolsHtml(), settings: m.handlingPanelHtml(), about: m.handlingAboutHtml(), dashes: { 'susp-handling-dash': m.handlingDashHtml() } }),
  steering: (m) => ({ tools: m.steeringToolsHtml(), settings: m.steeringPanelHtml(), about: m.steeringAboutHtml(), dashes: { 'susp-steer-dash': m.steeringDashHtml() } }),
};

export const sceneMarkup = <Id extends SceneChunkId>(id: Id, code: SceneCode<Id>): SceneMarkup => MARKUP[id](code);

/** Puts a chunk's markup into the places kept for it. */
export function placeScene(root: ParentNode, id: SceneChunkId, markup: SceneMarkup): void {
  for (const part of ['tools', 'settings', 'about'] as const) {
    const html = markup[part];
    if (html === undefined) continue;
    const place = root.querySelector<HTMLTemplateElement>(`template[data-susp-place="${id}-${part}"]`)!;
    place.innerHTML = html;
    place.replaceWith(place.content);
  }
  for (const [dash, html] of Object.entries(markup.dashes)) {
    const made = document.createElement('template');
    made.innerHTML = html;
    root.querySelector(`#${dash}`)!.append(...Array.from(made.content.firstElementChild!.childNodes));
  }
}

/** The scenes whose model stands on the stage in place of the page's corner. */
export interface OwnScenes {
  roll: RollScene;
  pitch: PitchScene;
  lap: LapScene;
  axle: SolidScene;
  handling: HandlingScene;
  steering: SteeringScene;
}
export type OwnSceneId = keyof OwnScenes;

/** What the section does with every one of them. */
export interface OwnScene {
  /** The page and car shown; the lap takes its car from the address instead (LapScene.open). */
  setChoice?(choice: PageChoice): void;
  enter(): void;
  /** The scene is no longer shown: the section has freed its model. */
  leave(): void;
  frame(dt: number): void;
  resize(): void;
  readonly current: SceneModel<unknown> | null;
}

/** What the scenes ask of the section; each takes the part it needs. */
export interface OwnSceneHost {
  viewMode(): ViewMode;
  /** Puts the scene's new model on the stage, keeping the camera when `keepCamera`. */
  showModel(model: SceneModel<unknown>, keepCamera: boolean): void;
  /** Turns the camera of the scene shown: behind the car, or from above. */
  camera(view: 'behind' | 'top'): void;
  /** The current time mode's factor (1 in true time), whether the page is held still, whether the visitor asks for less motion. */
  timeFactor(): number;
  frozen(): boolean;
  calm(): boolean;
  clock(seconds: number | null): void;
  slowDown(factor: number): void;
  href(target: RouteTarget): string;
  /** Writes the lap's own keys into the address. */
  record(query: QueryTo<'suspensions'>): void;
  openDesigner(design: ChassisDesign): void;
}

type Vec = readonly [number, number, number];
/** How much room the stage has: narrow on a phone, and how far back a whole axle is framed from there. */
export interface StageRoom {
  narrow: boolean;
  /** The frame of a twist beam, for a page of one; 1 on the others. */
  beamFrame: number;
}
export interface SceneCamera {
  home: Vec;
  frameScale?: number;
}

interface OwnSceneEntry<Id extends OwnSceneId> {
  make(code: SceneCode<Id>, $: <T extends HTMLElement = HTMLElement>(id: string) => T, host: OwnSceneHost): OwnScenes[Id];
  camera(scene: OwnScenes[Id], room: StageRoom): SceneCamera;
  /** What Space does (keys.ts, sceneEventLabel); nothing on a rig that stands where its sliders put it. */
  event?(scene: OwnScenes[Id]): void;
}

/** An axle head-on, a little from above; the chassis from ahead. */
const ROLL_HOME: Record<RollView, Vec> = { front: [0, 0.2, 1], rear: [0, 0.2, -1], car: [0.8, 0.5, 1] };
/** The car from its left side, or from behind and a little to the left for the start. */
const PITCH_HOME: Record<PitchView, Vec> = { side: [1, 0.16, 0.06], rear: [0.5, 0.3, -1] };

export const OWN_SCENES: { readonly [Id in OwnSceneId]: OwnSceneEntry<Id> } = {
  roll: {
    make: (m, $, host) => new m.RollScene($, host),
    // An axle view frames the ground slab and the instant centres' lines; a twist beam (a beam page's rear axle) has no
    // instant centres, so on a phone it would stand closer than a corner page's axle and lose its wheels at the edges.
    camera: (scene, { beamFrame }) => ({ home: ROLL_HOME[scene.current!.view], frameScale: scene.current!.view === 'rear' ? beamFrame : 1 }),
    event: (scene) => scene.swerve(),
  },
  pitch: {
    make: (m, $, host) => new m.PitchScene($, host),
    // The whole car from the side is long: on a phone's narrow stage it is framed from farther away.
    camera: (scene, { narrow }) => ({ home: PITCH_HOME[scene.pitchView], frameScale: narrow ? 1.3 : 1 }),
    event: (scene) => scene.brake(),
  },
  lap: {
    make: (m, $, host) => new m.LapScene($, host),
    // From behind and above.
    camera: () => ({ home: [0.3, 0.42, -1] }),
    event: (scene) => scene.go(),
  },
  axle: {
    make: (m, $, host) => new m.SolidScene($, host),
    // Behind the axle, a little from above and the side. A whole axle is wider than a corner.
    camera: (_scene, { narrow }) => ({ home: [-0.45, 0.4, -1], frameScale: narrow ? 1.5 : 1 }),
  },
  handling: {
    make: (m, $, host) => new m.HandlingScene($, host),
    // From behind and outside the turn, a little from above, so the body's lean shows.
    camera: () => ({ home: [-0.45, 0.42, -1] }),
    event: (scene) => scene.restart(),
  },
  steering: {
    make: (m, $, host) => new m.SteeringScene($, host),
    // The front axle from ahead and above, a little from the driver's side.
    camera: (_scene, { narrow }) => ({ home: [0.35, 0.8, 1], frameScale: narrow ? 1.4 : 1 }),
  },
};

export const isOwnScene = (scene: SceneId): scene is OwnSceneId => Object.hasOwn(OWN_SCENES, scene);
