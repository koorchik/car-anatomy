// The other cars of the coupling and centre pages (stage W7): both Audi Q5 and the Porsche Macan. Every scene their pages
// have open is played here on them without a page, and its words are held to the run they come from: a caption with the
// page's own car in it, or with that car's figures, fails.

import { describe, expect, it } from 'vitest';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { cgHeightOf, DRIVE_SCENES, LAYOUT_CARS, layoutPage, LAYOUT_PAGES, OTHER_GENERATION, pageOfCar, sceneOff, scenesOf, setAgainst, type SceneId } from '../src/data/drive-layouts.ts';
import { PAIR_CARS, presetOf } from '../src/data/driveline-pairs.ts';
import { buildTwoAxleDrive, drivelineRecords } from '../src/data/driveline-drive.ts';
import { k2RampIndex, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { FOUR_CLUTCHES, fourStockOf, TwoAxleFlow } from '../src/drive-layout/awd-flow.ts';
import { CORNER_STOCK, understeerChange } from '../src/drive-layout/corner.ts';
import { lagMark, recordTimeline, TIMELINE_STEPS, timelineFacts, type TimelineCar } from '../src/drive-layout/coupling-timeline.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { nominalSplit } from '../src/drive-layout/edit-awd.ts';
import { editDriveline } from '../src/drive-layout/edit-driveline.ts';
import type { K2Record } from '../src/drive-layout/k2-record.ts';
import { RAMP_STEPS, rampSetting, type RampStep } from '../src/drive-layout/ramp.ts';
import { RampPose } from '../src/drive-layout/ramp-pose.ts';
import { AwdRig, iceLimitGrade, ownShareRange } from '../src/drivetrain/awd-rig.ts';
import { LAYOUT_ROWS, layoutHref, layoutOfRoute, pairHref } from '../src/ui/drivetrains/pages.ts';
import { DRIVETRAIN_CATALOGUE } from '../src/ui/drivetrains/catalogue.ts';
import type { OpenLayoutId } from '../src/ui/drivetrains/open-layouts.ts';
import { layoutArticleHtml } from '../src/ui/drivetrains/layout/article.ts';
import { applyAwdScene, EDL, stepsOf, type AwdDemoControls, type AwdDemoStep } from '../src/ui/drivetrains/layout/awd-steps.ts';
import { cornerRace, cornerSteps } from '../src/ui/drivetrains/layout/corner-race.ts';
import { launchRaceOf, launchSteps, stockFigures, variantsToM } from '../src/ui/drivetrains/layout/launch-race.ts';
import { rampCaption } from '../src/ui/drivetrains/layout/ramp-words.ts';
import { linksIn } from './source-links-in.ts';
import { pageLinks } from '../src/ui/drivetrains/layout/links.ts';
import { sceneModule } from '../src/ui/drivetrains/layout/scenes.ts';
import { choicesOf, comparedWith, stepOff, stepResult, stepText } from '../src/ui/drivetrains/layout/timeline-words.ts';
import { k2RaceRequests, k2RaceRuns } from '../src/ui/drivetrains/k2-race.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { frontShareNote } from '../src/ui/drivetrains/figure-notes.ts';
import { esc, num, pct, splitLabel } from '../src/ui/drivetrains/words.ts';
import { parseRoute } from '../src/shell/routes.ts';
import type { Shoe } from '../src/tyres/shoes.ts';
import { carOfLayoutPath, layoutPathOf } from '../src/vehicle/car-systems.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Metres, NewtonMetresPerRad, Seconds, Watts } from '../src/shared/units.ts';

const Q5_8R = 'audi-q5-8r';
const Q5_FY = 'audi-q5-fy';
const MACAN = 'porsche-macan-95b';
const VARIANTS = LAYOUT_PAGES.flatMap((p) => p.variants.map((car) => ({ page: p.id as OpenLayoutId, car })));
/** Whole-car runs on a busy machine. */
const RUNS = { timeout: 180_000 };

const kept = new Map<string, K2Record>();
const recordOf = (r: K2Request): K2Record => {
  const key = k2Key(r);
  if (!kept.has(key)) kept.set(key, k2RunOf(r).finish());
  return kept.get(key)!;
};
const setOf = (id: BodyCarId) => {
  const records = drivelineRecords(id);
  const cgHeightM = cgHeightOf(records.car).m;
  return { records, cgHeightM, stock: fourStockOf(records, Metres(cgHeightM), centreLevelsOf(id)) };
};
const words = (text: string): void => expect(text).not.toMatch(/^$|NaN|undefined|Infinity|\{/);
/** No other car's name in it: the page's own above all. */
const about = (text: string, car: BodyCarId): void => {
  words(text);
  for (const name of ['STI', 'Subaru', 'Yaris', 'Toyota', '41:59', 'DCCD']) expect(text, `${car}: ${text}`).not.toContain(name);
};

describe('the other cars of the pages', () => {
  it('are the two Q5 and the Macan, each on the page of its layout', () => {
    expect(VARIANTS).toEqual([{ page: 'centre-lsd', car: Q5_8R }, { page: 'hang-on', car: Q5_FY }, { page: 'hang-on-rear', car: MACAN }]);
  });

  it.each(VARIANTS)('$car: its address, its chip, its card and the links of the rest of the site agree', async ({ page, car }) => {
    const href = layoutHref(page, car);
    expect(href).toBe(`#/drivetrains/${page}/${car}`);
    const route = parseRoute(href);
    expect(layoutOfRoute(route)).toEqual({ id: page, car });
    expect(DRIVETRAIN_CATALOGUE.locate(route)).toEqual({ item: page, variant: car });
    expect(layoutPathOf(car)).toEqual(route.path);
    expect(carOfLayoutPath(route.path)).toBe(car);
    expect(carOfLayoutPath([page])).toBe(layoutPage(page)!.car);
    const { variants } = DRIVETRAIN_CATALOGUE.items().find((i) => i.id === page)!;
    expect(variants.map((v) => v.href)).toEqual([layoutHref(page), href]);
    const card = (await DRIVETRAIN_CATALOGUE.table()).cards.find((c) => c.id === page)!;
    expect(card.links!.map((l) => l.href)).toContain(href);
  });

  it('play every scene of their page or say why one of them cannot', () => {
    for (const { page, car } of VARIANTS) {
      const off = scenesOf(page).filter((s) => sceneOff(s, car) !== null);
      expect(off, car).toEqual(car === Q5_8R ? ['split'] : []);
      expect(sceneOff(scenesOf(page)[0]!, car)).toBeNull();
      for (const s of scenesOf(page)) {
        expect(sceneModule(s, page), `${car} ${s}`).toBeDefined();
        expect(sceneOff(s, layoutPage(page)!.car)).toBeNull();
      }
    }
    // A row names cars of its own pages only.
    for (const { shown, off } of DRIVE_SCENES) for (const car of Object.keys(off ?? {})) expect(shown).toContain(pageOfCar(car as BodyCarId)!.id);
  });
});

describe('the article on another car of the page', () => {
  it.each(VARIANTS)('$car: the car speaks first, and the layout after it as it is', async ({ page, car }) => {
    const { records, stock } = setOf(car);
    const article = await LAYOUT_ROWS[page].article();
    const own = article.variants![car]!;
    const html = layoutArticleHtml({ article, records, stock, links: pageLinks(records), compareHref: null });
    words(html);
    expect(html).toContain(own.car());
    expect(html).toContain(own.verify());
    // The page's own car says nothing of itself here: its page is linked instead.
    expect(html).not.toContain(article.car());
    expect(html).not.toContain(article.verify());
    expect(html.indexOf(own.verify())).toBeLessThan(html.indexOf(article.lead()));
    expect(html).toContain(`href="${layoutHref(page)}"`);
    for (const url of linksIn([...own.sources, ...article.sources])) expect(html).toContain(esc(url));
    expect(html).toContain(pairHref(car, setAgainst(car)[0]!));
    const other = OTHER_GENERATION[car];
    if (other) expect(html).toContain(`href="${layoutHref(pageOfCar(other)!.id, other)}"`);
    else expect(html).not.toContain('Те саме авто, інша схема');
    // On the page's own car the article is as it was, but for the cars it is set against.
    const mine = setOf(layoutPage(page)!.car);
    const plain = layoutArticleHtml({ article, records: mine.records, stock: mine.stock, links: [], compareHref: null });
    expect(plain).toContain(article.car());
    expect(plain).not.toContain(own.car());
  });

  it('names no figure the records do not have', () => {
    const [q5, fy, macan] = ([Q5_8R, Q5_FY, MACAN] as const).map((id) => drivelineRecords(id).driveline);
    const texts = (id: BodyCarId, page: OpenLayoutId) => LAYOUT_ROWS[page].article().then((a) => `${a.variants![id]!.car()} ${a.variants![id]!.verify()}`);
    return Promise.all([texts(Q5_8R, 'centre-lsd'), texts(Q5_FY, 'hang-on'), texts(MACAN, 'hang-on-rear')]).then(([a, b, c]) => {
      if (q5!.link?.kind !== 'centre' || fy!.link?.kind !== 'coupling' || macan!.link?.kind !== 'coupling') throw new Error('another link');
      const [least, most] = ownShareRange(q5!.link.centre);
      expect(a).toContain(`${splitLabel(q5!.link.centre.frontShare)} у звичайному русі`);
      expect(a).toContain(`до ${pct(most)} % моменту вперед або до ${pct(1 - least)} % назад`);
      expect(a).toContain(num(q5!.front!.finalDrive!.ratio, 2));
      expect(b).toContain(`${num(fy!.link.coupling.maxNm)} Н·м`);
      expect(b).toContain(`запізнення ${num(fy!.link.coupling.lagS, 2)} с`);
      expect(b).toContain(num(fy!.front!.finalDrive!.ratio, 3));
      expect(c).toContain(`${num(macan!.link.coupling.maxNm)} Н·м`);
      expect(c).toContain(num(macan!.front!.finalDrive!.ratio, 3));
      const { published, body } = carBodyById(MACAN)!;
      expect(c).toContain(`${num(published.zeroTo100S!, 1)} с`);
      expect(c).toContain(`${num(published.quicker!.zeroTo100S, 1)} с`);
      expect(c).toContain(`${num(100 * body.frontShare, 1)} %`);
    });
  });

  it('calls a share a magazine weighed neither an estimate nor the maker’s', async () => {
    const magazine = LAYOUT_CARS[MACAN]!.weighedBy!;
    expect(frontShareNote(carBodyById(MACAN)!, 0, 0)).toContain(magazine);
    expect((await LAYOUT_ROWS['hang-on-rear'].article()).variants![MACAN]!.verify()).toContain(magazine);
    for (const id of [Q5_8R, Q5_FY] as const) expect(frontShareNote(carBodyById(id)!, 0, 0), id).toContain('не від виробника');
  });

  it('sets every two-axle car beside one it can stand with, by a ready pair where there is one', () => {
    for (const { group, car, variants } of LAYOUT_PAGES) {
      if (group !== 'awd') continue;
      for (const id of [car, ...variants]) {
        for (const other of setAgainst(id)) {
          expect(PAIR_CARS).toContain(other);
          expect(other).not.toBe(id);
        }
        expect(PAIR_CARS, id).toContain(id);
      }
    }
    expect(presetOf(Q5_FY, setAgainst(Q5_FY)[0]!)?.id).toBe('driven-axle');
    expect(presetOf(Q5_8R, setAgainst(Q5_8R)[0]!)?.id).toBe('centre-or-clutch');
  });
});

describe('the power flow', () => {
  const flowOf = (id: BodyCarId, input: number): TwoAxleFlow => {
    const { records, cgHeightM, stock } = setOf(id);
    const flow = new TwoAxleFlow(records, { cgHeightM: Metres(cgHeightM), levels: null });
    flow.apply(editDriveline(stock, { input, grade: 0 }, stock));
    flow.go(true);
    return flow;
  };
  const run = (flow: TwoAxleFlow, s: number): void => {
    for (let i = 0; i < 60 * s; i++) flow.advance(Seconds(1 / 60));
  };

  const heard = (flow: TwoAxleFlow): { power: number[] } => ({ power: Object.values<number | ArrayLike<number>>({ ...flow.flow }).flatMap((v) => (typeof v === 'number' ? [v] : Array.from(v))) });

  it.each(VARIANTS)('$car pulls away, and the picture has the state of its own link', ({ car }) => {
    const flow = flowOf(car, 0.5);
    run(flow, 2);
    expect(flow.readings().v).toBeGreaterThan(1);
    const pose = newDrivelineFrame();
    flow.frame(pose);
    expect(pose.mode).toBe(car === Q5_8R ? 'self-locking' : 'coupling');
    expect(pose.decoupled ?? false).toBe(false);
    // Their clutches are parts of the gearbox, and the meter still tells them from what stands between the axles.
    const { power } = heard(flow);
    for (const w of power) expect(w).not.toBeNaN();
    const f = flow.flow;
    const out = f.clutchW + f.gearboxW + f.finalDriveW + f.centreW + f.deviceW + f.wheelW.reduce((s, w) => s + w, 0) + f.storedW;
    expect(Math.abs(f.engineW - out)).toBeLessThan(1);
    expect(Math.abs(f.centreW)).toBeLessThan(0.05 * f.engineW);
    expect(Math.abs(f.storedW)).toBeLessThan(0.1 * f.engineW);
    expect(flow.readings().clutchSlips).toBe(false);
    if (car === Q5_8R) expect(nominalSplit(flow.setup.four!)).toBe(0.4);
  });

  it('only the second Q5 has a rear axle to disconnect', () => {
    for (const { car } of VARIANTS) expect(flowOf(car, 0.5).rig.axleApart, car).toBe(car === Q5_FY ? false : null);
    expect(flowOf('toyota-gr-yaris', 0.5).rig.axleApart).toBeNull();
  });

  it('the switch shows what the control does and holds the axle against it, either way, until it is given back', () => {
    const light = flowOf(Q5_FY, 0.1);
    const { rig } = light;
    const pose = newDrivelineFrame();
    run(light, 4);
    expect(rig.axleApart).toBe(true);
    light.frame(pose);
    expect(pose.decoupled).toBe(true);
    rig.setAxleHold('joined');
    run(light, 2);
    expect(rig.axleApart).toBe(false);
    // What the visitor changes on the panel or the road builds the rig anew, and the hand stays on the switch.
    light.apply({ ...light.setup, grounds: ['ice', 'ice', 'dry', 'dry'] });
    light.restart();
    run(light, 3);
    expect(rig.axleApart).toBe(false);
    rig.setAxleHold(null);
    light.apply({ ...light.setup, grounds: ['dry', 'dry', 'dry', 'dry'] });
    light.restart();
    light.go(true);
    run(light, 4);
    expect(rig.axleApart).toBe(true);
    // The other way: torque for both axles, and only the front one gets it.
    const hard = flowOf(Q5_FY, 0.6);
    hard.rig.setAxleHold('apart');
    run(hard, 1.5);
    expect(hard.rig.axleApart).toBe(true);
    expect(Math.abs(hard.readings().rearNm)).toBeLessThan(5);
  });
});

describe('the start and the gas in a turn on the first Q5', () => {
  it('every step of the start reads the runs of the Q5', RUNS, () => {
    for (const step of launchSteps(Q5_8R)) {
      const race = launchRaceOf(Q5_8R, step.surface, stockFigures(carBodyById(Q5_8R)!));
      const runs = k2RaceRuns(race, k2RaceRequests(race, Metres(variantsToM(race))).map(recordOf));
      expect(race.lanes.map((l) => l.lane)).toEqual(['split', 'fwd', 'rwd', 'ideal']);
      expect(race.setup.splitFront).toBe(0.4);
      about(step.words(race, runs).text, Q5_8R);
      // Its own drive goes on its own centre and beats either axle alone.
      if (step.surface === 'snow') for (const lane of [1, 2]) expect(runs.deltaS[lane]!).toBeGreaterThan(0.5);
    }
  });

  it('every step of the turn does too, and its own drive stands between the front and the rear one', RUNS, () => {
    const { records, stock } = setOf(Q5_8R);
    const at = (pedal: number) => cornerRace(records, stock, stock, { ...CORNER_STOCK, pedal }, 'drives');
    for (const step of cornerSteps(records)) {
      const race = at(step.pedal);
      about(step.words(race, race.lanes.map((l) => recordOf(l.request))).text, Q5_8R);
    }
    const race = at(1);
    const change = Object.fromEntries(race.lanes.map((l) => [l.drive, understeerChange(recordOf(l.request))]));
    expect(change.fwd!).toBeGreaterThan(change.split!);
    expect(change.split!).toBeGreaterThan(change.rwd!);
  });
});

describe('on ice', () => {
  /** The scene's own controls without the page. */
  const play = (step: AwdDemoStep, car: BodyCarId, seconds: number, tyre: Shoe = 'weather'): { rig: AwdRig; line: string } => {
    const rig = new AwdRig({ build: (o) => buildTwoAxleDrive(car, o) });
    const again = (change: () => void): void => {
      change();
      rig.restart();
      rig.go(true);
    };
    const controls = { setMode: (mode, open = false) => again(() => rig.setMode(mode, open)), setEdl: (on) => again(() => rig.setBrakeControl(on ? EDL : null)) } as AwdDemoControls;
    applyAwdScene(rig, step.scene, tyre);
    let line = '';
    for (let k = 0; k < 30 * seconds; k++) {
      rig.advance(Seconds(1 / 30));
      const { brakes } = rig;
      line = step.result({ rig: rig.readings(), car, wheelNm: rig.veh.bus.driveNm, ...(brakes ? { brakes } : {}) }, controls);
    }
    return { rig, line };
  };
  const steps = (page: 'centre-lsd' | 'hang-on', car: BodyCarId, tyre: Shoe = 'weather'): AwdDemoStep[] => stepsOf(page, 'ice', (id) => buildTwoAxleDrive(id), tyre, car);

  it('the first Q5: the lock takes it up a hill its gears alone cannot, and past the lock’s own limit it stays', RUNS, () => {
    const all = steps('centre-lsd', Q5_8R);
    expect(all).toHaveLength(3);
    for (const s of all) {
      about(s.text, Q5_8R);
      expect(s.scene.car).toBe(Q5_8R);
    }
    const ad = buildTwoAxleDrive(Q5_8R);
    const limits = { open: iceLimitGrade(ad, 'open')!, own: iceLimitGrade(ad, 'self-locking')! };
    expect(all[1]!.text).toContain(`вже не їде: ${num(100 * limits.open, 1)} %`);
    expect(all[1]!.text).toContain(`Із самоблоком межа ${num(100 * limits.own, 1)} %`);
    const { rig, line } = play(all[1]!, Q5_8R, 13);
    about(line, Q5_8R);
    expect(line).toMatch(/самі шестерні: стоїть.*із самоблоком: їде вгору/);
    expect(rig.mode).toBe('self-locking');
    // The limit is the rig's own as well: two points past it the same car stands.
    const past = new AwdRig({ build: (o) => buildTwoAxleDrive(Q5_8R, o) });
    applyAwdScene(past, { ...all[1]!.scene, mode: 'self-locking', grade: limits.own + 0.02 });
    for (let k = 0; k < 30 * 6; k++) past.advance(Seconds(1 / 30));
    expect(past.readings().v).toBeLessThan(0.1);
  });

  it('both Q5 on a chosen type: the hill goes with the tyres, and what the steps say of it stays true', RUNS, () => {
    for (const tyre of ['offroad', 'studded'] as const) {
      const [level, hill] = steps('centre-lsd', Q5_8R, tyre);
      expect(hill!.scene.grade, tyre).not.toBe(steps('centre-lsd', Q5_8R)[1]!.scene.grade);
      expect(play(hill!, Q5_8R, 13, tyre).line, tyre).toMatch(/самі шестерні: стоїть.*із самоблоком: їде вгору/);
      expect(play(level!, Q5_8R, 13, tyre).line, tyre).toMatch(/самі шестерні: за.*із самоблоком: за/);

      const [back] = steps('hang-on', Q5_FY, tyre);
      expect(back!.text).toContain('вирішують задні шини');
      expect(play(back!, Q5_FY, 13, tyre).line, tyre).toMatch(/розімкнена: стоїть.*працює: їде вгору/);
      // Held by the brakes the plates slip at their rated torque; let go, the rear wheels spin before the shaft is back at it.
      const { link } = drivelineRecords(Q5_FY).driveline;
      if (link?.kind !== 'coupling') throw new Error('no coupling');
      const rig = new AwdRig({ build: (o) => buildTwoAxleDrive(Q5_FY, o) });
      applyAwdScene(rig, { ...back!.scene, mode: 'coupling' }, tyre);
      rig.advance(Seconds(2));
      expect(rig.readings().rearShaftNm, tyre).toBeCloseTo(link.coupling.maxNm, 0);
      rig.advance(Seconds(1.5));
      expect(rig.readings().rearShaftNm, tyre).toBeLessThan(0.8 * link.coupling.maxNm);
      expect(rig.readings().slip[2], tyre).toBeGreaterThan(1);
    }
  });

  it('the second Q5: the coupling takes it on, its plates at the torque Audi rated them for', RUNS, () => {
    const all = steps('hang-on', Q5_FY);
    expect(all).toHaveLength(2);
    for (const s of all) {
      about(s.text, Q5_FY);
      expect(s.scene.car).toBe(Q5_FY);
    }
    const { link } = drivelineRecords(Q5_FY).driveline;
    if (link?.kind !== 'coupling') throw new Error('no coupling');
    const { maxNm } = link.coupling;
    expect(all[0]!.text).toContain(`Audi розрахувала її на ${num(maxNm)} Н·м`);
    const { line } = play(all[0]!, Q5_FY, 13);
    about(line, Q5_FY);
    expect(line).toMatch(/розімкнена: стоїть.*працює: їде вгору/);
    const passed = Number(/працює:.*задній вал до ([\d\s\u00a0\u202f]+) Н·м/.exec(line)![1]!.replace(/\D/g, ''));
    // The plates hold their rated torque while they slip; the shaft swings a little past it as they grab.
    expect(passed).toBeGreaterThan(0.99 * maxNm);
    expect(passed).toBeLessThan(1.1 * maxNm);
  });

  it('the diagonal: both stand on their open axles and go once the brakes hold the wheels', RUNS, () => {
    for (const [page, car] of [['centre-lsd', Q5_8R], ['hang-on', Q5_FY]] as const) {
      const { line, rig } = play(steps(page, car).at(-1)!, car, 13);
      about(line, car);
      expect(line, car).toMatch(/без EDL: колеса на землі тягнуть 0 Н, 0,0 км\/год; з EDL/);
      expect(rig.readings().v, car).toBeGreaterThan(1);
    }
  });
});

describe('a wheel on the ramp', () => {
  const poseOf = (id: BodyCarId, step: RampStep): RampPose => {
    const { records, cgHeightM } = setOf(id);
    const { centre } = buildTwoAxleDrive(id).awd;
    const request: K2Request = { car: id, lane: 'own', figures: { cgHeightM }, surfaceMu: [1, 1, 1, 1], ...rampSetting(centre, step) };
    return new RampPose(
      {
        car: records.car, driveline: records.driveline, tyre: tyreFor(records.car).set, surfaceMu: 1, ground: 'dry', shafts: ['front-left', 'front-right', 'rear-left', 'rear-right', 'front-prop', 'rear-prop'],
        clutches: FOUR_CLUTCHES, stiffness: { half: NewtonMetresPerRad(1e4), prop: NewtonMetresPerRad(1e4) }, fullW: Watts(5e4), frontShare: 0.5,
      },
      recordOf(request),
    );
  };

  it('has the index of their suspensions as made', RUNS, () => {
    for (const id of [Q5_8R, Q5_FY] as const) expect(LAYOUT_CARS[id]!.rti, id).toBe(Math.round(k2RampIndex(id, cgHeightOf(carBodyById(id)!).m).rti));
  });

  /** Where each stands: the light front right wheel holds little, and the FY's own coupling alone does not get it over. */
  const STANDS: Record<string, readonly RampStep[]> = { [Q5_8R]: ['open', 'torsen'], [Q5_FY]: ['open', 'torsen', 'lock'] };

  it.each([Q5_8R, Q5_FY] as const)('%s: says of each step what its run did, with the front right wheel nearly off the ground', RUNS, (id) => {
    const car = id === Q5_8R ? { link: 'gears', slipLimited: false, ownLockFront: 0.65 } as const : { link: 'coupling', slipLimited: false } as const;
    for (const step of RAMP_STEPS) {
      const pose = poseOf(id, step);
      expect(pose.stands, step).toBe(STANDS[id]!.includes(step));
      const { text } = rampCaption(step, car, pose.stands);
      about(text, id);
      if (step === 'open' || step === 'torsen') continue;
      if (pose.stands) expect(text).toContain('праве');
      const m = pose.read(pose.endS);
      // An open front axle pulls with twice what its lighter wheel holds.
      expect(m.fz[1]!).toBeLessThan(0.3 * m.fz[0]!);
    }
    // The tied shafts still take it the furthest.
    expect(poseOf(id, 'lock').endX).toBeGreaterThan(poseOf(id, 'open').endX + 0.05);
  });

  it('the first Q5 stands on its own lock and says so, with its figures', () => {
    const { centre } = buildTwoAxleDrive(Q5_8R).awd;
    expect(rampSetting(centre, 'torsen').devices.centre).toBeUndefined();
    const most = ownShareRange(centre)[1];
    const captions = RAMP_STEPS.map((step) => rampCaption(step, { link: 'gears', slipLimited: false, ownLockFront: most }));
    for (const { title, text } of captions) about(`${title} ${text}`, Q5_8R);
    expect(captions[1]!.text).toContain(`до ${pct(most)} % моменту, тобто до ${num(most / (1 - most), 1)} раза`);
    expect(captions[3]!.text).toContain('не має');
    // The cars with no lock of their own go on as they were.
    expect(rampSetting(buildTwoAxleDrive('subaru-wrx-sti-va').awd.centre, 'torsen').devices.centre?.device).toMatchObject({ kind: 'torsen' });
  });
});

describe('who is first', () => {
  it.each([[Q5_FY, 'rear'], [MACAN, 'front']] as const)('%s: every step it has reads its own run', RUNS, (id, hung) => {
    const { records, cgHeightM, stock } = setOf(id);
    const ad = buildTwoAxleDrive(id);
    const carOf = (change: Parameters<typeof editDriveline>[1]): TimelineCar => ({ records, cgHeightM: Metres(cgHeightM), levels: null, setup: editDriveline(stock, change, stock) });
    const played = TIMELINE_STEPS[hung].filter((s) => stepOff(s.step, id) === null);
    expect(TIMELINE_STEPS[hung].filter((s) => stepOff(s.step, id) !== null).map((s) => s.step)).toEqual(id === Q5_FY ? ['modes'] : []);
    for (const script of played) {
      const text = stepText(script, hung, ad, id);
      about(text, id);
      if (id === Q5_FY) expect(text).not.toContain('Porsche');
      const choices = choicesOf(script.step, ad);
      const runs = choices.map((c) => recordTimeline(carOf({ four: c.change }), script, hung));
      choices.forEach((choice, i) => {
        const { four } = carOf({ four: choice.change }).setup;
        const at = comparedWith(i);
        const told = stepResult({ script, hung, four: four!, facts: timelineFacts(runs[i]!), lag: lagMark(runs[i]!, four!.lagS), other: { name: choices[at]!.label(), facts: timelineFacts(runs[at]!) } });
        about(told, id);
      });
      if (script.step === 'launch') {
        const [waits, ready] = runs.map(timelineFacts);
        expect(ready!.hungNm).toBeGreaterThan(waits!.hungNm);
        expect(ready!.spinV).toBeLessThan(waits!.spinV);
      }
      if (script.step === 'brake') {
        const [open, closed] = runs.map(timelineFacts);
        expect(open!.endRims[1]).toBeGreaterThan(closed!.endRims[1]);
      }
    }
  });

  it('the GR Yaris keeps its modes, and nobody else is offered them', () => {
    for (const step of ['launch', 'modes', 'brake'] as const) expect(stepOff(step, 'toyota-gr-yaris')).toBeNull();
    expect(stepOff('modes', Q5_FY)).toContain('GR Yaris');
  });
});

// The type of the scenes' ids keeps the table above whole: a scene added to a page is played here or named as off.
const PLAYED: Readonly<Record<string, readonly SceneId[]>> = {
  [Q5_8R]: ['flow', 'launch', 'corner', 'ice', 'air'],
  [Q5_FY]: ['flow', 'ice', 'air', 'timeline'],
  [MACAN]: ['flow', 'timeline'],
};
it('no scene of these pages is left out of this file', () => {
  for (const { page, car } of VARIANTS) expect(scenesOf(page).filter((s) => sceneOff(s, car) === null), car).toEqual(PLAYED[car]);
});
