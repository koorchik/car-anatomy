// A small sketch of each type of brake for the table: the disc or the drum with what presses on it.

import type { BrakePageId } from '../../data/brake-links.ts';

const DISC = '<path class="brk-g-disc" d="M33 6h6v60h-6z"/>';
const PADS = '<path class="brk-g-pad" d="M28 11h5v18h-5zM39 11h5v18h-5z"/>';

const SKETCH: Readonly<Record<BrakePageId, string>> = {
  // A block over the disc with a piston on either side.
  fixed: `<path class="brk-g-body" d="M14 3h44v32H46V8H26v27H14z"/>${DISC}${PADS}<path class="brk-g-force" d="M17 20h9M55 20h-9"/>`,
  // One piston; the fist slides on its pin and brings the other pad.
  floating: `<path class="brk-g-body" d="M10 3h44v32h-8V8H28v27H10z"/>${DISC}${PADS}<path class="brk-g-force" d="M13 20h13"/><path d="M6 40h36M10 36v8M20 36v8"/>`,
  drum: '<circle class="brk-g-disc" cx="36" cy="36" r="30"/><path class="brk-g-pad" d="M33 11a25 25 0 0 0 0 50l0-6a19 19 0 0 1 0-38zM39 11a25 25 0 0 1 0 50l0-6a19 19 0 0 0 0-38z"/><path class="brk-g-force" d="M34 16h-9M38 16h9"/>',
  // The motor on the shaft, with its field, and the disc beside it.
  blended: '<path class="brk-g-disc" d="M52 10h6v52h-6z"/><path class="brk-g-pad" d="M47 14h5v14h-5zM58 14h5v14h-5z"/><circle class="brk-g-body" cx="22" cy="36" r="16"/><path d="M38 36h14"/><path class="brk-g-force" d="M24 25l-7 12h9l-6 11"/>',
};

export const brakeGlyph = (id: BrakePageId): string => `<svg class="brk-glyph" viewBox="0 0 72 72" aria-hidden="true">${SKETCH[id]}</svg>`;
