// Sources under an article: links to what stands open, and the name of a book or a manual to look for where nothing
// does. The lists come from the register of sources (src/data/stated/, docs/sources.md).

import type { Citation, Source } from '../shared/stated.ts';
import { t } from '../i18n/t.ts';

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** ADAC keeps its test sheets with a file host, whose name says nothing to a reader. */
const ADAC_FILES = 'res.cloudinary.com/adacde/';
const hostOf = (href: string): string => {
  const address = href.replace(/^https?:\/\/(www\.)?/, '');
  return address.startsWith(ADAC_FILES) ? 'adac.de' : address.split('/')[0]!;
};
const link = (href: string, text: string): string => `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`;

/** «Bosch, Automotive Handbook, 2018, p. 812». */
const citation = ({ title, publisher, year, pages }: Citation): string =>
  escapeHtml([publisher && !title.includes(publisher) ? publisher : '', title, year ? String(year) : '', pages ? t('с. {pages}', { pages }) : ''].filter(Boolean).join(', '));

/**
 * The sources by the names of their sites, comma-separated, in the order given. Several documents often come from one site
 * (a maker's newsroom, Wikipedia), so a site's second and later documents carry their number, (2), (3).
 */
export function sourceLinks(sources: readonly Source[]): string {
  const seen = new Map<string, number>();
  return sources
    .map((source) => {
      if (typeof source !== 'string') return citation(source);
      const host = hostOf(source);
      const nth = (seen.get(host) ?? 0) + 1;
      seen.set(host, nth);
      return link(source, nth > 1 ? `${host} (${nth})` : host);
    })
    .join(', ');
}

/** The sources by numbers alone, 1, 2, 3; what has no address is named. */
export const numberedSources = (sources: readonly Source[]): string =>
  sources.map((source, i) => (typeof source === 'string' ? link(source, String(i + 1)) : citation(source))).join(', ');
