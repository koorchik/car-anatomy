// «The drive» on the straight (stage C6a; the whole-car plan, «the drive live»): the car of a build on the road, its
// engine on the shared Drive and the whole car as the load on the crank (VehicleLoad on the whole chassis,
// road-chassis.ts). The audio thread steps it while the sound is on and the main-thread copy otherwise; Drive hands
// the car's state between them, so a mute mid-launch goes on from the same speed.
//
// The drive takes a build (the owner's amendment of 2026-11-13): a ready car is the build with only its donor, so
// `#/car/<car>?m=drive` and `#/car/designer/<code>?m=drive` open the same drive; the cars' ItemNav walks the ready cars
// on their drive, and the card offers «My build» when the builder keeps one (stage U9b). The engine, the gearbox, the final drive, the tyres, the
// mass and the oil are those the car builder computes for the build (src/car-designer/drive.ts).
//
// The visitor has the pedals, the clutch and the lever (the lift's keys and dash); the automatic driver holds the
// steering. «0–100–0» (L) hands the pedals to the straight's run (launch-driver.ts): the quasi-static protocol of the
// builder's 0–100 km/h with the real engine, then the brakes at the ideal ABS limit. The dash shows 0–100 km/h from a
// standstill and 100–0 km/h with its distance as the load's stopwatch times them (straight-clock.ts).
//
// The 3D: the road runs under the car (road-model.ts) while the car leans on its springs, its wheels spin and travel.
//
// The lap (`&road=lap`, stage C6b): the same car on the test circuit (drive-lap.ts builds its load), the automatic
// driver steering and driving toward the build's canonical lap times the pace the caption's slider sets, 70–100 %;
// the visitor's gas and brake go over the driver's while they are held, and a gear key takes the lever until «Gears»
// (gear-owner.ts) gives it back. The circuit turns under the car (track-model.ts), and the map shows where it is. On both
// roads the oil in the sump is stepped live from the car's accelerations (drive-oil.ts).
//
// Stage C6c: after a flying lap the caption puts its difference from the canonical lap down to the shifts, the driver
// off the limit, and the chassis and tyre dynamics (lap-split.ts). While the audio thread cannot keep up even at the
// ladder's top rung (load-ladder.ts), a warning card offers the drive without sound: the main-thread copy steps the car
// then.
//
// Stage U9b: the dash is the shared widgets' (car-dash.ts), and the words, the live oil and the warning are status
// cards over the stage (ctx.status).
//
// Brakes that heat (brakes plan, stage B7a): a car whose brakes the site has a record of drives on them
// (drive-brakes.ts of the builder), and drive-brakes.ts here shows what the heat does to them.
//
// The road under the car (stage BE4): dry, wet, snowed or icy (`g=`), the same under every wheel, as this type of tyre has
// it. The driver of the lap plans for it, and the canonical lap beside him stays a dry one. On a car that had them the
// stability and the traction control are at work (drive-stability.ts of the builder, drive-aids.ts here).

import * as THREE from 'three';
import type { Drive } from '../../audio/drive.ts';
import { factoryBuild, isFactory, type CarBuild } from '../../car-designer/build.ts';
import { decodeBuild } from '../../car-designer/codec.ts';
import { withOwnBrakes } from '../../car-designer/drive-brakes.ts';
import { stabilitySteps } from '../../car-designer/drive-stability.ts';
import { onTyres, withTyreHeat, type OtherTyres } from '../../car-designer/drive-tyres.ts';
import { boxOf, driveSteps, type DriveBuild } from '../../car-designer/drive.ts';
import { estimateSentence } from '../drive-modes/words.ts';
import { drawsBuildDrive } from '../../car-designer/assembly-inputs.ts';
import { evaluateSteps, type CarPerformance } from '../../car-designer/evaluate.ts';
// The car section loads this chunk for the drive, and shows a build with it: the 3D, the title, the panel.
export { driveAssembly } from '../../car-designer/assembly-inputs.ts';
import { lapDriveSpec } from '../../car-designer/drive-lap.ts';
import { resolveBuild } from '../../car-designer/resolve.ts';
import { driveRoute } from '../../car-designer/routes.ts';
import { keepBuild, keptBuild } from '../../car-designer/store.ts';
import { centreLevelsOf } from '../../data/centre-levels.ts';
import { driveModesOfBox } from '../../data/drive-modes.ts';
import type { CentreLevels } from '../../drivetrain/control/centre-level.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { clampPedal } from '../../drivetrain/elements.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { plural, t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import { roadColours, RoadRoom } from '../../scene/car/road-look.ts';
import { RoadModel } from '../../scene/car/road-model.ts';
import { TrackModel } from '../../scene/car/track-model.ts';
import { dashKeys, keyMark } from '../../shell/key-words.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { sectionQuery } from '../../shell/routes.ts';
import type { SectionContext, StatusCard } from '../../shell/section.ts';
import { DEFAULT_PACE, PACE_RANGE } from '../../vehicle/lap-driver.ts';
import type { LaunchPhase } from '../../drivetrain/launch-protocol.ts';
import type { LapFrame, VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../../vehicle/vehicle-load.ts';
import { roadShare } from '../../brakes/grip.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import { surfaceName } from '../drivetrains/words.ts';
import { TrackMap } from '../sump/gauges.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { stopInDrive } from '../../data/published-figures.ts';
import { factoryModelHtml, publishedOf, publishedText, type FigureRow } from '../widgets/factory-model.ts';
import { footPedalKeys } from '../widgets/foot-pedal.ts';
import { type CrankRpm, type Milliseconds, Radians, type Seconds } from '../../shared/units.ts';
import { buildArticleHtml } from './build-article.ts';
export { buildTitle } from './build-title.ts';
import { CarDash } from './car-dash.ts';
import { CardFold, foldLineHtml } from './card-fold.ts';
import { CentreDash } from './centre-dash.ts';
import { DriveBrakes } from './drive-brakes.ts';
import { DriveTyres, tyresText } from './drive-tyres.ts';
import { GearOwnerSwitch, gearOwnerHtml } from './gear-owner.ts';
import { ModeDash } from './mode-dash.ts';
import { driveKeys, DRIVE_KEY_CONTEXT } from './drive-keys.ts';
import { DriveOil } from './drive-oil.ts';
import { focusQuery } from './modes.ts';
import '../engines/engines.css';
import { registerLoad } from '../../engine/load-registry.ts';
import type { CarId } from '../../data/ids.ts';

registerLoad('vehicle', VehicleLoad);

/** The run waits for an engine it has started: looks this often, and no longer than the second, ms. */
const SETTLE_MS = 900;
const CATCH_MS = 8000;
/** The keys the sentences name; none on a touch screen. */
const KEYS = dashKeys();
/** The brake pedal and its key ease toward floored, and how fast, 1/s. */
const BRAKE_RATE = 6;
/** The clutch's key and pedal: as on the lift (lift-mode.ts) [estimate]. */
const CLUTCH_DOWN_RATE = 8;
const CLUTCH_UP_RATE = 0.6;
/** How hard the engine shakes in its mounts in the car, of the engine page's [estimate]. */
const ENGINE_SHAKE = 0.3;

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: number, digits = 0): string => FORMATS[digits]!.format(v);

/** A lap time as m:ss,s, as the car's lap shows it (lap-mode.ts, which this chunk does not load). */
const lapClock = (s: number): string => {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${num(rest, 1)}`;
};

/** Seconds with their sign, as the split shows them: +1.2 s in English. */
const signed = (s: number): string => t('{s} с', { s: `${s < 0 ? '−' : '+'}${num(Math.abs(s), 1)}` });

/** The last flying lap against the canonical one, or what comes after the second lap (lap-split.ts). */
export function splitLine(l: LapFrame): string {
  if (Number.isNaN(l.splitShift)) {
    return t('Після другого кола тут з’явиться різниця з розрахунковим колом і її складники: перемикання, їзда не на межі, динаміка шасі й шин. Перше коло починається з місця, тож його не враховано.');
  }
  return t('Коло {n}: {last} проти {l2} за розрахунком, {diff}. Перемикання: {shift}, їзда не на межі: {off}, динаміка шасі й шин: {chassis}.', {
    n: String(l.laps),
    last: lapClock(l.last),
    l2: lapClock(l.l2),
    diff: signed(l.last - l.l2),
    shift: signed(l.splitShift),
    off: signed(l.splitOffLimit),
    chassis: signed(l.splitChassis),
  });
}

/** Wheels that stand still under a moving car, on one without the brakes' own anti-lock. */
const locked = (v: VehicleFrame): boolean => !v.brakes && v.speed > 2 && v.wheelOmega.some((w, i) => w * v.wheelRadius[i]! < 0.3 * v.speed);

const readSurface = (raw: string | undefined): RoadSurfaceId | undefined => ROAD_SURFACE_IDS.find((id) => id === raw);

/** The levels of the centre lock of a drive that still has the donor's centre; null without them. */
const levelsOf = (d: DriveBuild): CentreLevels | null => ('awd' in d.cd && !d.build.driveline ? centreLevelsOf(d.cd.car.id) : null);

/** The drive's two roads: the straight (stage C6a) and the test circuit (stage C6b). */
export type DriveRoad = 'straight' | 'lap';

/** What the drive shows: a ready car of the overview, or the visitor's build from a link or from memory. */
export type DriveChoice = { kind: 'car'; id: CarId } | { kind: 'build'; build: CarBuild };

/** A ready car's choice. */
export const carChoice = (id: CarId): DriveChoice => ({ kind: 'car', id });

/** The choice of a link's code; null when it is no build, or a build on a donor the drive cannot show (`donors`). */
export function linkChoice(code: string, donors: readonly string[]): DriveChoice | null {
  const build = decodeBuild(code);
  return build && donors.includes(build.donor) ? { kind: 'build', build } : null;
}

/** The build a choice drives. */
export const choiceBuild = (c: DriveChoice): CarBuild => (c.kind === 'car' ? factoryBuild(c.id) : c.build);

/** Whether a choice drives a car as its maker made it: a link may hold a build with nothing changed. */
export const isReadyCar = (c: DriveChoice): boolean => c.kind === 'car' || isFactory(c.build);

/** The visitor's build kept by the builder, if any, judged as a link from someone else is (resolveBuild). */
export function storedBuild(): CarBuild | null {
  const kept = keptBuild();
  return kept ? resolveBuild(kept) : null;
}

/** The route of a choice's drive, on `road`. */
export function driveTarget(c: DriveChoice, road: DriveRoad = 'straight'): RouteTarget<'car'> {
  const target: RouteTarget<'car'> = c.kind === 'car' ? { section: 'car', page: 'overview', path: [c.id], query: { m: 'drive' } } : driveRoute(c.build);
  return { ...target, query: { ...target.query, road: road === 'lap' ? 'lap' : null } };
}

/** The drive of the build, on other tyres when the visitor has put them on, prepared over frames. */
export const prepareDrive = async (build: CarBuild, tyres: OtherTyres = {}): Promise<DriveBuild> => withTyreHeat(await inPortions(stabilitySteps(withOwnBrakes(await inPortions(driveSteps(onTyres(build, tyres)))))));

const factory = new Map<string, CarPerformance>();

/** Writes the build beside its donor as made (build-article.ts) into `el`; the donor's column once it is counted. */
export async function showBuildArticle(el: HTMLElement, perf: CarPerformance, still: () => boolean): Promise<void> {
  const { id } = perf.donor;
  el.innerHTML = buildArticleHtml(perf, factory.get(id) ?? null);
  el.hidden = false;
  if (factory.has(id)) return;
  factory.set(id, await inPortions(evaluateSteps(factoryBuild(id))));
  if (still()) el.innerHTML = buildArticleHtml(perf, factory.get(id)!);
}

/** The builder's models in portions over frames, so the page does not stall on them. */
async function inPortions<T>(steps: Generator<void, T, void>): Promise<T> {
  let started = performance.now();
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (performance.now() - started > 12) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      started = performance.now();
    }
  }
}

/** The drive's own column of the dash: the gears' owner, the clutch and the box, and the straight's or lap's figures. */
const extraHtml = (): string => `${gearOwnerHtml('drive-gear-owner')}<div class="lift-buttons">
        <button class="btn lift-auto-clutch" id="drive-auto-clutch" type="button" aria-pressed="true">${t('Автозчеплення')}</button>
      </div>
      <dl class="lift-wheels drive-figures" id="drive-straight-figures">
        <div><dt>0–100 ${t('км/год')}<small class="drive-published" id="drive-to100-published" hidden></small></dt><dd id="drive-to100">—</dd></div>
        <div><dt>100–0 ${t('км/год')}<small class="drive-published" id="drive-stop-published" hidden></small></dt><dd id="drive-stop">—</dd></div>
      </dl>
      <dl class="lift-wheels drive-figures" id="drive-lap-figures" hidden>
        <div><dt id="drive-lap-n">${t('Коло')}</dt><dd id="drive-lap-now">—</dd></div>
        <div><dt>${t('Останнє коло')}</dt><dd id="drive-lap-last">—</dd></div>
      </dl>`;

/** What the drive's status card holds under its title: the roads, «My build», the pace and the words. */
const cardHtml = (): string => `<div class="drive-card" id="drive-caption">
    ${foldLineHtml('drive-fold')}
    <div class="drive-roads" role="group" aria-label="${t('Траса')}">
      <button class="btn" type="button" data-road="straight" aria-pressed="true">${t('Розгін на прямій')}</button>
      <button class="btn" type="button" data-road="lap" aria-pressed="false">${t('Тестове коло')}</button>
      <a class="btn link drive-mine" id="drive-mine" href="#/car" hidden>${t('Моя збірка')}</a>
    </div>
    <div class="segmented drive-surface" id="drive-surface" role="group" aria-label="${t('Дорога')}">${ROAD_SURFACE_IDS.map((s) => `<button type="button" data-surface="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
    <button class="btn drive-tyres-open" id="drive-tyres-open" type="button"></button>
    <label class="drive-pace" id="drive-pace-row" hidden><span>${t('Темп')}</span>
      <input type="range" id="drive-pace" min="${Math.round(PACE_RANGE[0] * 100)}" max="${Math.round(PACE_RANGE[1] * 100)}" step="5" value="${Math.round(DEFAULT_PACE * 100)}" aria-label="${t('Темп водія, у відсотках від швидкості розрахункового кола')}" />
      <output id="drive-pace-out">${percentText(Math.round(DEFAULT_PACE * 100))}</output></label>
    <p class="drive-text" id="drive-caption-text" aria-live="polite"></p>
    <p class="drive-text" id="drive-no-road" hidden>${t('Дорогу видно у вигляді «Ціле авто» або «Механізм»: разом із рентгеном вона для телефона заважка.')}</p>
    <p class="drive-split" id="drive-lap-split" hidden></p>
    <div class="drive-factory" id="drive-factory" hidden></div>
    <p class="drive-note drive-factory-warm" id="drive-factory-warm" hidden></p>
    <p class="drive-note" id="drive-note"></p>
  </div>`;

/** The ladder's offer to drive without sound (load-ladder.ts): the buttons under the warning card's words. */
const offerHtml = (): string => `<div class="drive-offer" id="drive-offer">
    <button class="btn primary" id="drive-offer-mute" type="button">${t('Без звуку')}</button>
    <button class="btn" id="drive-offer-keep" type="button">${t('Лишити звук')}</button>
  </div>`;

/** The lap's card: the map of the circuit with where the car is, and the pace's note. */
const mapHtml = (): string => `<div class="drive-map" id="drive-map"><p class="drive-lap-note" id="drive-lap-note"></p></div>`;

/** The live oil's card: the oil's instruments (drive-oil.ts). */
const gaugesHtml = (): string => `<div class="drive-gauges" id="drive-gauges"></div>`;

const fromHtml = (html: string): HTMLElement => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
};

export class DriveMode {
  private readonly ctx: SectionContext;
  private readonly carDash: CarDash;
  /** The centre differential's column, on a car whose centre lock is set in levels (the WRX STI's DCCD, stage V3b). */
  private readonly centre: CentreDash;
  /** The brakes' column, card and lines, on a car that drives on its own brakes (stage B7a). */
  private readonly brakes: DriveBrakes;
  /** The tyres' settings, column and colours (tyres plan, stage T5a). */
  readonly tyres: DriveTyres;
  /** The car's tyres are painted by their temperature now, or no longer (DriveTyres.painted): the section tints a system in focus by it. */
  onTyres: () => void = () => undefined;
  /** Other tyres are being put on: what waits for them; null: none. */
  private tyreWait: object | null = null;
  /** The drive modes' column, on a car whose gearbox has them (stage W10). */
  private readonly modes: ModeDash;
  /** The status cards: the drive's words, the lap's map, the live oil, and the warning that offers the drive without sound. */
  private readonly card: StatusCard;
  private readonly mapCard: StatusCard;
  private readonly oilCard: StatusCard;
  private readonly offerCard: StatusCard;
  /** What the drive's card holds under its title. */
  private readonly caption: HTMLElement;
  /** The elements $ found, so a frame does not search the page again. */
  private readonly found = new Map<string, HTMLElement>();
  private model: CarAssembly | null = null;
  private drive: DriveBuild | null = null;
  private choice: DriveChoice | null = null;
  private pose: DrivePose | null = null;
  private road: RoadModel | null = null;
  private track: TrackModel | null = null;
  private readonly roadRoom = new RoadRoom();
  /** The road the car is on, and the lap's pace the slider holds. */
  private roadKind: DriveRoad = 'straight';
  private pace = DEFAULT_PACE;
  /** What lies on it: the visitor's, so it stays from car to car. */
  private surface: RoadSurfaceId = 'dry';
  private readonly gauges: HTMLElement;
  private readonly offer: HTMLElement;
  private readonly map = new TrackMap();
  private readonly oil = new DriveOil();
  /** The lap's figures as last written, and when the map was last drawn (real ms). */
  private shownLap = { now: '', last: '', n: '', note: '', noteKey: '', split: '' };
  private mapDrawn = 0;
  /** The offer to drive without sound is up, and the visitor has kept the sound (or turned it back on) since the ladder
   *  last reached it. */
  private offered = false;
  private keptSound = false;
  /** The run asked for while the engine is still starting; null: none waits. */
  private runWait: object | null = null;
  /** The driver's run was going on in the last frame. */
  private wasRun = false;
  private pausedForMute = false;
  /** How far the pointer or the arrows press the brake, 0–1. */
  private brakePointer = 0;
  private brakeKey = false;
  private brakeValue = 0;
  private brakeSent = -1;
  private brakeFilled = -1;
  private autoClutch = true;
  /** A dual-clutch box (its control in the load spec): it has no clutch pedal, and it shifts itself (D) or the visitor does (M). */
  private dual = false;
  /** Who shifts: the lap's driver, the box or the visitor. */
  private readonly gears: GearOwnerSwitch;
  /** The card's one line while the car goes. */
  private readonly fold: CardFold;
  private clutchKey = false;
  private clutchPointer = 0;
  private clutchValue = 0;
  private clutchSent = -1;
  private clutchFilled = -1;
  /** The body's pose when it came on the road: the 3D draws the car at rest, so it moves by the change from there. */
  private rest: { heave: number; roll: number; pitch: number } | null = null;
  /** The centre of mass in the car's scene frame (front axle at the origin), and a scratch vector. */
  private readonly cg = new THREE.Vector3();
  private readonly turned = new THREE.Vector3();
  private shown = { caption: '', to100: '', stop: '', launch: '' };
  private readonly shownPose: TablePose = { angles: [], sleeves: {}, meshPower: [] };

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    // The road dims in the X-ray and the mechanism, so the car's systems stay in front of it.
    ctx.view.onChange((mode) => {
      this.road?.setView(mode);
      this.track?.setView(mode);
    });
    ctx.audio.level.onChange(() => this.syncSound());
    this.carDash = new CarDash(
      { id: 'drive', run: { id: 'drive-launch', label: t('Розгін 0–100–0'), note: t('водій проїде сам') }, extra: extraHtml() },
      {
        ignition: () => void this.toggleIgnition(),
        mute: (muted) => ctx.audio.level.setMuted(muted),
        volume: (value) => ctx.audio.level.setVolume(value),
        gear: (name) => this.gear(name),
        throttle: (value) => this.engineDrive?.setPedal(value),
        press: () => void this.pressThrottle(),
        run: () => void this.launch(),
      },
    );
    this.centre = new CentreDash(ctx, 'drive-centre', 'torque', () => this.engineDrive);
    this.modes = new ModeDash('drive-modes', this.carDash.tacho, () => this.engineDrive);
    // The drive's card first: on a phone the strip names it.
    this.card = ctx.status.card('drive');
    this.caption = fromHtml(cardHtml());
    this.mapCard = ctx.status.card('drive-map');
    this.mapCard.set({ title: t('Коло') });
    const mapBox = fromHtml(mapHtml());
    this.mapCard.el.append(mapBox);
    this.oilCard = ctx.status.card('drive-oil');
    this.oilCard.set({ title: t('Олива наживо') });
    this.gauges = fromHtml(gaugesHtml());
    this.oilCard.el.append(this.gauges);
    this.brakes = new DriveBrakes(ctx, () => this.engineDrive);
    this.carDash.columns[0]!.append(this.brakes.aids.lamp);
    this.tyres = new DriveTyres(ctx, () => this.engineDrive, () => void this.retyre(), () => this.drawTyres());
    this.offerCard = ctx.status.card('drive-offer');
    this.offerCard.set({ text: t('Пристрій не встигає рахувати звук цілого авто, тому звук може тріщати. Без нього авто поїде далі, як їхало.'), tone: 'warn' });
    this.offer = fromHtml(offerHtml());
    this.offerCard.el.append(this.offer);
    this.map.resize(150, 104);
    mapBox.prepend(this.map.element);
    this.gauges.append(this.oil.element);
    this.fold = new CardFold(this.caption, this.$<HTMLButtonElement>('drive-fold'));
    this.gears = new GearOwnerSwitch(this.$('drive-gear-owner'), () => this.engineDrive);
    this.listen();
    ctx.keys.bind(
      DRIVE_KEY_CONTEXT,
      driveKeys({
        gas: (on) => this.carDash.pedal.holdKey(on),
        ignition: () => void this.toggleIgnition(),
        mute: () => ctx.audio.level.setMuted(!ctx.audio.level.muted),
        gear: (name) => this.gear(name),
        brake: (on) => (this.brakeKey = on),
        clutch: (on) => this.holdClutch(on, 'key'),
        launch: () => void this.launch(),
      }),
    );
    this.show(false);
  }

  get on(): boolean {
    return this.model !== null;
  }

  /** The choice on the road now. */
  get current(): DriveChoice | null {
    return this.choice;
  }

  private get engineDrive(): Drive | null {
    return this.model && this.drive ? this.ctx.audio.drive(this.drive.engine) : null;
  }

  /** An element of the mode's own, found in its dash and caption even while they are out of the page (show). */
  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    const known = this.found.get(id);
    if (known) return known as T;
    for (const root of [...this.carDash.columns, this.caption, this.mapCard.el, this.gauges, this.offer]) {
      const el = root.id === id ? root : root.querySelector<HTMLElement>(`#${id}`);
      if (el) {
        this.found.set(id, el);
        return el as T;
      }
    }
    throw new Error(`drive: no #${id}`);
  }

  private listen(): void {
    this.$('drive-auto-clutch').addEventListener('click', () => this.setAutoClutch(!this.autoClutch));
    this.caption.querySelector('.drive-roads')!.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-road]');
      if (!button || !this.choice) return;
      const target = driveTarget(this.choice, button.dataset.road === 'lap' ? 'lap' : 'straight');
      // The other road is the same car in the same mode: a system in focus stays so.
      // So do the tyres on it.
      const { focus, t: type = null, y = null, g = null } = sectionQuery('car', this.ctx.router.current.query);
      this.ctx.router.push({ ...target, query: focusQuery({ ...target.query, t: type, y, g }, focus ?? null) });
    });
    this.$('drive-surface').addEventListener('click', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-surface]')?.dataset.surface;
      this.setSurface(readSurface(id) ?? this.surface);
    });
    this.$('drive-tyres-open').addEventListener('click', () => {
      this.ctx.panels.tab('settings');
      this.ctx.panels.reveal('right');
    });
    this.$<HTMLInputElement>('drive-pace').addEventListener('input', (event) => {
      this.pace = Number((event.target as HTMLInputElement).value) / 100;
      this.$('drive-pace-out').textContent = percentText(Math.round(this.pace * 100));
      this.engineDrive?.loadCommand({ kind: 'vehicle', action: 'pace', value: this.pace });
    });
    const clutch = this.$('drive-clutch');
    clutch.addEventListener('pointerdown', (event) => {
      clutch.setPointerCapture(event.pointerId);
      this.holdClutch(true, 'pointer');
    });
    const letClutchUp = (): void => this.holdClutch(false, 'pointer');
    clutch.addEventListener('pointerup', letClutchUp);
    clutch.addEventListener('pointercancel', letClutchUp);
    footPedalKeys(clutch, { value: () => this.clutchAt(), set: (value) => this.setClutchPedal(value), hold: (on) => this.holdClutch(on, 'key') });
    this.$('drive-offer-mute').addEventListener('click', () => this.ctx.audio.level.setMuted(true));
    this.$('drive-offer-keep').addEventListener('click', () => {
      this.keptSound = true;
      this.drawOffer(false);
    });
    const brake = this.$('drive-brake');
    brake.addEventListener('pointerdown', (event) => {
      brake.setPointerCapture(event.pointerId);
      this.brakePointer = 1;
    });
    const release = (): void => {
      this.brakePointer = 0;
    };
    brake.addEventListener('pointerup', release);
    brake.addEventListener('pointercancel', release);
    footPedalKeys(brake, { value: () => this.brakePointer, set: (value) => (this.brakePointer = value), hold: (on) => (this.brakeKey = on) });
    window.addEventListener('blur', () => {
      this.brakeKey = this.clutchKey = false;
      this.brakePointer = this.clutchPointer = 0;
    });
  }

  /**
   * Puts the car of `model` on the straight with the drive of its build: the engine on the Drive, the car on its crank.
   * `fellBack`: the address asked for a build the drive cannot take, and this is the first car's drive instead.
   */
  enter(model: CarAssembly, drive: DriveBuild, choice: DriveChoice, fellBack = false, road: DriveRoad = 'straight'): void {
    if (this.model) this.unload();
    this.model = model;
    this.drive = drive;
    this.choice = choice;
    this.roadKind = road;
    // A build's drive keeps it as the builder does a build it opens, so «My build» and the builder find it again.
    if (choice.kind === 'build') keepBuild(choice.build);
    this.pose = new DrivePose(model.gearboxModel.box, drive.spec.drivetrain, drive.cd.box);
    const { audio, keys } = this.ctx;
    audio.resume();
    const engineDrive = audio.drive(drive.engine);
    engineDrive.setEngine(drive.engine);
    engineDrive.setTorqueMap(drive.map);
    engineDrive.setLoad(this.loadSpec());
    this.sendSurface();
    this.syncSound();
    this.carDash.tacho.configure(drive.engine.spec.redlineRpm);
    this.placeRoad();
    this.oil.start(drive.perf);
    this.map.setLap(drive.perf.lap, null);
    const chassis = drive.spec.chassis.kind === 'road' ? drive.spec.chassis.core.chassis : null;
    // Scene frame (car-frame.ts): x the car's left, y up, z forward, 10 units a metre; the centre of mass lies `a`
    // behind the front axle at its height.
    this.cg.set(0, (chassis?.cgHeightM ?? 0) * 10, -(chassis?.a ?? 0) * 10);
    this.brakeSent = this.brakeFilled = -1;
    this.brakeValue = 0;
    this.shown = { caption: '', to100: '', stop: '', launch: '' };
    this.carDash.setGears(drive.spec.control.gears.filter((g) => g.name !== 'R').length);
    this.autoClutch = true;
    this.clutchKey = false;
    this.clutchPointer = 0;
    this.clutchValue = 0;
    this.clutchSent = this.clutchFilled = -1;
    // A dual-clutch box has no clutch pedal: the pedal and the auto clutch give way to D and M.
    this.dual = !!drive.spec.control.dct;
    this.$('drive-clutch').hidden = this.dual;
    this.$('drive-auto-clutch').hidden = this.dual;
    this.drawAutoClutch();
    this.drawMine();
    this.drawRoad();
    this.drawSurface();
    this.$('drive-note').textContent = `${fellBack ? `${t('На цій збірці поки не можна поїхати, тому їде {car}.', { car: drive.perf.donor.name })} ` : ''}${this.noteText()}`;
    this.drawFactory(null, null);
    this.centre.setCar('awd' in drive.cd ? drive.cd : null, levelsOf(drive));
    this.brakes.setCar(drive.perf.donor.id, drive.spec.brakes, drive.build.brakes?.design, model);
    this.tyres.setCar(choiceBuild(choice), model);
    this.modes.setCar(driveModesOfBox(boxOf(drive.perf)));
    keys.use([DRIVE_KEY_CONTEXT, ...this.centre.keys, 'car']);
    this.show(true);
  }

  /** The same car on the tyres the panel asks for: another build, so it stands at the start again, its engine as it was. */
  private async retyre(): Promise<void> {
    const { model, choice } = this;
    if (!model || !choice) return;
    const wait = (this.tyreWait = {});
    const prepared = prepareDrive(choiceBuild(choice), this.tyres.state);
    this.ctx.loading.part(prepared);
    const drive = await prepared.catch(() => null);
    if (!drive || this.tyreWait !== wait) return;
    const ran = this.engineDrive!.wantsRunning;
    this.enter(model, drive, choice, false, this.roadKind);
    if (ran) void this.startEngine(this.engineDrive!);
  }

  private drawTyres(): void {
    this.$('drive-tyres-open').textContent = this.tyres.buttonText;
    // The reasons beside the published figures (drawFactory) are those of tyres of one friction.
    this.drawFactoryNote();
    this.onTyres();
  }

  /** What an address says of the road, before the car is on it or as it drives; nothing said, it stays. */
  readSurface(query: Readonly<Record<string, string | undefined>>): void {
    this.setSurface(readSurface(query.g) ?? this.surface);
  }

  private setSurface(surface: RoadSurfaceId): void {
    const other = surface !== this.surface;
    this.surface = surface;
    if (!this.on) return;
    this.drawSurface();
    if (!other) return;
    this.sendSurface();
    this.layRoad();
    this.drawFactoryNote();
    // The lap's words say what the driver plans on.
    this.shownLap.split = '';
  }

  /** The road for the load on the crank: the share of its dry friction this type of tyre has there. */
  private sendSurface(): void {
    const mu = roadShare(this.drive!.perf.car.tyre.id, this.surface);
    this.engineDrive?.loadCommand({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [mu, mu, mu, mu] });
  }

  private drawSurface(): void {
    for (const b of this.$('drive-surface').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.surface === this.surface));
    const { router } = this.ctx;
    const { query } = router.current;
    const g = this.surface === 'dry' ? null : this.surface;
    if ((query.g ?? null) !== g) router.amend('car', { g });
  }

  /** Why the published figures and the visitor's own do not compare now. */
  private drawFactoryNote(): void {
    const el = this.$('drive-factory-warm');
    el.hidden = this.surface === 'dry' && !this.tyres.painted;
    el.textContent = this.surface === 'dry'
      ? t('Нагрів шин увімкнено: твій розгін 0–100 і гальмування залежать від того, наскільки шини зараз теплі. Із заводськими цифрами порівнюй заїзди з вимкненим нагрівом.')
      : t('Заводські цифри міряли на сухій дорозі: порівнюй із ними заїзд на сухій.');
  }

  /** Off the road: the car stands on the overview's floor again, the engine quiet. */
  leave(): void {
    if (!this.model) return;
    this.unload();
    this.onTyres();
    this.ctx.keys.use(['car']);
    this.show(false);
  }

  /** The car off the crank and off the road; the mode's own things stay on the page. */
  private unload(): void {
    const model = this.model!;
    this.runWait = this.tyreWait = null;
    const drive = this.engineDrive!;
    this.carDash.pedal.reset();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.stop();
    if (this.pausedForMute) {
      this.pausedForMute = false;
      drive.pause(false);
    }
    this.carDash.engine(false);
    model.group.position.set(0, 0, 0);
    model.group.rotation.set(0, 0, 0);
    this.removeRoad();
    this.oil.stop();
    this.centre.setCar(null, null);
    this.brakes.setCar(null);
    this.tyres.putAway();
    this.modes.setCar(null);
    this.model = null;
    this.drive = null;
    this.pose = null;
    this.brakeKey = this.clutchKey = false;
    this.brakePointer = this.clutchPointer = 0;
  }

  /** The car's load on the road it is on: the straight's, or the lap's at the slider's pace. */
  private loadSpec(): VehicleLoadSpec {
    const d = this.drive!;
    if (this.roadKind !== 'lap') return d.spec;
    // The lap's load runs the skidpad once (drive-lap.ts): kept per build, the pace set on a copy.
    let lap = lapSpecs.get(d);
    if (!lap) lapSpecs.set(d, (lap = lapDriveSpec(d)));
    return { ...lap, lap: { ...lap.lap!, pace: this.pace } };
  }

  /** The road under the car in the 3D, on the scene itself (not the stage's extras), so the framing stays the car's. */
  private placeRoad(): void {
    this.layRoad();
    this.rest = null;
  }

  /** The road in the colours of what lies on it; the car on it stays as it is. */
  private layRoad(): void {
    this.removeRoad();
    const colours = roadColours(this.surface);
    const model = this.roadKind === 'lap' ? (this.track = new TrackModel(this.drive!.perf.lap.track, colours)) : (this.road = new RoadModel(colours));
    model.setView(this.ctx.view.mode);
    this.ctx.stage.scene.add(model.group);
    this.$('drive-no-road').hidden = true;
  }

  /** The road drawn or not; without it nothing in the 3D moves past the car, so the card says where the road is seen. */
  private showRoad(road: THREE.Object3D, fits: boolean): void {
    if (road.visible === fits) return;
    road.visible = fits;
    this.$('drive-no-road').hidden = fits;
  }

  private removeRoad(): void {
    for (const m of [this.road, this.track]) {
      if (!m) continue;
      m.group.removeFromParent();
      m.dispose();
    }
    this.road = null;
    this.track = null;
  }

  /** The other road for the same build: a new load from the start, the engine as it is. */
  setRoad(road: DriveRoad): void {
    if (!this.model || !this.drive || road === this.roadKind) return;
    this.roadKind = road;
    this.runWait = null;
    const drive = this.engineDrive!;
    this.carDash.pedal.reset();
    drive.setLoad(this.loadSpec());
    this.sendSurface();
    this.centre.resend();
    this.brakes.resend();
    this.tyres.resend();
    this.modes.resend();
    this.brakeSent = this.clutchSent = -1;
    this.autoClutch = true;
    this.drawAutoClutch();
    this.placeRoad();
    this.oil.start(this.drive.perf);
    this.drawRoad();
  }

  /** What differs between the roads in the dash and the caption. */
  private drawRoad(): void {
    const lap = this.roadKind === 'lap';
    this.card.set({ title: lap ? t('Їзда: коло') : t('Їзда: пряма') });
    // The card writes its title anew when it changes: its controls go back under it.
    if (this.caption.parentElement !== this.card.el) this.card.el.append(this.caption);
    this.drawMine();
    for (const b of this.caption.querySelectorAll<HTMLButtonElement>('button[data-road]')) b.setAttribute('aria-pressed', String((b.dataset.road === 'lap') === lap));
    this.carDash.offerRun(!lap);
    this.gears.setCar(lap, this.dual, this.drive!.cd.gears.length);
    this.fold.reset();
    this.$('drive-straight-figures').hidden = lap;
    this.$('drive-lap-figures').hidden = !lap;
    this.$('drive-pace-row').hidden = !lap;
    this.$('drive-note').hidden = lap;
    this.$('drive-factory').hidden = lap || !this.$('drive-factory').innerHTML;
    this.mapCard.show(lap && this.on);
    this.gauges.dataset.road = this.roadKind;
    this.$<HTMLInputElement>('drive-pace').value = String(Math.round(this.pace * 100));
    this.$('drive-pace-out').textContent = percentText(Math.round(this.pace * 100));
    this.shownLap = { now: '', last: '', n: '', note: '', noteKey: '', split: '' };
    this.$('drive-lap-split').hidden = !lap;
    this.caption.classList.remove('drive-has-split');
    this.shown.caption = '';
  }

  dashHeight(small: boolean): number {
    return this.on ? dashHeight(168, small) : 0;
  }

  /**
   * «My build»: a link to the drive of the build the builder keeps, on this road, while a ready car is on it. The other
   * ready cars are the ItemNav's (the shell walks the cars and keeps the mode).
   */
  private drawMine(): void {
    const link = this.$<HTMLAnchorElement>('drive-mine');
    const mine = this.choice?.kind === 'car' ? storedBuild() : null;
    const href = mine ? this.ctx.router.href(driveTarget({ kind: 'build', build: mine }, this.roadKind)) : '';
    // A build of only this car's donor drives at this very address: no link to the page the visitor is on.
    const here = this.choice ? this.ctx.router.href(driveTarget(this.choice, this.roadKind)) : '';
    link.hidden = !href || href === here;
    if (!link.hidden) link.href = href;
  }

  /** What the drive cannot show of a build, and the model's 0–100 km/h; what the build is made of, the title says. */
  private noteText(): string {
    const d = this.drive!;
    const perf = d.perf;
    // A car as made with a published 0–100 has the model's beside it, with the reason (drawFactory). A car with both axles
    // driven has the gearbox section's figure of its box and its drive together.
    const quick = t('Швидка модель не рахує підвіски, а тут їде повне авто, тож час заїзду трохи інший.');
    const base = this.published('zeroTo100') ? t('Кермо тримає водій-автомат.') : 'awd' in d.cd ? t('Кермо тримає водій-автомат. 0–100 за моделлю коробки й приводу: {qs} с.', { qs: perf.zeroTo100S === null ? '—' : num(perf.zeroTo100S, 2) }) : t('Кермо тримає водій-автомат. 0–100 за моделлю конструктора: {qs} с.', { qs: perf.zeroTo100S === null ? '—' : num(perf.zeroTo100S, 2) });
    const levels = levelsOf(d);
    let centre = '';
    if (levels) {
      const n = levels.levels;
      const count = plural(n, { one: t('{n} ручний рівень', { n }), few: t('{n} ручні рівні', { n }), many: t('{n} ручних рівнів', { n }) });
      centre = ` ${t('{name} має {levels} (− і +). Який момент тримає його муфта, не опубліковано; {nm} Н·м — наша оцінка. Автоматичного режиму й механічного самоблока, що стоїть поруч у міжосьовому диференціалі, у моделі немає.', { name: levels.name, levels: count, nm: num(levels.clutchNm) })}`;
    }
    const modes = driveModesOfBox(boxOf(perf));
    if (modes) centre += ` ${estimateSentence(modes)}`;
    if (this.choice?.kind !== 'build') return `${base} ${quick}${centre}`;
    const shown = perf.engine.engine.isRotary ? `${t('Роторного двигуна в авто в 3D поки немає: на моделі стоїть двигун донора.')} ` : '';
    const drawn = perf.build.driveline && !drawsBuildDrive(perf) ? `${t('На моделі показано привід донора: іншого приводу в 3D поки немає.')} ` : '';
    return `${shown}${drawn}${base} ${quick}${centre}`;
  }

  /** What is published of the car on the road; nothing for a build, which is no car anybody measured. */
  private published(figure: 'zeroTo100' | 'stop'): FigureRow['published'] | undefined {
    const d = this.drive!;
    return isFactory(d.build) ? publishedOf(d.perf.donor, figure) : undefined;
  }

  /** The published figures: beside the stopwatch's on the dash, and in the card with the model's and why they differ. */
  private drawFactory(run100: number | null, stopM: number | null): void {
    const to100 = this.published('zeroTo100');
    const stop = this.published('stop');
    for (const [id, p] of [['drive-to100-published', to100], ['drive-stop-published', stop]] as const) {
      const el = this.$(id);
      el.hidden = !p;
      el.textContent = p ? publishedText(p) : '';
    }
    const rows: FigureRow[] = [];
    if (to100) rows.push({ published: to100, model: run100 ?? this.drive!.perf.zeroTo100S, driven: run100 !== null });
    if (stop) rows.push({ published: stopInDrive(stop), model: stopM ?? undefined, driven: stopM !== null, waits: t('після заїзду') });
    const box = this.$('drive-factory');
    box.innerHTML = factoryModelHtml(rows);
    box.hidden = this.roadKind === 'lap' || !rows.length;
  }

  gear(name: string): void {
    const spec = this.drive?.spec;
    if (!spec || (name !== 'N' && !spec.control.gears.some((g) => g.name === name))) return;
    const drive = this.engineDrive;
    this.gears.visitorShifts(drive?.snapshot().vehicle, name !== 'N' && name !== 'R');
    drive?.loadCommand({ kind: 'vehicle', action: 'gear', gear: name });
  }

  /** The straight's run from a standstill; pressed again during the run or while it waits for the engine, it is given up. */
  private async launch(): Promise<void> {
    const drive = this.engineDrive;
    if (!drive || this.roadKind === 'lap') return;
    if (this.runWait) {
      this.runWait = null;
      return;
    }
    const v = drive.snapshot().vehicle;
    if (v?.launch && v.launch !== 'off') {
      drive.loadCommand({ kind: 'vehicle', action: 'launch', on: false });
      return;
    }
    if (v && Math.abs(v.speed) > 0.1) {
      this.$('drive-caption-text').textContent = t('Розгін починається з місця: зупини авто{brake}.', KEYS);
      return;
    }
    const state = drive.snapshot().state;
    if (state !== 'running') {
      // Another road or car, and the button pressed again, end this wait: its run belongs to the car it was asked for.
      const wait = (this.runWait = {});
      // Taken back while the sound was on its way (the button pressed again, the mode left): no launch either.
      if (state !== 'cranking' && !(await this.startEngine(drive))) {
        if (this.runWait === wait) this.runWait = null;
        return;
      }
      // The engine catches, however late on a busy machine, and settles at idle before the launch.
      const until = performance.now() + CATCH_MS;
      do await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      while (this.runWait === wait && drive.wantsRunning && drive.snapshot().state === 'cranking' && performance.now() < until);
      if (this.runWait !== wait) return;
      this.runWait = null;
      // The engine was switched off, or the mode left, meanwhile.
      if (this.engineDrive !== drive || !drive.wantsRunning || drive.snapshot().state !== 'running') return;
    }
    this.carDash.pedal.reset();
    this.brakeSent = -1;
    // The run gives the car back with the auto clutch on (launch-driver.ts): the dash says so from the start.
    this.autoClutch = true;
    this.clutchKey = false;
    this.clutchPointer = 0;
    this.clutchSent = -1;
    this.drawAutoClutch();
    drive.loadCommand({ kind: 'vehicle', action: 'launch', on: true });
  }

  private setAutoClutch(on: boolean): void {
    if (!this.drive || this.dual || on === this.autoClutch) return;
    if (!on) {
      const f = this.engineDrive?.snapshot().vehicle;
      this.clutchValue = Math.max(this.clutchValue, f ? clampPedal(f.clutch) : 0);
    } else this.clutchPointer = 0;
    this.autoClutch = on;
    this.clutchSent = -1;
    this.engineDrive?.loadCommand({ kind: 'vehicle', action: 'autoClutch', on });
    this.drawAutoClutch();
  }

  private drawAutoClutch(): void {
    this.$('drive-auto-clutch').setAttribute('aria-pressed', String(this.autoClutch));
    this.$('drive-clutch-key').textContent = this.autoClutch ? t('авто') : keyMark('KeyC');
  }

  private holdClutch(on: boolean, by: 'key' | 'pointer'): void {
    if (this.dual) return;
    if (on) this.setAutoClutch(false);
    if (by === 'key') this.clutchKey = on;
    else this.clutchPointer = on ? 1 : 0;
  }

  /** The arrows on the pedal in focus put it here, and it stays. */
  private setClutchPedal(value: number): void {
    if (this.dual) return;
    this.setAutoClutch(false);
    this.clutchPointer = value;
  }

  /** Where the driver's pedal goes on from: the auto clutch's own while it works, so that taking it over does not slam it. */
  private clutchAt(): number {
    const f = this.autoClutch ? this.engineDrive?.snapshot().vehicle : null;
    return f ? clampPedal(f.clutch) : this.clutchPointer;
  }

  private sendClutch(dt: number, drive: Drive): void {
    const foot = this.clutchKey ? 1 : this.clutchPointer;
    if (foot > this.clutchValue) this.clutchValue += (foot - this.clutchValue) * Math.min(1, CLUTCH_DOWN_RATE * dt);
    else this.clutchValue = Math.max(foot, this.clutchValue - CLUTCH_UP_RATE * dt);
    if (this.autoClutch) return;
    const pedal = Math.round(this.clutchValue * 100) / 100;
    if (pedal === this.clutchSent) return;
    this.clutchSent = pedal;
    drive.loadCommand({ kind: 'vehicle', action: 'clutch', pedal });
    this.fillClutch(pedal);
  }

  private fillClutch(value: number): void {
    const pct = Math.round(value * 100);
    if (pct === this.clutchFilled) return;
    this.clutchFilled = pct;
    this.$('drive-clutch-fill').style.height = `${pct}%`;
    this.$('drive-clutch').setAttribute('aria-valuenow', String(pct));
  }

  /** The offer to drive without sound, written only when it changes. */
  private drawOffer(on: boolean): void {
    if (on === this.offered) return;
    this.offered = on;
    this.offerCard.show(on && this.on);
  }

  /** The site's volume and mute; muted, the audio thread stops and the main-thread copy steps the car on. */
  private syncSound(): void {
    const drive = this.engineDrive;
    if (!drive) return;
    const { volume, muted } = this.ctx.audio.level;
    if (muted !== this.pausedForMute) {
      this.pausedForMute = muted;
      drive.pause(muted);
      if (muted) this.drawOffer(false);
      // Sound back on is the visitor's choice: the audio thread wakes on the rung it was paused on, and the offer would
      // come straight back.
      else this.keptSound = true;
    }
    this.carDash.muted(muted);
    this.carDash.volume(volume);
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.engineDrive;
    if (!drive) return;
    const state = drive.snapshot().state;
    if (state === 'running' || state === 'cranking' || drive.startPending) {
      drive.stop();
      this.carDash.engine(false);
      return;
    }
    await this.startEngine(drive);
  }

  /** Starts the engine with its sound; false when the start was taken back before the sound came. */
  private startEngine(drive: Drive): Promise<boolean> {
    this.carDash.engine(true);
    return drive.startWhenReady();
  }

  private async pressThrottle(): Promise<void> {
    const drive = this.engineDrive;
    const state = drive?.snapshot().state;
    if (state === 'off' || state === 'stopping') await this.startEngine(drive!);
  }

  /** The drive's frame: the pedals sent, the dash drawn, the car posed on the road and written into `frame`. */
  frame(dt: number, frame: CarFrame): void {
    const model = this.model;
    const drive = this.engineDrive;
    if (!model || !drive || !this.drive || !this.pose) return;
    this.carDash.pedal.frame(dt);
    this.brakeValue += ((this.brakeKey ? 1 : this.brakePointer) - this.brakeValue) * Math.min(1, BRAKE_RATE * dt);
    if (this.brakeValue < 0.005) this.brakeValue = 0;
    const brake = Math.round(this.brakeValue * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      drive.loadCommand({ kind: 'vehicle', action: 'brake', value: brake });
    }
    this.sendClutch(dt, drive);

    const snap = this.ctx.audio.snapshot;
    const v = snap?.vehicle;
    if (!snap || !v) return;
    // The ladder's top rung (load-ladder.ts) asks for the offer; kept once, it comes again only after the audio thread
    // reports a lower rung. Muted, the snapshot is the local copy's and says nothing of the rung.
    const top = snap.ladder === 3;
    if (snap.ladder !== undefined && !top) this.keptSound = false;
    this.drawOffer(top && !this.pausedForMute && !this.keptSound);
    const spec = this.drive.engine.spec;
    const running = snap.state === 'running' || snap.state === 'cranking';
    this.carDash.tacho.update(snap.rpm, running && snap.fuelCut && snap.rpm > spec.redlineRpm - 200);
    if (running !== this.carDash.engineOn && !drive.startPending) this.carDash.engine(running);
    if (this.autoClutch) this.fillClutch(1 - v.clutch);
    const shownBrake = Math.round(v.brake * 100);
    if (shownBrake !== this.brakeFilled) {
      this.brakeFilled = shownBrake;
      this.$('drive-brake-fill').style.height = `${shownBrake}%`;
      this.$('drive-brake').setAttribute('aria-valuenow', String(shownBrake));
    }
    const st = v.straight;
    const known = (x: number | undefined): number | null => (x === undefined || Number.isNaN(x) ? null : x);
    this.drawDash(v, running, known(st?.to100), known(st?.stopS), known(st?.stopM));
    if (v.lap) this.drawLap(v.lap);
    this.gears.frame(v);
    this.fold.frame(v.speed, this.statusLine(v));
    this.centre.frame(v);
    this.brakes.frame(v, model, this.roadRoom.spare);
    this.tyres.frame(v);
    this.modes.frame(v);

    const pose = this.pose.update(v, dt as Seconds);
    const e = frame.engine;
    e.theta = snap.angle;
    e.rpm = snap.rpm;
    e.load = snap.load;
    e.fuelCut = snap.fuelCut;
    e.running = running;
    e.boost = snap.boost;
    e.dt = dt;
    e.held = false;
    e.shake = ENGINE_SHAKE;
    e.valves = snap.valves;
    const shown = this.shownPose;
    shown.angles = pose.angles;
    shown.sleeves = pose.sleeves;
    shown.meshPower = pose.meshPower;
    if (pose.clutch) shown.clutch = pose.clutch;
    frame.gearbox = shown;
    const { front, rear } = frame.chassis;
    front.spin[0] = v.wheelAngle[FL]!;
    front.spin[1] = v.wheelAngle[FR]!;
    rear.spin[0] = v.wheelAngle[RL]!;
    rear.spin[1] = v.wheelAngle[RR]!;
    const body = v.body;
    if (body) {
      front.travel[0] = body.travel[FL]!;
      front.travel[1] = body.travel[FR]!;
      rear.travel[0] = body.travel[RL]!;
      rear.travel[1] = body.travel[RR]!;
      // The whole car leans and rises with its body (small angles) about its centre of mass, not about the front axle
      // where the car's frame starts, the wheels kept on the road by their travel.
      const rest = (this.rest ??= { heave: body.heave, roll: body.roll, pitch: body.pitch });
      const group = model.group;
      // On the lap the car faces ahead and the circuit turns under it (track-model.ts).
      group.rotation.set(body.pitch - rest.pitch, this.track ? 0 : body.yaw, body.roll - rest.roll, 'YXZ');
      this.turned.copy(this.cg).applyEuler(group.rotation);
      group.position.copy(this.cg).sub(this.turned);
      group.position.y += (body.heave - rest.heave) * 10;
      // On a phone the road comes only where the car leaves it its draw.
      const road = this.road ?? this.track;
      if (road) this.showRoad(road.group, this.roadRoom.check(group, this.ctx.view.mode, this.ctx.stage.shadows));
      this.road?.setDistance(body.x, body.y);
      // The circuit's (x, y) is the car's centre of mass, which stands at the scene's cg.
      this.track?.setPose(body.x, body.y, body.yaw, this.cg.x, this.cg.z);
      this.oil.frame(
        v.time, running ? snap.rpm : 0 as CrankRpm, snap.load, body.ax, body.ay,
        (body.roll - rest.roll) as Radians, (body.pitch - rest.pitch) as Radians, performance.now() as Milliseconds,
      );
    }
  }

  private drawDash(v: VehicleFrame, running: boolean, to100: number | null, stopS: number | null, stopM: number | null): void {
    const s = this.shown;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (s[key] === text) return;
      s[key] = text;
      this.$(id).textContent = text;
    };
    // A dual-clutch box shows the gear waiting on the free side too: the swap goes there.
    const waits = !!v.dct && v.dct.waiting !== 'N' && v.gear !== 'N' && v.gear === v.selected;
    const before = s.to100 + s.stop;
    set('drive-to100', 'to100', to100 === null ? '—' : t('{s} с', { s: num(to100, 2) }));
    const timed = to100 !== null && this.roadKind === 'straight' && v.gear === 'N' && v.selected === 'N' && Math.abs(v.speed) < 0.15;
    this.carDash.speed(v.speed * 3.6, v.gear !== v.selected ? `${v.gear}→${v.selected}` : waits ? t('{gear}, чекає {next}', { gear: v.gear, next: v.dct!.waiting }) : v.gear, timed ? `0–100\n${s.to100}` : '');
    set('drive-stop', 'stop', stopS === null || stopM === null ? '—' : t('{s} с, {m} м', { s: num(stopS, 2), m: num(stopM, 1) }));
    // Only the driver's run stands beside the published figures: the reasons are his, not the visitor's foot's. And a run
    // on another road is no match for them, nor may it stand there once the road is dry again.
    if (s.to100 + s.stop !== before) {
      const own = this.surface === 'dry' && (this.wasRun || (v.launch ?? 'off') !== 'off');
      this.drawFactory(own ? to100 : null, own ? stopM : null);
    }
    this.carDash.gear(v.selected);
    const phase = v.launch ?? 'off';
    this.wasRun = phase !== 'off';
    const run = this.runWait || phase !== 'off' ? 'on' : 'off';
    if (run !== s.launch) {
      s.launch = run;
      this.carDash.setRun(run === 'on' ? t('Перервати') : t('Розгін 0–100–0'), run === 'on');
    }
    set('drive-caption-text', 'caption', this.captionText(v, phase, running));
  }

  /** The lap's figures: the lap under way, the last, and the pace's note. */
  private drawLap(l: LapFrame): void {
    const s = this.shownLap;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (s[key] === text) return;
      s[key] = text;
      this.$(id).textContent = text;
    };
    const now = performance.now();
    if (now - this.mapDrawn > 100) {
      this.mapDrawn = now;
      const track = this.drive!.perf.lap.track;
      this.map.draw(Math.round(l.s / track.ds) % track.n);
    }
    set('drive-lap-n', 'n', t('Коло {n}', { n: String(l.laps + 1) }));
    set('drive-lap-now', 'now', Number.isNaN(l.lapTime) ? '—' : lapClock(l.lapTime));
    set('drive-lap-last', 'last', Number.isNaN(l.last) ? '—' : lapClock(l.last));
    // The last flying lap against L2, or what will come after the second lap.
    const splitKey = Number.isNaN(l.splitShift) ? 'wait' : `${l.laps}`;
    if (s.split !== splitKey) {
      s.split = splitKey;
      const el = this.$('drive-lap-split');
      el.textContent = this.surface === 'dry' ? splitLine(l) : `${splitLine(l)} ${t('Розрахункове коло — на сухій дорозі.')}`;
      el.classList.toggle('drive-split-wait', splitKey === 'wait');
      // A phone keeps the stage clear: the split takes the place of the driver's caption once there is one.
      this.caption.classList.toggle('drive-has-split', splitKey !== 'wait');
    }
    // The note changes only with the pace: worked out again then, not every frame.
    const noteKey = `${l.pace}:${l.plan}`;
    if (s.noteKey !== noteKey) {
      s.noteKey = noteKey;
      set(
        'drive-lap-note',
        'note',
        t('Розрахункове коло — {l2}, у темпі {pace} % — {pred}, а за планом водія, який зважає на межу авто на поворотах, — {plan}.', {
          l2: lapClock(this.drive!.perf.lap.lapTime),
          pace: String(Math.round(l.pace * 100)),
          pred: lapClock(l.predicted),
          plan: lapClock(l.plan),
        }),
      );
    }
  }

  private captionText(v: VehicleFrame, phase: LaunchPhase, running: boolean): string {
    if (v.lap) return this.lapCaption(v.lap, running);
    switch (phase) {
      case 'rev':
      case 'launch':
        return t('Старт: газ до підлоги, але двигун дає не більше моменту, ніж можуть передати шини, а зчеплення пробуксовує й тримає оберти, поки первинний вал їх не наздожене.');
      case 'drive':
        return t('Повний газ: момент обмежує зчеплення шин із дорогою, а на нижчих передачах ще й те, що треба розкрутити двигун, вали й колеса.');
      case 'swap':
        return t('Перемикання без розриву тяги: наступна передача вже ввімкнена на другому валу, одне зчеплення замикається, друге розмикається, а газ не скинуто.');
      case 'lift':
      case 'shift':
      case 'close':
        return t('Перемикання на межі обертів: газ скинуто, зчеплення розімкнене, синхронізатор вирівнює оберти, і за {pause} с тяга повертається.', {
          pause: num(this.drive!.spec.launch?.gears[0]?.pauseS ?? 0.25, 2),
        });
      case 'brake':
        if (v.brakes) return t('Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): нога тисне на повну силу, а водій тримає кожне колесо трохи нижче від межі шини. Енергія руху авто стає теплом: дивись на диски в показнику «Гальма».');
        return t('Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): гальма тримають кожне колесо на межі зчеплення шини, як ідеальна ABS. Справжньої ABS у моделі немає.');
      case 'off':
        break;
    }
    if (locked(v)) {
      return t('Колеса заблоковані й ковзають: ABS у моделі немає, хоч справжнє авто її має. Відпусти гальмо трохи, і колеса знову покотяться.');
    }
    if (Math.abs(v.speed) < 0.15 && v.gear === 'N') {
      return running
        ? t('Авто стоїть на прямій. Натисни «Розгін 0–100–0»{launch}, і водій проїде сам. Або їдь сам: увімкни першу (1) і тисни газ{gas}.', KEYS)
        : t('Авто стоїть на старті прямої. Натисни «Розгін 0–100–0»{launch}, і водій проїде сам. Або їдь сам: заведи двигун{start}, увімкни першу (1) і тисни газ{gas}.', KEYS);
    }
    if (this.dual) {
      return v.dct?.auto
        ? t('Газ{gas} і гальмо{brake}: передачі вибирає коробка (D), а наступна вже чекає на другому валу. Щоб перемикати самому, натисни передачу (1–{n}).', { ...KEYS, n: String(this.drive!.cd.gears.length) })
        : t('Передачі вибираєш ти (1–{n}), як пелюстками: коробка тримає передачу до відсічки, сама понижує її лише перед зупинкою, а пониження, після якого двигун вийшов би за межу обертів, не виконує.', { n: String(this.drive!.cd.gears.length) });
    }
    return t('Газ{gas}, гальмо{brake}, зчеплення{clutch}, передачі (1–{n}). Час 0–100 відлічується з місця, 100–0 — під час гальмування від 100 км/год до зупинки.', {
      ...KEYS,
      n: String(this.drive!.cd.gears.length),
    });
  }

  /** The card's one line while the car goes (CardFold). */
  private statusLine(v: VehicleFrame): string {
    if (locked(v)) return t('Колеса заблоковані й ковзають');
    if (v.lap) {
      if (v.lap.phase === 'visitor') return t('Педалі твої');
      return Number.isNaN(v.lap.splitShift) ? t('Водій веде коло сам') : t('Коло {n}: {diff} до розрахункового', { n: String(v.lap.laps), diff: signed(v.lap.last - v.lap.l2) });
    }
    if (v.launch === 'brake') return t('Гальмування до зупинки');
    return v.launch && v.launch !== 'off' ? t('Розгін на повному газу') : t('Їдеш ти');
  }

  private lapCaption(l: LapFrame, running: boolean): string {
    if (!running) return t('Авто стоїть на старті кола. Заведи двигун{start}, і водій-автомат поїде сам.', KEYS);
    if (l.phase === 'visitor') return t('Педалі твої, поки ти їх тримаєш: водій кермує далі, а щойно ти їх відпустиш, знову візьме газ і гальмо на себе.');
    const driver = t('Водій-автомат кермує й тримає темп відносно розрахункового кола, а на поворотах їде не швидше, ніж авто може їхати на скідпеді. Газ{gas} і гальмо{brake} твої, поки ти їх тиснеш; увімкни передачу (1–{n}), і далі перемикатимеш вручну.', {
      ...KEYS,
      n: String(this.drive!.cd.gears.length),
    });
    return `${tyresText(l.tyres)} ${driver}`.trim();
  }

  private show(on: boolean): void {
    // Only the dash of the mode on the road is in the page, so its ids (#ignition, #pedal) stay unique.
    const { dash, panel } = this.ctx.slots;
    const parent = dash.parent;
    for (const el of this.carDash.columnsWith([this.centre.column, this.brakes.column, this.tyres.column], this.modes.column)) {
      if (on) parent.append(el);
      else el.remove();
    }
    // The tyres' settings share the right panel with the car's article while the car drives.
    if (on !== this.tyres.panel.isConnected) {
      if (on) panel.add(this.tyres.panel);
      this.ctx.panels.frame(on ? { kind: 'catalogue', settings: true } : null);
      if (!on) this.tyres.panel.remove();
    }
    this.card.show(on);
    this.mapCard.show(on && this.roadKind === 'lap');
    this.oilCard.show(on);
    this.offerCard.show(on && this.offered);
    document.body.classList.toggle('car-lift', on);
    document.body.classList.toggle('car-drive', on);
  }
}

/** The lap's load of each build, without its pace (DriveMode.loadSpec). */
const lapSpecs = new WeakMap<DriveBuild, VehicleLoadSpec>();
