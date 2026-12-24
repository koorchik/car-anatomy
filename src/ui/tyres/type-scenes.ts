// The scenes of a type's page that are built: a row each, in the order of the page's tabs. The first comes with the page,
// the others the first time a visitor opens them.

import type { TyreSceneId } from '../../data/tyres.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { PatchScene } from './patch-scene.ts';
import type { TypeScene } from './type-scene.ts';

export interface TypeSceneModule {
  readonly id: TyreSceneId;
  label(): string;
  /** The scene's code; the page's own scene is here at once (`make`). */
  load(): Promise<TypeScene>;
  readonly make?: () => TypeScene;
}

export const TYPE_SCENES: readonly TypeSceneModule[] = [
  { id: 'patch', label: () => t('Пляма'), make: () => new PatchScene(), load: () => Promise.resolve(new PatchScene()) },
  { id: 'rubber', label: () => t('Гума'), load: () => withDictionaries(['tyres-rubber', 'tyres-patch'], () => import('./rubber-scene.ts')).then((m) => new m.RubberScene()) },
  { id: 'water', label: () => t('Вода'), load: () => withDictionaries(['tyres-water', 'tyres-patch'], () => import('./water-scene.ts')).then((m) => new m.WaterScene()) },
];
export const typeSceneModule = (id: TyreSceneId): TypeSceneModule | undefined => TYPE_SCENES.find((scene) => scene.id === id);
