// The names the site itself gives a design (a real engine, a preset). A link carries a name in the source language, and
// the page shows it in its own, so a design shared by a Ukrainian page does not open as «Fiat 500 F (499,5 см³)» on an
// English one, nor the other way round. A name the visitor typed is nobody's but his: it is not known here and goes as it
// is. In the source language nothing is known and nothing changes. The codecs read the pairs (english.ts); the catalogue
// of engines adds its own as it takes its English, and the designers' presets add theirs here.

import { ENGLISH, SITE_NAMES } from './english.ts';
import { locale } from './locale.ts';
import { t } from './t.ts';

/**
 * Adds names already in the page's language, given through t(). `changed` says what becomes of a name once the visitor
 * changes the design ('Мій {name}, змінений'), through the `t` it is handed: two texts may have one English, so it is
 * asked once for the source language and once for the page's.
 */
export function knowNames(shown: ReadonlySet<string>, changed?: (translate: typeof t, name: string) => string): void {
  if (locale === 'uk') return;
  const left = new Set(shown);
  for (const [, english] of SITE_NAMES) left.delete(english);
  for (const [source, text] of Object.entries(ENGLISH)) if (left.delete(text)) SITE_NAMES.push([source, text]);
  // The same in both languages; a changed one of these still has words round it.
  for (const name of left) SITE_NAMES.push([name, name]);
  if (!changed) return;
  const asWritten: typeof t = (source, values) => source.replace('{name}', () => String(values?.name));
  for (const [source, english] of SITE_NAMES.filter((pair) => shown.has(pair[1]))) SITE_NAMES.push([changed(asWritten, source), changed(t, english)]);
}
