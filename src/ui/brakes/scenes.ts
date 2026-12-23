// The scenes the brakes' pages can show, a row a scene: its name in the page's modes and what makes it. Which page shows
// which is in src/data/brakes.ts (BRAKE_SCENES): a scene listed there without a row here is not offered yet.

import type { BrakeSceneId } from '../../data/brakes.ts';
import { t } from '../../i18n/t.ts';
import { BalanceScene } from './balance-scene.ts';
import type { BrakeScene } from './scene.ts';
import { ServoScene } from './servo-scene.ts';

export interface SceneModule {
  readonly id: BrakeSceneId;
  label(): string;
  make(): BrakeScene;
}

export const SCENE_MODULES: readonly SceneModule[] = [
  { id: 'balance', label: () => t('Між осями'), make: () => new BalanceScene() },
  { id: 'servo', label: () => t('Самопідсилення'), make: () => new ServoScene() },
];

export const sceneModule = (id: string): SceneModule | undefined => SCENE_MODULES.find((m) => m.id === id);
