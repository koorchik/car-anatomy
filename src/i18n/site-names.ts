// The names the site itself gives a design (an engine of the catalogue, a preset) in a link and on a page. A link carries
// a name in the source language, and the page shows it in its own, so a design shared by a Ukrainian page does not open
// as «Fiat 500 F (499,5 см³)» on an English one, nor the other way round. A name the visitor typed is nobody's but his:
// it is not known here and goes as it is. In the source language both ways change nothing, so nothing is kept there.

import { ENGLISH } from './english.ts';
import { locale } from './locale.ts';
import { t } from './t.ts';

const toPage = new Map<string, string>();
const toLink = new Map<string, string>();
/** The words written round some of the names, before and after: 'Мій {name}, змінений', in the source language and in the page's. */
const around: Array<{ source: readonly [string, string]; page: readonly [string, string]; names: ReadonlySet<string> }> = [];

/** A name in the source language and in the page's. */
export function knowName(source: string, shown: string): void {
  toPage.set(source, shown);
  toLink.set(shown, source);
}

/** Names already in the page's language, given through t(). */
export function knowNames(shown: readonly string[]): void {
  if (locale === 'uk') return;
  const left = new Set(shown.filter((name) => !toLink.has(name)));
  if (!left.size) return;
  for (const [source, text] of Object.entries(ENGLISH)) if (left.delete(text)) knowName(source, text);
  // The same in both languages; a changed one of these still has words round it.
  for (const name of left) knowName(name, name);
}

/**
 * What is written round one of `names` (as the page shows them), with {name} in its place. The caller gives the text to
 * the `t` it is handed, since two texts may have one English: once for the source language, once for the page's.
 */
export function knowNameAround(text: (translate: (source: string) => string) => string, names: ReadonlySet<string>): void {
  const halves = (whole: string): [string, string] => whole.split('{name}') as [string, string];
  if (locale !== 'uk') around.push({ source: halves(text((source) => source)), page: halves(text(t)), names });
}

function translated(name: string, names: ReadonlyMap<string, string>, from: 'source' | 'page', to: 'source' | 'page'): string {
  const known = names.get(name);
  if (known !== undefined) return known;
  for (const words of around) {
    const [before, after] = words[from];
    if (!name.startsWith(before) || !name.endsWith(after) || name.length <= before.length + after.length) continue;
    const written = name.slice(before.length, name.length - after.length);
    const inner = names.get(written);
    if (inner !== undefined && words.names.has(from === 'page' ? written : inner)) return words[to].join(inner);
  }
  return name;
}

/** A design's name as a link carries it. */
export const nameInLink = (shown: string): string => translated(shown, toLink, 'page', 'source');

/** A name out of a link, as this page shows it. */
export const nameOnPage = (written: string): string => translated(written, toPage, 'source', 'page');
