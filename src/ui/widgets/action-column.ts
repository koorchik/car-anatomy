// The action column of a dash (the plan of one layout, dash widgets): the same everywhere, first in the dash. A big
// primary button ('Start the engine', 'Drive off', 'Drive over'), the sound and its volume, and a line of state under them
// that a screen reader hears once per change. What the button does is the page's.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import type { SoundLevel } from '../../shell/sound-level.ts';
import './widgets.css';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6c1.5 1.6 1.5 4.4 0 6M14.2 3.8c2.8 3 2.8 7.4 0 10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6.5l4 5M16 6.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

/** How long a phone's volume slider stays out after the last touch of it or of its icon, ms. */
const UNFOLDED_MS = 4000;

export interface ActionColumnModel {
  /** The column's id; its parts are found inside it, so two pages' columns do not meet. */
  id: string;
  /** The primary button's words. */
  label: string;
  /** A short line under those words, on the button itself: what it does ('it drives itself'). */
  note?: string;
  /** Whether the page has sound: the mute button and the volume. */
  sound?: boolean;
  /** The line of state under the button. */
  status?: string;
  /** The volume to start at, 0–1. */
  volume?: number;
  /** The primary button's own id, where scripts and the page's tests find it by one (the engines' `ignition`). */
  primaryId?: string;
  /** The page's own markup between the sound and the line of state: the engine's condition and where to listen from. */
  extra?: string;
  /** A readout beside the mute button on a phone, where the dials stand past the edge (the speed, and the gear on a line of its own; setNow). */
  now?: boolean;
  /** Smaller buttons under the primary one: 'Pause', a second event of the page. */
  more?: ReadonlyArray<{ id: string; label: string; pressed?: boolean }>;
}

/** The column's markup: the button, then the sound, then the line of state. */
export function actionColumnHtml(model: ActionColumnModel): string {
  const sound = model.sound
    ? `<div class="action-sound"><button class="btn icon-btn action-mute" type="button" aria-label="${esc(t('Вимкнути звук'))}" aria-pressed="false">${SOUND_ON}</button><input class="action-volume" type="range" min="0" max="1" step="0.01" value="${model.volume ?? 0.8}" aria-label="${esc(t('Гучність'))}" />${model.now ? '<span class="action-now" aria-hidden="true"></span>' : ''}</div>`
    : '';
  const primaryId = model.primaryId ? ` id="${esc(model.primaryId)}"` : '';
  const label = model.note ? `<span class="action-label">${esc(model.label)}</span><small class="action-note">${esc(model.note)}</small>` : esc(model.label);
  const more = model.more?.length
    ? `<div class="action-more">${model.more.map((b) => `<button class="btn action-more-btn" type="button" id="${esc(b.id)}"${b.pressed === undefined ? '' : ` aria-pressed="${b.pressed}"`}>${esc(b.label)}</button>`).join('')}</div>`
    : '';
  return `<section class="dash-col action-col shared-ui" id="${esc(model.id)}"><button class="btn primary action-primary" type="button"${primaryId}>${label}</button>${more}${sound}${model.extra ?? ''}<p class="action-status" role="status">${esc(model.status ?? '')}</p></section>`;
}

export interface ActionHandlers {
  primary(): void;
  /**
   * The sound went off (true) or on; these two are for a page whose sound is its own (a lap's, off until asked for). One
   * with the site's engine follows the site's level instead (ActionColumn.follow).
   */
  mute?(muted: boolean): void;
  volume?(value: number): void;
}

export class ActionColumn {
  private readonly root: HTMLElement;
  private readonly handlers: ActionHandlers;
  muted = false;
  /** Folds a phone's volume slider back under its icon. */
  private folding: ReturnType<typeof setTimeout> | null = null;
  private level: SoundLevel | null = null;

  /** Works the column of actionColumnHtml that is `root`. */
  constructor(root: HTMLElement, handlers: ActionHandlers) {
    this.root = root;
    this.handlers = handlers;
    root.querySelector('.action-primary')!.addEventListener('click', () => handlers.primary());
    root.querySelector('.action-mute')?.addEventListener('click', () => {
      this.toggleMute();
      this.unfold();
    });
    root.querySelector<HTMLInputElement>('.action-volume')?.addEventListener('input', (event) => {
      const value = Number((event.target as HTMLInputElement).value);
      this.unfold();
      this.level?.setVolume(value);
      handlers.volume?.(value);
    });
  }

  /** The button's words, and whether it shows the thing running (the engine on, the car moving). */
  setLabel(label: string, on = false): void {
    const button = this.root.querySelector<HTMLElement>('.action-primary')!;
    const words = button.querySelector<HTMLElement>('.action-label') ?? button;
    if (words.textContent !== label) words.textContent = label;
    button.classList.toggle('on', on);
  }

  /** The line of state; written only when it changes, so that a screen reader hears it once. */
  setStatus(text: string): void {
    const line = this.root.querySelector<HTMLElement>('.action-status')!;
    if (line.textContent !== text) line.textContent = text;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const button = this.root.querySelector<HTMLElement>('.action-mute');
    if (!button) return;
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? t('Увімкнути звук') : t('Вимкнути звук'));
    button.innerHTML = muted ? SOUND_OFF : SOUND_ON;
  }

  /** Moves the volume slider to `value` (0–1), set elsewhere, without calling the handler back. */
  setVolume(value: number): void {
    const slider = this.root.querySelector<HTMLInputElement>('.action-volume');
    if (slider && Number(slider.value) !== value) slider.value = String(value);
  }

  /** The phone's readout beside the mute button (ActionColumnModel.now). */
  setNow(text: string): void {
    const now = this.root.querySelector<HTMLElement>('.action-now');
    if (now && now.textContent !== text) now.textContent = text;
  }

  /** A phone keeps the volume slider under its icon (widgets.css): a tap on the icon brings it out for a while. */
  private unfold(): void {
    const sound = this.root.querySelector<HTMLElement>('.action-sound')!;
    sound.classList.add('open');
    if (this.folding !== null) clearTimeout(this.folding);
    this.folding = setTimeout(() => sound.classList.remove('open'), UNFOLDED_MS);
  }

  /** The button and the slider work the site's one volume and mute, and show them whichever page changes them. */
  follow(level: SoundLevel): void {
    this.level = level;
    const show = (): void => {
      if (this.muted !== level.muted) this.setMuted(level.muted);
      this.setVolume(level.volume);
    };
    level.onChange(show);
    show();
  }

  toggleMute(): void {
    this.setMuted(!this.muted);
    this.level?.setMuted(this.muted);
    this.handlers.mute?.(this.muted);
  }
}

/** M switches the sound off and on, as on every page with sound. */
export function actionColumnKeys(column: Pick<ActionColumn, 'toggleMute'>): KeyBinding[] {
  return [{ codes: ['KeyM'], label: t('Вимкнути звук'), down: () => column.toggleMute() }];
}
