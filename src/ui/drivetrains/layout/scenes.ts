// The scenes the layout pages can show, a row a scene: its name in the page's modes and what makes it. Which page shows
// which is in src/data/drive-layouts.ts (DRIVE_SCENES.shown).

import type { SceneId } from '../../../data/drive-layouts.ts';
import { t } from '../../../i18n/t.ts';
import { FlowScene } from './flow-scene.ts';
import { IceScene } from './ice-scene.ts';
import type { LayoutScene } from './scene.ts';
import { SteerScene } from './steer-scene.ts';

export interface SceneModule {
  readonly id: SceneId;
  label(): string;
  make(): LayoutScene;
}

export const SCENE_MODULES: readonly SceneModule[] = [
  { id: 'flow', label: () => t('Потік потужності'), make: () => new FlowScene() },
  { id: 'ice', label: () => t('Одне колесо на льоду'), make: () => new IceScene() },
  { id: 'steer', label: () => t('Тягне кермо'), make: () => new SteerScene() },
];
