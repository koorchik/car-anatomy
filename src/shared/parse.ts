// Text from outside (an address, a control's value) to a value of a closed set or a finite number: null when it is
// none, so the caller says what stands in for it. Nothing past these functions checks again.

/** The member of the list the text names, or null. */
export const oneOf = <T extends string>(list: readonly T[], text: string | null | undefined): T | null => list.find((v) => v === text) ?? null;

/** The finite number the text is, or null: an empty text is none, though Number('') is 0. */
export function finiteNumber(text: string | null | undefined): number | null {
  if (text === null || text === undefined || text.trim() === '') return null;
  const x = Number(text);
  return Number.isFinite(x) ? x : null;
}
