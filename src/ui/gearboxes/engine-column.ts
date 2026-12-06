// The action column of a gearbox page with a section of its own (the plan of one layout, Dash): the shared widget
// (src/ui/widgets/action-column.ts) with the start of the engine as its button, the sound and its volume under it. It
// stands where the page's own start button and volume row stood, and answers the way the Ignition widget did, so a
// page only swaps the one for the other.

import { t } from '../../i18n/t.ts';
import { ActionColumn, actionColumnHtml, type ActionHandlers } from '../widgets/action-column.ts';

/** The column's markup: 'Start the engine', the sound and its volume. */
export const engineColumnHtml = (id: string): string => actionColumnHtml({ id, label: t('Запустити двигун'), sound: true });

/** The column of engineColumnHtml whose button starts and stops the engine. */
export class EngineColumn extends ActionColumn {
  private running = false;

  constructor(root: HTMLElement, handlers: ActionHandlers) {
    super(root, handlers);
  }

  /** Whether the button shows a running engine. */
  get on(): boolean {
    return this.running;
  }

  show(on: boolean): void {
    this.running = on;
    this.setLabel(on ? t('Заглушити') : t('Запустити двигун'), on);
  }
}
