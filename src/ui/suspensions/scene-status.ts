// The suspension scenes' lines of state as the shell's StatusCards (the plan of one layout, StatusCards): what the
// scene is doing now (the obstacle and the speed, the manoeuvre, the sector of the lap), and what has gone wrong (the
// wheel in the air, the bump stop hit, a solid axle binding) or is still being worked out. The scenes keep writing
// their lines where they always have, hidden now; SceneStatus reads the lines of the scene shown each frame and puts
// them into cards, which touch the page only when what they say changes.

import type { StatusCard, StatusControl, StatusTone } from '../../shell/section.ts';
import type { SceneId } from './scenes.ts';

/** A line a scene writes and the card it goes into: 'event' says what the scene is doing, the others what went wrong or is busy. */
export interface StatusSource {
  card: 'event' | 'alarm' | 'busy';
  /** The id of the element the scene writes the line into. */
  id: string;
  tone: StatusTone;
}

const SOURCES: Partial<Record<SceneId, readonly StatusSource[]>> = {
  bump: [
    { card: 'event', id: 'susp-what', tone: 'info' },
    { card: 'alarm', id: 'susp-live', tone: 'warn' },
  ],
  road: [
    { card: 'alarm', id: 'susp-road-alarm', tone: 'warn' },
    { card: 'busy', id: 'susp-road-status', tone: 'info' },
  ],
  roll: [{ card: 'event', id: 'susp-roll-what', tone: 'info' }],
  pitch: [{ card: 'event', id: 'susp-pitch-what', tone: 'info' }],
  lap: [{ card: 'event', id: 'susp-lap-what', tone: 'info' }],
  handling: [{ card: 'event', id: 'susp-handling-what', tone: 'info' }],
  axle: [
    { card: 'event', id: 'susp-solid-what', tone: 'info' },
    { card: 'alarm', id: 'susp-solid-bind-short', tone: 'warn' },
  ],
};

const CARDS = ['event', 'alarm', 'busy'] as const;
const NONE: readonly StatusSource[] = [];

/** The lines a scene shows as cards; none for a scene whose dash says it all. */
export const statusSources = (scene: SceneId): readonly StatusSource[] => SOURCES[scene] ?? [];

/**
 * A card's content from a scene's line: the event as plain text (the scene's name stands in the ModeTabs already, and
 * the phone's strip then says what is happening rather than repeating it), any other line as the card's title.
 */
export function statusContent(source: StatusSource, line: string): { title?: string; text?: string; tone: StatusTone } {
  return source.card === 'event' ? { text: line, tone: source.tone } : { title: line, tone: source.tone };
}

export class SceneStatus {
  private readonly status: StatusControl;
  private readonly find: (id: string) => HTMLElement | null;
  private readonly lines = new Map<string, HTMLElement | null>();
  /** The cards by name, fetched once: the shell keeps one card per section and name. */
  private readonly cards = new Map<StatusSource['card'], StatusCard>();
  /** What each card says now, the source and its line (none: hidden), so that a frame with nothing new builds nothing. */
  private readonly said = new Map<StatusSource['card'], { source: StatusSource | null; line: string }>();

  constructor(status: StatusControl, find: (id: string) => HTMLElement | null) {
    this.status = status;
    this.find = find;
  }

  /** Writes the cards of the scene shown; null hides them all (the section leaves). Called every frame. */
  update(scene: SceneId | null): void {
    const sources = scene ? statusSources(scene) : NONE;
    for (const key of CARDS) {
      let source: StatusSource | undefined;
      for (const s of sources) if (!source && s.card === key) source = s;
      const line = source ? this.line(source.id) : '';
      const shown = source && line ? source : null;
      let said = this.said.get(key);
      if (said && said.source === shown && said.line === line) continue;
      if (!said) this.said.set(key, (said = { source: null, line: '' }));
      said.source = shown;
      said.line = line;
      const card = this.card(key);
      if (!shown) {
        card.show(false);
        continue;
      }
      card.set(statusContent(shown, line));
      card.show(true);
    }
  }

  private card(key: StatusSource['card']): StatusCard {
    let card = this.cards.get(key);
    if (!card) {
      card = this.status.card(key);
      this.cards.set(key, card);
    }
    return card;
  }

  private line(id: string): string {
    let el = this.lines.get(id);
    if (el === undefined || (el && !el.isConnected)) {
      el = this.find(id);
      this.lines.set(id, el);
    }
    return (el?.textContent ?? '').trim();
  }
}
