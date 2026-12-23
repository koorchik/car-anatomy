// The scenes the brakes' pages can show, a row a scene: its name in the page's modes and what makes it. Which page shows
// which is in src/data/brakes.ts (BRAKE_SCENES): a scene listed there without a row here is not offered yet.

import type { BrakeSceneId } from '../../data/brakes.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { BalanceScene } from './balance-scene.ts';
import { LazyScene, type SceneFacts } from './lazy-scene.ts';
import type { BrakeScene } from './scene.ts';

export interface SceneModule {
  readonly id: BrakeSceneId;
  label(): string;
  make(): BrakeScene;
}

const PRESS: SceneFacts = {
  id: 'press',
  opens: 'real',
  overlays: () => ({ label: t('Сили'), title: t('Сила ноги й сили коліс на дорозі') }),
  spaceLabel: () => t('Тиснути на педаль, доки тримаєте'),
  time: () => {
    const why = t('Тут ніщо не крутиться: рухається лише те, що штовхає нога');
    return { modes: ['real'], unavailable: { readable: why, slow: why, slowdown: why } };
  },
};
const loadPress = () => withDictionaries(['brakes-press', 'brake-hydraulics', 'brakes-corner', 'brake-drum'], () => import('./press-scene.ts')).then((m) => new m.PressScene());

const HEAT: SceneFacts = {
  id: 'heat',
  opens: 'readable',
  overlays: () => ({ label: t('Тепло'), title: t('Стрілки тепла й повітря в каналах') }),
  spaceLabel: () => t('Пустити заїзд або зупинити'),
  time: () => ({ modes: ['readable', 'real', 'slowdown'], slowdown: [0.5, 0.25, 0.1], unavailable: { slow: t('Тут їде все авто, а не один двигун') } }),
};
const loadHeat = () => withDictionaries(['brakes-heat', 'brakes-corner', 'brake-drum'], () => import('./heat-scene.ts')).then((m) => new m.HeatScene());

export const SCENE_MODULES: readonly SceneModule[] = [
  { id: 'balance', label: () => t('Між осями'), make: () => new BalanceScene() },
  { id: 'press', label: () => t('Педаль'), make: () => new LazyScene(PRESS, loadPress) },
  { id: 'heat', label: () => t('Нагрів'), make: () => new LazyScene(HEAT, loadHeat) },
];

export const sceneModule = (id: string): SceneModule | undefined => SCENE_MODULES.find((m) => m.id === id);
