// The car's lap (`#/car/<car>?m=lap`; whole-car plan, the lap replay; stage C3b): the car of the overview laps the test
// circuit on its own tyres. The lap is the site's canonical one, the same time as on the oil page and in the
// suspensions' lap scene; the chassis plays it in the prescribed mode (lap-replay.ts), so the body rolls and pitches over
// the floor, the wheels steer, turn and take their loads, the engine turns at the lap's revs and the gearbox glows along
// the gear it is in. The circuit itself lies under the car and turns and moves under it (track-model.ts), so the car
// keeps the camera's frame. Below the stage the instruments: the tachometer with the speed and the gear, the oil pressure of the
// factory oil system, the g-g meter, the map and the four friction circles. The panel lists the worst moments of every
// system, takes the moment to the oil page and the lap scene by its distance from the start (ls=), and says what the
// model leaves out, the count of its impossible samples among it.
//
// The sound follows the lap's revs and throttle through the lap-trace load, as on the oil page, so the turbo engines
// keep their boost; slowed down to ×¼ it is off. The work comes from a worker (lap-runner.ts): the page never waits.
// The section owns the stage, the model and the address; this module owns the lap while the mode is on.
//
// Stage U9b: the dash is the oil page's, on the shared widgets: the action column ('Go', ×1 and 'From the start', the
// sound and its volume, the moment's line), then the instruments, each a column of the shared dash. Space plays and
// pauses, , and . move by five seconds, M is the sound (lap-keys.ts); the way back to the overview is the ModeTabs'.

import * as THREE from 'three';
import { engineById } from '../../data/engines.ts';
import { sectorName } from '../../data/vehicle-names.ts';
import { catalogueTorqueMap } from '../../designer/torque-map.ts';
import { poseAt, memberAngles } from '../../drivetrain/table-drive.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import { registerLoad } from '../../engine/load-registry.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { buildersRule } from '../../lubrication/bearings.ts';
import { carFrame, type CarAssembly, type CarFrame } from '../../scene/car/assembly.ts';
import { toScene } from '../../scene/car/car-frame.ts';
import { RoadRoom } from '../../scene/car/road-look.ts';
import { TrackModel } from '../../scene/car/track-model.ts';
import type { GearboxFrame } from '../../scene/gearbox/gearbox-model.ts';
import type { SectionContext, Viewport } from '../../shell/section.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { newReplayState, replayAt, type ReplayState } from '../../suspension/lap-replay.ts';
import { OVERFULL } from '../../suspension/lap-wheels.ts';
import { reliefBarOf } from '../../systems/oil.ts';
import { cgPoint, tyreRadiiM, type CarRecord } from '../../vehicle/car.ts';
import { BarGauge, type CrankRpm, Metres, type Radians, type RpmPerS, Seconds } from '../../shared/units.ts';
import { newLapSample, sampleLap, timeAtDistance, type LapSample } from '../../vehicle/lap.ts';
import { lapDistanceOf, lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { LapTraceLoad, lapTraceSpec } from '../../vehicle/lap-trace-load.ts';
import { lapFollowAt, newLapFollow } from '../../vehicle/lap-trace-follow.ts';
import { GgMeter, PressureGauge, TrackMap } from '../sump/gauges.ts';
import { suspensionLapTarget } from '../sump/lap-links.ts';
import { attackTarget } from '../tyres/attack-target.ts';
import { Tacho } from '../widgets/tacho.ts';
import { escapeHtml } from './article.ts';
import { FrictionCircles } from './friction-circles.ts';
import { LapBrakes } from './lap-brakes.ts';
import { heatLapTarget } from './lap-discs.ts';
import type { CarLapData } from './lap-job.ts';
import type { CarMoment } from './lap-moments.ts';
import { CarLapRunner } from './lap-runner.ts';
// The tachometer and the start button are styled by the engine pages' file, as on the gearbox pages.
import '../engines/engines.css';
import './lap.css';
import type { CarId } from '../../data/ids.ts';
import type { QueryText } from '../../shell/routes.ts';

registerLoad('lap-trace', LapTraceLoad);

/** Real seconds between two writes of the words and the links. */
const WRITE_EVERY_S = 0.2;
/** Real milliseconds between two commands to the sound. */
const SOUND_EVERY_MS = 50;
/** The button showing a moment starts this long before the moment, slowed down to SLOW. */
const LEAD_S = 1;
const SLOW = 0.25;

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const fmt = (v: number, digits = 1): string => FORMATS[digits]!.format(v);

/** A lap time as m:ss,s. */
export const lapClock = (s: number): string => {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${fmt(rest, 1)}`;
};

const WHEEL = (): readonly string[] => [t('переднє ліве'), t('переднє праве'), t('заднє ліве'), t('заднє праве')];

/** One worst moment in words. */
export function momentText(m: CarMoment): string {
  const sector = m.sector ? sectorName(m.sector) : t('між поворотами');
  const wheel = m.corner >= 0 ? WHEEL()[m.corner]! : '';
  switch (m.kind) {
    case 'oil':
      return t('{sector}: тиск оливи падає до {p} бар, а вкладишам треба {need}; це триває {s} с', { sector, p: fmt(m.value), need: fmt(m.ref), s: fmt(m.duration) });
    case 'grip':
      // Past its circle the wheel is asked for more than the tyre has: one of the impossible moments the limits count.
      return m.value > OVERFULL
        ? t('{sector}: {wheel} колесо мало б дати {u} % свого кола тертя, тобто більше, ніж може шина', { sector, wheel, u: fmt(m.value * 100, 0) })
        : t('{sector}: {wheel} колесо бере {u} % свого кола тертя', { sector, wheel, u: fmt(m.value * 100, 0) });
    case 'stop':
      return t('{sector}: {wheel} колесо тисне на відбійник із силою {kn} кН', { sector, wheel, kn: fmt(m.value / 1000) });
    case 'transfer':
      return t('{sector}: найбільше навантаження на колесо: {wheel}, {kn} кН, у {x} раза більше, ніж коли авто стоїть', { sector, wheel, kn: fmt(m.value / 1000), x: fmt(m.ref) });
    case 'wear':
      return t('{sector}: вкладиші зношуються найшвидше', { sector });
    case 'impossible':
      return t('{sector}: моделі шасі бракує {p} % зчеплення на осі; це триває {s} с', { sector, p: fmt(m.value * 100), s: fmt(m.duration, 2) });
  }
}

/** The kinds a lap may have none of, and what the list says then. */
const NONE_TEXT = (): Record<'oil' | 'stop' | 'wear', string> => ({
  oil: t('Олива: тиск ніде не падає нижче потрібного.'),
  stop: t('Відбійники: жодне колесо до них не доходить.'),
  wear: t('Вкладиші: олива всюди тримає плівку, знос не росте.'),
});

export class CarLapMode {
  private readonly ctx: SectionContext;
  private readonly runner = new CarLapRunner();
  /** The dash's columns, in the page while the mode is on. */
  private readonly dash: HTMLElement[];
  private readonly action: ActionColumn;
  private readonly panel: HTMLElement;
  private readonly tacho = new Tacho();
  private readonly gauge = new PressureGauge();
  private readonly gg = new GgMeter();
  private readonly map = new TrackMap();
  private readonly circles = new FrictionCircles();
  /** The discs' heat along the lap, for a car whose brakes have a record. */
  private readonly brakes = new LapBrakes((s) => this.data && this.seek(timeAtDistance(this.data.trace, Metres(s))));
  private car: CarRecord | null = null;
  private model: CarAssembly | null = null;
  private data: CarLapData | null = null;
  private active = false;
  private playing = false;
  private speed = 1;
  private soundOn = false;
  private idling = false;
  /** Lap time shown, s; a distance to land on when the lap comes (ls=). */
  private time = 0;
  private pendingS: Metres | null = null;
  private asked = '';
  private writeAge = Infinity;
  private lastSound = 0;
  private theta = 0;
  private readonly spin = new Float64Array(4);
  private readonly sample: LapSample = newLapSample();
  private readonly state: ReplayState = newReplayState();
  private readonly follow = newLapFollow();
  private readonly frameState: CarFrame = carFrame();
  /** The overview's pose, level with the wheels straight and the engine stopped; only read. */
  private readonly restFrame: CarFrame = carFrame();
  /** The car's rolling radii, front and rear, m. */
  private radii = { front: 0.3, rear: 0.3 };
  /** The road under the car's centre of mass in the assembly's frame: the body rolls and pitches about it. */
  private readonly pivot = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  /** The gearbox's pose in each gear, the angles written each frame. */
  private gears = new Map<number, GearboxFrame & { ratio: number; angles: number[] }>();
  private neutral: GearboxFrame | null = null;
  private soundMap: EngineTorqueMap | null = null;
  private soundCar = '';
  /** The circuit under the car, built once for the lap's track and kept while the mode is left and entered again. */
  private road: TrackModel | null = null;
  private readonly roadRoom = new RoadRoom();

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    const holder = document.createElement('div');
    holder.innerHTML = `${actionColumnHtml({ id: 'car-lap-play', label: t('Поїхали'), sound: true, volume: ctx.audio.level.volume })}
      <section class="dash-col car-lap-tacho"><div id="car-lap-tacho"></div><p class="car-lap-readout" id="car-lap-readout"></p></section>
      <section class="dash-col car-lap-box car-lap-oil"><h4>${t('Тиск оливи')}</h4><div class="car-lap-canvas" id="car-lap-oil"></div></section>
      <section class="dash-col car-lap-box car-lap-gg"><h4>${t('Перевантаження')}</h4><div class="car-lap-canvas" id="car-lap-gg"></div></section>
      <section class="dash-col car-lap-box car-lap-map"><h4>${t('Коло')}</h4><div class="car-lap-canvas" id="car-lap-map"></div></section>
      <section class="dash-col car-lap-box car-lap-tyres"><h4>${t('Кола тертя шин')}</h4><div class="car-lap-canvas" id="car-lap-tyres"></div></section>`;
    // After the oil's pressure: what the lap asks of the car, before how the driver sees it.
    holder.querySelector('.car-lap-oil')!.after(this.brakes.column);
    this.dash = [...holder.children] as HTMLElement[];
    const controls = this.dash[0]!;
    controls.classList.add('car-lap-play');
    this.action = new ActionColumn(controls, {
      primary: () => this.setPlaying(!this.playing),
      // The lap starts silent: the button is the lap's sound, on and off, as on the oil page. The audio starts inside the
      // click, where a browser lets a page make sound; the frame drives it after that.
      mute: (muted) => {
        if (!muted && this.model) void this.ctx.audio.drive(this.model.engine).ensureAudio();
        this.setSoundOn(!muted);
      },
      volume: (value) => ctx.audio.level.setVolume(value),
    });
    ctx.audio.level.onChange(() => this.action.setVolume(ctx.audio.level.volume));
    this.action.setMuted(true);
    const row = document.createElement('div');
    row.className = 'car-lap-row';
    row.innerHTML = `<button type="button" class="btn" id="car-lap-speed" title="${t('Швидкість відтворення')}" aria-label="${t('Швидкість відтворення')}">×1</button><button type="button" class="btn" id="car-lap-restart">${t('З початку')}</button>`;
    controls.querySelector('.action-primary')!.after(row);
    this.panel = document.createElement('section');
    this.panel.className = 'car-lap-panel';
    this.panel.id = 'car-lap-panel';
    this.panel.hidden = true;
    this.panel.innerHTML = `<h3>${t('Коло авто')}</h3>
      <p class="car-note" id="car-lap-time"></p>
      <p class="car-note" id="car-lap-level"></p>
      <h4>${t('Найгірші моменти кола')}</h4>
      <ol class="car-lap-moments" id="car-lap-moments"></ol>
      <p class="car-note" id="car-lap-brakes-text" hidden></p>
      <ul class="car-lap-links">
        <li><a id="car-lap-oil-link" href="#/sump">${t('Відкрити на сторінці оливи')}</a></li>
        <li><a id="car-lap-susp-link" href="#/suspensions">${t('Відкрити в розділі підвісок')}</a></li>
        <li><a id="car-lap-heat-link" href="#/brakes">${t('Відкрити нагрів гальм')}</a></li>
        <li><a id="car-lap-attack-link" href="#/tyres/attack">${t('На час: коло за колом, поки гріються шини')}</a></li>
      </ul>
      <p class="car-note" id="car-lap-links-note"></p>
      <details class="car-lap-limits" id="car-lap-limits">
        <summary>${t('Чого модель не знає')}</summary>
        <ul id="car-lap-limits-list"></ul>
      </details>`;
    const home = ctx.slots.root.querySelector('#car-panel') ?? ctx.slots.panel.parent;
    home.prepend(this.panel);
    this.brakes.onWords = (text) => {
      const el = this.$('car-lap-brakes-text');
      el.textContent = text;
      el.hidden = !text;
    };
    this.dashEl('car-lap-tacho').append(this.tacho.element);
    this.dashEl('car-lap-oil').append(this.gauge.element);
    this.dashEl('car-lap-gg').append(this.gg.element);
    this.dashEl('car-lap-map').append(this.map.element);
    this.dashEl('car-lap-tyres').append(this.circles.element);
    this.dashEl('car-lap-speed').addEventListener('click', () => this.setSpeed(this.speed === 1 ? SLOW : 1));
    this.dashEl('car-lap-restart').addEventListener('click', () => this.seek(0));
    this.map.element.addEventListener('click', (e) => {
      const rect = this.map.element.getBoundingClientRect();
      const at = this.map.timeAt(e.clientX - rect.left, e.clientY - rect.top);
      if (at !== null) this.seek(at);
    });
    // The instruments follow their boxes: the dash appears, a phone turns, a panel opens.
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.resize());
      for (const col of this.dash.slice(2)) observer.observe(col);
    }
    // The road dims in the X-ray and the mechanism, so the car's systems stay in front of it.
    ctx.view.onChange((mode) => this.road?.setView(mode));
    this.$('car-lap-moments').addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-t]');
      if (button) this.showMoment(Number(button.dataset.t));
    });
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }

  /** An element of the dash, found even while its columns are out of the page. */
  private dashEl<T extends HTMLElement = HTMLElement>(id: string): T {
    for (const col of this.dash) {
      const el = col.id === id ? col : col.querySelector<T>(`#${id}`);
      if (el) return el as T;
    }
    throw new Error(`car lap: no #${id}`);
  }

  /** The dash's columns in the page (on) or out of it, so its ids stay unique beside the lift's and the drive's. */
  private showDash(on: boolean): void {
    const parent = this.ctx.slots.dash.parent;
    for (const el of this.dash) {
      if (on) parent.append(el);
      else el.remove();
    }
  }

  get isActive(): boolean {
    return this.active;
  }

  /** For checks in the browser console. */
  get debug(): {
    car: CarId | null; ready: boolean; time: number; playing: boolean; speed: number; sound: boolean; s: number; rpm: number; data: CarLapData | null;
    engine: { state: string; rpm: number; boost: number } | null;
  } {
    const snap = this.ctx.audio.snapshot;
    const engine = snap ? { state: snap.state, rpm: snap.rpm, boost: snap.boost } : null;
    return { car: this.car?.id ?? null, ready: !!this.data, time: this.time, playing: this.playing, speed: this.speed, sound: this.soundOn, s: this.sample.s, rpm: this.sample.rpm, data: this.data, engine };
  }

  /** Into the mode with this car and its model, or another car while in it; `query` may carry a place to land on (ls=). */
  enter(car: CarRecord, model: CarAssembly, query: QueryText): void {
    const s = lapDistanceOf(query);
    const first = !this.active;
    this.active = true;
    document.body.classList.add('car-lap');
    this.showDash(true);
    this.panel.hidden = false;
    if (first) {
      this.ctx.audio.resume();
    }
    if (this.car?.id !== car.id || this.model !== model) {
      if (this.model && this.model !== model) this.rest(this.model);
      if (this.car && this.car.id !== car.id) {
        this.setSound(null);
        this.data = null;
        this.brakes.setLap(null);
        this.time = 0;
        this.playing = false;
      }
      this.car = car;
      this.model = model;
      this.pivot.copy(toScene(cgPoint(car))).setY(0);
      this.radii = tyreRadiiM(car);
      this.gears.clear();
      this.neutral = null;
      this.tacho.configure(model.engine.spec.redlineRpm);
    }
    if (s !== null) this.pendingS = s;
    this.syncButtons();
    this.ask();
    this.land();
    this.writeAge = Infinity;
  }

  /** Out of the mode: the car stands still on its wheels again and the engine goes quiet. */
  leave(): void {
    if (!this.active) return;
    this.active = false;
    this.playing = false;
    this.setSound(null);
    this.soundOn = false;
    // Another page may give the one Drive another engine before the lap comes back: it is set again then.
    this.soundCar = '';
    if (this.model) this.rest(this.model);
    // The section may free the car while the lap is away (kept-cars.ts): enter() gets its model again.
    this.model = null;
    this.road?.group.removeFromParent();
    document.body.classList.remove('car-lap');
    this.showDash(false);
    this.panel.hidden = true;
    this.ctx.audio.suspend();
    this.syncButtons();
  }

  /** The model as the overview shows it: level, wheels straight, engine stopped. */
  private rest(model: CarAssembly): void {
    model.group.position.set(0, 0, 0);
    model.group.quaternion.identity();
    model.update(this.restFrame);
  }

  private ask(): void {
    const car = this.car;
    if (!car || this.data?.car === car.id || this.asked === car.id) return;
    this.asked = car.id;
    this.action.setStatus(t('Рахую коло…'));
    this.runner.get(car.id).then(
      (data) => {
        if (this.asked !== data.car) return;
        this.asked = '';
        if (this.car?.id !== data.car) return;
        this.data = data;
        this.showLap();
        this.land();
      },
      () => {
        if (this.asked !== car.id) return;
        this.asked = '';
        this.action.setStatus(t('Не вдалося розрахувати коло. Відкрий сторінку ще раз.'));
      },
    );
  }

  /** The lap is here: the place a link asked for (pendingS) becomes the time shown. */
  private land(): void {
    const d = this.data;
    if (!d || this.pendingS === null) return;
    this.time = timeAtDistance(d.trace, this.pendingS);
    this.pendingS = null;
    this.gg.clear();
    this.writeAge = Infinity;
  }

  /** The words of a lap that came: its time and level, its worst moments, what the model does not know. */
  private showLap(): void {
    const d = this.data!;
    this.map.setLap(d.trace, d.run);
    this.brakes.setLap({ car: d.car, tyre: d.tyre, lengthM: d.trace.track.length });
    this.gg.clear();
    this.$('car-lap-time').textContent = t('Час кола {time}: той самий, що на сторінці оливи і в сцені «Коло» розділу підвісок.', { time: lapClock(d.trace.lapTime) });
    this.$('car-lap-level').textContent = `${t('Модель кола: точкова маса з перенесенням ваги, шиною Magic Formula й опором руху цього авто, перемикання без втрати часу.')} ${t('Рух кузова й коліс і навантаження на колеса дає модель шасі, яка відтворює прискорення кола.')}`;
    const kinds = new Set(d.moments.map((m) => m.kind));
    const none = NONE_TEXT();
    const rows = d.moments.map(
      (m) => `<li class="car-lap-moment" data-kind="${m.kind}"><span>${escapeHtml(momentText(m))}</span> <button type="button" class="btn small" data-t="${m.t}">${t('Показати')}</button></li>`,
    );
    for (const kind of ['oil', 'stop', 'wear'] as const) if (!kinds.has(kind)) rows.push(`<li class="car-lap-moment none" data-kind="${kind}"><span>${none[kind]}</span></li>`);
    this.$('car-lap-moments').innerHTML = rows.join('');
    const r = d.replay;
    const longest = r.events.reduce((m, e) => Math.max(m, e.duration), 0);
    const peak = r.events.reduce((m, e) => Math.max(m, e.peak), 0);
    const limits = [
      t('Коло квазістатичне: у кожній точці траси авто їде на межі зчеплення, яку дає перенесення ваги, і перемикає передачі миттєво. Водій не помиляється й не береже шин.'),
      t('Рух кузова, крен, клювання й навантаження на колеса дає модель шасі в заданому режимі: вона відтворює прискорення кола із запізненням шин 0,15 с, сама не кермує й не ковзає. Геометрія підвіски, пружини й амортизатори типові для такого авто, а не заводські. Діаметри стабілізаторів заводські лише там, де їх указано в документах.'),
      t('Шини моделі шасі підібрано так, щоб на скідпеді й під час гальмування по прямій вона мала той самий коефіцієнт зчеплення μ, що й авто на розрахунковому колі.'),
      t('Неможливі миті: {share} % кола, випадків: {events}, найдовший {long} с, до {peak} % понад еліпс тертя осі. Тоді від осі в моделі шасі треба більше, ніж вона може дати. Причин дві. Після входу в поворот чи різкого гальмування кузов на мить нахиляється сильніше, ніж в усталеному русі, а квазістатичне коло цього не враховує. І коло ділить перенесення ваги між осями за оцінкою з даних авто, а модель шасі — за своїми пружинами й стабілізаторами, тож на довгому повороті й на виході з нього осі може бракувати зчеплення й кілька секунд. Модель не обмежує сил у такі миті.', {
        share: fmt(r.impossibleShare * 100),
        events: r.events.length,
        long: fmt(longest, 2),
        peak: fmt(peak * 100),
      }),
      t('Коло авто розраховано лише для заводських шин: на чіпкіших модель шасі з типовою геометрією й оцінкою центра мас відриває внутрішні колеса від дороги або перекидається раніше, ніж шини втрачають зчеплення.'),
      `${t('Притискної сили немає, а коефіцієнт опору повітря однаковий на всіх швидкостях: сама сила росте з квадратом швидкості.')} ${
        // The discs heat in a run of their own, and the lap played is the cold one.
        this.brakes.column.hidden
          ? t('Температур шин, гальм і оливи модель не рахує: олива завжди має 120 °C.')
          : t('Температур шин і оливи модель не рахує: олива завжди має 120 °C. Нагрів гальм пораховано окремо, і на рух авто тут він не впливає.')
      } ${t('ABS і ESP немає, лише ідеальна межа зчеплення.')}`,
      t('Поведінку оливи розраховано для заводського картера з повним рівнем і без акумулятора оливи, як на сторінці оливи. Двигун у цій моделі не нахиляється разом із кузовом.'),
    ];
    this.$('car-lap-limits-list').innerHTML = limits.map((line) => `<li>${line}</li>`).join('');
    this.writeAge = Infinity;
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    this.idling = false;
    this.syncButtons();
    this.writeAge = Infinity;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    // Slowed down the engine would hold a quarter of the revs' changes over the real ones: the sound is off then.
    if (speed !== 1) this.setSound(null);
    this.idling = false;
    this.lastSound = 0;
    this.syncButtons();
  }

  setSoundOn(on: boolean): void {
    this.soundOn = on;
    // The lap's sound button is its sound on and off: switched on it is heard, whatever mute another page left.
    if (on) this.ctx.audio.level.setMuted(false);
    if (!on) this.setSound(null);
    this.idling = false;
    this.lastSound = 0;
    this.syncButtons();
  }

  seek(time: number): void {
    const d = this.data;
    if (!d) return;
    const T = d.trace.lapTime;
    this.time = ((time % T) + T) % T;
    this.gg.clear();
    this.writeAge = Infinity;
  }

  /** A worst moment: from a second before it, slowed down four times and without sound. */
  showMoment(t0: number): void {
    this.seek(t0 - LEAD_S);
    this.setSpeed(SLOW);
    this.setPlaying(true);
  }

  private syncButtons(): void {
    this.action.setLabel(this.playing ? t('Пауза') : this.time > 0 ? t('Продовжити') : t('Поїхали'), this.playing);
    const speed = this.dashEl('car-lap-speed');
    const x = this.speed === 1 ? '×1' : '×¼';
    if (speed.textContent !== x) speed.textContent = x;
    if (this.soundOn === this.action.muted) this.action.setMuted(!this.soundOn);
    const mute = this.dashEl('car-lap-play').querySelector<HTMLElement>('.action-mute')!;
    const why = this.speed === 1 ? '' : t('На ×¼ звук вимкнено');
    if (mute.title !== why) mute.title = why;
  }

  /**
   * Space plays and pauses, , and . move by five seconds, M is the sound (lap-keys.ts); the gas, the start and the
   * gears are held back, since the lap drives the engine. True if the key was the lap's.
   */
  key(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.code === 'Space') {
      this.setPlaying(!this.playing);
      return true;
    }
    if (event.code === 'Comma' || event.code === 'Period') {
      this.seek(this.time + (event.code === 'Period' ? 5 : -5));
      return true;
    }
    if (event.code === 'KeyM') {
      this.action.toggleMute();
      return true;
    }
    return false;
  }

  /**
   * The engine's sound: the lap drives it under load (lap-trace-load.ts), not through drive.lock, whose path has no
   * boost; 'idle' lets it idle with the pedal up, null stops it.
   */
  private setSound(s: { rpm: number; rate: number; throttle: number } | 'idle' | null): void {
    const drive = this.ctx.audio.current;
    if (s === null) {
      if (!drive) return;
      if (this.soundMap) {
        this.soundMap = null;
        drive.setLoad(null);
        drive.setTorqueMap(null);
      }
      drive.setPedal(0);
      drive.stop();
      return;
    }
    const car = this.car;
    const model = this.model;
    if (!car || !model) return;
    const d = this.ctx.audio.drive(model.engine);
    if (this.soundCar !== car.id) {
      this.soundCar = car.id;
      d.setEngine(model.engine);
      // Whatever held the crank before lets go once; the lap's load holds the revs from here on.
      d.lock(null);
      this.soundMap = null;
    }
    const state = d.snapshot().state;
    if (!d.wantsRunning || state === 'off' || state === 'stopping') {
      // The mode may have been left, or the sound switched off, while the audio was starting.
      void d.startWhenReady(() => this.active && this.soundOn && this.speed === 1);
    }
    if (s === 'idle') {
      if (this.soundMap) d.loadCommand({ kind: 'lap-trace', action: 'off' });
      d.setPedal(0);
      return;
    }
    if (!this.soundMap) {
      const spec = engineById(this.data?.engineId ?? car.engine);
      if (!spec) return;
      this.soundMap = catalogueTorqueMap(spec);
      d.setTorqueMap(this.soundMap);
      d.setLoad(lapTraceSpec(this.soundMap));
    }
    d.setPedal(s.throttle);
    d.loadCommand({ kind: 'lap-trace', action: 'follow', rpm: s.rpm as CrankRpm, rate: s.rate as RpmPerS, throttle: s.throttle });
  }

  frame(dt: number): void {
    const model = this.model;
    const d = this.data;
    if (!this.active || !model) return;
    if (!d) {
      this.rest(model);
      return;
    }
    const frozen = this.ctx.time.frozen;
    const step = this.playing && !frozen ? dt * this.speed : 0;
    if (step > 0) this.time = (this.time + step) % d.trace.lapTime;
    const smp = this.sample;
    sampleLap(d.trace, Seconds(this.time), smp);
    const rs = replayAt(d.replay, this.time, this.state);
    this.pose(model, d, smp, rs, step);
    this.placeRoad(d, smp);
    this.tacho.update(smp.rpm, false);
    const run = d.run;
    const i = Math.min(run.count - 1, Math.floor(this.time / run.dt));
    const spec = model.engine.spec;
    const relief = reliefBarOf(spec);
    this.gauge.draw(BarGauge(run.pressure[i]!), BarGauge(run.need[i]!), relief, buildersRule(smp.rpm));
    this.gg.draw(smp.axF, smp.ayF, d.tyre, this.playing && step > 0);
    this.map.draw(smp.index);
    this.circles.draw(rs.ux, rs.uy, rs.fz);
    this.brakes.move(smp.s);
    this.drive();
    this.writeAge += dt;
    if (this.writeAge >= WRITE_EVERY_S) {
      this.writeAge = 0;
      this.write();
    }
  }

  /** The sound, every SOUND_EVERY_MS while the lap plays at ×1 with the sound on; the engine idles in a pause. */
  private drive(): void {
    if (!this.soundOn || this.speed !== 1) return;
    if (this.playing) {
      const now = performance.now();
      if (now - this.lastSound < SOUND_EVERY_MS) return;
      this.lastSound = now;
      this.idling = false;
      lapFollowAt(this.data!.trace, Seconds(this.time), this.follow);
      this.setSound(this.follow);
    } else if (!this.idling) {
      // Paused, the car stands and the engine idles rather than holding the lap's revs over a still picture.
      this.idling = true;
      this.lastSound = 0;
      this.setSound('idle');
    }
  }

  /**
   * The circuit under the car, turned and moved so the car's centre of mass stands on the lap's place, facing along
   * the track. Built the first time a lap comes (every car laps the same circuit), and put back on the stage after the
   * mode was left. On a phone it comes only where the car leaves it its draw (RoadRoom).
   */
  private placeRoad(d: CarLapData, smp: LapSample): void {
    const track = d.trace.track;
    let road = this.road;
    if (road && (road.track.def.id !== track.def.id || road.track.length !== track.length)) {
      road.group.removeFromParent();
      road.dispose();
      road = this.road = null;
    }
    if (!road) {
      road = this.road = new TrackModel(track);
      road.setView(this.ctx.view.mode);
    }
    const stage = this.ctx.stage;
    if (road.group.parent !== stage.scene) stage.scene.add(road.group);
    road.group.visible = this.roadRoom.check(this.model!.group, this.ctx.view.mode, stage.shadows);
    road.setPose(smp.x, smp.y, smp.heading, this.pivot.x, this.pivot.z);
  }

  /** The body over the road, the wheels, the steering, the engine and the gearbox at this moment. */
  private pose(model: CarAssembly, d: CarLapData, smp: LapSample, rs: ReplayState, step: number): void {
    const r = d.replay;
    const xs = r.sprungX;
    // Heave, roll (left side up) and pitch (nose down) about the road under the centre of mass, as the roll scene's body.
    this.euler.set(rs.pitch, 0, rs.roll, 'XYZ');
    this.turn.setFromEuler(this.euler);
    this.v.copy(this.pivot).applyQuaternion(this.turn);
    model.group.position.copy(this.pivot).sub(this.v);
    model.group.position.y += (rs.z + xs * rs.pitch) * 10;
    model.group.quaternion.copy(this.turn);
    const car = this.car!;
    const radii = this.radii;
    const f = this.frameState;
    const chassis = model.chassisModel.chassis;
    const lock = chassis.front.lock;
    // The front wheels at the angle the bend's radius asks, by the rack's travel to the lock (linear: a picture).
    const delta = Math.atan(car.body.wheelbaseM * d.trace.track.kappa[smp.index]!);
    const rack = lock ? Math.max(-1, Math.min(1, delta / ((lock.outerRad + lock.innerRad) / 2))) * Math.abs(lock.rackM) : 0;
    for (let k = 0; k < 2; k++) {
      const a = k === 0 ? f.chassis.front : f.chassis.rear;
      const iL = 2 * k;
      const iR = iL + 1;
      const radius = k === 0 ? radii.front : radii.rear;
      this.spin[iL] = (this.spin[iL]! + (smp.v * step) / radius) % (Math.PI * 2000);
      this.spin[iR] = (this.spin[iR]! + (smp.v * step) / radius) % (Math.PI * 2000);
      a.travel[0] = rs.travel[iL]!;
      a.travel[1] = rs.travel[iR]!;
      a.spin[0] = this.spin[iL]!;
      a.spin[1] = this.spin[iR]!;
      a.rack = k === 0 ? rack : 0;
      // The road under each patch in the body's frame: as far down as the body rose there.
      const lift = (a.roadLift ??= [0, 0]);
      lift[0] = -(rs.z + r.corners[2 * iL + 1]! * rs.roll - (r.corners[2 * iL]! - xs) * rs.pitch);
      lift[1] = -(rs.z + r.corners[2 * iR + 1]! * rs.roll - (r.corners[2 * iR]! - xs) * rs.pitch);
    }
    const e = f.engine;
    this.theta = (this.theta + (smp.rpm / 60) * 360 * step) % (360 * 7200);
    e.theta = this.theta;
    e.rpm = smp.rpm;
    e.load = smp.throttle;
    e.running = true;
    e.held = false;
    e.dt = step;
    e.boost = this.ctx.audio.snapshot?.boost ?? 0;
    f.gearbox = this.gearPose(model, smp.gear, (this.theta * Math.PI) / 180);
    model.update(f);
  }

  /** The gearbox in gear `gear` with its input at `input` rad: the shafts turn by the ratio, the gear's path glows. */
  private gearPose(model: CarAssembly, gear: number, input: number): GearboxFrame {
    const box = model.gearboxModel.box;
    let pose = this.gears.get(gear);
    if (!pose) {
      const state = box.states.find((s) => s.kind === 'gear' && s.name === String(gear));
      if (!state) return (this.neutral ??= poseAt(box, box.states.find((s) => s.kind === 'neutral')?.name ?? box.states[0]!.name, 0 as Radians));
      const at = poseAt(box, state.name, 0 as Radians);
      pose = { ...at, ratio: state.ratio!, angles: at.angles };
      this.gears.set(gear, pose);
    }
    memberAngles(box, input as Radians, (input / pose.ratio) as Radians, pose.angles);
    return pose;
  }

  /** The line in the dash, the readout under the tachometer and the links, for the moment shown. */
  private write(): void {
    const d = this.data;
    if (!d) return;
    const smp = this.sample;
    const sector = smp.sector >= 0 ? sectorName(d.trace.track.sectors[smp.sector]!.id) : t('між поворотами');
    this.action.setStatus(`${lapClock(this.time)} / ${lapClock(d.trace.lapTime)} · ${sector}`);
    this.dashEl('car-lap-readout').textContent = t('{v} км/год · передача {gear}', { v: fmt(smp.v * 3.6, 0), gear: smp.gear });
    const s = smp.s;
    const engine = d.engineId;
    this.$<HTMLAnchorElement>('car-lap-oil-link').href = this.ctx.router.href({ section: 'engines', page: 'sump', path: engine.split('/'), query: { ls: lapDistanceParam(s), t: d.tyre } });
    const susp = suspensionLapTarget(d.car, s, d.tyre);
    const link = this.$<HTMLAnchorElement>('car-lap-susp-link');
    // The link is an item of the list: the item goes with it, so no empty bullet stays.
    const item = link.closest<HTMLElement>('li') ?? link;
    if (item.hidden !== !susp) item.hidden = !susp;
    if (susp) link.href = this.ctx.router.href(susp);
    const heat = heatLapTarget(d.car, s, d.tyre);
    const heatLink = this.$<HTMLAnchorElement>('car-lap-heat-link');
    heatLink.closest<HTMLElement>('li')!.hidden = !heat;
    if (heat) heatLink.href = this.ctx.router.href(heat);
    this.brakes.write(s);
    // Every car of this lap has the laps against the clock too (tests/tyres-attack-links.test.ts); its page leads back here.
    const attack = attackTarget(d.car, d.tyre, s)!;
    this.$<HTMLAnchorElement>('car-lap-attack-link').href = this.ctx.router.href({ ...attack, query: { ...attack.query, car: d.car } });
    const note = t('Посилання відкривають те саме місце траси: у них записано відстань від старту, а не час.');
    const noteEl = this.$('car-lap-links-note');
    if (noteEl.textContent !== note) noteEl.textContent = note;
    this.syncButtons();
  }

  layout(viewport: Viewport): number {
    return dashHeight(212, viewport.small);
  }

  /** The instruments fit their boxes. */
  resize(): void {
    if (!this.active) return;
    const fit = (id: string, widget: { resize(w: number, h: number): void }): void => {
      const box = this.dashEl(id);
      // A box not laid out yet still gets a canvas the dials can draw on.
      widget.resize(Math.max(40, box.clientWidth), Math.max(40, box.clientHeight));
    };
    fit('car-lap-oil', this.gauge);
    fit('car-lap-gg', this.gg);
    fit('car-lap-map', this.map);
    fit('car-lap-tyres', this.circles);
    this.brakes.resize();
  }
}
