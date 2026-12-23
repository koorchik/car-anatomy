// The heights of the dash (the plan of one layout, Dash): one of a few, so that the stage above it keeps the same size
// from page to page. A phone has one height, and its columns scroll sideways with the action column first
// (widgets.css). A page returns dashHeight(…) from Section.layout and the shell alone writes it as --dash-h: no page sets
// the property, in its styles or its code, and none measures the dash to say how tall it is.

/** None, low (a row of instruments), the usual (the engine pages), tall (charts under the instruments), px. */
export const DASH_HEIGHTS = [0, 168, 212, 300] as const;
export type DashHeight = (typeof DASH_HEIGHTS)[number];

/** The phone's one height, px. */
export const PHONE_DASH_HEIGHT = 176;

/** The dash's height for a page that asks for `height`: the phone's on a phone, none stays none. */
export function dashHeight(height: DashHeight, small: boolean): number {
  if (height === 0) return 0;
  return small ? PHONE_DASH_HEIGHT : height;
}
