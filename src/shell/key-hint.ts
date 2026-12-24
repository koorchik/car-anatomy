// The line of hints over the stage (the plan of one layout, KeyHint): how to turn the model and the page's main keys,
// read from the KeyMap of the page shown rather than written for one section, so a gearbox page never offers another
// engine on its arrows. Empty until the page has put its keys in use. Pure, so the test of the keys checks it.

import { t } from '../i18n/t.ts';
import { keyCap } from './key-help.ts';
import type { KeyBinding } from './section.ts';

/** The keys the hint names, in its order, when the page binds them: the gas or the scene's event, the start, the neighbours. */
const HINTED = ['Space', 'KeyS', 'ArrowLeft'] as const;

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const READ_KEY = 'hint-read';

/** Whether an earlier visit has shown the hint in full; this one counts from now on. Storage can be blocked: it is then shown in full again. */
export function hintRead(): boolean {
  try {
    const read = localStorage.getItem(READ_KEY) === '1';
    localStorage.setItem(READ_KEY, '1');
    return read;
  } catch {
    return false;
  }
}

/** The label in the middle of a sentence: 'Gas' to 'gas'. */
const inLine = (label: string): string => label.charAt(0).toLocaleLowerCase() + label.slice(1);

/**
 * The hint as markup: how to turn the model, then the page's keys and '? all keys'. That a part can be asked about the
 * first visit's note over the tool row says (part-ui.ts). A key goes to the first
 * context of `stack` that binds it, as a press does; a binding without a label holds it back and names nothing. On a
 * touch screen (`touch`) there are no keys to name, and a part is touched, not pointed at. `brief`: the keys alone, one
 * line, for a visitor who has turned the model on an earlier visit: the hint stands over the stage, and the model gets its room.
 */
export function keyHintHtml(stack: readonly string[] | null, bindingsOf: (context: string) => readonly KeyBinding[] = () => [], touch = false, brief = false): string {
  if (!stack) return '';
  if (touch) return `${esc(t('Перетягни модель, щоб покрутити'))}<br />${esc(t('Торкнись будь-якої деталі, щоб дізнатися, що це'))}`;
  const named: string[] = [];
  for (const code of HINTED) {
    const binding = stack.flatMap((context) => bindingsOf(context)).find((b) => b.codes.includes(code));
    if (!binding?.label) continue;
    // ← and → bound together are named together.
    const caps = code === 'ArrowLeft' && binding.codes.includes('ArrowRight') ? ['ArrowLeft', 'ArrowRight'] : [code];
    named.push(`${caps.map((c) => `<kbd>${esc(keyCap(c))}</kbd>`).join(' ')} ${esc(binding.hint ?? inLine(binding.label))}`);
  }
  named.push(`<kbd>?</kbd> ${esc(t('усі клавіші'))}`);
  if (brief) return named.join(', ');
  return `${esc(t('Перетягни модель, щоб покрутити'))}<br />${named.join(', ')}`;
}
