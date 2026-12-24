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
  spaceLabel: () => t('Тиснути на педаль, доки тримаєш'),
  time: () => {
    const why = t('Тут ніщо не крутиться: рухається лише те, що штовхає нога');
    return { modes: ['real'], unavailable: { readable: why, slow: why, slowdown: why } };
  },
};
const loadPress = () => withDictionaries(['brakes-press', 'brake-hydraulics', 'brakes-corner', 'brake-drum', 'driving'], () => import('./press-scene.ts')).then((m) => new m.PressScene());

const HEAT: SceneFacts = {
  id: 'heat',
  opens: 'readable',
  overlays: () => ({ label: t('Тепло'), title: t('Стрілки тепла й повітря в каналах') }),
  spaceLabel: () => t('Запустити заїзд або зупинити'),
  time: () => ({ modes: ['readable', 'real', 'slowdown'], slowdown: [0.5, 0.25, 0.1], unavailable: { slow: t('Тут їде все авто, а не один двигун') } }),
};
const loadHeat = () => withDictionaries(['brakes-heat', 'brakes-corner', 'brake-drum', 'driving', 'lubrication-common'], () => import('./heat-scene.ts')).then((m) => new m.HeatScene());

const SERVO: SceneFacts = {
  id: 'servo',
  opens: 'readable',
  time: () => ({ modes: ['readable', 'real'], unavailable: { slow: t('Тут крутиться колесо, а не двигун') } }),
};
const loadServo = () => withDictionaries(['brakes-servo', 'brake-drum', 'brakes-corner'], () => import('./servo-scene.ts')).then((m) => new m.ServoScene());

const ABS: SceneFacts = {
  id: 'abs',
  opens: 'readable',
  overlays: () => ({ label: t('Сили'), title: t('Сила від дороги, пляма контакту й мітки ковзання') }),
  spaceLabel: () => t('Загальмувати або зупинити показ'),
  time: () => ({ modes: ['readable', 'real', 'slowdown'], slowdown: [0.1, 0.05, 0.02], unavailable: { slow: t('Тут їде все авто, а не один двигун') } }),
};
const loadAbs = () => withDictionaries(['brakes-abs', 'brakes-corner', 'brake-hydraulics', 'driving', 'car-common'], () => import('./abs-scene.ts')).then((m) => new m.AbsScene());

const SPLIT: SceneFacts = {
  id: 'mu-split',
  opens: 'readable',
  overlays: () => ({ label: t('Сили'), title: t('Сили шин, їхні межі й дуги, що показують, куди розвертає авто') }),
  spaceLabel: () => t('Загальмувати або зупинити показ'),
  time: () => ({ modes: ['readable', 'real', 'slowdown'], slowdown: [0.5, 0.25, 0.1], unavailable: { slow: t('Тут їде все авто, а не один двигун') } }),
};
const loadSplit = () => withDictionaries(['brakes-split', 'driving', 'car-common'], () => import('./split-scene.ts')).then((m) => new m.SplitScene());

const REGEN: SceneFacts = {
  id: 'regen',
  opens: 'real',
  overlays: () => ({ label: t('Сили'), title: t('Сила мотора й сила колодок під кожним колесом') }),
  spaceLabel: () => t('Гальмувати або зупинити показ'),
  time: () => ({
    modes: ['real', 'slowdown'],
    slowdown: [0.5, 0.25, 0.1],
    unavailable: { slow: t('Тут їде все авто, а не один двигун'), readable: t('Гальмування показано в реальному часі. Сповільнити його можна «Уповільненням»') },
  }),
};
const loadRegen = () => withDictionaries(['brakes-regen', 'driveline-parts', 'driving', 'car-common'], () => import('./regen-scene.ts')).then((m) => new m.RegenScene());

const ESP: SceneFacts = {
  id: 'esp',
  opens: 'readable',
  overlays: () => ({ label: t('Сили'), title: t('Сили шин, їхні межі й дуги, що показують, куди розвертає авто') }),
  spaceLabel: () => t('Запустити заїзд або зупинити'),
  time: () => ({ modes: ['readable', 'real', 'slowdown'], slowdown: [0.5, 0.25, 0.1], unavailable: { slow: t('Тут їде все авто, а не один двигун') } }),
};
const loadEsp = () => withDictionaries(['lubrication-common', 'brakes-esp', 'driving', 'car-common'], () => import('./esp-scene.ts')).then((m) => new m.EspScene());

export const SCENE_MODULES: readonly SceneModule[] = [
  { id: 'balance', label: () => t('Між осями'), make: () => new BalanceScene() },
  { id: 'press', label: () => t('Педаль'), make: () => new LazyScene(PRESS, loadPress) },
  { id: 'servo', label: () => t('Самопідсилення'), make: () => new LazyScene(SERVO, loadServo) },
  { id: 'heat', label: () => t('Нагрів'), make: () => new LazyScene(HEAT, loadHeat) },
  { id: 'abs', label: () => t('ABS'), make: () => new LazyScene(ABS, loadAbs) },
  { id: 'mu-split', label: () => t('Різний ґрунт'), make: () => new LazyScene(SPLIT, loadSplit) },
  { id: 'esp', label: () => t('ESP і тяга'), make: () => new LazyScene(ESP, loadEsp) },
  { id: 'regen', label: () => t('Рекуперація'), make: () => new LazyScene(REGEN, loadRegen) },
];

export const sceneModule = (id: string): SceneModule | undefined => SCENE_MODULES.find((m) => m.id === id);
