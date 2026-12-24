// Where a page of the section frames its 3D beside the shell's card of a demonstration, together with what the page
// itself keeps free of the model.

import type { PanelSizes, SectionContext, Viewport } from '../../shell/section.ts';
import { demoCardCover, demoModelCover } from '../widgets/demo-cover.ts';

type Cover = NonNullable<PanelSizes['cover']>;
export const LEFT_PX = 320;

/** `own` with the card's room taken too; `own` alone while the card is closed. */
export function besideDemo({ panels, slots }: SectionContext, { height, small }: Viewport, own: Cover | undefined): Cover | undefined {
  const card: Cover | null | undefined = small
    ? demoModelCover(slots.title.parent.getBoundingClientRect().bottom, height)
    : demoCardCover(panels.isOpen('left') ? LEFT_PX : 0, false).cover;
  if (!card) return own;
  const both: Cover = { ...own, ...card };
  // On a phone the card is a sheet: what the page keeps over the dash lies under it or above it, whichever is higher.
  if (card.bottom !== undefined) both.bottom = Math.max(card.bottom, own?.bottom ?? 0);
  if (card.top !== undefined) both.top = Math.max(card.top, own?.top ?? 0);
  return both;
}
