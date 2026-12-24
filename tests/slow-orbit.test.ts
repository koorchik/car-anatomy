// The slow orbit of the stage (src/scene/slow-orbit.ts) from what the visitor does: they leave the model alone, take
// the camera, or ask their system for less motion. The pages only allow the orbit; the car pages once turned the car
// for a visitor who had asked for no motion, because each page had to remember the rule itself.

import { describe, expect, it } from 'vitest';
import { ORBIT_IDLE_MS, SlowOrbit } from '../src/scene/slow-orbit.ts';

const made = (reduced: boolean) => {
  const controls = { autoRotate: true };
  return { controls, orbit: new SlowOrbit(controls, reduced) };
};

describe('the slow orbit', () => {
  it('turns only where the page allows it, and says what the page allowed', () => {
    const { controls, orbit } = made(false);
    orbit.allow(false);
    expect([controls.autoRotate, orbit.allowed]).toEqual([false, false]);
    orbit.allow(true);
    expect([controls.autoRotate, orbit.allowed]).toEqual([true, true]);
  });

  it('never turns by itself with prefers-reduced-motion, whatever the page asks and however long the camera is left', () => {
    const { controls, orbit } = made(true);
    orbit.allow(true);
    expect(controls.autoRotate).toBe(false);
    orbit.grab();
    orbit.letGo(1);
    orbit.step(2 + ORBIT_IDLE_MS);
    expect(controls.autoRotate).toBe(false);
    // The page's own wish is kept, for a section that gives back what it found.
    expect(orbit.allowed).toBe(true);
  });

  it('follows the preference changed while the page is open', () => {
    const { controls, orbit } = made(false);
    orbit.reduce(true);
    expect(controls.autoRotate).toBe(false);
    orbit.reduce(false);
    expect(controls.autoRotate).toBe(true);
  });

  it('holds where the visitor put the camera, and goes on once it has been left alone', () => {
    const { controls, orbit } = made(false);
    orbit.grab();
    orbit.step(1e9);
    expect(controls.autoRotate).toBe(false);
    orbit.letGo(1000);
    orbit.step(1000 + ORBIT_IDLE_MS);
    expect(controls.autoRotate).toBe(false);
    orbit.step(1001 + ORBIT_IDLE_MS);
    expect(controls.autoRotate).toBe(true);
  });

  it('stands as a snapshot asks until it is let go', () => {
    const { controls, orbit } = made(false);
    orbit.letGo(1);
    orbit.hold(false);
    orbit.step(1e9);
    orbit.reduce(false);
    // A lap that closes, or a page that opens, while the page is held still.
    orbit.allow(true);
    expect(controls.autoRotate).toBe(false);
    orbit.hold(null);
    expect(controls.autoRotate).toBe(true);
  });
});
