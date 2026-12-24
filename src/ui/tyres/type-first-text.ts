// What a tyre type's page says before its 3D is here (SectionEntry.text): its name, the wheel under it and its article,
// the same the page itself writes. A chunk of data and text without styles or Three.js.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { typeOfRoute } from './catalogue.ts';
import { patchStateOf } from './patch-state.ts';
import { typeArticleHtml } from './type-article.ts';
import { typeHeading } from './type-heading.ts';

export function firstText(route: Route): FirstText | null {
  const type = typeOfRoute(route);
  if (!type) return null;
  return { ...typeHeading(type, patchStateOf(type, route.query)), panel: { heading: t('Про шини'), tabs: true, note: modelNoteHtml(), html: typeArticleHtml(type) } };
}
