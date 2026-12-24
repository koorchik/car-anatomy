// What the laps against the clock (#/tyres/attack) say before their 3D is here (SectionEntry.text): the page's name, the
// line under it and its article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { articleHtml } from './attack-article.ts';
import { ATTACK_CAR, stateOf, type AttackState } from './attack-state.ts';
import { degrees, esc, inSentence } from './words.ts';

/** The page's name and the line under it: the car, its tyres and the road. */
export const attackHeading = (state: AttackState): { title: string; sub: string } => ({
  title: t('На час'),
  sub: [esc(ATTACK_CAR.name), esc(inSentence(state.tyre)), t('дорога {at}', { at: degrees(state.road) })].join(' · '),
});

export const firstText = (route: Route): FirstText => ({
  ...attackHeading(stateOf(route.query)),
  panel: { heading: t('Про кола на час'), tabs: true, note: modelNoteHtml(), html: articleHtml() },
});
