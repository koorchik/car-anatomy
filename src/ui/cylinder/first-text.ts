// What the page «Inside the cylinder» says before its 3D is here (SectionEntry.text): its name, whose cylinder it is and
// its article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { escapeHtml } from '../article.ts';
import { cylinderArticleHtml } from './article.ts';
import { catalogueEngine } from './catalogue-engine.ts';

export const firstText = (route: Route): FirstText => ({
  title: t('Усередині циліндра'),
  // The sizes and the setup join the name once the cylinder's first cycle is worked out.
  sub: escapeHtml(catalogueEngine(route.path).name),
  panel: { heading: t('Про циліндр'), tabs: true, note: modelNoteHtml(), html: cylinderArticleHtml() },
});
