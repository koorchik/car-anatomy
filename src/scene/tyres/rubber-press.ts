// How the road presses into the tread block of the scene «Rubber» (rubber-model.ts), as a formula of the stones alone.
//
// The block slides along +Z over stones that stand still; the frame here is the block's, so the stones come from +Z and
// leave towards −Z. A stone is a paraboloid with its summit at `top`, and the block's bottom sinks to `settle` under the
// highest summit. Where a stone passes, the rubber follows it; once the stone falls away faster than the rubber comes
// back, the rubber leaves it and returns by itself, e times nearer its shape every `lag` of slide. So behind each stone,
// as the rubber goes, stays a hollow, and the stone is pushed by one flank more than by the other: that is the
// hysteresis [Michelin, The tyre: grip, p. 17]. For the paraboloid the point where the rubber lets go has a closed form,
// and several stones leave the highest of their traces.
//
// PRESS_GLSL is what the vertex shader runs and indentAt is its twin in JavaScript: tests/tyres-rubber-scene.test.ts runs
// the very text of the shader against it. Change both together. Millimetres, which are the scene's units here: the block
// is drawn a hundred times life size. Nothing here allocates but the layout of the road.

import { seeded } from '../materials.ts';

/** The road repeats after this much of it. */
export const ROAD_PERIOD = 48;
/** The block: its length along the slide and its width; the face the visitor sees is a cut at −BLOCK.width / 2. */
export const BLOCK = { length: 23, width: 12 } as const;
/** The road reaches this far across: from the cut to a little past the block. */
export const ROAD_ACROSS = { from: -BLOCK.width / 2, to: 9 } as const;
/** The bitumen between the stones, under the highest of them. */
export const BINDER = -2.6;

export interface Stone {
  readonly x: number;
  readonly z: number;
  /** Its summit; the highest of the road is 0. */
  readonly top: number;
  /** How fast it falls away from the summit: 1 / (2 · radius). */
  readonly fall: number;
}

const ROWS = 4;
const ALONG = 9;

/** The stones of a stretch of the road, the same at every visit. The first row lies in the cut, so that the visitor sees it through the middle. */
export const STONES: readonly Stone[] = (() => {
  const random = seeded(0x7a11);
  const stones: Stone[] = [];
  const pitch = ROAD_PERIOD / ALONG;
  const across = (ROAD_ACROSS.to - ROAD_ACROSS.from + 1) / (ROWS - 0.5);
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < ALONG; i++) {
      const spread = row === 0 ? 0.5 : 1.6;
      stones.push({
        x: ROAD_ACROSS.from + row * across + (random() - 0.5) * spread,
        z: (i + (row % 2) / 2 + (random() - 0.5) * 0.34) * pitch,
        // Every third one stands proud: these are the peaks cold rubber stays on.
        top: (i + row) % 3 === 0 ? -0.08 * random() : -0.3 - 1.15 * random(),
        fall: 1 / (2 * (3.1 + 1.7 * random())),
      });
    }
  }
  const highest = Math.max(...stones.map((stone) => stone.top));
  return stones.map((stone) => ({ ...stone, top: stone.top - highest }));
})();

/** How the rubber meets the road. */
export interface Press {
  /** How far the block sinks under the highest stone; 0 leaves it on the peaks. */
  settle: number;
  /** The slide over which the rubber comes back e times nearer its shape. */
  lag: number;
  /** How far the block has slid. */
  travel: number;
}

/** A trace is followed this far behind its stone, a share of the period; past it the next period's stone comes in. */
const BEHIND = 0.66;

const f = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** The shader's side: uStones (x, z, top, fall), uPress (settle, lag, travel). `held` is 1 where a stone holds the rubber up and 0 where the rubber hangs free. */
export const PRESS_GLSL = `
uniform vec4 uStones[${STONES.length}];
uniform vec3 uPress;
float indentAt(float x, float z, out float held) {
  float best = 0.0;
  held = 0.0;
  for (int i = 0; i < ${STONES.length}; i++) {
    vec4 stone = uStones[i];
    float across = x - stone.x;
    float crest = stone.z + uPress.x - stone.w * across * across;
    if (crest > 0.0) {
      float past = z - stone.y + uPress.z;
      past = past - ${f(ROAD_PERIOD)} * floor(past / ${f(ROAD_PERIOD)} + ${f(1 - BEHIND)});
      float reach = crest / stone.w;
      float leaves = sqrt(uPress.y * uPress.y + reach) - uPress.y;
      float under = min(past, leaves);
      float deep = (crest - stone.w * under * under) * exp((under - past) / uPress.y);
      if (deep > best) {
        best = deep;
        held = past > leaves ? 0.0 : 1.0;
      }
    }
  }
  return best;
}
`;

/** Written by indentAt: whether the point last asked for lies on a stone. */
export const held = { on: false };

/** The shader's twin: how far the road presses the block's bottom up at a point of it, over the plane it has settled to. */
export function indentAt(x: number, z: number, { settle, lag, travel }: Press, stones: readonly Stone[] = STONES): number {
  let best = 0;
  held.on = false;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i]!;
    const across = x - stone.x;
    const crest = stone.top + settle - stone.fall * across * across;
    if (crest <= 0) continue;
    let past = z - stone.z + travel;
    past -= ROAD_PERIOD * Math.floor(past / ROAD_PERIOD + (1 - BEHIND));
    const leaves = Math.sqrt(lag * lag + crest / stone.fall) - lag;
    const under = Math.min(past, leaves);
    const deep = (crest - stone.fall * under * under) * Math.exp((under - past) / lag);
    if (deep > best) {
      best = deep;
      held.on = past <= leaves;
    }
  }
  return best;
}

/** The road itself at a point of the block's frame: the highest stone there, or the bitumen between them. */
export function roadAt(x: number, z: number, travel = 0, stones: readonly Stone[] = STONES): number {
  let best: number = BINDER;
  for (const { x: sx, z: sz, top, fall } of stones) {
    let along = z - sz + travel;
    along -= ROAD_PERIOD * Math.round(along / ROAD_PERIOD);
    best = Math.max(best, top - fall * ((x - sx) ** 2 + along * along));
  }
  return best;
}

/** The share of the block's bottom that lies on stones, over a whole stretch of the road. Of the drawing: the page quotes no number of it. */
export function heldShare(press: Press, step = 0.6): number {
  let on = 0;
  let all = 0;
  for (let x = -BLOCK.width / 2 + step / 2; x < BLOCK.width / 2; x += step) {
    for (let z = 0; z < ROAD_PERIOD; z += step) {
      indentAt(x, z, press);
      if (held.on) on++;
      all++;
    }
  }
  return on / all;
}
