// The room of an open demonstration (src/shell/demo-room.ts): the right panel closes with the card open and comes back as
// it stood, or as the visitor or the arriving page set it meanwhile; a phone's dash folds unless the step uses it; the
// model is framed beside the card, or over a phone's sheet and the tool row on it, which grows with a step's words but does
// not shrink back; a card too tall for a computer's window takes the page's room a thing at a time.

import { describe, expect, it } from 'vitest';
import { CARD_ROOMS, DemoRoom, dashFolds, demoCover, takes } from '../src/shell/demo-room.ts';
import { regionsHtml } from '../src/shell/title-block.ts';
import { CAR_DEMO_IDS, usesCarDash } from '../src/ui/gearboxes/car-demos.ts';

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

describe('the panels beside a card', () => {
  it('closes the right one and brings it back', () => {
    const open = { left: true, right: true };
    const room = new DemoRoom();
    room.panels(true, open, false);
    expect(open).toEqual({ left: true, right: false });
    // The next steps of the same card change nothing.
    room.panels(true, open, false);
    room.panels(false, open, false);
    expect(open).toEqual({ left: true, right: true });
  });

  it('leaves a closed one closed, and closes the figures a demonstration opened for itself', () => {
    const open = { left: false, right: false };
    const room = new DemoRoom();
    room.panels(true, open, false);
    open.left = true;
    room.panels(false, open, false);
    expect(open).toEqual({ left: false, right: false });
  });

  it('keeps what the visitor chose beside the card', () => {
    const open = { left: false, right: true };
    const room = new DemoRoom();
    room.panels(true, open, false);
    room.chosen('left', true);
    open.left = true;
    room.chosen('right', false);
    room.panels(false, open, false);
    expect(open).toEqual({ left: true, right: false });
  });

  it('holds the panel a page opens as it arrives with the card open already', () => {
    const open = { left: true, right: false };
    const room = new DemoRoom();
    expect(room.holds('right', true)).toBe(false);
    room.panels(true, open, false);
    expect(room.holds('right', true)).toBe(true);
    expect(room.holds('left', false)).toBe(false);
    expect(open.right).toBe(false);
    room.panels(false, open, false);
    expect(open.right).toBe(true);
  });

  it('brings both back as the width crossed meanwhile has them', () => {
    const open = { left: false, right: false };
    const room = new DemoRoom();
    room.crossed(open);
    room.panels(true, open, true);
    Object.assign(open, { left: true, right: true });
    room.crossed(open);
    expect(open).toEqual({ left: true, right: false });
    room.panels(false, open, false);
    expect(open).toEqual({ left: true, right: true });
  });

  it("does not bring a phone's sheet back over the page", () => {
    const open = { left: false, right: true };
    const room = new DemoRoom();
    room.panels(true, open, true);
    room.panels(false, open, true);
    expect(open.right).toBe(false);
  });
});

describe('a card too tall for its window', () => {
  const grown = (open: { left: boolean; right: boolean }, width: number) => {
    const room = new DemoRoom();
    room.panels(true, open, false);
    const taken = [room.taken];
    while (room.grow(open, width, 320)) taken.push(room.taken);
    return { room, taken };
  };

  it("takes the tool row's height, then the dash's, then two columns, and gives them all back", () => {
    const open = { left: false, right: true };
    const { room, taken } = grown(open, 1280);
    expect(taken).toEqual([...CARD_ROOMS]);
    expect(dashFolds(true, false, false, 'tools')).toBe(false);
    expect(dashFolds(true, false, false, 'dash')).toBe(true);
    // A step played on the dash keeps it, however tall its card.
    expect(dashFolds(true, false, true, 'wide')).toBe(false);
    expect(takes('dash', 'tools') && !takes('dash', 'wide')).toBe(true);
    room.panels(false, open, false);
    expect(room.taken).toBe('own');
    expect(open).toEqual({ left: false, right: true });
  });

  it('folds the left panel beside two columns only where no room is left for the model, and brings it back', () => {
    const wide = { left: true, right: false };
    grown(wide, 1600);
    expect(wide.left).toBe(true);
    const open = { left: true, right: false };
    const { room } = grown(open, 1280);
    expect(open.left).toBe(false);
    room.panels(false, open, false);
    expect(open.left).toBe(true);
  });

  it('takes nothing with no card open', () => {
    const open = { left: true, right: true };
    expect(new DemoRoom().grow(open, 1000, 320)).toBe(false);
    expect(new DemoRoom().shrink(open)).toBe(false);
  });
});

describe('the dash under a card', () => {
  it('folds on a phone alone, and stays for a step that uses it', () => {
    expect(dashFolds(true, true, false)).toBe(true);
    expect(dashFolds(true, true, true)).toBe(false);
    expect(dashFolds(true, false, false)).toBe(false);
    expect(dashFolds(false, true, false)).toBe(false);
  });

  it('stays for the demonstrations played with the pedals or heard', () => {
    expect(CAR_DEMO_IDS.filter(usesCarDash)).toEqual(['pull-away', 'shifting', 'gear-sound']);
  });
});

describe('the model beside a card', () => {
  const title = { bottom: 101 };
  const desktop = { width: 1440, height: 900 };

  it('is framed right of it on a desktop, over it on a phone, and under the name on both', () => {
    expect(demoCover(box(338, 113, 698, 378), title, desktop)).toEqual({ top: 101, left: 706, bottom: 0 });
    expect(demoCover(box(0, 598, 390, 844), title, { width: 390, height: 844 })).toEqual({ top: 101, left: 0, bottom: 246 });
    // The tool row stands on the sheet: the model is framed over it.
    expect(demoCover(box(0, 598, 390, 844), title, { width: 390, height: 844 }, 58).bottom).toBe(304);
    expect(demoCover(box(338, 113, 698, 378), title, desktop, 58).bottom).toBe(0);
    // A card not drawn yet takes nothing.
    expect(demoCover(box(0, 0, 0, 0), title, desktop)).toEqual({ top: 101, left: 0, bottom: 0 });
  });

  const sheet = (bottom: number) => ({ top: 76, left: 0, bottom });

  it("is framed anew as a step's words grow, and not back as they shrink", () => {
    const room = new DemoRoom();
    expect(room.stale('a 0', true, sheet(200))).toBe(true);
    expect(room.frame('a 0', true, sheet(200))).toEqual(sheet(200));
    expect(room.stale('a 0', true, sheet(202))).toBe(false);
    expect(room.stale('a 0', true, sheet(240))).toBe(true);
    room.frame('a 0', true, sheet(240));
    expect(room.stale('a 0', true, sheet(200))).toBe(false);
    // Another step has a sheet of its own.
    expect(room.stale('a 1', true, sheet(200))).toBe(true);
    expect(room.frame('a 1', true, sheet(200))).toEqual(sheet(200));
  });

  it('is framed anew when the dash comes or goes, and when the card closes', () => {
    const room = new DemoRoom();
    expect(room.stale('', false, null)).toBe(false);
    room.frame('a 0', true, sheet(200));
    expect(room.stale('a 0', false, sheet(200))).toBe(true);
    expect(room.stale('', false, null)).toBe(true);
    room.frame('', false, null);
    expect(room.stale('', false, null)).toBe(false);
  });
});

it('a title given its name alone, as a folded one is drawn, has no other row', () => {
  const rows = regionsHtml({ title: 'Варіатор' });
  expect(Object.entries(rows).flatMap(([region, html]) => (html ? [region] : []))).toEqual(['title']);
});
