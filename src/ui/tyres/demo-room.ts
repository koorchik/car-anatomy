// What the pages of the tyres measure of the shell's card of a demonstration, for their own drawing beside it. The room of
// the model beside the card, and the panels that give way to it, are the shell's (src/shell/demo-room.ts).

import type { SectionContext } from '../../shell/section.ts';
import { demoCardRect } from '../widgets/demo-cover.ts';

/** The card's height for demo.css, taken anew at every layout: a phone turned round breaks the words into other lines. */
export function measureDemo({ slots }: SectionContext): void {
  slots.root.style.setProperty('--ty-demo-h', `${Math.ceil(demoCardRect()?.height ?? 0)}px`);
}
