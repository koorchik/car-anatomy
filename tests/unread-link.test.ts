// A designer opened by a link it cannot follow says so (src/ui/widgets/unread-link.ts): a start it has not, a code cut
// short; the card goes with the next address it can read, and with its button.

import { describe, expect, it } from 'vitest';
import type { StatusCardContent, StatusControl } from '../src/shell/section.ts';
import { UnreadLink } from '../src/ui/widgets/unread-link.ts';

function page(): { link: UnreadLink; card: { on: boolean; content: StatusCardContent | null } } {
  const card = { on: false, content: null as StatusCardContent | null };
  const status = { card: () => ({ el: null as never, set: (content: StatusCardContent) => (card.content = content), show: (on: boolean) => (card.on = on) }) } as unknown as StatusControl;
  return { link: new UnreadLink(status), card };
}

describe('a link a designer cannot follow', () => {
  it('names the start the designer has not', () => {
    const { link, card } = page();
    link.opened(['from', 'no-such', 'engine'], false);
    expect(card.on).toBe(true);
    expect(card.content!.title).toBe('Такої заготовки немає');
    expect(card.content!.text).toContain('«no-such/engine»');
  });

  it('says that a code is cut short', () => {
    const { link, card } = page();
    link.opened(['eyJicm9rZW4'], false);
    expect(card).toMatchObject({ on: true, content: { title: 'Не вдалося прочитати посилання' } });
  });

  it('says nothing of the designer’s own page and of a link it reads, and takes the last word back', () => {
    const { link, card } = page();
    link.opened([], false);
    expect(card.on).toBe(false);
    link.opened(['from', 'nothing'], false);
    link.opened(['from', 'v8-cross'], true);
    expect(card.on).toBe(false);
  });

  it('goes with its button', () => {
    const { link, card } = page();
    link.opened(['from', 'nothing'], false);
    card.content!.actions![0]!.run();
    expect(card.on).toBe(false);
  });
});
