// The keys named in the middle of a sentence: «press the gas (space)». On a screen worked by touch there is no
// keyboard, so the sentence goes without them, and so do the caps printed on pedals and buttons. The text keeps a
// place for each key ({start}, {gas}…) and stays one string in every language. Pure but for the pointer's question, so
// the tests in Node, which have no pointer, read the sentences with their keys.

import { keyCap } from './key-help.ts';

/** Whether the screen is worked by a finger: a phone or a tablet without a mouse. */
export const touchScreen = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

/** A key by its code (`KeyS`, `Space`) after a word: ' (S)', or nothing on a touch screen. */
export function keyNote(code: string, touch = touchScreen()): string {
  if (touch) return '';
  const cap = keyCap(code);
  // A letter as printed on its key, a word (Space) in the middle of the sentence.
  return ` (${cap.length === 1 ? cap : cap.toLocaleLowerCase()})`;
}

/** The cap printed on a pedal or a button: 'B', or nothing on a touch screen. */
export const keyMark = (code: string, touch = touchScreen()): string => (touch ? '' : keyCap(code));

/** The keys of a car's dash for t(): the start, the gas, the brake, the clutch, neutral and the run 0–100–0. */
export const dashKeys = (touch = touchScreen()): Record<'start' | 'gas' | 'brake' | 'clutch' | 'neutral' | 'launch', string> => ({
  start: keyNote('KeyS', touch),
  gas: keyNote('Space', touch),
  brake: keyNote('KeyB', touch),
  clutch: keyNote('KeyC', touch),
  neutral: keyNote('KeyN', touch),
  launch: keyNote('KeyL', touch),
});
