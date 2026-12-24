// The gearbox's step asks to compare how fast the engine and the wheels turn, so both turn in its picture
// (src/ui/how/turn-dials.ts): over the ends of the shafts, clear of the title and of each other, each at its own angle.
// And the views a step refuses (src/ui/how/page.ts): those that show nothing of what it speaks of.

import { describe, expect, it } from 'vitest';
import { armSeen, dialPlace, dialRadius, markArc, type DialRoom } from '../src/ui/how/turn-dials.ts';
import { refusedViews } from '../src/ui/how/page.ts';
import { HOW_STEP_IDS } from '../src/ui/how/steps.ts';

describe('the dials of the gearbox', () => {
  // The picture beside the card at 1440x900, over the sheet at 390x844 and at 360x640, with the shafts' ends as drawn there.
  const pictures: Array<{ name: string; room: DialRoom; wheel: { x: number; y: number }; engine: { x: number; y: number } }> = [
    { name: '1440x900', room: { left: 378, right: 1440, top: 208, bottom: 900 }, wheel: { x: 640, y: 470 }, engine: { x: 1168, y: 458 } },
    { name: '390x844', room: { left: 0, right: 390, top: 80, bottom: 360 }, wheel: { x: 92, y: 245 }, engine: { x: 293, y: 238 } },
    { name: '360x640', room: { left: 0, right: 360, top: 75, bottom: 258 }, wheel: { x: 112, y: 192 }, engine: { x: 243, y: 190 } },
  ];
  it.each(pictures)('stand inside the picture at $name, over the shafts and apart', ({ room, wheel, engine }) => {
    const r = dialRadius(room);
    const at = { wheel: dialPlace(wheel, -1, r, room), engine: dialPlace(engine, 1, r, room) };
    for (const [id, end] of Object.entries({ wheel, engine }) as Array<['wheel' | 'engine', typeof wheel]>) {
      expect(at[id].x - r).toBeGreaterThanOrEqual(room.left);
      expect(at[id].x + r).toBeLessThanOrEqual(room.right);
      expect(at[id].y - r).toBeGreaterThanOrEqual(room.top);
      // The name under the dial still clears the shaft.
      expect(at[id].y + r + 18).toBeLessThan(end.y);
    }
    expect(at.engine.x - at.wheel.x).toBeGreaterThan(3 * r);
  });

  it('draw a mark out the more the faster it turns, and lose the arm that is only a blur', () => {
    // In first gear at the step's speed the wheel turns about once in a second and the engine twelve times.
    const [wheel, engine] = [400, 12.1 * 400];
    expect(markArc(engine)).toBeGreaterThan(4 * markArc(wheel));
    expect(markArc(1e6)).toBeLessThan(360);
    expect([armSeen(wheel), armSeen(engine) < 0.3]).toEqual([1, true]);
  });
});

describe('the views of a step', () => {
  it('refuse the closed car where the part told of is inside it, and the bare mechanism where a wheel is', () => {
    const refused = Object.fromEntries(HOW_STEP_IDS.map((id) => [id, Object.keys(refusedViews(id))]));
    expect(refused).toEqual({
      fuel: ['solid'],
      piston: ['solid'],
      crank: ['solid'],
      clutch: ['solid'],
      gears: ['solid'],
      differential: ['solid', 'mechanism'],
      tyre: ['mechanism'],
      spring: [],
      brakes: ['mechanism'],
      whole: [],
    });
  });
});
