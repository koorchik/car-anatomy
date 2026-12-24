// The readable text of a web page: what the library keeps of a page instead of its code. The page's own code holds
// scripts, tokens and sometimes the visitor's address, and nothing of it is of use later. The same page always gives the
// same text, so a page fetched again can be compared with the stored one.

const GONE = /<!--[\s\S]*?-->|<(script|style|noscript|svg|template|iframe|head|nav|footer|select|button)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const NAMED: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', deg: '°', middot: '·', times: '×',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç',
  frac12: '½', frac14: '¼', sup2: '²', sup3: '³', micro: 'µ', reg: '®', trade: '™', copy: '©', euro: '€', laquo: '«', raquo: '»',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bdquo: '„', bull: '•', minus: '−', plusmn: '±', shy: '', zwnj: '', ensp: ' ', emsp: ' ', thinsp: ' ',
};
const unescape = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
    if (name) return NAMED[name] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  });

export function pageText(html: string): string {
  let body = html;
  // A block may hold another of another kind, so once is not always enough.
  for (let was = ''; was !== body; ) {
    was = body;
    body = body.replace(GONE, ' ');
  }
  const text = body
    .replace(/\s+/g, ' ')
    .replace(/<\/t[dh]\s*>/gi, ' | ')
    .replace(/<(?:br|hr)\b[^>]*>|<\/?(?:p|div|li|ul|ol|dl|dt|dd|tr|table|thead|tbody|h[1-6]|section|article|header|main|aside|figure|figcaption|pre|blockquote|details|summary|option|caption)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '');
  return (
    unescape(text)
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').replace(/(?: \|)+ ?$/, '').trim())
      .filter((line, i, all) => line !== '' && line !== all[i - 1])
      .join('\n') + '\n'
  );
}

/** The file of the library: where the text comes from, then the text. */
export const pageFile = (title: string, url: string, read: string, html: string): string =>
  `${title}\n${url}\nRead ${read}. The text of the page, without its layout.\n\n${pageText(html)}`;

/** The encoding a page declares, in its header or in its head. */
export function decodePage(bytes: Uint8Array, header = ''): string {
  const declared = /charset=["']?([\w-]+)/i.exec(header) ?? /charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)));
  try {
    return new TextDecoder(declared?.[1] ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
