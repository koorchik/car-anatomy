// The scene 'Regeneration' (stage B5f, src/ui/brakes/regen-*.ts): its figures are the record's of the blended braking, every
// control moves the record, the address carries it beside the other scenes' changes, the balls count the record's
// joules, and the model of the car keeps within a phone's draws and has a card for every part.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { REGEN_LEVEL_G } from '../src/brakes/blend.ts';
import { REGEN } from '../src/data/brake-regen.ts';
import { blendDuration, newBlendMoment, sampleBlend, type BlendRecord } from '../src/brakes/runs/blend-record.ts';
import { blendRunOf, type BlendRequest } from '../src/data/brake-blend.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { energyPortions, PORTION_J, progress, TRAVEL_S } from '../src/scene/brakes/energy-flow.ts';
import { partInfo, registerParts } from '../src/scene/parts-registry.ts';
import { energyShares, footN, handoverOf, regenCurves } from '../src/ui/brakes/regen-figures.ts';
import { BY_WIRE_OPTION, brakesB, pageBase, pageOptions, withOption } from '../src/ui/brakes/page-brakes.ts';
import { readChanges, writeChanges } from '../src/ui/brakes/changes.ts';
import { clampRegen, factoryRegen, padsRequest, REGEN_RANGES, regenFromQuery, regenQuery, regenRequest, type RegenSetup } from '../src/ui/brakes/regen-setup.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { drawCalls } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { BODY_PARTS } = await import('../src/scene/car/body-parts.ts');
const { RegenModel } = await import('../src/scene/brakes/regen-model.ts');
const { batteryShort, handoverHtml, regenFiguresHtml, regenLegendHtml, regenNotesHtml, schemeNote } = await import('../src/ui/brakes/regen-notes.ts');

const CAR = 'tesla-model-3-lr-awd';
const factory = factoryRegen(CAR);
/** A shorter stop, for the tests' time; nothing but its speed is changed. */
const town: RegenSetup = { ...factory, fromKmh: 60 };

/** The pedal of the page's other option. */
const wired: Pick<RegenSetup, 'brakes' | 'scheme'> = { brakes: withOption(pageBase(CAR), pageOptions(CAR).find((o) => o.id === BY_WIRE_OPTION)!), scheme: 'by-wire' };

const kept = new Map<string, BlendRecord>();
function run(request: BlendRequest): BlendRecord {
  const key = JSON.stringify(request);
  let record = kept.get(key);
  if (!record) kept.set(key, (record = blendRunOf(request).finish()));
  return record;
}
const stop = (setup: RegenSetup): BlendRecord => run(regenRequest(setup));

describe('the figures of the scene', () => {
  it('are the record of the blended braking', () => {
    const { result } = stop(factory);
    expect(result).toEqual(blendRunOf({ car: CAR, fromKmh: 100 as BlendRequest['fromKmh'], askG: 0.2 }).finish().result);
    const pads = run(padsRequest(factory));
    const html = regenFiguresHtml(stop(factory), pads, factory);
    for (const j of [result.batteryJ, result.motorJ - result.batteryJ, result.brakeJ, result.roadLoadJ]) expect(html).toContain(`${Math.round(j / 1000)} кДж`);
    expect(html).toContain(`${Math.round(result.metres)} м`);
    for (const c of [...result.surface, ...pads.result.surface]) expect(html).toContain(String(Math.round(c)));
    expect(pads.result.surface[0]).toBeGreaterThan(result.surface[0] + 50);
    // Every joule the car lost has a line, but for what rocked the body.
    const shares = energyShares(result);
    const sum = shares.battery + shares.motors + shares.pads + shares.tyres + shares.road;
    expect(Math.abs(sum / result.kineticJ - 1)).toBeLessThan(0.02);
  }, 60_000);

  it('leave no gap for a value in any of their words', () => {
    for (const change of [{}, { mode: 'motor' }, { mode: 'friction' }, wired, { soc: 1 }] as Array<Partial<RegenSetup>>) {
      const setup = { ...town, ...change };
      const record = stop(setup);
      const html = regenFiguresHtml(record, null, setup) + handoverHtml(handoverOf(record), setup) + regenLegendHtml() + regenNotesHtml() + schemeNote(setup.scheme);
      expect(html).not.toMatch(/\{\w+\}|NaN|undefined/);
    }
  }, 60_000);

  it('call the discs by the hottest they were, which a hard stop passes before its end', () => {
    const record = stop({ ...town, askG: 1, mode: 'friction' });
    const end = sampleBlend(record, blendDuration(record), newBlendMoment()).surface[0]!;
    const [front] = record.result.surface;
    expect(front).toBeGreaterThan(end + 3);
    const html = regenFiguresHtml(record, null, { ...town, askG: 1, mode: 'friction' });
    expect(html).toContain('Найбільший нагрів дисків');
    expect(html).toContain(`${Math.round(front)}\u00a0°C`);
  }, 60_000);

  it('blame the battery’s charge or its cold, whichever holds it back more', () => {
    const { battery } = REGEN[CAR]!;
    const why = (soc: number, batteryC: number): string => batteryShort(battery, { soc, batteryC });
    expect(why(1, -10)).toBe('full');
    expect(why(0.98, 25)).toBe('nearly-full');
    expect(why(0.98, 10)).toBe('nearly-full');
    expect(why(0.95, -8)).toBe('cold');
    expect(why(0.4, 0)).toBe('cold');
  });

  it('put the whole braking on the pads with a full battery, and most of it on the motors at 40 % of charge', () => {
    const half = { ...town, soc: 0.4, askG: 0.35 };
    const [some, full] = [stop(half).result, stop({ ...half, soc: 1 }).result];
    expect(some.motorJ).toBeGreaterThan(some.brakeJ);
    expect(full.batteryJ).toBeLessThan(1000);
    expect(full.brakeJ).toBeGreaterThan(2 * some.brakeJ);
    expect(footN(stop({ ...half, soc: 1 }))).toBeGreaterThan(footN(stop(half)));
  }, 60_000);

  it('show the hand-over: held level by the electronics, late under the driver’s own foot', () => {
    const own = handoverOf(stop(town))!;
    const wire = handoverOf(stop({ ...town, ...wired }))!;
    expect(own.to).toBeGreaterThan(own.from);
    expect(wire.sag).toBeLessThan(0.06);
    expect(own.sag).toBeGreaterThan(2 * wire.sag);
    // Nothing to hand over, or nobody to take it.
    expect(handoverOf(stop({ ...town, soc: 1 }))).toBeNull();
    expect(handoverOf(stop({ ...town, mode: 'motor' }))).toBeNull();
    // On ice it is the road that gives way as the pads take over, and the words blame it, not the pump. Just over what
    // these tyres hold there; at the slider's 0.1 g the anti-lock has sent the motors away long before.
    const ice: RegenSetup = { ...town, askG: 0.052, ...wired, surface: 'ice' };
    const slid = handoverOf(stop(ice))!;
    expect([own.slipping, wire.slipping, slid.slipping]).toEqual([false, false, true]);
    expect(slid.sag).toBeGreaterThan(wire.sag);
    expect(handoverHtml(slid, ice)).toContain('ABS');
    // Of the chart: the two parts at the start of the hand-over are the braking asked for.
    const curves = regenCurves(stop(town));
    const k = curves.t.findIndex((t) => t >= own.from - 0.2);
    expect(curves.motor[k]! + curves.friction[k]!).toBeCloseTo(town.askG, 2);
    expect(curves.motor[k]!).toBeLessThanOrEqual(REGEN_LEVEL_G.accelerator * 1.01);
  }, 60_000);
});

describe('the controls of the scene', () => {
  it('has none that is dead', () => {
    const base = JSON.stringify(stop(town).result);
    const changes: Array<Partial<RegenSetup>> = [{ askG: 0.3 }, { fromKmh: 70 }, { soc: 1 }, { batteryC: -8 }, { mode: 'friction' }, { mode: 'motor' }, wired, { surface: 'ice' }];
    expect(new Set(changes.flatMap((c) => Object.keys(c)))).toEqual(new Set(Object.keys(factory)));
    for (const change of changes) expect(JSON.stringify(stop({ ...town, ...change }).result), JSON.stringify(change)).not.toBe(base);
  }, 60_000);

  it('go into the address and out of it, beside the changes of the other scenes', () => {
    const setup: RegenSetup = { ...wired, askG: 0.45, fromKmh: 80, soc: 0.93, batteryC: -4, mode: 'friction', surface: 'wet' };
    const other = brakesB(setup.brakes, writeChanges(undefined, { bootKg: 100 }, { bootKg: 0 }, ['bootKg'])!)!;
    const query = regenQuery(setup, factory, other);
    expect(regenFromQuery(query as Record<string, string>, factory)).toEqual(setup);
    expect(readChanges(query.b!).bootKg).toBe(100);
    // As made: nothing of the scene is left in the address.
    expect(regenQuery(factory, factory, query.b!)).toEqual({ b: other, g: null });
    expect(regenQuery(factory, factory, undefined)).toEqual({ b: null, g: null });
  });

  it('take from a link only what the scene can play', () => {
    expect(clampRegen({ askG: 'x', soc: Number.NaN, mode: 'none', scheme: 3, surface: 'sand', batteryC: null }, factory)).toEqual(factory);
    expect(clampRegen({ askG: 9, fromKmh: 900, soc: -1, batteryC: 200 }, factory)).toMatchObject({ askG: REGEN_RANGES.askG.max, fromKmh: REGEN_RANGES.fromKmh.max, soc: 0, batteryC: REGEN_RANGES.batteryC.max });
    expect(regenFromQuery({ b: 'broken', g: 'nowhere' }, factory)).toEqual(factory);
  });
});

describe('the balls of energy', () => {
  it('count the joules of the record, each kind to its own end, and come from all the wheels that brake', () => {
    const record = stop({ ...town, askG: 0.35 });
    const portions = energyPortions(record);
    for (const [to, joules] of [['battery', record.result.batteryJ], ['disc', record.result.brakeJ]] as const) {
      const own = portions.filter((p) => p.to === to);
      expect(own.length).toBe(Math.floor(joules / PORTION_J));
      expect(new Set(own.map((p) => p.wheel)).size).toBe(4);
    }
    for (let i = 1; i < portions.length; i++) expect(portions[i]!.at).toBeGreaterThanOrEqual(portions[i - 1]!.at);
    expect(portions.at(-1)!.at).toBeLessThanOrEqual(blendDuration(record));
    const first = portions[0]!;
    expect(progress(first, first.at)).toBe(0);
    expect(progress(first, first.at + 1.01 * TRAVEL_S)).toBe(1);
  }, 60_000);
});

describe('the car of the scene', () => {
  const inputs = { car: electricCarById(CAR)!, driveline: drivelineById(CAR)! };
  const make = (phone: boolean): InstanceType<typeof RegenModel> => new RegenModel(inputs, brakesOf(CAR)!.spec, { phone });

  /** The model at a moment of a stop, as the scene feeds it. */
  function pose(model: InstanceType<typeof RegenModel>, record: BlendRecord, t: number): void {
    const m = sampleBlend(record, t, newBlendMoment());
    model.update({ distanceM: m.x, angle: m.angle, motorN: m.motorNm.map((v) => v / 0.34), padsN: m.torqueNm.map((v) => v / 0.34), motorW: [m.motorW / 2, m.motorW / 2], surface: m.surface, soc: m.soc, batteryC: -5, portions: energyPortions(record), t });
  }

  it('keeps within the draws of a phone, in every view and pulled apart', () => {
    const model = make(true);
    pose(model, stop({ ...town, askG: 0.35 }), 3);
    for (const view of ['solid', 'xray', 'mechanism'] as const)
      for (const explode of [0, 1]) {
        model.setView(view);
        model.setExplode(explode);
        expect(drawCalls(model.group) + PHONE_DRAWS.reserve, `${view} ${explode}`).toBeLessThanOrEqual(PHONE_DRAWS.budget);
      }
    model.dispose();
  }, 60_000);

  it('has a card for every part a visitor can touch, and only finite numbers in what it draws', () => {
    registerParts(BODY_PARTS);
    const model = make(false);
    pose(model, stop({ ...town, askG: 0.35 }), 3);
    const keys = new Set<string>();
    model.group.updateMatrixWorld(true);
    model.group.traverse((o) => {
      const { part, partOf } = o.userData as { part?: string; partOf?: string[] };
      for (const key of [part, ...(partOf ?? [])]) if (key) keys.add(key);
      expect(o.matrixWorld.elements.every(Number.isFinite), o.name).toBe(true);
    });
    for (const key of keys) expect(model.parts[key] ?? partInfo(key), key).toBeTruthy();
    for (const key of ['brk.disc', 'brk.caliper', 'brk.battery']) expect(keys).toContain(key);
    // The plain discs and the roads of the driveline are gone from under them.
    expect(keys).not.toContain('drv.brake-disc');
    model.dispose();
  }, 60_000);

  it('has the balls of the whole stop in the battery at its end, and room there for the longest one', () => {
    const model = make(true);
    const record = stop({ ...town, askG: 0.35 });
    pose(model, record, 0);
    expect(model.ballCount).toBe(0);
    pose(model, record, blendDuration(record) + TRAVEL_S);
    expect(model.ballCount).toBe(Math.floor(record.result.batteryJ / PORTION_J));
    // Were all of the car's energy at the highest speed to go there.
    const most = (0.5 * 2000 * (REGEN_RANGES.fromKmh.max / 3.6) ** 2) / PORTION_J;
    expect(model.slotCount).toBeGreaterThan(most);
    model.dispose();
  }, 60_000);

  it('lays the battery between the wheels, over the road and under the floor of the cabin', () => {
    const model = make(false);
    pose(model, stop({ ...town, askG: 0.35 }), 0);
    model.group.updateMatrixWorld(true);
    const pack = new THREE.Box3();
    const wheels: THREE.Box3[] = [];
    model.group.traverse((o) => {
      if (o.userData.part === 'brk.battery') pack.expandByObject(o);
      if (o.userData.part === 'drv.wheel') wheels.push(new THREE.Box3().setFromObject(o));
    });
    expect(pack.isEmpty()).toBe(false);
    expect(wheels.length).toBeGreaterThanOrEqual(4);
    for (const wheel of wheels) expect(wheel.intersectsBox(pack)).toBe(false);
    expect(pack.min.y).toBeGreaterThan(1);
    expect(pack.max.y).toBeLessThan(4);
    model.dispose();
  }, 60_000);
});
