// Sources under an article as links named by their site. Several documents often come from one site (a maker's
// newsroom, Wikipedia), so a site's second and later documents carry their number, (2), (3), to tell them apart.

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const hostOf = (href: string): string => href.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]!;

/** The links, comma-separated, in the order given. */
export function sourceLinks(hrefs: readonly string[]): string {
  const seen = new Map<string, number>();
  return hrefs
    .map((href) => {
      const host = hostOf(href);
      const nth = (seen.get(host) ?? 0) + 1;
      seen.set(host, nth);
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(nth > 1 ? `${host} (${nth})` : host)}</a>`;
    })
    .join(', ');
}
