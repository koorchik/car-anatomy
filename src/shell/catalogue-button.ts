// The button in the top bar that opens a section's table of everything it has: "All engines: 132", "All transmissions: 15".
// Every section's looks the same and sits in the same place (shell.css, .btn-catalogue); the count comes from the
// section's data and hides where the bar is narrow.

import { numberLocale } from '../i18n/locale.ts';

export const catalogueButtonHtml = (id: string, label: string, count: number): string =>
  `<button class="btn btn-catalogue" id="${id}" type="button">${label}<span class="btn-count">: ${count.toLocaleString(numberLocale)}</span></button>`;
