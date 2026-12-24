// Text in a link: base64 of its UTF-8, in the alphabet an address takes as it is. The designers' codecs write their JSON
// with it, and this is the only copy (tests/designer-links.test.ts). No DOM.

export const toBase64Url = (text: string): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** The text back. Throws on anything that is not base64 of valid UTF-8, so a cut or altered link is refused as a whole
 *  instead of opening a design with replacement characters in its names. */
export const fromBase64Url = (text: string): string => {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
};

/** What a designer's code holds, unread: the object of its JSON, for a menu that only needs one field of it; null for no code. */
export function codeObject(code: string): Record<string, unknown> | null {
  try {
    const raw: unknown = JSON.parse(fromBase64Url(code));
    return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
