// What the stopping distance (#/brakes/stop) says before its picture is here (SectionEntry.text): its name, the line
// under it and its article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { esc, num, surfaceName } from '../words.ts';
import { stopArticleHtml } from './article.ts';
import { comparisonFromQuery, lanesOf, presetOf, type Comparison } from './comparison.ts';
import { presetTitle } from './words.ts';

/** The page's name and the line under it: what is compared, from what speed, and the road when it is one. */
export function stopHeading(c: Comparison): { title: string; sub: string } {
  const surfaces = [...new Set(lanesOf(c).map((lane) => lane.surface))];
  return {
    title: t('Гальмівний шлях'),
    sub: [presetTitle(presetOf(c)?.id ?? null), t('{v} км/год', { v: num(c.speedKmh) }), ...(surfaces.length === 1 ? [surfaceName(surfaces[0]!).toLowerCase()] : [])].map(esc).join(' · '),
  };
}

export const firstText = (route: Route): FirstText => ({
  ...stopHeading(comparisonFromQuery(route.query)),
  panel: { heading: t('Про зупинку'), tabs: true, note: modelNoteHtml(), html: stopArticleHtml() },
});
