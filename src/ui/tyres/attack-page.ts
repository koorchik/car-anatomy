// The laps against the clock (`#/tyres/attack`; the tyres plan, stage T4b): one car laps the test circuit on tyres that
// begin cold, warm with every slide and at last hold or overheat. The panel sets the type, the cold pressures, the air,
// the road, the laps and the pace; a worker works the run out lap by lap (attack-runner.ts), and the page only plays
// what was recorded, so the 3D, the four gauges, the strip and the words read the same numbers.
//
// The run is worked out as the page opens and after every change, so the button starts a lap that is already there. A
// change keeps the lap and the metre the car is at. The strip of effects compares the finished run with the one before
// the hand was put on the control, and a run set aside as A stands lap by lap beside every later one.
//
// Beside the car go up to three ghosts, the same car on other tyres: their runs are worked out after the visitor's own
// and join as they come. Everything the scene shows is of the run that plays (`shown`), its car, its tyres and its
// ghosts, while the panel may already stand on the next one.

import './tyres.css';
import './attack.css';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { TYRE_GHOST } from '../../scene/palette.ts';
import { AttackModel, bendSteer, newAttackFrame } from '../../scene/tyres/attack-model.ts';
import { leftLabel } from '../../shell/panels.ts';
import { lowLayout, narrowStage, phoneLayout } from '../../shell/phone.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import { formatRoute } from '../../shell/routes.ts';
import { Metres, Seconds, type BarGauge } from '../../shared/units.ts';
import type { AttackPace } from '../../tyres/attack.ts';
import { treadMarks } from '../../tyres/warmth.ts';
import { lapDistanceOf, lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { timeAtDistance } from '../../vehicle/lap.ts';
import { TRACK_TYRE_IDS, TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { articleHtml } from './attack-article.ts';
import { attackChain, type SetRun } from './attack-chain.ts';
import { compareRuns } from './attack-compare.ts';
import { WheelGauges } from './attack-gauges.ts';
import { firstLaps, gapAt, ghostAhead } from './attack-ghosts.ts';
import type { AttackFacts, AttackRequest } from './attack-job.ts';
import { ATTACK_KEY_CONTEXTS, attackKeys } from './attack-keys.ts';
import { LapMap } from './attack-map.ts';
import { COLD_DAY, comparedHtml, dashHtml, resultsHtml, rivalKeyHtml, rivalRowHtml, settingsHtml, SLIDERS, type RivalShown, type SliderKey } from './attack-markup.ts';
import { driven, momentAt, newAttackMoment } from './attack-moment.ts';
import { overheatsFirst } from './attack-overheat.ts';
import { carLapHref, oilHref } from './attack-pages.ts';
import { AttackRunner, attackTrack, type AttackResult } from './attack-runner.ts';
import { chainStrip, clockText, firstLapText, overheatText, runText } from './attack-says.ts';
import type { AttackSound } from './attack-sound.ts';
import {
  allowed, carOf, coldBar, DEFAULT_ATTACK, lapsDriven, MOST_GHOSTS, queryOf, sameSettings, settingsOf, stateOf, withGhost, withTyre, type AttackSettings, type AttackState,
} from './attack-state.ts';
import { stripOf } from './attack-strip.ts';
import { StripView } from './attack-strip-view.ts';
import { ChainStrip } from './chain-strip.ts';
import { demosOfPage } from './demo-list.ts';
import { TyreDemoPlayer, type DemoStage } from './demo-player.ts';
import type { Runs } from './demo-steps-attack.ts';
import { sizeWith } from './lanes.ts';
import { widthText } from './setup-panel.ts';
import { factorySizes } from './state.ts';
import { bar, degrees, esc, inSentence, mm, num, sizeText, speedText } from './words.ts';
import { hasAttack } from './attack-target.ts';

const BODY_CLASS = 'tyres-attack';
const PANEL_CLOSED = 'panel-closed';
/** The least window for both side panels beside the car, px, as on the comparison. */
const BOTH_PANELS = 1200;
const LOW_PX = 820;
/** What a low window keeps clear above the dash, px. */
const LOW_TOOLS_PX = 108;
/** A run is asked for once the slider has rested this long, and the address follows a little later. */
const ASK_MS = 150;
const ADDRESS_MS = 300;
/** Real seconds between two writings of the words and the figures. */
const WRITE_EVERY_S = 0.15;
/** Behind the car, to its left and above it, where all four treads are seen (dev/models/attack.ts). */
const HOME = [0.75, 0.42, -0.95] as const;
/** With ghosts lower, farther and from its right: a ghost some twenty metres ahead then stands in the free part of the stage, beside the title. */
const HOME_WITH_GHOSTS = [-0.42, 0.28, -1] as const;
/** Of the free room the car takes: the larger, the farther the camera. A phone on its side is too low to step back. */
const FIT = { desktop: { alone: 0.78, ghosts: 1.15 }, phone: { alone: 0.9, ghosts: 1.2 }, low: { alone: 0.78, ghosts: 0.78 } } as const;
const STEP_S = 5;

const requestOf = ({ tyre, front, rear, ...rest }: AttackSettings): AttackRequest => ({ ...rest, tyre, front: coldBar(tyre, front), rear: coldBar(tyre, rear) });
const keyOf = (settings: AttackSettings): string => JSON.stringify(settingsOf(settings));
const known = (query: Record<string, string | undefined>): Record<string, string> => Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined));

/** The sizes the car's model is drawn on; none where they are its own. */
function drawnSizes({ car, wideFront, wideRear }: AttackSettings): { front: string; rear: string } | undefined {
  if (!wideFront && !wideRear) return undefined;
  const [front, rear] = factorySizes(car);
  return { front: sizeText(sizeWith(front, wideFront, 0)), rear: sizeText(sizeWith(rear, wideRear, 0)) };
}

export class AttackPage implements Omit<Section, 'id' | 'solidLabel'>, DemoStage<AttackState, Runs> {
  ctx!: SectionContext;
  private state: AttackState = DEFAULT_ATTACK;
  private readonly runner = new AttackRunner();
  private readonly filled = new Map<string, string>();
  private model: AttackModel | null = null;
  private readonly moment = newAttackMoment();
  private readonly frameState = newAttackFrame(MOST_GHOSTS);
  /** The car and the sizes the model was built for, and whether it is on the stage. */
  private built = '';
  private standing = false;
  /** How many ghosts the model has. */
  private called = 0;
  /** The run the scene plays, and the one before the control was touched. */
  private shown: SetRun | null = null;
  private base: SetRun | null = null;
  /** Every run that has come and still concerns the page, by its settings. */
  private readonly runs = new Map<string, SetRun>();
  /** The ghosts' runs beside the one shown, seat by seat; null for one not begun. */
  private rivals: readonly (SetRun | null)[] = [];
  /** The visitor's own run asked for last could not be worked out. */
  private failed = false;
  /** The run set aside to compare with. */
  private aside: SetRun | null = null;
  /** The slider a hand is on: its changes until it lets go count as one. */
  private dragged: SliderKey | null = null;
  /** Into the lap shown. */
  private clock = Seconds(0);
  /** A place an address asked for, until the lap it is on is here. */
  private landing: Metres | null = null;
  private playing = false;
  private speed: 1 | 4 = 1;
  private soundOn = false;
  private sound: AttackSound | null = null;
  private soundEngine = '';
  private soundMade: typeof AttackSound | null = null;
  private soundComing: Promise<void> | null = null;
  present = false;
  private readonly demos = new TyreDemoPlayer<AttackState, Runs>(this, () => withDictionaries(['tyres-demos'], () => import('./demo-steps-attack.ts')));
  private explode = 0;
  private sinceWritten = Infinity;
  private strip!: StripView;
  private gauges!: readonly WheelGauges[];
  private map!: LapMap;
  private chain!: ChainStrip;
  private action!: ActionColumn;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private addressTimer: ReturnType<typeof setTimeout> | undefined;
  private figuresShown = false;
  private homedFor: FreezeOptions | null = null;
  private borrowed: Array<() => void> = [];

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots, audio } = ctx;
    slots.panel.add(settingsHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml(audio.level.volume));
    this.el('tya-about').innerHTML = articleHtml();
    this.gauges = [new WheelGauges(this.el('tya-gauges')), new WheelGauges(this.el('tya-gauges-small'))];
    this.strip = new StripView(this.el('tya-strip'), this.el('tya-line-key'), (lap) => this.toLap(lap));
    this.map = new LapMap(this.el('tya-map'), attackTrack(), TYRE_GHOST, (s) => this.seek(s));
    this.chain = new ChainStrip(ctx.status.card('attack-chain'));
    this.action = new ActionColumn(this.el('tya-action'), {
      primary: () => this.play(!this.playing),
      mute: (muted) => this.setSound(!muted),
      volume: (value) => audio.level.setVolume(value),
    });
    // The laps are silent until asked, as the car's own lap is.
    this.action.setMuted(true);
    audio.level.onChange(() => this.action.setVolume(audio.level.volume));
    onSegment(this.el('tya-speed'), (v) => this.setSpeed(v === '4' ? 4 : 1));
    this.el('tya-restart').addEventListener('click', () => this.toLap(0, Metres(0)));
    this.el('tya-car').addEventListener('change', (e) => {
      const { value } = e.target as HTMLSelectElement;
      if (hasAttack(value)) this.edit({ car: value });
    });
    this.el('tya-tyre').addEventListener('change', (e) => this.edit(withTyre(this.state, (e.target as HTMLSelectElement).value as TyreId)));
    for (let seat = 0; seat < MOST_GHOSTS; seat++) {
      this.el(`tya-ghost-${seat}`).addEventListener('change', (e) => this.edit({ ghosts: withGhost(this.state, seat, ((e.target as HTMLSelectElement).value || null) as TyreId | null) }));
    }
    this.el('tya-cold-day').addEventListener('click', () => this.edit({ ...COLD_DAY, laps: Math.max(COLD_DAY.laps, this.state.laps) }));
    this.el('tya-keep').addEventListener('click', () => this.setAside());
    for (const key of SLIDERS) {
      const input = this.el<HTMLInputElement>(`tya-${key}`);
      input.addEventListener('input', () => {
        this.edit({ [key]: Number(input.value) } as Partial<AttackState>, key);
      });
      input.addEventListener('change', () => (this.dragged = null));
    }
    onSegment(this.el('tya-pace'), (pace) => this.edit({ pace: pace as AttackPace }));
    this.el('tya-reset').addEventListener('click', () => this.edit(DEFAULT_ATTACK));
    // A hand near the button is the moment to fetch the engine: the sound then starts with the press.
    this.el('tya-action').querySelector('.action-mute')?.addEventListener('pointerenter', () => void this.fetchSound());
    ctx.keys.bind(ATTACK_KEY_CONTEXTS[0], attackKeys({
      toggle: () => this.play(!this.playing),
      step: (way) => this.step(Seconds(way * STEP_S)),
      mute: () => this.action.toggleMute(),
    }));
    ctx.view.onChange((mode) => {
      if (this.present) this.model?.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    this.demos.moveOn();
    const arriving = !this.present;
    const state = stateOf(route.query);
    const changed = !sameSettings(state, this.state);
    if (arriving) {
      // The camera's place hangs on the ghosts: it opens where it belongs and does not travel there. And before the
      // first run the address alone says whose model to build.
      this.state = this.shown ? { ...this.state, ghosts: state.ghosts } : state;
      this.takePlaces();
    }
    clearTimeout(this.addressTimer);
    this.landing = lapDistanceOf(route.query) ?? this.landing;
    if (changed || arriving) this.grasp();
    this.set(state);
    this.ask();
    this.land();
    if (arriving) this.demos.offer(demosOfPage('attack'));
    else this.demos.resume(route.query.demo);
  }

  leave(): void {
    this.demos.moveOn();
    clearTimeout(this.askTimer);
    clearTimeout(this.addressTimer);
    this.runner.stop();
    this.playing = false;
    this.setSound(false);
    this.present = false;
    // The shell keeps a section's cards together: the section's other page would stand under this one's.
    this.chain.draw(null);
    this.ctx.audio.suspend();
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    if (this.model) this.ctx.stage.release(this.model);
    this.standing = false;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
    this.sync();
  }

  layout(viewport: Viewport): PanelSizes {
    const { width, height, small } = viewport;
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const low = height <= LOW_PX;
    const dash = dashHeight(low ? 168 : 212, small);
    // In a low window the tool row takes two lines and would lie over the nearest wheel: the car is framed above it.
    const cover = low && !small ? { bottom: dash + LOW_TOOLS_PX } : undefined;
    return { right: 380, left: 320, dash, ...(cover ? { cover } : {}), rightLabel: t('Про кола на час') };
  }

  laidOut(): void {
    if (this.present && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    const own = t('Тут кола йдуть у справжньому темпі або вчетверо швидше: ×1 і ×4 у панелі приладів');
    return { modes: ['real'], unavailable: { slow: t('Тут програється записане коло, а не двигун на сталих обертах'), readable: own, slowdown: own } };
  }

  frame(dt: number): void {
    const { model, moment, frameState } = this;
    if (!this.present || !model) return;
    this.demos.frame();
    const { frozen } = this.ctx.time;
    this.holdStill(frozen);
    if (this.playing && !frozen) this.advance(Seconds(dt * this.speed));
    const lap = this.lapShown;
    if (!lap) {
      for (const ghost of frameState.ghosts) ghost.hidden = true;
      model.update(frameState);
      return;
    }
    const settings = this.shown!.settings;
    momentAt(lap, this.clock, moment);
    frameState.distance = driven(this.state.lap, moment, lap.trace.track);
    // The body leans by what the chassis feels, a little after the tyres give it.
    frameState.ax = moment.car.axF;
    frameState.ay = moment.car.ayF;
    frameState.steer = bendSteer(Metres(carOf(settings).body.wheelbaseM), moment.curvature);
    for (let w = 0; w < 4; w++) {
      frameState.temperature[w] = moment.tread[w]!;
      frameState.slide[w] = moment.slide[w]!;
    }
    for (let seat = 0; seat < frameState.ghosts.length; seat++) {
      const ghost = frameState.ghosts[seat]!;
      const run = this.rivals[seat];
      const ahead = run ? ghostAhead(run.result.laps, this.state.lap, this.clock, moment.car.s) : null;
      ghost.hidden = ahead === null;
      if (ahead !== null) ghost.ahead = ahead;
    }
    model.update(frameState);
    this.map.move(moment.car.index, frameState.ghosts);
    this.hear();
    this.sinceWritten += dt;
    if (this.sinceWritten >= WRITE_EVERY_S) this.write();
  }

  /** For checks in the browser console. */
  get debug() {
    const { state, clock, playing, shown, rivals, model } = this;
    return { state, lap: state.lap, clock, playing, shown: shown?.result ?? null, rivals: rivals.map((run) => run?.result ?? null), model };
  }

  // ---- The demonstrations (demo-player.ts)

  keep(): () => void {
    // A place the address asked for and the car has not come to yet stays there.
    if (this.landing === null) this.record();
    const { state, shown, base, aside, playing, speed, soundOn } = this;
    const place = this.landing ?? this.moment.car.s;
    return () => {
      Object.assign(this, { base, aside, shown });
      if (shown) {
        this.runs.set(keyOf(shown.settings), shown);
        this.dress(shown.settings);
      }
      this.set(state);
      this.ask();
      this.strip.select(this.state.lap);
      this.landing = place;
      this.land();
      this.setSpeed(speed);
      this.setSound(soundOn);
      // The address has had the visitor's place all along.
      this.playing = playing;
      this.sync();
    };
  }

  /** The car waits on the line for the words, which wait for the runs. */
  perform(run: AttackState): void {
    // What the visitor changed last and the run he set aside would be told of beside the step's.
    this.base = this.aside = null;
    this.playing = false;
    this.set(allowed(run));
    this.ask();
    this.toLap(this.state.lap, Metres(0));
  }

  ready(): Runs | null {
    const { shown, rivals, state } = this;
    if (!shown || !sameSettings(shown.settings, state)) return null;
    const runs = [shown, ...rivals];
    return runs.every((run): run is SetRun => run !== null && run.result.done) ? runs : null;
  }

  setOff(): void {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.play(true);
  }

  // ---- The run

  private get lapShown() {
    return this.shown?.result.laps[this.state.lap];
  }

  /** The run as it stands is what the next change is compared with. */
  private grasp(): void {
    if (this.shown?.result.done) this.base = this.shown;
  }

  /** The visitor's run first, then the ghosts'. */
  private ask(): void {
    clearTimeout(this.askTimer);
    this.failed = false;
    const { state, shown } = this;
    const wanted = [state.tyre, ...state.ghosts].map((tyre): AttackSettings => ({ ...settingsOf(state), tyre }));
    const concerns = ({ settings }: SetRun): boolean => [state, shown?.settings].some((one) => one && sameSettings({ ...settings, tyre: one.tyre }, one));
    for (const [key, run] of this.runs) if (!concerns(run)) this.runs.delete(key);
    this.runner.ask(wanted.map(requestOf), (result, index) => this.heard({ settings: wanted[index]!, result }, index === 0));
    this.lineUp();
    this.writeRun();
    this.sync();
  }

  /** A lap more, or the end, of a run asked for. An old run of the car stays on the page until the whole new one is here. */
  private heard(run: SetRun, own: boolean): void {
    const { settings, result } = run;
    this.runs.set(keyOf(settings), run);
    if (own) {
      const { shown } = this;
      if (result.failed) {
        this.failed = true;
        this.sayFailed();
        return;
      }
      if (shown?.result.done && shown.result !== result && !result.done && shown.settings.car === settings.car) return;
      this.keepPlace(() => (this.shown = run));
      this.dress(settings);
      this.land();
    }
    this.lineUp();
    this.writeRun();
  }

  /** In the panel, for beside the button the lap's clock would write over it. */
  private sayFailed(): void {
    this.put('tya-says', t('Кола не вдалося порахувати. Відкрий сторінку ще раз.'));
    this.put('tya-overheat', '');
    this.put('tya-wear', '');
    if (!this.lapShown) this.action.setStatus('');
  }

  /** The ghosts the panel has, as far as they drove the very laps the scene plays. */
  private lineUp(): void {
    const settings = this.shown?.settings;
    this.rivals = this.state.ghosts.map((tyre) => (settings && settings.tyre !== tyre && this.runs.get(keyOf({ ...settings, tyre }))) || null);
    this.sinceWritten = Infinity;
  }

  /** The run on the page set aside as A, or A let go. */
  private setAside(): void {
    // What he keeps under a demonstration is his, and the next step would let it go.
    this.demos.touched();
    if (this.aside) this.aside = null;
    else if (this.shown?.result.done) this.aside = this.shown;
    this.writeRun();
  }

  /** The scene as the run it plays: another car, or tyres of another width, is another model. */
  private dress(settings: AttackSettings): void {
    const { tyre } = settings;
    const car = carOf(settings);
    const built = [car.id, settings.wideFront, settings.wideRear].join();
    if (built !== this.built) {
      const old = this.model;
      const sameCar = this.built.startsWith(`${car.id},`);
      this.built = built;
      this.model = new AttackModel({ car, tyre, track: attackTrack(), sizes: drawnSizes(settings), ghosts: TYRE_GHOST.slice(0, (this.called = this.state.ghosts.length)) });
      this.model.setView(this.ctx.view.mode);
      this.model.setExplode(this.explode);
      // The stage lets go of the model it had itself.
      if (this.standing) this.stand(sameCar);
      else old?.dispose();
    }
    this.model!.setTyre(tyre);
    for (const gauges of this.gauges) gauges.scale(tyre);
    const { from, to } = treadMarks(tyre);
    this.put('tya-window', t('Зелена смуга — робоче вікно: {from}–{to}. Стрілка — температура протектора.', { from: num(from), to: degrees(to) }));
  }

  private stand(keepCamera: boolean): void {
    this.model!.update(this.frameState);
    this.ctx.stage.setModel(this.model!, { ...this.view(), keepCamera });
    this.standing = true;
  }

  private view(): { home: readonly [number, number, number]; fitScale: number } {
    const company = this.state.ghosts.length ? 'ghosts' : 'alone';
    return { home: company === 'ghosts' ? HOME_WITH_GHOSTS : HOME, fitScale: FIT[lowLayout() ? 'low' : narrowStage() ? 'phone' : 'desktop'][company] };
  }

  /** As many ghosts on the road as the panel has seats taken, each in its seat's colour. */
  private callGhosts(): void {
    const { length } = this.state.ghosts;
    if (length === this.called) return;
    const alone = !length || !this.called;
    this.called = length;
    this.model!.setGhosts(TYRE_GHOST.slice(0, length));
    // The first ghost in, or the last one out: the camera makes room for them, or comes back to the tyres.
    if (alone && this.standing) {
      const { stage } = this.ctx;
      const { home, fitScale } = this.view();
      stage.fitScale = fitScale;
      stage.focusWhole({ direction: home });
    }
  }

  /** Another lap or another run under the car: its laps are of another length in time, so the car stays at its metre. */
  private keepPlace(change: () => void): void {
    const before = this.lapShown;
    // A lap that is not there yet leaves the car where it was last seen.
    if (before) momentAt(before, this.clock, this.moment);
    const { s } = this.moment.car;
    change();
    const now = this.lapShown;
    if (now && now !== before && this.landing === null) this.clock = timeAtDistance(now.trace, s);
  }

  /** Puts the car at the place an address asked for, once its lap is here. */
  private land(): void {
    const lap = this.lapShown;
    if (!lap || this.landing === null) return;
    this.clock = timeAtDistance(lap.trace, this.landing);
    this.landing = null;
    this.sinceWritten = Infinity;
  }

  // ---- The drive

  /** At the very end of the last lap: the button starts the run again. */
  private get finished(): boolean {
    const { shown } = this;
    return !!shown?.result.done && this.state.lap === shown.result.laps.length - 1 && this.clock >= this.lapShown!.trace.lapTime;
  }

  private play(on: boolean): void {
    if (on && this.finished) this.toLap(0, Metres(0));
    this.playing = on;
    this.sync();
    if (!on) this.recordLater();
  }

  private advance(dt: Seconds): void {
    let clock = this.clock + dt;
    for (;;) {
      const lap = this.lapShown;
      if (!lap) return;
      const { lapTime } = lap.trace;
      if (clock < lapTime) break;
      const { laps, done } = this.shown!.result;
      if (this.state.lap + 1 >= laps.length) {
        // The last lap ends the drive; a lap still being worked out is waited for on the line.
        this.clock = Seconds(lapTime);
        if (done) this.play(false);
        return;
      }
      clock -= lapTime;
      this.state = { ...this.state, lap: this.state.lap + 1 };
      this.strip.select(this.state.lap);
    }
    this.clock = Seconds(clock);
  }

  /** Onto a lap, at the metre the car is at or at `s`. */
  private toLap(lap: number, s: Metres = this.moment.car.s): void {
    this.state = allowed({ ...this.state, lap });
    this.strip.select(this.state.lap);
    this.seek(s);
  }

  private seek(s: Metres): void {
    this.landing = s;
    this.land();
    this.sync();
    this.recordLater();
  }

  /** Five seconds on or back, over the start line into the lap beside it. */
  private step(by: Seconds): void {
    const lap = this.lapShown;
    if (!lap) return;
    const { laps } = this.shown!.result;
    let clock = this.clock + by;
    if (clock < 0 && this.state.lap > 0) {
      clock += laps[this.state.lap - 1]!.trace.lapTime;
      this.state = { ...this.state, lap: this.state.lap - 1 };
    } else if (clock >= lap.trace.lapTime && this.state.lap + 1 < laps.length) {
      clock -= lap.trace.lapTime;
      this.state = { ...this.state, lap: this.state.lap + 1 };
    }
    this.clock = Seconds(Math.min(this.lapShown!.trace.lapTime, Math.max(0, clock)));
    this.strip.select(this.state.lap);
    this.sinceWritten = Infinity;
    this.sync();
    this.recordLater();
  }

  private setSpeed(speed: 1 | 4): void {
    this.speed = speed;
    setSegment(this.el('tya-speed'), String(speed));
    // At four times the pace the engine would race: it is silent then.
    if (speed !== 1) this.sound?.stop();
    this.sync();
  }

  // ---- The sound

  private setSound(on: boolean): void {
    if (on === this.soundOn) return;
    this.soundOn = on;
    if (on) {
      this.ctx.audio.resume();
      this.ctx.audio.level.setMuted(false);
      void this.fetchSound();
    } else this.sound?.stop();
    if (this.action.muted === on) this.action.setMuted(!on);
    this.sync();
  }

  private fetchSound(): Promise<void> {
    this.soundComing ??= withDictionaries(['engine-common', 'engine-records'], () => import('./attack-sound.ts')).then(
      ({ AttackSound: Made }) => void (this.soundMade = Made),
      (error: unknown) => {
        // The network may bring it the next time.
        this.soundComing = null;
        console.error(error);
      },
    );
    return this.soundComing;
  }

  private hear(): void {
    if (!this.soundOn || this.speed !== 1 || !this.soundMade) return;
    const { engine } = carOf(this.shown!.settings);
    if (engine !== this.soundEngine) {
      this.sound?.stop();
      this.sound = new this.soundMade(this.ctx.audio, engine);
      this.soundEngine = engine;
    }
    this.sound!.play(this.lapShown!.trace, this.clock, this.playing, performance.now(), this.soundWanted);
  }

  private readonly soundWanted = (): boolean => this.present && this.soundOn && this.speed === 1;

  // ---- The state

  /** `slider`: the one it comes from. One put back where it stood never says that it was let go, so any other control ends its turn. */
  private edit(change: Partial<AttackState>, slider: SliderKey | null = null): void {
    this.demos.touched();
    // Another ghost changes nothing of the run itself: the strip of effects goes on telling of the last change that did.
    if ((slider === null || slider !== this.dragged) && !(Object.keys(change).length === 1 && 'ghosts' in change)) this.grasp();
    this.dragged = slider;
    this.set(allowed({ ...this.state, ...change }));
    clearTimeout(this.askTimer);
    this.askTimer = setTimeout(() => this.ask(), ASK_MS);
    this.recordLater();
    // The neighbours in the title are links that keep the settings: a type chosen in the panel renames them at once.
    if (['car', 'tyre', 'ghosts'].some((key) => key in change)) this.record();
  }

  private set(state: AttackState): void {
    this.keepPlace(() => (this.state = state));
    if (!this.shown) this.dress(state);
    // At once, though the runs are asked for a little later: a seat must not show the gap of the type that left it.
    this.lineUp();
    this.callGhosts();
    this.writePanel();
    this.showTitle();
    this.sinceWritten = Infinity;
  }

  private recordLater(): void {
    clearTimeout(this.addressTimer);
    // A lap looked at in a demonstration is not the visitor's own place.
    if (!this.demos.playing) this.addressTimer = setTimeout(() => this.record(), ADDRESS_MS);
  }

  private record(): void {
    clearTimeout(this.addressTimer);
    if (!this.present) return;
    const { s } = this.moment.car;
    // The lap and the metre of one moment, driving or not: an old metre on a later lap would be a place the car never was.
    const query = { ...this.ctx.router.current.query, ...queryOf(this.state), ls: s >= 0.5 ? lapDistanceParam(s) : undefined };
    this.ctx.router.replace({ query: known(query) });
    this.showTitle();
  }

  // ---- What the page says

  private put(id: string, text: string): void {
    const el = this.el(id);
    if (el.textContent !== text) el.textContent = text;
  }

  /** HTML of a place that is written again and again. */
  private fill(id: string, html: string): void {
    if (this.filled.get(id) === html) return;
    this.filled.set(id, html);
    this.el(id).innerHTML = html;
  }

  private writePanel(): void {
    const { state } = this;
    const { car, tyre, ghosts } = state;
    this.el<HTMLSelectElement>('tya-car').value = car;
    this.put('tya-car-note', carOf(state).dimensions ? '' : t('Форма кузова умовна: розмірів цього авто на сайті ще немає.'));
    this.el<HTMLSelectElement>('tya-tyre').value = tyre;
    for (let seat = 0; seat < MOST_GHOSTS; seat++) {
      const select = this.el<HTMLSelectElement>(`tya-ghost-${seat}`);
      select.value = ghosts[seat] ?? '';
      // Seats fill from the first one on.
      select.disabled = seat > ghosts.length;
      // A ghost on the visitor's own tyres would be the visitor himself.
      for (const option of select.querySelectorAll('option')) option.disabled = option.value === tyre;
    }
    const { from, to } = treadMarks(tyre);
    this.put('tya-tyre-note', t('Гума працює від {from} до {to} (оцінка).', { from: degrees(from), to: degrees(to) }));
    const usual = coldBar(tyre, DEFAULT_ATTACK.front);
    const pressure = (key: 'front' | 'rear'): [string, string] => [
      state[key] === 0 ? t('{n}, звичайний', { n: bar(usual) }) : bar(coldBar(tyre, state[key])),
      t('Його ставлять на холодній шині. Нагріта покаже більше.'),
    ];
    const made = factorySizes(car);
    const widths = { wideFront: widthText(made[0], state.wideFront), wideRear: widthText(made[1], state.wideRear) };
    for (const key of ['wideFront', 'wideRear'] as const) Object.assign(this.el<HTMLInputElement>(`tya-${key}`), { min: widths[key].min, max: widths[key].max });
    const texts: Record<SliderKey, [string, string]> = {
      wideFront: [widths.wideFront.text, widths.wideFront.note],
      wideRear: [widths.wideRear.text, widths.wideRear.note],
      front: pressure('front'),
      rear: pressure('rear'),
      air: [degrees(state.air), t('Стільки ж мають шини на старті.')],
      road: [degrees(state.road), t('У сонячний день дорога гарячіша за повітря.')],
      laps: [num(state.laps), state.pace === 'warm' ? t('І ще два кола перед ними, щоб нагріти шини.') : ''],
    };
    for (const key of SLIDERS) {
      const input = this.el<HTMLInputElement>(`tya-${key}`);
      const [text, note] = texts[key];
      if (Number(input.value) !== state[key]) input.value = String(state[key]);
      input.setAttribute('aria-valuetext', text);
      this.put(`tya-${key}-value`, text);
      this.put(`tya-${key}-note`, note);
    }
    setSegment(this.el('tya-pace'), state.pace);
    this.put('tya-pace-note', state.pace === 'warm' ? t('Перші два кола на чотирьох п’ятих зчеплення, без годинника.') : t('Перше ж коло на час, на холодних шинах.'));
  }

  /** What the run came to: the strip of laps, the sentences, the run set aside and the strip of effects. */
  private writeRun(): void {
    const { shown, rivals, aside } = this;
    if (!shown) return;
    const { settings, result } = shown;
    const lines = [
      ...rivals.map((run, seat) => ({ laps: run?.result.laps ?? [], colour: TYRE_GHOST[seat]! })),
      ...(aside && aside.result !== result ? [{ laps: aside.result.laps, colour: null }] : []),
    ];
    const strip = stripOf(result.laps, result.canonical, lines.map((line) => line.laps));
    this.strip.draw(strip, lapsDriven(settings), lines.map((line) => line.colour));
    this.strip.select(this.state.lap);
    this.el('tya-a-key').hidden = !aside || aside.result === result;
    if (this.failed) this.sayFailed();
    else if (result.done) {
      this.put('tya-says', runText(strip, result.laps, settings));
      this.put('tya-overheat', overheatText(overheatsFirst(result.laps, settings.tyre), carOf(settings)));
      this.put('tya-wear', this.wearText(result));
      this.chain.draw(chainStrip(this.base && attackChain(this.base, shown)));
    }
    const side = [shown, ...rivals.filter((run) => run !== null)];
    this.put('tya-first-lap', side.length > rivals.length && side.every((run) => run.result.done) ? firstLapText(firstLaps(side), side) : '');
    this.writeCompared();
    this.sinceWritten = Infinity;
    this.sync();
  }

  /** The run set aside as A beside the one now, lap by lap. */
  private writeCompared(): void {
    const { aside, shown } = this;
    const ready = !!shown?.result.done;
    this.put('tya-keep', aside ? t('Забути A') : t('Запам’ятати як A'));
    this.el<HTMLButtonElement>('tya-keep').disabled = !aside && !ready;
    // While a new run is on its way the table stays with the one shown.
    this.fill('tya-ab', comparedHtml(aside, aside && ready ? shown : null, aside && ready ? compareRuns(aside, shown!) : null));
  }

  private wearText({ laps }: AttackResult): string {
    const [start, end] = [laps[0]!.tread, laps.at(-1)!.tread];
    const worn = [0, 1, 2, 3].map((w) => start[w]! - end[end.length - 4 + w]!);
    return t('Протектор стерся щонайбільше на {n} за всі кола (оцінка).', { n: mm(Math.max(...worn), 2) });
  }

  /** The figures of the moment, a few times a second. */
  private write(): void {
    this.sinceWritten = 0;
    const lap = this.lapShown;
    if (!lap) return;
    const { moment } = this;
    // Of the run that plays: the panel may already stand on the next one.
    const { settings, result } = this.shown!;
    const cold: readonly [BarGauge, BarGauge] = [coldBar(settings.tyre, settings.front), coldBar(settings.tyre, settings.rear)];
    for (const gauges of this.gauges) gauges.draw(moment, cold);
    const name = lap.warming ? t('Прогрів {n} з {of}', { n: lap.number, of: lapsDriven(settings) - settings.laps }) : t('Коло {n} з {of}', { n: lap.number, of: settings.laps });
    this.action.setStatus(`${name} · ${clockText(this.clock, 1)}`);
    this.put('tya-pace-now', speedText(moment.car.v));
    const { s } = moment.car;
    this.writeRivals(s);
    this.writeLinks(settings, result.facts, s);
  }

  /** The ghosts' gaps at this metre: in the left panel in words, over the strip of laps as a timing board has them. */
  private writeRivals(s: Metres): void {
    const { state, shown, rivals } = this;
    const each = state.ghosts.map((tyre, seat): RivalShown => {
      const run = rivals[seat];
      return { tyre, seat, failed: !!run?.result.failed, gap: run ? gapAt(shown!.result.laps, run.result.laps, state.lap, s) : null };
    });
    this.el('tya-rivals-box').hidden = !each.length;
    this.fill('tya-rivals-rows', each.map(rivalRowHtml).join(''));
    this.fill('tya-rivals', each.map(rivalKeyHtml).join(''));
  }

  /** The same place of the same lap elsewhere on the site, as far as those pages have this car. */
  private writeLinks(settings: AttackSettings, facts: AttackFacts | null, s: Metres): void {
    const car = carOf(settings);
    const onOil = TRACK_TYRE_IDS.includes(settings.tyre);
    const link = (id: string, there: boolean | undefined, href: string): void => {
      const a = this.el<HTMLAnchorElement>(id);
      a.href = this.ctx.router.link(href);
      // The item goes with its link, so that no empty bullet stays.
      (a.closest<HTMLElement>('li') ?? a).hidden = !there;
    };
    link('tya-car-link', facts?.carLap, carLapHref(car, s));
    link('tya-oil-link', facts?.oilPage, oilHref(car, s, onOil ? settings.tyre : null));
    const any = !!facts && (facts.carLap || facts.oilPage);
    this.el('tya-links-title').hidden = !any;
    this.put('tya-links-note', !any ? '' : !onOil ? t('Там кола їдуть без тепла й на інших шинах: цього типу вони не мають.')
      : facts.carLap && facts.oilPage ? t('Там кола їдуть без тепла: авто на заводських шинах, олива на цьому типі.') : t('Там кола їдуть без тепла.'));
    this.put('tya-box-note', facts && !facts.ownGearbox ? t('Справжньої коробки цього авто розділ коробок ще не має, тож на колі воно їде з умовною.') : '');
  }

  /** The button, the speeds and the state of the work. */
  private sync(): void {
    const moved = (this.state.lap > 0 || this.clock > 0) && !this.finished;
    this.action.setLabel(this.playing ? t('Пауза') : moved ? t('Продовжити') : t('Поїхали'), this.playing);
    if (!this.lapShown) this.action.setStatus(t('Рахую кола…'));
    this.el('tya-strip').setAttribute('aria-busy', String(!this.shown?.result.done || !sameSettings(this.shown.settings, this.state)));
    const mute = this.el('tya-action').querySelector<HTMLElement>('.action-mute');
    const why = this.speed === 1 ? '' : t('На ×4 звук вимкнено');
    if (mute && mute.title !== why) mute.title = why;
  }

  private neighbour(way: -1 | 1): WalkLink {
    const tyre = TYRE_IDS[(TYRE_IDS.indexOf(this.state.tyre) + way + TYRE_IDS.length) % TYRE_IDS.length]!;
    return { href: formatRoute({ section: 'tyres', page: 'attack', path: [], query: known(queryOf(withTyre(this.state, tyre))) }), title: TYRE_NAMES[tyre], short: TYRE_NAMES[tyre] };
  }

  private showTitle(): void {
    const { state } = this;
    this.figuresShown = this.wantsFigures();
    this.ctx.title.set({
      title: t('На час'),
      sub: [esc(carOf(state).name), esc(inSentence(state.tyre)), t('дорога {at}', { at: degrees(state.road) })].join(' · '),
      walk: { prev: this.neighbour(-1), next: this.neighbour(1) },
      actions: this.figuresShown ? [{ key: 'tya-figures', label: leftLabel(), run: () => this.toggleFigures() }] : [],
    });
    document.title = t('{title}. Анатомія авто', { title: t('На час') });
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return !phoneLayout() && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  // ---- The shell's shared places

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools, view } = this.ctx;
    audio.suspend();
    const small = phoneLayout();
    const results = slots.results.parent;
    const { body } = document;
    this.borrowed = [
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), leftLabel()),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      // The camera follows the car: turned about it, the bends could not be told from the camera's own turn.
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small),
      () => tools.explode(null),
    ];
    slots.partCard.hidden = true;
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    this.dress(this.shown?.settings ?? this.state);
    this.model!.setView(view.mode);
    this.model!.setExplode(this.explode);
    this.stand(false);
    keys.use(ATTACK_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, about: t('Про кола на час'), first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    this.ctx.time.refresh();
    panels.relayout();
  }

  /** A page held still for a picture keeps its resolution and its camera. */
  private holdStill(frozen: FreezeOptions | null): void {
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      this.ctx.stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }
}
