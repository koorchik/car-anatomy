// What the drive says of brakes that heat (brakes plan, stage B7a): when its card comes, and what each failure of the
// pedal is called there. A hot pad and boiled fluid are two failures: the pedal stays hard in one and drops in the other.

import { describe, expect, it } from 'vitest';
import { newLiveBrakesFrame, type LiveBrakesFrame } from '../src/brakes/live.ts';
import { fadeOf, fadeText } from '../src/ui/car/drive-brakes.ts';

const brakes = (change: Partial<LiveBrakesFrame>): LiveBrakesFrame => ({ ...newLiveBrakesFrame(), fluidC: 40, boilsC: 230, ...change });

describe('the card of the brakes that fade', () => {
  it('comes once the pads have lost a noticeable part, and goes a little later than it came', () => {
    expect(fadeOf(brakes({ fade: 0.05 }), false)).toBeNull();
    expect(fadeOf(brakes({ fade: 0.12 }), false)).toBeNull();
    expect(fadeOf(brakes({ fade: 0.2 }), false)).toBe('pads');
    expect(fadeOf(brakes({ fade: 0.12 }), true)).toBe('pads');
    expect(fadeOf(brakes({ fade: 0.05 }), true)).toBeNull();
  });

  it('names boiled fluid before hot pads, and nothing on brakes kept cold', () => {
    expect(fadeOf(brakes({ fluidC: 231, fade: 0.3 }), false)).toBe('fluid');
    expect(fadeOf(brakes({ fluidC: 231, fade: 0.3, coldOnly: true }), true)).toBeNull();
  });

  it('tells the hard pedal from the dropping one, and that the driver of the lap brakes earlier only once he does', () => {
    const pads = fadeText('pads', brakes({ fade: 0.3 }), 1);
    expect(pads).toContain('70 %');
    expect(pads).toContain('Педаль тверда');
    expect(fadeText('fluid', brakes({}), 1)).toContain('педаль провалюється');
    expect(pads).not.toContain('раніше');
    expect(fadeText('pads', brakes({ fade: 0.3 }), 0.8)).toContain('80 % від плану й гальмує раніше');
  });
});
