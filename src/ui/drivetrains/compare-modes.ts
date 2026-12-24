// The halves of the comparison: one car with four drives (#/drivetrains), and two cars beside each other
// (#/drivetrains/pair): standing (stage W6), and on the move in two scenes, a slippery start and the gas in a turn (stage
// W8, `?s=launch|corner`). All of them show the same ModeTabs. Light: the host asks it which page an address is.

import { t } from '../../i18n/t.ts';
import { addressOf, sectionQuery, type Route } from '../../shell/routes.ts';
import type { PageMode } from '../../shell/title-block.ts';

export type MotionScene = 'launch' | 'corner';
export type CompareMode = 'compare' | 'pair' | MotionScene;

/** The scene of two cars on the move an address asks for; null: none. */
export function motionSceneOf({ page, query }: Pick<Route, 'page' | 'query'>): MotionScene | null {
  const { s } = sectionQuery('drivetrains', query);
  return page === 'pair' && (s === 'launch' || s === 'corner') ? s : null;
}

export interface ComparePair {
  /** The pair the tabs keep; the page's own first pair when left out. */
  readonly ids: readonly [string, string];
  /** Whether both can be run on the whole car's model: without it the scenes on the move wait, and say why. */
  readonly moves: boolean;
}

export const compareModes = (current: CompareMode, pair?: ComparePair): PageMode[] => {
  const path = pair ? [...pair.ids] : [];
  const waits = pair && !pair.moves ? { disabled: t('Повної моделі одного з цих авто ще немає, тож порахувати заїзд для цієї пари не можна') } : {};
  const mode = (key: CompareMode, label: string, scene?: MotionScene): PageMode => ({
    key,
    label,
    href: key === 'compare' ? addressOf({ section: 'drivetrains', page: 'compare', path: [], query: {} }) : addressOf({ section: 'drivetrains', page: 'pair', path, query: scene ? { s: scene } : {} }),
    current: key === current,
    ...(scene ? waits : {}),
  });
  return [mode('compare', t('Хто рушить першим')), mode('pair', t('Дві схеми поруч')), mode('launch', t('Слизький старт'), 'launch'), mode('corner', t('Газ у повороті'), 'corner')];
};
