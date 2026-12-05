// The name the oil page gives a car of its selection: the car and its engine in one, without saying the car twice when
// the engine's name already does. A pure module, so tests read it without the page.

const words = (name: string): string[] => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');

/**
 * The engine's name alone when it carries every word of the car's name, whatever the brackets ("Chevrolet Corvette Z06
 * (C8)" in "Chevrolet Corvette Z06 C8 LT6"); otherwise "car · engine". Whole words, not substrings: a one-letter word
 * such as the T of "911 Carrera T" is found in any name as a letter, and the Carrera T was shown as a plain Carrera.
 */
export function carEngineName(car: string, engine: string): string {
  const own = new Set(words(engine));
  return words(car).every((w) => own.has(w)) ? engine : `${car} · ${engine}`;
}
