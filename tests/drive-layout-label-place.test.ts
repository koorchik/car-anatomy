// Where the torques on the shafts stand on the screen (src/ui/drivetrains/layout/label-place.ts): never under what covers
// the stage.

import { describe, expect, it } from 'vitest';
import { LABEL_H, labelTop } from '../src/ui/drivetrains/layout/label-place.ts';

const CARD = [400, 100, 700, 240];
const meets = (rects: readonly number[], left: number, top: number, width: number): boolean => {
  for (let k = 0; k < rects.length; k += 4) if (left < rects[k + 2]! && left + width > rects[k]! && top < rects[k + 3]! && top + LABEL_H > rects[k + 1]!) return true;
  return false;
};

describe('the place of a label', () => {
  it('is its own while nothing stands there', () => {
    expect(labelTop(CARD, [], 300, 60, [150])).toBe(150);
    expect(labelTop([], [], 450, 60, [150])).toBe(150);
  });

  it('is just under a card that covers its own', () => {
    const top = labelTop(CARD, [], 450, 60, [225]);
    expect(top).toBeGreaterThanOrEqual(240);
    expect(top).toBeLessThan(240 + LABEL_H);
  });

  it('steps under a card and under the label that stepped there before it', () => {
    const first = labelTop(CARD, [], 450, 60, [225]);
    const taken = [450, first, 510, first + LABEL_H];
    const second = labelTop(CARD, taken, 480, 60, [220, 190]);
    expect(meets(CARD, 480, second, 60)).toBe(false);
    expect(meets(taken, 480, second, 60)).toBe(false);
  });

  it('is the next of its own when another label has the first', () => {
    expect(labelTop(CARD, [100, 300, 160, 321], 120, 60, [310, 270])).toBe(270);
  });

  it('is under the label in its way when a card has its other places', () => {
    const taken = [330, 260, 395, 281];
    const top = labelTop(CARD, taken, 370, 60, [250, 200]);
    expect(meets([...CARD, ...taken], 370, top, 60)).toBe(false);
    expect(top).toBeLessThan(300);
  });

  it('stays its own over other labels when there is no room near it', () => {
    const column = [0, 40, 80, 120].flatMap((d) => [330, 260 + d, 395, 260 + d + 39]);
    expect(labelTop(CARD, column, 350, 60, [270, 200])).toBe(270);
  });

  it('is none in the middle of a card: under it the figure would name another shaft', () => {
    expect(labelTop(CARD, [], 450, 60, [130])).toBeNaN();
  });
});
