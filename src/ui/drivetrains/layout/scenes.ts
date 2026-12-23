// The scenes the layout pages can show, a row a scene: its name in the page's modes and what makes it. Which page shows
// which is in src/data/drive-layouts.ts (DRIVE_SCENES.shown). A scene that a car with one driven axle and one with both
// play each its own way has a row for each (`group`); the keys tell the rows, and their elements, apart.

import { layoutPage, type DriveLayoutGroup, type DriveLayoutId, type SceneId } from '../../../data/drive-layouts.ts';
import { t } from '../../../i18n/t.ts';
import { FourFlowScene } from './awd-flow-scene.ts';
import { StepsScene } from './awd-steps-scene.ts';
import { CornerScene } from './corner-scene.ts';
import { ElectricFlowScene } from './electric-flow-scene.ts';
import { ElectricTimelineScene } from './electric-timeline-scene.ts';
import { FlowScene } from './flow-scene.ts';
import { IceScene } from './ice-scene.ts';
import { LaunchScene } from './launch-scene.ts';
import { RampScene } from './ramp-scene.ts';
import type { LayoutScene } from './scene.ts';
import { SplitScene } from './split-scene.ts';
import { SteerScene } from './steer-scene.ts';
import { VectorScene } from './vector-scene.ts';
import { TimelineScene } from './timeline-scene.ts';
import { TurnScene } from './turn-scene.ts';

export interface SceneModule {
  readonly id: SceneId;
  /** Unique among the rows. */
  readonly key: string;
  /** The pages it plays on; absent: every page that shows the scene. */
  readonly group?: DriveLayoutGroup;
  /** Only these of them, where a scene plays another way on another page of the group. */
  readonly pages?: readonly DriveLayoutId[];
  label(): string;
  make(): LayoutScene;
}

export const SCENE_MODULES: readonly SceneModule[] = [
  { id: 'flow', key: 'flow', group: 'one-axle', label: () => t('Потік потужності'), make: () => new FlowScene() },
  { id: 'flow', key: 'flow-electric', pages: ['electric'], label: () => t('Потік потужності'), make: () => new ElectricFlowScene() },
  { id: 'flow', key: 'flow-awd', group: 'awd', label: () => t('Потік потужності'), make: () => new FourFlowScene() },
  { id: 'launch', key: 'launch', label: () => t('Старт'), make: () => new LaunchScene() },
  { id: 'corner', key: 'corner', label: () => t('Газ у повороті'), make: () => new CornerScene() },
  { id: 'vector', key: 'vector', label: () => t('Вектор у повороті'), make: () => new VectorScene() },
  { id: 'steer', key: 'steer', label: () => t('Тягне кермо'), make: () => new SteerScene() },
  { id: 'ice', key: 'ice', group: 'one-axle', label: () => t('Одне колесо на льоду'), make: () => new IceScene() },
  { id: 'ice', key: 'ice-awd', group: 'awd', label: () => t('На льоду'), make: () => new StepsScene('ice', 'dli') },
  { id: 'air', key: 'air', group: 'awd', label: () => t('Колесо на рампі'), make: () => new RampScene() },
  { id: 'tight-turn', key: 'tight-turn', group: 'awd', label: () => t('Тісний поворот'), make: () => new TurnScene() },
  { id: 'split', key: 'split', group: 'awd', label: () => t('Чому 41:59'), make: () => new SplitScene() },
  { id: 'low', key: 'low', group: 'awd', label: () => t('Знижена передача'), make: () => new StepsScene('low', 'dll') },
  { id: 'timeline', key: 'timeline', pages: ['hang-on', 'hang-on-rear'], label: () => t('Хто перший'), make: () => new TimelineScene() },
  { id: 'timeline', key: 'timeline-electric', pages: ['electric'], label: () => t('Хто перший'), make: () => new ElectricTimelineScene() },
];

/** What plays a scene on a page, the first row that fits: a row for some pages stands above that of their group. Undefined while nothing does. */
export const sceneModule = (id: SceneId, page: DriveLayoutId): SceneModule | undefined => {
  const { group } = layoutPage(page)!;
  return SCENE_MODULES.find((m) => m.id === id && (m.group === undefined || m.group === group) && (m.pages?.includes(page) ?? true));
};
