// What the drive says of brakes that heat (brakes plan, stage B7a): when its card comes, and what each failure of the
// pedal is called there. A hot pad and boiled fluid are two failures: the pedal stays hard in one and drops in the other.

import { describe, expect, it } from 'vitest';
import { newLiveBrakesFrame, type LiveBrakesFrame } from '../src/brakes/live.ts';
import type { Celsius } from '../src/brakes/units.ts';
import { fadeOf, fadeText, keptFade } from '../src/ui/car/drive-brakes.ts';

const brakes = (change: Partial<LiveBrakesFrame>): LiveBrakesFrame => ({ ...newLiveBrakesFrame(), fluidC: 40 as Celsius, boilsC: 230 as Celsius, ...change });

describe('the card of the brakes that fade', () => {
  it('comes once the pads have lost a noticeable part, and goes a little later than it came', () => {
    const b = brakes({});
    expect(fadeOf(b, 0.05, false)).toBeNull();
    expect(fadeOf(b, 0.12, false)).toBeNull();
    expect(fadeOf(b, 0.2, false)).toBe('pads');
    expect(fadeOf(b, 0.12, true)).toBe('pads');
    expect(fadeOf(b, 0.05, true)).toBeNull();
  });

  it('stays from one bend to the next, though the faces cool between them, and goes once the car has not braked for long', () => {
    // A lap: every 12 s a braking of 2 s that takes 18 % off the pads, 4 % while they run free.
    let fade = 0;
    let up = false;
    let changes = 0;
    const drive = (seconds: number, lost: (t: number) => number): void => {
      for (let t = 0; t < seconds; t += 0.2) {
        const b = brakes({ fade: lost(t) });
        fade = keptFade(fade, b, 0.2);
        const now = fadeOf(b, fade, up) !== null;
        if (now !== up) changes++;
        up = now;
      }
    };
    drive(90, (t) => (t % 12 < 2 ? 0.18 : 0.04));
    expect(changes).toBe(1);
    expect(up).toBe(true);
    drive(40, () => 0.03);
    expect(up).toBe(false);
    // Another car's clock starts anew, and brakes put back cold have nothing to remember.
    expect(keptFade(0.3, brakes({ fade: 0.01 }), -50)).toBe(0.01);
    expect(keptFade(0.3, brakes({ coldOnly: true }), 0.2)).toBe(0);
  });

  it('names boiled fluid before hot pads, and nothing on brakes kept cold', () => {
    expect(fadeOf(brakes({ fluidC: 231 as Celsius }), 0.3, false)).toBe('fluid');
    expect(fadeOf(brakes({ fluidC: 231 as Celsius, coldOnly: true }), 0.3, true)).toBeNull();
  });

  it('tells the hard pedal from the dropping one, and that the driver of the lap brakes earlier only once he does', () => {
    const pads = fadeText('pads', 0.3, 1);
    expect(pads).toContain('70 %');
    expect(pads).toContain('Педаль тверда');
    expect(fadeText('fluid', 0, 1)).toContain('педаль провалюється');
    expect(pads).not.toContain('раніше');
    expect(fadeText('pads', 0.3, 0.8)).toContain('80 % запланованого й гальмує раніше');
  });
});
