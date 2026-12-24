// The lap scene (suspensions plan, the lap scene, steps 1–6; stage P10): a car of the oil page laps the test circuit,
// with the friction circle and the tyre force under each wheel (lap-model.ts), the g-g diagram and the map. It shows the
// lap with weight transfer (L2, the site's canonical lap and the oil page's since stage C3a) by default; the point-lap
// toggle puts the point lap (L1) in its place as a lesson, whose red circles mark where it asks a wheel for more than
// the tyre has. The line under the controls says what the transfer
// costs, the list of the largest transfers jumps to them slowed down, and the link takes the moment to the oil page by
// its distance from the start (ls=) with the same tyres (t=).
//
// The laps come from a worker (lap-runner.ts): the page never waits for them, and a line says so until they come.
// The section owns the stage and the time; this module owns the lap model while its scene is shown.

import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { CARS } from '../../data/cars.ts';
import { lapTyreOf } from '../../data/lap-tyre.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { LapModel, newLapFrame, type LapFrame } from '../../scene/suspension/lap-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { gripChassisFor, type GripChassis } from '../../suspension/lap.ts';
import { newWheelGrip, OVERFULL, wheelGrip, type WheelGrip, type WheelSplit } from '../../suspension/lap-wheels.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { G, Metres, MetresPerS, MetresPerS2, Seconds } from '../../shared/units.ts';
import { newLapSample, sampleLap, timeAtDistance } from '../../vehicle/lap.ts';
import { lapDistanceOf, lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { buildTrack, TEST_CIRCUIT, type Track } from '../../vehicle/track.ts';
import { TRACK_TYRE_IDS, TYRES, type TyreId } from '../../vehicle/vehicle.ts';
import { LapGg, LapMap } from './lap-gauges.ts';
import type { LapSceneData, SceneLap } from './lap-job.ts';
import { LapRunner } from './lap-runner.ts';
import { carLapTarget } from '../car/lap-cars.ts';
import { attackTarget } from '../tyres/attack-target.ts';
import {
  lapArticleHtml, lapLegendHtml, levelLine, momentLine, num, overCaption, sectorOf, timesLine, worstCaption,
} from './lap-text.ts';
import type { CarId } from '../../data/ids.ts';
import type { QueryTo } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

/** The cars of the scene: the oil page's, by record id. */
const LAP_CARS = SUMP_CARS.map((c) => ({ id: c.car!, name: c.vehicle.name, engineId: c.engineId }));
export const DEFAULT_LAP_CAR = LAP_CARS[0]!.id;
export const isLapCar = (id: string): id is CarId => LAP_CARS.some((c) => c.id === id);

/** Real seconds between two writes of the numbers. */
const WRITE_EVERY_S = 0.2;
/** The slow-down a moment of the largest transfer is shown in. */
const MOMENT_FACTOR = 0.25;
/** A moment is shown from this many seconds before it. */
const MOMENT_LEAD_S = 1.5;

let track: Track | null = null;
/** The test circuit for the road before the laps come: the same definition and step as the laps', so the same road. */
const lapTrack = (): Track => (track ??= buildTrack(TEST_CIRCUIT, 1));

/** The scene's dash: go and pause, the g-g diagram, the map, the numbers. */
export const lapDashHtml = (): string => `<footer class="susp-dash susp-lap-dash" id="susp-lap-dash" hidden>
      ${actionColumnHtml({ id: 'susp-lap-action', label: t('Поїхали'), primaryId: 'susp-lap-go', more: [{ id: 'susp-lap-pause', label: t('Пауза'), pressed: false }] })}
      <p class="susp-dash-what" id="susp-lap-what" hidden></p>
      <section class="susp-lap-gg-box">
        <h4>${t('Перевантаження')}</h4>
        <div class="susp-lap-canvas" id="susp-lap-gg"></div>
      </section>
      <section class="susp-lap-map-box">
        <h4>${t('Коло')}</h4>
        <div class="susp-lap-canvas" id="susp-lap-map"></div>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-lap-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-lap-live" aria-live="polite"></p>
    </footer>`;

/** The scene's part of the panel. */
export const lapPanelHtml = (): string => `<section class="susp-lap-controls susp-only-lap">
      <h3>${t('Коло')}</h3>
      <label class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Автомобіль')}</span></span>
        <select id="susp-lap-car">${LAP_CARS.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
      </label>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Шини')}</span></span>
        <div class="segmented" role="group" aria-label="${t('Шини')}" id="susp-lap-tyre">
          ${TRACK_TYRE_IDS.map((id) => `<button type="button" data-v="${id}" aria-pressed="false">${TYRE_NAMES[id]}</button>`).join('')}
        </div>
      </div>
      <button type="button" class="btn" id="susp-lap-point" aria-pressed="false">${t('Точкова модель')}</button>
      <p class="susp-caption" id="susp-lap-level"></p>
      <p class="susp-caption" id="susp-lap-times"></p>
      <p class="susp-caption alarm" id="susp-lap-red"></p>
      <dl class="susp-numbers susp-lap-numbers-phone" id="susp-lap-numbers-phone"></dl>
      <h4>${t('Найбільше перенесення')}</h4>
      <ol class="susp-lap-moments" id="susp-lap-moments"></ol>
      <a class="btn" id="susp-lap-oil" href="#/sump">${t('Що в цей момент з оливою')}</a>
      <a class="btn" id="susp-lap-to-car" href="#/car" hidden>${t('Те саме місце на колі авто')}</a>
      <a class="btn" id="susp-lap-attack" href="#/tyres/attack" hidden>${t('Ті самі шини на час')}</a>
      ${lapLegendHtml()}
    </section>`;

/** The scene's article, in the panel's tab about the suspension. */
export const lapAboutHtml = (): string => `<section class="susp-only-lap">${lapArticleHtml()}</section>`;

/** What the section lends the scene. */
export interface LapHost {
  viewMode(): ViewMode;
  /** The lap model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: LapModel, keepCamera: boolean): void;
  timeFactor(): number;
  frozen(): boolean;
  clock(seconds: number | null): void;
  /** Slows the page down by `factor` (a moment of the largest transfer). */
  slowDown(factor: number): void;
  /** The address of a target, with the visitor's context; and the scene's own keys written into the current one. */
  href(target: RouteTarget): string;
  record(query: QueryTo<'suspensions'>): void;
}

export class LapScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: LapHost;
  private readonly runner = new LapRunner();
  private readonly gg = new LapGg();
  private readonly map = new LapMap();
  private car = DEFAULT_LAP_CAR;
  private tyre: TyreId = lapTyreOf(DEFAULT_LAP_CAR);
  private point = false;
  private playing = false;
  /** Time on the lap shown, s. */
  private tau = 0;
  private data: LapSceneData | null = null;
  /** The chassis of the car and tyre chosen, for the circles before the laps come. */
  private gc: GripChassis;
  /** A distance from the start to land on when the laps come (ls= of a link). */
  private pendingS: Metres | null = null;
  private model: LapModel | null = null;
  private modelCar = '';
  private active = false;
  private writeAge = Infinity;
  private shownLive = '';
  private readonly sample = newLapSample();
  private readonly wheels = newWheelGrip();
  private readonly lapFrame: LapFrame = newLapFrame(this.wheels);
  /** The request whose answer the scene waits for: a later choice makes an earlier answer stale. */
  private asked = '';

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: LapHost) {
    this.$ = $;
    this.host = host;
    this.gc = gripChassisFor(CARS[this.car], TYRES[this.tyre]);
    $('susp-lap-gg').append(this.gg.element);
    $('susp-lap-map').append(this.map.element);
    $<HTMLSelectElement>('susp-lap-car').addEventListener('change', (e) => {
      const { value } = e.target as HTMLSelectElement;
      if (isLapCar(value)) this.choose({ car: value });
    });
    onSegment($('susp-lap-tyre'), (v) => this.choose({ tyre: v as TyreId }));
    $('susp-lap-point').addEventListener('click', () => this.setPoint(!this.point));
    $('susp-lap-go').addEventListener('click', () => this.go());
    $('susp-lap-pause').addEventListener('click', () => this.setPlaying(!this.playing));
    $('susp-lap-moments').addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-s]');
      if (button) this.showMoment(Metres(Number(button.dataset.s)));
    });
    this.map.element.addEventListener('click', (e) => {
      const rect = this.map.element.getBoundingClientRect();
      const at = this.map.timeAt(e.clientX - rect.left, e.clientY - rect.top);
      if (at !== null) {
        this.tau = at;
        this.writeAge = Infinity;
        this.showPause();
      }
    });
  }

  /**
   * The page's car and the address's keys, as the scene is opened: the page's car when it is one of the oil page's,
   * its tyres (t=) and a distance from the start to land on (ls=).
   */
  open(pageCar: string | null, query: Record<string, string>): void {
    const tyre = oneOf(TRACK_TYRE_IDS, query.t) ?? undefined;
    const car = pageCar && isLapCar(pageCar) ? pageCar : undefined;
    const s = lapDistanceOf(query);
    if (s !== null) this.pendingS = s;
    this.choose({ car, tyre }, false);
  }

  /** The scene is shown: puts its model on the stage and asks for the laps. */
  enter(): void {
    this.active = true;
    this.modelCar = '';
    this.apply();
  }

  leave(): void {
    this.active = false;
    this.model = null;
    this.modelCar = '';
    this.playing = false;
    this.host.clock(null);
  }

  /** The scene's own keys of the address: the tyres, when not the car's own. */
  addressKeys(): QueryTo<'suspensions'> {
    return { t: this.tyre === lapTyreOf(this.car) ? null : this.tyre };
  }

  get current(): LapModel | null {
    return this.model;
  }

  /** For checks in the browser console. */
  get debug(): { car: CarId; tyre: TyreId; point: boolean; playing: boolean; tau: number; data: LapSceneData | null; wheels: WheelGrip } {
    return { car: this.car, tyre: this.tyre, point: this.point, playing: this.playing, tau: this.tau, data: this.data, wheels: this.wheels };
  }

  /** Another car or tyre: the laps are asked for again, the place on the lap kept by its distance. */
  choose(c: { car?: CarId; tyre?: TyreId }, record = true): void {
    const car = c.car && isLapCar(c.car) ? c.car : this.car;
    // A car on its own tyres gives way to another on its own; tyres the visitor chose go with him.
    const tyre = c.tyre ?? (this.tyre === lapTyreOf(this.car) ? lapTyreOf(car) : this.tyre);
    if (car === this.car && tyre === this.tyre && this.data) {
      // The laps are here already (a link back to the car and tyres shown): its place on the lap is taken now.
      this.land();
      return;
    }
    if (this.pendingS === null) this.pendingS = this.distance();
    this.car = car;
    this.tyre = tyre;
    this.data = null;
    this.gc = gripChassisFor(CARS[car], TYRES[tyre]);
    if (record) this.host.record({ s: 'lap', ...this.addressKeys() });
    this.apply();
  }

  /** The point-lap toggle: the point lap in place of the lap with transfer, at the same place on the track. */
  setPoint(on: boolean): void {
    if (on === this.point) return;
    const s = this.distance();
    this.point = on;
    if (s !== null) this.tau = timeAtDistance(this.lap()!.trace, s);
    this.showLap();
  }

  /** The go button: the lap from the start, in the time the page is in. */
  go(): void {
    this.tau = 0;
    this.setPlaying(true);
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    this.showPause();
    this.writeAge = Infinity;
  }

  /** The pause button says what a click does: stopped part-way round, it carries on. */
  private showPause(): void {
    const stopped = !this.playing && this.tau > 0;
    const pause = this.$('susp-lap-pause');
    pause.setAttribute('aria-pressed', String(stopped));
    pause.textContent = stopped ? t('Продовжити') : t('Пауза');
  }

  /** The laps are here: the place a link or the last car asked for (pendingS) becomes the time on the lap shown. */
  private land(): void {
    const lap = this.lap();
    if (!lap) return;
    // A car changed while another's laps were on their way leaves a time of that lap, perhaps past this one's end.
    this.tau %= lap.trace.lapTime;
    if (this.pendingS === null) return;
    this.tau = timeAtDistance(lap.trace, this.pendingS);
    this.pendingS = null;
    this.writeAge = Infinity;
    this.showPause();
  }

  /** A moment of the largest transfer: from a little before it, slowed down four times. */
  showMoment(s: Metres): void {
    const lap = this.lap();
    if (!lap) return;
    const T = lap.trace.lapTime;
    this.tau = (timeAtDistance(lap.trace, s) - MOMENT_LEAD_S + T) % T;
    this.host.slowDown(MOMENT_FACTOR);
    this.setPlaying(true);
  }

  /**
   * Distance from the start at the time shown, m, or null before the laps come. Read from the lap itself, not from the
   * last frame's sample: a click can come between the laps' arrival (or a jump) and the next frame.
   */
  private distance(): Metres | null {
    const lap = this.lap();
    if (!lap) return null;
    sampleLap(lap.trace, Seconds(this.tau), this.sample);
    return this.sample.s;
  }

  private lap(): SceneLap | null {
    return this.data ? (this.point ? this.data.point : this.data.transfer) : null;
  }

  /** The model for the car, the controls, and the laps asked for. */
  private apply(): void {
    setSegment(this.$('susp-lap-tyre'), this.tyre);
    const select = this.$<HTMLSelectElement>('susp-lap-car');
    if (select.value !== this.car) select.value = this.car;
    if (!this.active) return;
    if (this.modelCar !== this.car || !this.model) {
      const keep = !!this.model;
      const record = CARS[this.car];
      const radii = tyreRadiiM(record);
      this.model = new LapModel({
        massKg: this.gc.massKg,
        frontShare: this.gc.frontShare,
        wheelbaseM: this.gc.wheelbaseM,
        tracks: this.gc.tracks,
        tyreRadii: [radii.front, radii.rear],
        track: lapTrack(),
      });
      this.modelCar = this.car;
      this.model.setView(this.host.viewMode());
      this.host.showModel(this.model, keep);
    }
    if (!this.data) this.ask();
    this.showLap();
  }

  private ask(): void {
    const key = `${this.car}/${this.tyre}`;
    if (this.asked === key) return;
    this.asked = key;
    this.$('susp-lap-what').textContent = t('Рахую коло…');
    this.runner.get(this.car, this.tyre).then(
      (data) => {
        if (this.asked !== key) return;
        this.asked = '';
        this.data = data;
        this.land();
        this.showLap();
      },
      () => {
        if (this.asked !== key) return;
        this.asked = '';
        this.$('susp-lap-what').textContent = t('Коло не вдалося порахувати. Вибери авто ще раз.');
      },
    );
  }

  /** The lap shown: its map, its times, its moments, its level, the toggle. */
  private showLap(): void {
    const toggle = this.$('susp-lap-point');
    toggle.setAttribute('aria-pressed', String(this.point));
    this.$('susp-lap-level').textContent = levelLine(this.point);
    const lap = this.lap();
    const d = this.data;
    if (!lap || !d) {
      this.$('susp-lap-times').textContent = '';
      this.$('susp-lap-red').textContent = '';
      this.$('susp-lap-moments').innerHTML = '';
      this.map.setLap(null, null);
      return;
    }
    this.$('susp-lap-times').textContent = timesLine(d.point.trace.lapTime, d.transfer.trace.lapTime);
    const marks = new Uint8Array(lap.worst.length);
    if (this.point) for (let i = 0; i < marks.length; i++) marks[i] = lap.worst[i]! > OVERFULL ? 1 : 0;
    this.map.setLap(lap.trace, this.point ? marks : null);
    this.gg.clear();
    const track = lap.trace.track;
    this.$('susp-lap-moments').innerHTML = lap.moments
      .map((m) => `<li><span>${momentLine(m, track)}</span> <button type="button" class="btn small" data-s="${m.s}">${t('Показати')}</button></li>`)
      .join('');
    this.writeAge = Infinity;
  }

  frame(dt: number): void {
    const lap = this.lap();
    const model = this.model;
    if (!model) return;
    const split: WheelSplit = this.point ? 'load' : 'grip';
    const f = this.lapFrame;
    if (!lap) {
      // Waiting for the laps: the car stands on the start line, its circles at rest.
      const tr = lapTrack();
      wheelGrip(this.gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0), G, 'grip', this.wheels);
      f.index = 0;
      f.x = tr.x[0]!;
      f.y = tr.y[0]!;
      f.heading = tr.heading[0]!;
      f.s = 0;
      f.axF = 0;
      f.ayF = 0;
      f.steer = 0;
      f.calm = true;
      model.update(f);
      return;
    }
    const trace = lap.trace;
    if (this.playing && !this.host.frozen()) {
      this.tau += dt * this.host.timeFactor();
      if (this.tau >= trace.lapTime) this.tau -= trace.lapTime;
    }
    const smp = this.sample;
    sampleLap(trace, Seconds(this.tau), smp);
    wheelGrip(this.data!.gc, smp.v, smp.ax, smp.ay, (G + smp.av) as MetresPerS2, split, this.wheels);
    f.index = smp.index;
    f.x = smp.x;
    f.y = smp.y;
    f.heading = smp.heading;
    f.s = smp.s;
    f.axF = smp.axF;
    f.ayF = smp.ayF;
    f.steer = Math.atan(this.gc.wheelbaseM * trace.track.kappa[smp.index]!);
    f.calm = !this.point;
    model.update(f);
    this.gg.draw(smp.axF, smp.ayF, TYRES[this.tyre].mu, this.playing);
    this.map.draw(smp.index);
    this.writeAge += dt;
    if (this.writeAge >= WRITE_EVERY_S) {
      this.writeAge = 0;
      this.write(lap);
    }
  }

  /** The numbers, the line in the dash, the red caption and the oil link, for the moment shown. */
  private write(lap: SceneLap): void {
    const smp = this.sample;
    const w = this.wheels;
    const trace = lap.trace;
    this.host.clock(Math.round(this.tau * 10) / 10);
    const loads = (a: number, b: number): string => `${num(w.fz[a]! / 1000, 1)} · ${num(w.fz[b]! / 1000, 1)}`;
    const rows: Array<{ id: string; label: string; value: string; alarm?: boolean }> = [
      { id: 'time', label: t('Час'), value: t('{now} з {lap} с', { now: num(this.tau, 1), lap: num(trace.lapTime, 1) }) },
      { id: 'speed', label: t('Швидкість'), value: t('{value} км/год', { value: num(smp.v * 3.6, 0) }) },
      { id: 'ay', label: t('Бокове'), value: t('{value} g', { value: num(Math.abs(smp.ay) / G, 2) }) },
      { id: 'ax', label: t('Поздовжнє'), value: t('{value} g', { value: num(smp.ax / G, 2) }) },
      { id: 'front', label: t('Передні колеса, кН'), value: loads(0, 1) },
      { id: 'rear', label: t('Задні колеса, кН'), value: loads(2, 3) },
      { id: 'grip', label: t('Найбільша частка зчеплення колеса'), value: percentText(num(w.worst * 100, 0)), alarm: this.point && w.worst > OVERFULL },
    ];
    const html = rows.map((r) => `<div class="susp-number${r.alarm ? ' alarm' : ''}" data-row="${r.id}"><dt>${r.label}</dt><dd>${r.value}</dd></div>`).join('');
    this.$('susp-lap-numbers').innerHTML = html;
    this.$('susp-lap-numbers-phone').innerHTML = html;
    const sector = sectorOf(trace.track, smp.sector);
    this.$('susp-lap-what').textContent = `${this.point ? t('Точкове коло') : t('Коло з перенесенням ваги')} · ${sector}`;
    let red = '';
    if (this.point) {
      if (w.worst > OVERFULL) red = overCaption(w.worstWheel, smp.ay, w.worst - 1, w.usage);
      else {
        let at = 0;
        for (let i = 1; i < lap.worst.length; i++) if (lap.worst[i]! > lap.worst[at]!) at = i;
        red = worstCaption(lap.wheel[at]!, trace.ay[at]!, lap.worst[at]! - 1, sectorOf(trace.track, trace.track.sector[at]!));
      }
    }
    const redEl = this.$('susp-lap-red');
    if (redEl.textContent !== red) redEl.textContent = red;
    const live = this.point && w.worst > OVERFULL ? red : '';
    if (live !== this.shownLive) {
      this.shownLive = live;
      this.$('susp-lap-live').textContent = live;
    }
    const engine = LAP_CARS.find((c) => c.id === this.car)!.engineId;
    this.$<HTMLAnchorElement>('susp-lap-oil').href = this.host.href({ section: 'engines', page: 'sump', path: engine.split('/'), query: { ls: lapDistanceParam(smp.s), t: this.tyre } });
    // The car's own lap runs on its factory tyres: the same place of the track, perhaps another time.
    const carLap = carLapTarget(this.car, smp.s);
    const carLink = this.$<HTMLAnchorElement>('susp-lap-to-car');
    carLink.hidden = !carLap;
    if (carLap) carLink.href = this.host.href(carLap);
    const attack = attackTarget(this.car, this.tyre, smp.s);
    const attackLink = this.$<HTMLAnchorElement>('susp-lap-attack');
    attackLink.hidden = !attack;
    if (attack) attackLink.href = this.host.href(attack);
  }

  resize(): void {
    for (const [box, widget] of [
      ['susp-lap-gg', this.gg],
      ['susp-lap-map', this.map],
    ] as const) {
      const el = this.$(box);
      widget.resize(el.clientWidth, el.clientHeight);
    }
  }
}
