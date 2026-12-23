// The action column of a gearbox page with a section of its own (the plan of one layout, Dash): the shared widget
// (src/ui/widgets/action-column.ts) with the start of the engine as its button, the sound and its volume under it. It
// stands where the page's own start button and volume row stood, and answers the way the Ignition widget did, so a
// page only swaps the one for the other.

import { t } from '../../i18n/t.ts';
import { ActionColumn, actionColumnHtml, type ActionHandlers } from '../widgets/action-column.ts';

/**
 * What the button switches: the engine, or on a page that plays a run computed ahead (the dual-clutch, the CVT, the
 * sequential) only its sound, since the tachometer there already follows the run's engine.
 */
export type EngineButton = 'engine' | 'sound';

const words = (button: EngineButton, on: boolean): string =>
  button === 'sound' ? (on ? t('Вимкнути звук двигуна') : t('Увімкнути звук двигуна')) : on ? t('Заглушити') : t('Запустити двигун');

/** The column's markup: 'Start the engine' (or its sound), the sound and its volume. */
export const engineColumnHtml = (id: string, button: EngineButton = 'engine'): string => actionColumnHtml({ id, label: words(button, false), sound: true });

/** The column of engineColumnHtml whose button starts and stops the engine. */
export class EngineColumn extends ActionColumn {
  private running = false;
  private readonly button: EngineButton;

  constructor(root: HTMLElement, handlers: ActionHandlers, button: EngineButton = 'engine') {
    super(root, handlers);
    this.button = button;
  }

  /** Whether the button shows a running engine. */
  get on(): boolean {
    return this.running;
  }

  show(on: boolean): void {
    this.running = on;
    this.setLabel(words(this.button, on), on);
  }
}
