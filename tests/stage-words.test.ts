// What the page's words leave the model on a computer (src/shell/stage-words.ts, phone.ts): when the title takes smaller
// lines, how far the tool row folds, and one side panel beside the model in a window too narrow for both.

import { describe, expect, it } from 'vitest';
import { BOTH_PANELS, onePanel, phoneLayout } from '../src/shell/phone.ts';
import { chooseFold, crosses, MODEL_ROOM, stageShort, stageTight, toolsUnfolded, type ToolFold } from '../src/shell/stage-words.ts';

/** A tool row spread over `lines` lines, one line shorter with its tools behind their button, one line folded. */
const row = (lines: number) => (fold: ToolFold): { lines: number; height: number } => {
  const now = fold === 'none' ? lines : fold === 'more' ? Math.max(1, lines - 1) : 1;
  return { lines: now, height: 20 + 60 * now };
};

describe('the fold of the tool row', () => {
  it('leaves a row of one line alone, whatever the stage', () => {
    expect(chooseFold(90, row(1))).toBe('none');
  });

  it('keeps two lines while the model has its room over them', () => {
    expect(chooseFold(MODEL_ROOM + 140, row(2))).toBe('none');
    expect(chooseFold(MODEL_ROOM + 139, row(2))).toBe('more');
  });

  it('never comes up in a desktop’s window, only in a laptop’s and a tablet’s', () => {
    expect(toolsUnfolded({ width: 1440, height: 900 })).toBe(true);
    expect(toolsUnfolded({ width: 1280, height: 720 })).toBe(false);
    expect(toolsUnfolded({ width: 1024, height: 768 })).toBe(false);
  });

  it('folds only the section’s own tools where that is enough, and else everything', () => {
    expect(chooseFold(MODEL_ROOM + 140, row(3))).toBe('more');
    expect(chooseFold(MODEL_ROOM, row(3))).toBe('all');
  });
});

describe('a stage with little room', () => {
  it('is tight on a tablet held sideways and short on a laptop with a dash, but neither on a desktop', () => {
    // 1024 × 720 with the right panel and a dash of 212; 1280 × 720; 1440 × 900 between both panels, with a dash and without.
    expect(stageTight({ width: 644, height: 456 })).toBe(true);
    expect(stageShort({ width: 900, height: 456 })).toBe(true);
    expect(stageTight({ width: 740, height: 680 })).toBe(false);
    expect(stageShort({ width: 740, height: 680 })).toBe(true);
    expect(stageShort({ width: 740, height: 848 })).toBe(false);
  });

  it('has one side panel under 1200 px, which is no phone', () => {
    expect(onePanel(1024, 720)).toBe(true);
    expect(phoneLayout(1024, 720)).toBe(false);
    expect(onePanel(BOTH_PANELS, 800)).toBe(false);
    // A phone's panels are sheets, with a rule of their own.
    expect(onePanel(390, 844)).toBe(false);
  });
});

it('two boxes cross only where they share some of the screen', () => {
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
  expect(crosses(box(0, 0, 10, 10), box(9, 9, 20, 20))).toBe(true);
  expect(crosses(box(0, 0, 10, 10), box(10, 0, 20, 10))).toBe(false);
});
