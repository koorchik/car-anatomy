// The loudness of an engine from the designer. The catalogue's engines were set to one level offline; a design has no
// figure of its own until it is measured, and a page that plays it before that must not fall back on the synth's
// default: that default is a jump of the volume while the visitor moves a slider, and on the pages of a car or a
// gearbox, which measured nothing, it used to stay for good.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EngineSynth, synthConfig } from '../src/audio/synth.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { engineById } from '../src/data/engines.ts';
import type { DesignPatch } from '../src/designer/design.ts';
import { hasLevel, levelSteps, levelWhenIdle } from '../src/designer/engine-level.ts';
import { measureTrim } from '../src/designer/loudness.ts';
import { ODD_PRESETS, designFromSpec } from '../src/designer/presets.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { buildEngine, type Engine } from '../src/engine/kinematics.ts';
import { Hertz, Millimetres } from '../src/shared/units.ts';

const RATE = 24000;

/** Loudness of the engine as the page plays it, held at a share of its revs, dB. */
function heldDb(engine: Engine, share: number, pedal: number): number {
  const synth = new EngineSynth(synthConfig(engine), Hertz(RATE));
  const rpm = share * engine.spec.redlineRpm;
  Object.assign(synth.sim, { state: 'running', rpm, load: pedal, pedal, lockedRpm: rpm });
  const left = new Float32Array(256);
  const right = new Float32Array(256);
  let sum = 0;
  for (let block = 0; block < 60; block++) {
    synth.process(left, right);
    if (block >= 25) for (let i = 0; i < left.length; i++) sum += left[i]! ** 2 + right[i]! ** 2;
  }
  return 10 * Math.log10(sum / (35 * 512));
}

/** Driven briskly and flat out, as the catalogue's engines are compared. */
const heardDb = (engine: Engine): number => (heldDb(engine, 0.55, 0.7) + heldDb(engine, 0.85, 1)) / 2;

function levelled(engine: Engine): Engine {
  const steps = levelSteps(engine);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** The quietest and the loudest a listener would call the same volume: a few dB either way, as in the catalogue. */
const SAME_DB = 3;
const reference = heardDb(buildEngine(engineById('i4')!));

describe('an engine from the designer on another section\'s page', () => {
  it('sounds as loud as the catalogue\'s, whatever engine it is', () => {
    let worst = 0;
    // The loudest, the quietest and the oddest of them.
    for (const preset of ODD_PRESETS.filter((p) => ['big-single', 'tiny-v12', 'turbo-diesel-twin', 'mega-rotary'].includes(p.id))) {
      const design = { ...preset.design(), factory: null };
      const plain = buildEngine(designToSpec(design, evaluate(design)));
      expect(hasLevel(plain), preset.id).toBe(false);
      worst = Math.max(worst, Math.abs(heardDb(plain) - reference));
      expect(Math.abs(heardDb(levelled(plain)) - reference), preset.id).toBeLessThan(SAME_DB);
    }
    // The synth's default is off by more than that on some of them.
    expect(worst).toBeGreaterThan(SAME_DB);
  }, 60_000);

  it('keeps an engine that has its level as it is: a catalogue one and a factory copy of it', () => {
    const engine = buildEngine(engineById('i4')!);
    expect(levelled(engine)).toBe(engine);
    const design = designFromSpec(engineById('i4')!);
    const copy = buildEngine(designToSpec(design, evaluate(design)));
    expect(levelled(copy)).toBe(copy);
  });

  it('on a page that plays it already it is measured in idle time, once: the same sound again has its level at once', () => {
    const design = { ...ODD_PRESETS.find((p) => p.id === 'big-single')!.design(), factory: null, bore: Millimetres(101.5) };
    const engine = buildEngine(designToSpec(design, evaluate(design)));
    const trims: number[] = [];
    const queue: Array<() => boolean> = [];
    const play = (played = true): void => levelWhenIdle(engine, (step) => queue.push(step), () => played, (e, trim) => {
      expect(hasLevel(e)).toBe(true);
      trims.push(trim);
    });
    play();
    expect(trims).toEqual([]);
    while (queue.length) if (queue[0]!()) queue.shift();
    expect(trims).toEqual([measureTrim(engine.spec)]);
    play();
    expect([trims.length, queue.length]).toEqual([2, 0]);
    // Another engine has come on meanwhile: nothing is said of this one.
    play(false);
    expect([trims.length, queue.length]).toEqual([2, 0]);
  }, 60_000);

  it('comes levelled into a car\'s drive, in no longer pieces than the rest of it', () => {
    const own = { ...designFromSpec(engineById('i4/civic-type-r-k20c1')!), factory: null, boostBar: 1.2 };
    const drive = driveOf(resolveBuild({ donor: 'civic-type-r-fk8', engine: { design: own } }));
    expect(hasLevel(drive.engine)).toBe(true);
    expect(Math.abs(heardDb(drive.engine) - heardDb(buildEngine(engineById('i4/civic-type-r-k20c1')!)))).toBeLessThan(SAME_DB);
  }, 60_000);
});

describe('the designer\'s page', () => {
  /** An element of any kind, which takes whatever is done to it. */
  const element = (): unknown => {
    const own: Record<string | symbol, unknown> = { value: '', textContent: '', children: [], [Symbol.iterator]: function* () { /* no children */ } };
    return new Proxy(() => undefined, {
      get: (_t, key) => (key in own ? own[key] : key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : (own[key] = element())),
      set: (_t, key, value) => ((own[key] = value), true),
      apply: () => element(),
    });
  };

  beforeAll(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', element());
    vi.stubGlobal('window', globalThis);
    // The design's address hears the end of a gesture from the window (design-address.ts).
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
    });
    vi.stubGlobal('location', { hash: '#/designer' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('requestAnimationFrame', () => 0);
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The loudness the engine is given, with its design or once it is measured. */
  type Played = { by: 'design' | 'measure'; trim: number };
  async function page(): Promise<{ p: import('../src/ui/designer/designer-page.ts').DesignerPage; played: Played[]; distress: number[] }> {
    const { DesignerPage } = await import('../src/ui/designer/designer-page.ts');
    const played: Played[] = [];
    const distress: number[] = [];
    const p = new DesignerPage({
      showEngine: () => undefined, sameShape: () => undefined, heading: () => undefined, wreck: () => undefined, zones: () => undefined, showFailure: () => undefined, showParams: () => undefined,
      // No test here puts the engine into a car, so the card is never written.
      carCard: () => { throw new Error('no status card in Node'); },
      soundEngine: (engine) => played.push({ by: 'design', trim: synthConfig(engine).trim }),
      setTrim: (trim) => played.push({ by: 'measure', trim }),
      health: (_share, _suffering, d) => distress.push(d),
    });
    return { p, played, distress };
  }
  /** What the panel does when the visitor moves a control. */
  const edit = (p: object, patch: DesignPatch): void => (p as { apply(patch: DesignPatch): void }).apply(patch);

  it('keeps the volume through an edit, and moves it only to the measured one', async () => {
    const { p, played } = await page();
    p.enter(designFromSpec(engineById('v12')!));
    let last = played.at(-1)!.trim;
    played.length = 0;
    const compression = p.current.compression;
    for (let k = 1; k <= 3; k++) {
      edit(p, { compression: compression - 0.4 * k });
      vi.advanceTimersByTime(4000);
    }
    expect(played.map((x) => x.by)).toEqual(['design', 'measure', 'design', 'measure', 'design', 'measure']);
    for (const { by, trim } of played) {
      if (by === 'design') expect(trim).toBe(last);
      last = trim;
    }
    p.leave();
  }, 60_000);

  it('takes the rattle of a worn engine away with it when it is left', async () => {
    const { p, distress } = await page();
    p.enter({ ...ODD_PRESETS[0]!.design(), factory: null });
    // Just short of the revs that would break it.
    const { failureRpm } = (p as unknown as { reliability: { failureRpm: number } }).reliability;
    p.frame(0.98 * failureRpm, true, 1, 0.01);
    expect(distress.at(-1)).toBeGreaterThan(0);
    p.leave();
    expect(distress.at(-1)).toBe(0);
  }, 60_000);
});
