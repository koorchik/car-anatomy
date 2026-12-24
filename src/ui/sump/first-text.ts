// What the oil on track (#/sump) says before its 3D is here (SectionEntry.text): its name and its article, the same the
// page itself writes. A chunk of text without styles or Three.js.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import { sumpArticleHtml } from './article.ts';

export const firstText = (): FirstText => ({ title: t('Олива на треку'), panel: { heading: t('Про оливу'), tabs: true, note: modelNoteHtml(), html: sumpArticleHtml() } });
