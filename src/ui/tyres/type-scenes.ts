// The scenes of a type's page that are built: a row each, in the order of the page's tabs.

import type { TyreSceneId } from '../../data/tyres.ts';
import { t } from '../../i18n/t.ts';
import { PatchScene } from './patch-scene.ts';
import { RubberScene } from './rubber-scene.ts';
import type { TypeScene } from './type-scene.ts';
import { WaterScene } from './water-scene.ts';

export interface TypeSceneModule {
  readonly id: TyreSceneId;
  label(): string;
  make(): TypeScene;
}

export const TYPE_SCENES: readonly TypeSceneModule[] = [
  { id: 'patch', label: () => t('Пляма'), make: () => new PatchScene() },
  { id: 'rubber', label: () => t('Гума'), make: () => new RubberScene() },
  { id: 'water', label: () => t('Вода'), make: () => new WaterScene() },
];
export const typeSceneModule = (id: TyreSceneId): TypeSceneModule | undefined => TYPE_SCENES.find((scene) => scene.id === id);
