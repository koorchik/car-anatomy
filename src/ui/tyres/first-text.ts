// What the comparison of tyres (#/tyres) says before its picture is here (SectionEntry.text): its name, the line under it
// and its article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carBodyById } from '../../data/car-bodies.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { articleHtml } from './article.ts';
import { compareHeading } from './compare-heading.ts';
import { compare } from './compare.ts';
import { stateOf } from './state.ts';

export const firstText = (route: Route): FirstText => ({
  ...compareHeading(compare(stateOf(route.query)), (id) => carBodyById(id)!.name),
  panel: { heading: t('Про шини'), tabs: true, note: modelNoteHtml(), html: articleHtml() },
});
