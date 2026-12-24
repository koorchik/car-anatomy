// What a suspension's page says before its 3D is here (SectionEntry.text): the type's or the car's name, the line under
// it and its article. A chunk of data and text without styles or Three.js, all of which the page needs anyway.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { pageArticleHtml } from './article.ts';
import { choiceOf, escapeHtml, titleOf } from './pages.ts';

// load.ts asks for the scene of the address beside the section.
export { prepareScene } from './scene-chunks.ts';

export function firstText(route: Route): FirstText | null {
  if (route.page !== 'catalogue') return null;
  const choice = choiceOf(route.path, route.query);
  const { title, sub } = titleOf(choice);
  return { title, sub: escapeHtml(sub), panel: { heading: t('Про підвіску'), tabs: true, note: modelNoteHtml(), html: pageArticleHtml(choice) } };
}
