// The laps against the clock (`#/tyres/attack`; the tyres plan, stage T4b): one car laps the test circuit on tyres that
// begin cold, warm with every slide and at last hold or overheat. The panel sets the type, the cold pressures, the air,
// the road, the laps and the pace; a worker works the run out lap by lap (attack-runner.ts), and the page only plays
// what was recorded, so the 3D, the four gauges, the strip and the words read the same numbers.
//
// The run is worked out as the page opens and after every change, so the button starts a lap that is already there. A
// change keeps the lap and the metre the car is at. The strip of effects compares the finished run with the one before
// the hand was put on the control.

import './tyres.css';
import './attack.css';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { AttackModel, bendSteer, newAttackFrame } from '../../scene/tyres/attack-model.ts';
import { leftLabel } from '../../shell/panels.ts';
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
import { WheelGauges } from './attack-gauges.ts';
import type { AttackRequest } from './attack-job.ts';
import { ATTACK_KEY_CONTEXTS, attackKeys } from './attack-keys.ts';
import { LapMap } from './attack-map.ts';
import { dashHtml, resultsHtml, settingsHtml, SLIDERS, type SliderKey } from './attack-markup.ts';
import { driven, momentAt, newAttackMoment } from './attack-moment.ts';
import { carLapHref, oilHref } from './attack-pages.ts';
import { AttackRunner, attackTrack, type AttackResult } from './attack-runner.ts';
import { chainStrip, clockText, runText } from './attack-says.ts';
import type { AttackSound } from './attack-sound.ts';
import { allowed, ATTACK_CAR, coldBar, DEFAULT_ATTACK, lapsDriven, queryOf, sameSettings, settingsOf, stateOf, type AttackSettings, type AttackState } from './attack-state.ts';
import { stripOf } from './attack-strip.ts';
import { StripView } from './attack-strip-view.ts';
import { ChainStrip } from './chain-strip.ts';
import { bar, degrees, esc, inSentence, mm, num, speedText } from './words.ts';

const BODY_CLASS = 'tyres-attack';
const PANEL_CLOSED = 'panel-closed';
const PHONE = 860;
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
const STEP_S = 5;

const requestOf = ({ tyre, front, rear, ...rest }: AttackSettings): AttackRequest => ({ ...rest, car: ATTACK_CAR.id, tyre, front: coldBar(tyre, front), rear: coldBar(tyre, rear) });

export class AttackPage implements Omit<Section, 'id' | 'solidLabel'> {
  private ctx!: SectionContext;
  private state: AttackState = DEFAULT_ATTACK;
  private readonly runner = new AttackRunner();
  private model: AttackModel | null = null;
  private readonly moment = newAttackMoment();
  private readonly frameState = newAttackFrame();
  /** The run the scene plays, and the one before the control was touched. */
  private shown: SetRun | null = null;
  private base: SetRun | null = null;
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
  private soundComing: Promise<void> | null = null;
  private present = false;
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
    this.map = new LapMap(this.el('tya-map'), attackTrack(), (s) => this.seek(s));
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
    this.el('tya-tyre').addEventListener('change', (e) => this.edit({ tyre: (e.target as HTMLSelectElement).value as TyreId }));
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
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    clearTimeout(this.addressTimer);
    this.landing = lapDistanceOf(route.query) ?? this.landing;
    const state = stateOf(route.query);
    const changed = !sameSettings(state, this.state);
    if (changed || arriving) this.grasp();
    this.set(state);
    this.ask();
    this.land();
  }

  leave(): void {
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
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
    this.sync();
  }

  layout({ width, height, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const low = height <= LOW_PX;
    const dash = dashHeight(low ? 168 : 212, small);
    // In a low window the tool row takes two lines and would lie over the nearest wheel: the car is framed above it.
    return { right: 380, left: 320, dash, ...(low && !small ? { cover: { bottom: dash + LOW_TOOLS_PX } } : {}), rightLabel: t('Про кола на час') };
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
    const { frozen } = this.ctx.time;
    this.holdStill(frozen);
    if (this.playing && !frozen) this.advance(Seconds(dt * this.speed));
    const lap = this.lapShown;
    if (!lap) {
      model.update(frameState);
      return;
    }
    momentAt(lap, this.clock, moment);
    frameState.distance = driven(this.state.lap, moment, lap.trace.track);
    // The body leans by what the chassis feels, a little after the tyres give it.
    frameState.ax = moment.car.axF;
    frameState.ay = moment.car.ayF;
    frameState.steer = bendSteer(Metres(ATTACK_CAR.body.wheelbaseM), moment.curvature);
    for (let w = 0; w < 4; w++) {
      frameState.temperature[w] = moment.tread[w]!;
      frameState.slide[w] = moment.slide[w]!;
    }
    model.update(frameState);
    this.map.move(moment.car.index);
    this.hear();
    this.sinceWritten += dt;
    if (this.sinceWritten >= WRITE_EVERY_S) this.write();
  }

  /** For checks in the browser console. */
  get debug(): { lap: number; clock: number; playing: boolean; shown: AttackResult | null; model: AttackModel | null } {
    return { lap: this.state.lap, clock: this.clock, playing: this.playing, shown: this.shown?.result ?? null, model: this.model };
  }

  // ---- The run

  private get lapShown() {
    return this.shown?.result.laps[this.state.lap];
  }

  /** The run as it stands is what the next change is compared with. */
  private grasp(): void {
    if (this.shown?.result.done) this.base = this.shown;
  }

  private ask(): void {
    clearTimeout(this.askTimer);
    const settings = settingsOf(this.state);
    this.runner.ask(requestOf(settings), (result) => this.heard({ settings, result }));
    this.sync();
  }

  /** A lap more, or the end, of the run asked for. An old run stays on the page until the whole new one is here. */
  private heard(run: SetRun): void {
    const { result } = run;
    if (result.failed) {
      // Beside the button the lap's clock would write over it.
      this.put('tya-says', t('Кола не вдалося порахувати. Відкрий сторінку ще раз.'));
      this.put('tya-wear', '');
      if (!this.lapShown) this.action.setStatus('');
      return;
    }
    if (this.shown?.result.done && this.shown.result !== result && !result.done) return;
    this.keepPlace(() => (this.shown = run));
    this.land();
    this.writeRun();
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
      // Under the press itself where the engine is already here: a browser may let no sound start later.
      this.sound?.wake();
      void this.fetchSound();
    } else this.sound?.stop();
    if (this.action.muted === on) this.action.setMuted(!on);
    this.sync();
  }

  private fetchSound(): Promise<void> {
    this.soundComing ??= withDictionaries(['engines', 'presets', 'systems'], () => import('./attack-sound.ts')).then(
      ({ AttackSound: Made }) => void (this.sound = new Made(this.ctx.audio, ATTACK_CAR.engine)),
      (error: unknown) => {
        // The network may bring it the next time.
        this.soundComing = null;
        console.error(error);
      },
    );
    return this.soundComing;
  }

  private hear(): void {
    if (!this.soundOn || this.speed !== 1 || !this.sound) return;
    this.sound.play(this.lapShown!.trace, this.clock, this.playing, performance.now(), this.soundWanted);
  }

  private readonly soundWanted = (): boolean => this.present && this.soundOn && this.speed === 1;

  // ---- The state

  /** `slider`: the one it comes from. One put back where it stood never says that it was let go, so any other control ends its turn. */
  private edit(change: Partial<AttackState>, slider: SliderKey | null = null): void {
    if (slider === null || slider !== this.dragged) this.grasp();
    this.dragged = slider;
    this.set(allowed({ ...this.state, ...change }));
    clearTimeout(this.askTimer);
    this.askTimer = setTimeout(() => this.ask(), ASK_MS);
    this.recordLater();
    // The neighbours in the title are links that keep the settings: a type chosen in the panel renames them at once.
    if ('tyre' in change) this.record();
  }

  private set(state: AttackState): void {
    this.keepPlace(() => (this.state = state));
    this.model?.setTyre(state.tyre);
    for (const gauges of this.gauges) gauges.scale(state.tyre);
    this.writePanel();
    this.showTitle();
    this.sinceWritten = Infinity;
  }

  private recordLater(): void {
    clearTimeout(this.addressTimer);
    this.addressTimer = setTimeout(() => this.record(), ADDRESS_MS);
  }

  private record(): void {
    clearTimeout(this.addressTimer);
    if (!this.present) return;
    const { s } = this.moment.car;
    // The lap and the metre of one moment, driving or not: an old metre on a later lap would be a place the car never was.
    const query = { ...this.ctx.router.current.query, ...queryOf(this.state), ls: s >= 0.5 ? lapDistanceParam(s) : undefined };
    this.ctx.router.replace({ query: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
    this.showTitle();
  }

  // ---- What the page says

  private put(id: string, text: string): void {
    const el = this.el(id);
    if (el.textContent !== text) el.textContent = text;
  }

  private writePanel(): void {
    const { state } = this;
    const { tyre } = state;
    this.el<HTMLSelectElement>('tya-tyre').value = tyre;
    const { from, to } = treadMarks(tyre);
    this.put('tya-tyre-note', t('Гума працює від {from} до {to} (оцінка).', { from: degrees(from), to: degrees(to) }));
    const usual = coldBar(tyre, DEFAULT_ATTACK.front);
    const pressure = (key: 'front' | 'rear'): [string, string] => [
      state[key] === 0 ? t('{n}, звичайний', { n: bar(usual) }) : bar(coldBar(tyre, state[key])),
      t('Його ставлять на холодній шині. Нагріта покаже більше.'),
    ];
    const texts: Record<SliderKey, [string, string]> = {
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
    this.put('tya-window', t('Зелена смуга — робоче вікно: {from}–{to}. Стрілка — температура протектора.', { from: num(from), to: degrees(to) }));
  }

  /** What the run came to: the strip of laps, the sentences, the strip of effects. */
  private writeRun(): void {
    const { settings, result } = this.shown!;
    const strip = stripOf(result.laps, result.canonical);
    this.strip.draw(strip, lapsDriven(settings));
    this.strip.select(this.state.lap);
    if (result.done) {
      this.put('tya-says', runText(strip, result.laps, settings));
      this.put('tya-wear', this.wearText(result));
      this.chain.draw(chainStrip(this.base && attackChain(this.base, this.shown!)));
    }
    this.sinceWritten = Infinity;
    this.sync();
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
    const { state, moment } = this;
    // Of the run that plays: the panel may already stand on the next one.
    const { settings } = this.shown!;
    const cold: readonly [BarGauge, BarGauge] = [coldBar(settings.tyre, settings.front), coldBar(settings.tyre, settings.rear)];
    for (const gauges of this.gauges) gauges.draw(moment, cold);
    const name = lap.warming ? t('Прогрів {n} з {of}', { n: lap.number, of: lapsDriven(settings) - settings.laps }) : t('Коло {n} з {of}', { n: lap.number, of: settings.laps });
    this.action.setStatus(`${name} · ${clockText(this.clock, 1)}`);
    this.put('tya-pace-now', speedText(moment.car.v));
    const { s } = moment.car;
    this.el<HTMLAnchorElement>('tya-car-link').href = this.ctx.router.link(carLapHref(ATTACK_CAR, s));
    const onOil = TRACK_TYRE_IDS.includes(state.tyre);
    this.el<HTMLAnchorElement>('tya-oil-link').href = this.ctx.router.link(oilHref(ATTACK_CAR, s, onOil ? state.tyre : null));
    this.put('tya-links-note', onOil ? t('Там кола їдуть без тепла: авто на заводських шинах, олива на цьому типі.') : t('Там кола їдуть без тепла й на інших шинах: цього типу вони не мають.'));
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
    const { t: type, y } = queryOf({ ...this.state, tyre });
    const query = Object.fromEntries(Object.entries({ t: type, y }).filter((entry): entry is [string, string] => entry[1] !== undefined));
    return { href: formatRoute({ section: 'tyres', page: 'attack', path: [], query }), title: TYRE_NAMES[tyre], short: TYRE_NAMES[tyre] };
  }

  private showTitle(): void {
    const { state } = this;
    this.figuresShown = this.wantsFigures();
    this.ctx.title.set({
      title: t('На час'),
      sub: [esc(ATTACK_CAR.name), esc(inSentence(state.tyre)), t('дорога {at}', { at: degrees(state.road) })].join(' · '),
      walk: { prev: this.neighbour(-1), next: this.neighbour(1) },
      actions: this.figuresShown ? [{ key: 'tya-figures', label: leftLabel(), run: () => this.toggleFigures() }] : [],
    });
    document.title = t('{title}. Анатомія авто', { title: t('На час') });
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return window.innerWidth > PHONE && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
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
    const small = window.innerWidth <= PHONE;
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
    this.model ??= new AttackModel({ car: ATTACK_CAR, tyre: this.state.tyre, track: attackTrack() });
    this.model.setView(view.mode);
    this.model.setExplode(this.explode);
    this.model.update(this.frameState);
    stage.setModel(this.model, { home: HOME, fitScale: small ? 0.9 : 0.78 });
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
