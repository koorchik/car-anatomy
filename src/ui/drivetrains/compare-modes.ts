// The two halves of the comparison: one car with four drives (#/drivetrains) and two cars side by side (#/drivetrains/pair,
// stage W6). Both pages show them as the same ModeTabs.

import { t } from '../../i18n/t.ts';
import { formatRoute } from '../../shell/routes.ts';
import type { PageMode } from '../../shell/title-block.ts';

export type CompareMode = 'compare' | 'pair';

export const compareModes = (current: CompareMode): PageMode[] =>
  ([
    ['compare', t('Хто рушить першим')],
    ['pair', t('Дві схеми поруч')],
  ] as const).map(([key, label]) => ({ key, label, href: formatRoute({ section: 'drivetrains', page: key, path: [], query: {} }), current: key === current }));
