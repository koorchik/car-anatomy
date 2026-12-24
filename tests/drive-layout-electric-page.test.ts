// The page «Electric four-wheel drive» without a browser (stage V8d): what its strip and its words say of the car, that
// the scenes it plays are its own, and that the article keeps to its sources.

import { describe, expect, it, vi } from 'vitest';
import { layoutRecords, hasMotors, electricRecords } from '../src/data/electric-records.ts';
import { ELECTRIC_ARTICLE } from '../src/data/drive-layouts/electric.ts';
import { cgHeightOf, scenesOf } from '../src/data/drive-layouts.ts';
import { editDriveline } from '../src/drive-layout/edit-driveline.ts';
import type { ElectricSetup } from '../src/drive-layout/edit-electric.ts';
import { ElectricTimelineRecorder } from '../src/drive-layout/electric-timeline.ts';
import { ElectricFlow } from '../src/drive-layout/electric-flow.ts';
import { planElectric } from '../src/scene/driveline/electric-plan.ts';
import { Kilowatts, Metres, NewtonMetres, Seconds } from '../src/shared/units.ts';
import type { SceneVoice } from '../src/ui/drivetrains/layout/voice.ts';
import { DRIVETRAIN_CATALOGUE } from '../src/ui/drivetrains/catalogue.ts';

vi.stubGlobal('document', { createElement: () => ({ style: {}, getContext: () => null }) });
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });

const { electricStrip, electricStripSvg } = await import('../src/ui/drivetrains/layout/electric-strip.ts');
const { drivingState } = await import('../src/ui/drivetrains/layout/electric-flow-words.ts');
const { shareText } = await import('../src/ui/drivetrains/layout/electric-figures.ts');
const { MotorVoice } = await import('../src/ui/drivetrains/layout/motor-voice.ts');
const { sceneModule } = await import('../src/ui/drivetrains/layout/scenes.ts');
const { pageLinks } = await import('../src/ui/drivetrains/layout/links.ts');
const { layoutArticleHtml } = await import('../src/ui/drivetrains/layout/article.ts');

const TESLA = 'tesla-model-3-lr-awd';
const records = electricRecords(TESLA);
const flowOf = (): ElectricFlow => new ElectricFlow(records, { cgHeightM: Metres(cgHeightOf(records.car).m) });

describe('the strip of a car with two motors', () => {
  it('takes every loss off on the way to the road, and off on the way back', () => {
    const rig = flowOf();
    rig.go(true);
    rig.advance(Seconds(4));
    const drive = electricStrip(rig.flow);
    for (const axle of drive.axles) {
      expect(axle.batteryW).toBeGreaterThan(axle.motorW);
      expect(axle.motorW).toBeGreaterThan(axle.axleW);
      expect(axle.axleW).toBeGreaterThan(0);
    }
    expect(drive.pushW).toBeGreaterThan(0);
    rig.advance(Seconds(6));
    rig.go(false);
    rig.advance(Seconds(1));
    const recover = electricStrip(rig.flow);
    expect(recover.pushW).toBeLessThan(0);
    for (const axle of recover.axles) {
      expect(axle.batteryW).toBeLessThan(0);
      // Less comes to the battery than the rotors turn into current.
      expect(Math.abs(axle.batteryW)).toBeLessThan(Math.abs(axle.motorW));
      expect(Math.abs(axle.motorW)).toBeLessThan(Math.abs(axle.axleW));
    }
    // The meter's own balance at each node, W.
    expect(recover.axles[0].batteryW + recover.axles[1].batteryW - recover.motorLossW).toBeCloseTo(recover.axles[0].motorW + recover.axles[1].motorW, 0);
  });

  it('draws the way back pale and stays inside its place', () => {
    const rig = flowOf();
    rig.go(true);
    rig.advance(Seconds(6));
    const size = { width: 420, height: 160 };
    const svg = (): string => electricStripSvg(electricStrip(rig.flow), 317e3, size, ['1', '2', '3', '4']);
    expect(svg()).not.toContain('dlp-strip-back');
    rig.go(false);
    rig.advance(Seconds(1));
    expect(svg()).toContain('dlp-strip-back');
    for (const [, x, y] of svg().matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
      expect(Number(x)).toBeGreaterThanOrEqual(0);
      expect(Number(x)).toBeLessThanOrEqual(size.width);
      expect(Number(y)).toBeLessThanOrEqual(size.height);
    }
  });
});

describe('the strip of power on a small laptop', () => {
  it('keeps each loss inside its own span: a letter takes some 6 px, and the name goes under the figure where one line is too long', () => {
    const rig = flowOf();
    rig.go(true);
    rig.advance(Seconds(3));
    for (const width of [320, 412, 480]) {
      const svg = electricStripSvg(electricStrip(rig.flow), 317e3, { width, height: 150 }, ['1', '2', '3', '4']);
      const texts = [...svg.matchAll(/<text x="([\d.]+)" y="[\d.]+" class="dlp-strip-lost"><tspan class="dlp-strip-loss">([^<]*)<\/tspan>(<tspan x[^>]*>)? ?([^<]*)/g)];
      expect(texts).toHaveLength(4);
      const xs = texts.map(([, x]) => Number(x));
      const span = xs[1]! - xs[0]!;
      for (const [, , figure, under, name] of texts) {
        const longest = under ? Math.max(figure!.length, name!.length) : `${figure} ${name}`.length;
        expect(6 * longest, `${width}: ${figure} ${name}`).toBeLessThanOrEqual(span + 3);
      }
      expect(width - 4 * span).toBeGreaterThanOrEqual(50);
    }
  });
});

describe('the words of the page', () => {
  it('says why the thrust is shared as it is', () => {
    const rig = flowOf();
    const still = shareText(rig.readings(), 'load');
    rig.apply({ ...rig.setup, grounds: ['ice', 'ice', 'dry', 'dry'] });
    rig.go(true);
    rig.advance(Seconds(1.5));
    const r = rig.readings();
    expect(r.front.limiting).toBe(true);
    expect(shareText(r, 'load')).not.toBe(shareText(r, '50:50'));
    expect(shareText(r, 'load')).not.toBe(still);
  });

  it('says what the car does: that it cannot move, that it only coasts, that the motors brake it', { timeout: 60_000 }, () => {
    const state = (rig: ElectricFlow): string => drivingState(rig.readings(), rig.setup, { going: rig.isGoing, hangs: rig.hangs, flying: false, slides: [] });
    const with_ = (change: Parameters<typeof editDriveline>[1], seconds: number, rig = flowOf()): ElectricFlow => {
      rig.apply(editDriveline(rig.setup, change, rig.stock));
      rig.go(true);
      rig.advance(Seconds(seconds));
      return rig;
    };
    expect(state(with_({ input: 0.5 }, 1))).toBe('Розганяється');
    expect(state(with_({ input: 1 }, 15))).toBe('Тримає 100 км/год');
    // A motor at 0 holds back the other in an equal split, and nothing is left where it alone drives.
    const half = with_({ input: 1, electric: { mode: '50:50', frontNm: NewtonMetres(0) } }, 2);
    expect(half.readings().v).toBeCloseTo(0, 3);
    expect(state(half)).toContain('ділить порівну');
    expect(state(with_({ input: 1, electric: { mode: 'rear', rearNm: NewtonMetres(0) } }, 2))).toContain('не дають моменту');
    expect(state(with_({ input: 1, electric: { frontNm: NewtonMetres(0), rearNm: NewtonMetres(0) } }, 2))).toContain('не дають моменту');
    expect(state(with_({ input: 1, electric: { mode: 'load', frontNm: NewtonMetres(0) } }, 2))).not.toContain('не дають');
    // Less than the tyres' rolling: the car stands with the pedal down.
    const weak = with_({ input: 1, electric: { frontNm: NewtonMetres(1), rearNm: NewtonMetres(1) } }, 2);
    expect(weak.readings().v).toBeCloseTo(0, 3);
    expect(state(weak)).toBe('Тяги бракує, щоб рушити з місця');
    // From speed: the slider and the button say the same, and a car nothing brakes is not told as braking.
    for (const release of ['slider', 'button'] as const) {
      const after = (electric: Partial<ElectricSetup>): string => {
        const rig = with_({ input: 1 }, 4);
        rig.apply(editDriveline(rig.setup, { electric, ...(release === 'slider' ? { input: 0 } : {}) }, rig.stock));
        if (release === 'button') rig.go(false);
        rig.advance(Seconds(1));
        return state(rig);
      };
      expect(after({}), release).toContain('Мотори гальмують');
      expect(after({ regenG: 0 }), release).toBe('Котиться: рекуперацію вимкнено');
      expect(after({ frontNm: NewtonMetres(0), rearNm: NewtonMetres(0) }), release).toContain('Котиться: для моторів задано');
    }
    // The motor that is to brake has both its wheels in the air: nothing slows the car, however much recovery is set.
    const hanging = with_({ input: 1 }, 4);
    hanging.apply(editDriveline(hanging.setup, { input: 0, electric: { mode: 'front' }, grounds: ['air', 'air', 'dry', 'dry'] }, hanging.stock));
    hanging.advance(Seconds(1));
    expect(-hanging.readings().ax / 9.81).toBeLessThan(0.03);
    expect(state(hanging)).toBe('Котиться: ведучим колесам бракує зчеплення, щоб гальмувати');
    expect(state(with_({ input: 0, grade: -0.1 }, 5))).toContain('стоїть на гальмах');
    // A little pedal after a lot of it: the car loses speed.
    const eased = with_({ input: 1 }, 4);
    expect(state(with_({ input: 0.05, grade: 0.05 }, 1, eased))).toContain('Сповільнюється');
  });

  it('marks the reason of the induction motor as no statement of Tesla and names no shaft between the axles', () => {
    expect(ELECTRIC_ARTICLE.car()).toContain('а не слова Tesla');
    expect(ELECTRIC_ARTICLE.lead()).toContain('між осями немає жодного вала');
    const rig = flowOf();
    const html = layoutArticleHtml({ article: ELECTRIC_ARTICLE, records, stock: rig.stock, links: pageLinks(records), compareHref: null });
    for (const figure of ['219', '147', '326', '188', '455']) expect(html).toContain(figure);
    expect(html).not.toContain('2000 об/хв');
    expect(pageLinks(records).map((l) => l.id)).toEqual(['motors', 'differential']);
  });
});

describe('the motors’ voice', () => {
  it('says both motors at the speeds they turn at, with the gears the 3D draws, at the pace of the picture', () => {
    const flow = flowOf();
    flow.go(true);
    flow.advance(Seconds(3));
    const plan = planElectric(records);
    const said: Array<{ tones: readonly unknown[]; pace: number }> = [];
    const voice = { rig: () => {}, motors: (tones: readonly unknown[], pace: number) => void said.push({ tones, pace }) } as unknown as SceneVoice;
    const motors = new MotorVoice(records.driveline, plan as never);
    motors.say(voice, flow.rig, 0.2);
    expect(said).toEqual([{ tones: motors.tones, pace: 0.2 }]);
    motors.tones.forEach((tone, a) => {
      const turns = flow.rig.motor(a as 0 | 1)!.omega / (2 * Math.PI);
      expect(turns).toBeGreaterThan(10);
      expect(tone.meshHz[0]).toBeCloseTo(plan.motors[a as 0 | 1]!.first.teeth[0] * turns, 3);
      expect(tone.coast).toBe(0);
    });
  });
});

describe('the page', () => {
  it('knows a car with motors from one with a gearbox', () => {
    expect(hasMotors(layoutRecords(TESLA))).toBe(true);
    expect(hasMotors(layoutRecords('porsche-718-cayman-gt4'))).toBe(false);
  });

  it('plays its own scenes, and the other pages theirs', () => {
    expect(scenesOf('electric')).toContain('flow');
    expect(sceneModule('flow', 'electric')?.key).toBe('flow-electric');
    expect(sceneModule('flow', 'full-time')?.key).toBe('flow-awd');
    expect(sceneModule('flow', 'mr')?.key).toBe('flow');
  });

  it('offers in each scene only the motors’ controls that act there', { timeout: 60_000 }, () => {
    const of = (scene: 'flow' | 'launch' | 'timeline') => sceneModule(scene, 'electric')!.make().motorControls;
    expect(of('flow')).toBeUndefined();
    // The K2 launch takes its motors from the record.
    expect(of('launch')).toEqual([]);
    const { stock } = flowOf();
    const others: ElectricSetup = { mode: '50:50', frontNm: NewtonMetres(100), rearNm: NewtonMetres(150), lagS: Seconds(0.05), regenG: 0.1, regenKw: Kilowatts(60) };
    const run = (electric: Partial<ElectricSetup>) => new ElectricTimelineRecorder(records, editDriveline(stock, { electric }, stock), 2, 'motor').work(() => true)!;
    const plain = run({});
    for (const key of Object.keys(others) as Array<keyof ElectricSetup>) {
      const same = run({ [key]: others[key] }).v.every((v, i) => v === plain.v[i]);
      expect(of('timeline')!.includes(key), key).toBe(!same);
    }
  });

  it('stands in the table with a motor on each axle and nothing between them', async () => {
    const { cards } = await DRIVETRAIN_CATALOGUE.table();
    const card = cards.find((c) => c.id === 'electric')!;
    expect(card.href).toBe('#/drivetrains/electric');
    expect(card.glyph!.match(/dl-g-engine/g)).toHaveLength(2);
    expect(card.numbers!.map((n) => n.value).join()).toContain('Мотор на кожній осі');
  });
});
