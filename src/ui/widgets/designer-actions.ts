// The actions every designer shares (the plan of one layout, the designers' same actions), with the same words in all
// four: 'Start from', a random design, 'Reset', 'Copy link' and 'Save for comparison'. The words are
// in the shell's dictionary (src/i18n/en/ui.ts), so every designer finds them whatever chunk it comes in. Only the
// random design's word is the designer's own: Ukrainian gives it the gender of what is designed (a gearbox's 'Random'
// is feminine, an engine's masculine).

import type { RouteTarget } from '../../shell/router.ts';
import { router } from '../../shell/router.ts';
import { DESIGNER_ACTIONS } from '../../i18n/designer-actions.ts';
import { t } from '../../i18n/t.ts';
import './designer-actions.css';

/**
 * The shared words: the list every designer takes them from (src/i18n/designer-actions.ts), and 'Put in the car'
 * of the designers a car builder sends its visitor to.
 */
export const DESIGNER_WORDS = {
  startFrom: DESIGNER_ACTIONS.startFrom,
  reset: DESIGNER_ACTIONS.reset,
  copyLink: DESIGNER_ACTIONS.copyLink,
  linkCopied: DESIGNER_ACTIONS.linkCopied,
  copyFromBar: DESIGNER_ACTIONS.copyFromBar,
  pin: DESIGNER_ACTIONS.pin,
  unpin: DESIGNER_ACTIONS.unpin,
  putInCar: () => t('Поставити в авто'),
} as const;

/** How long the copy button says what happened before it reads 'Copy link' again, ms. */
const COPIED_MS = 2200;

export interface DesignerActionHandlers {
  /** A random design; its button's word, which follows the gender of what is designed. */
  random?: { label: string; run(): void };
  reset(): void;
  /** The address of the design shown, for 'Copy link'. */
  link(): RouteTarget;
}

/**
 * The row of shared actions: the random design, 'Reset' and 'Copy link', in that order. The copy button
 * puts the design's whole address on the clipboard, the visitor's context left out (router.shareUrl); where the
 * clipboard is refused it writes the address into the bar, without the context, and asks to copy it from there.
 */
export function designerActionsRow(handlers: DesignerActionHandlers): HTMLElement {
  const row = document.createElement('div');
  row.className = 'designer-actions';
  const button = (label: string, run: () => void, cls = ''): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn${cls ? ` ${cls}` : ''}`;
    b.textContent = label;
    b.addEventListener('click', run);
    row.append(b);
    return b;
  };
  if (handlers.random) button(handlers.random.label, handlers.random.run, 'designer-random');
  button(DESIGNER_WORDS.reset(), handlers.reset, 'designer-reset');
  const copy = button(DESIGNER_WORDS.copyLink(), () => void copyLink(), 'designer-copy');
  let timer = 0;
  async function copyLink(): Promise<void> {
    const target = handlers.link();
    try {
      await navigator.clipboard.writeText(router.shareUrl(target));
      copy.textContent = DESIGNER_WORDS.linkCopied();
    } catch {
      router.replace({ ...target, query: { ...target.query, car: null, ret: null } });
      copy.textContent = DESIGNER_WORDS.copyFromBar();
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      copy.textContent = DESIGNER_WORDS.copyLink();
    }, COPIED_MS);
  }
  return row;
}
