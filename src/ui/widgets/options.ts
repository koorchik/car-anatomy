// The options of a drop-down list, those of one group under its name.

/** A value and its name; one that stands in a group of the list, or cannot be picked, says so. */
export type ListOption = [value: string, name: string, extra?: { group?: string; off?: boolean }];

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

export function optionsHtml(options: readonly ListOption[]): string {
  let html = '';
  let open: string | undefined;
  for (const [value, name, extra] of options) {
    if (extra?.group !== open) {
      if (open !== undefined) html += '</optgroup>';
      open = extra?.group;
      if (open !== undefined) html += `<optgroup label="${escapeHtml(open)}">`;
    }
    html += `<option value="${escapeHtml(value)}"${extra?.off ? ' disabled' : ''}>${escapeHtml(name)}</option>`;
  }
  return open === undefined ? html : `${html}</optgroup>`;
}
