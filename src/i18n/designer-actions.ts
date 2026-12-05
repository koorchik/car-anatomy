// The actions every designer shares (the plan of one layout, audit item 14): the engine's, the gearbox's, the
// suspension's and the car builder's name them in the same words, in English too. A designer takes its
// buttons' words from here rather than writing its own t(), so the four cannot drift apart again; their English is in
// UI_EN, which every page has, so any designer's chunk may use them. tests/designer-actions.test.ts keeps the
// designers to this list.

import { t } from './t.ts';

export const DESIGNER_ACTIONS = {
  /** The list of presets: odd engines, real ones, a catalogue's records. */
  startFrom: () => t('Почати з'),
  random: () => t('Випадковий'),
  reset: () => t('Скинути'),
  copyLink: () => t('Копіювати посилання'),
  /** The copy button for a moment after it has copied. */
  linkCopied: () => t('Посилання скопійовано'),
  /** The copy button when the browser would not let the page copy: the address bar holds the link instead. */
  copyFromBar: () => t('Скопіюй з адресного рядка'),
  /** Keeps the results shown now, to compare the next change with. */
  pin: () => t('Зафіксувати для порівняння'),
  unpin: () => t('Прибрати порівняння'),
} as const;

export type DesignerAction = keyof typeof DESIGNER_ACTIONS;
