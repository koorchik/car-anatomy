// The scene 'Tight turn' of the pages `part-time` and `full-time` (`?s=tight-turn`, stage V7d): why two axles must not be
// tied together on a dry road. The car goes round a small circle in first gear, five seconds under gas and then rolling
// out of gear; the front wheels have the longer way, and with the shafts tied it is the tyres that make up for it. The
// whole car is worked out ahead in a worker (k2-runs.ts), with its backlash; what is drawn and said at a moment comes from
// tight-turn.ts and the closed forms of windup.ts. The other state of the same car on the same road stands beside it in
// the chart of the speed.
//
// The scene sets the road and the lock itself, so the page's panel stands aside. Its shafts glow by the energy of their
// wind-up: the layer the pages keep off is on while the scene is.

import type { K2Request } from '../../../data/k2-car.ts';
import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { tightTurnOf, type TightTurnCase } from '../../../data/tight-turns.ts';
import { knocksBetween } from '../../../audio/page-voice.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { newK2Moment, sampleK2 } from '../../../drive-layout/k2-record.ts';
import {
  axleSlip, TURN_COAST_S, TURN_LASH, TURN_MAX_S, TURN_MU, TURN_SURFACES, turnCarOf, turnFrame, turnOverlay, turnRunOf, wayRatio, windupTwist,
  type TurnCar, type TurnRun, type TurnSurface,
} from '../../../drive-layout/tight-turn.ts';
import { axleSpeedRatio } from '../../../drive-layout/windup.ts';
import { twoAxleDrive } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY } from '../../../scene/palette.ts';
import { DEG_PER_RAD, KMH_PER_MPS, KmPerH, Metres, Newtons, RPM_PER_RAD_S, type Seconds } from '../../../shared/units.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { drivingMassKg } from '../../../vehicle/car.ts';
import { G } from '../../../vehicle/constants.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { k2Singles } from '../k2-runner.ts';
import { num, signed } from '../words.ts';
import { FIGURES_EVERY, READABLE, row } from './flow-scene.ts';
import { centreName } from './awd-panel.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import type { CloseUp } from './stage.ts';
import { TimeChart } from './time-chart.ts';
import { voiceColumn } from './voice.ts';

const P = 'dlw';
/** The longest step of a slow frame, s. */
const MAX_STEP_S = 1 / 15;
/** Half the thumb of the slider under the chart, px. */
const THUMB_PX = 6;
/** Where the camera stands: ahead, a little to the car's right and well above, so that no wheel is under the status card. */
const HOME_ABOVE: CloseUp['home'] = [0.35, 0.78, -0.9];
/** Less wind-up than this is no more than the bearings' and gears' drag, N·m. */
const NOTHING_NM = 5;
/** The tyres hold no more: the wind-up came this near to what they allow. */
const AT_CAP = 0.95;

const SURFACES: Readonly<Record<TurnSurface, () => string>> = { dry: () => t('Сухо'), gravel: () => t('Накочений гравій'), snow: () => t('Сніг') };
const cell = (id: string): string => `<td id="${id}"></td>`;

export class TurnScene implements LayoutScene {
  readonly id = 'tight-turn' as const;
  readonly opens = 'real' as const;
  readonly bySteps = true;
  private host!: SceneHost;
  private action!: ActionColumn;
  private windupChart!: TimeChart;
  private speedChart!: TimeChart;
  private present = false;
  private car!: TurnCar;
  private turn!: TightTurnCase;
  private surface: TurnSurface = 'dry';
  private tied = true;
  private run: TurnRun | null = null;
  private other: TurnRun | null = null;
  private failed = false;
  private ticket = 0;
  private at = 0;
  private playing = false;
  private readonly pose = newDrivelineFrame();
  private readonly moment = newK2Moment();
  private since = Number.POSITIVE_INFINITY;
  /** What the legend's switch of the wind-up was before the scene turned it on; null while it is the visitor's. */
  private windUpWas: boolean | null = null;

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Їхати'), primaryId: `${P}-go`, more: [{ id: `${P}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlw-choice">
      <h4>${t('Між осями')}</h4>
      <div class="dlp-presets" id="${P}-tied" role="group" aria-label="${t('Між осями')}">
        <button type="button" class="chip" data-v="1" aria-pressed="true"></button>
        <button type="button" class="chip" data-v="0" aria-pressed="false"></button>
      </div>
      <h4>${t('Дорога')}</h4>
      <div class="dlp-presets" id="${P}-surface" role="group" aria-label="${t('Дорога')}">${TURN_SURFACES.map((s) => `<button type="button" class="chip" data-v="${s}" aria-pressed="${s === 'dry'}">${SURFACES[s]()}</button>`).join('')}</div>
      <p class="dl-note" id="${P}-road-note"></p>
    </section>
    <section class="dash-col dlw-windup">
      <h4>${t('Закручування валів, Н·м')}<span class="dla-speed" id="${P}-clock"></span></h4>
      <canvas id="${P}-windup" role="img"></canvas>
      <input type="range" id="${P}-time" min="0" max="${TURN_MAX_S}" step="0.02" aria-label="${t('Мить повороту')}" />
    </section>
    <section class="dash-col dlw-speed">
      <h4>${t('Швидкість, км/год')}</h4>
      <canvas id="${P}-speed" role="img"></canvas>
    </section>`;
  }

  figures(): string {
    const axles = [
      ['rpm', t('Вал до осі, об/хв')],
      ['nm', t('Момент у валу, Н·м')],
      ['fx', t('Поздовжня сила шин, Н')],
      ['slip', t('Ковзання, %')],
    ] as const;
    return `<h3>${t('Довший шлях')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row(`${P}-radius`, t('радіус задньої осі, м'))}
      ${row(`${P}-formula`, t('наскільки швидше має йти передня вісь, %'))}
      ${row(`${P}-shafts`, t('наскільки швидше крутиться її вал, %'))}
    </dl>
    <p class="dl-note">${t('Перший відсоток — з формули √(1 + (L/R)²), де L — база, а R — радіус задньої осі. Другий рахує модель.')}</p>
    <h3>${t('Осі одна проти одної')}</h3>
    <table class="dl-table dlp-wheel-table">
      <thead><tr><th scope="col"></th><th scope="col">${t('Передня')}</th><th scope="col">${t('Задня')}</th></tr></thead>
      <tbody>${axles.map(([key, label]) => `<tr><th scope="row">${label}</th>${cell(`${P}-${key}-0`)}${cell(`${P}-${key}-1`)}</tr>`).join('')}</tbody>
    </table>
    <p class="dl-note">${t('Мінус гальмує авто, плюс штовхає.')}</p>
    <h3>${t('Закручування')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row(`${P}-nm`, t('момент, Н·м'))}
      ${row(`${P}-cap`, t('найбільше, що дозволять шини, Н·м'))}
      ${row(`${P}-twist`, t('кут закручування валів, °'))}
      ${row(`${P}-joules`, t('накопичена в них енергія, Дж'))}
    </dl>
    <h3>${t('Чого це коштує')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row(`${P}-crank`, t('момент двигуна, щоб тримати хід, Н·м'))}
      ${row(`${P}-rolled`, t('на нейтралі прокотиться, м'))}
    </dl>
    <p class="dl-note" id="${P}-cost"></p>
    <h3>${t('Чого модель не знає')}</h3>
    <p class="dl-note" id="${P}-unknown"></p>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-restart`).addEventListener('click', () => this.play(0));
    const choice = (id: string, set: (v: string) => void): void =>
      host.el(id).addEventListener('click', (event) => {
        const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
        if (v === undefined) return;
        set(v);
        void this.load();
      });
    choice(`${P}-tied`, (v) => (this.tied = v === '1'));
    choice(`${P}-surface`, (v) => (this.surface = v as TurnSurface));
    host.el<HTMLInputElement>(`${P}-time`).addEventListener('input', (event) => {
      this.playing = false;
      this.at = Number((event.target as HTMLInputElement).value);
      this.redraw();
    });
    this.windupChart = new TimeChart(host.el<HTMLCanvasElement>(`${P}-windup`));
    this.speedChart = new TimeChart(host.el<HTMLCanvasElement>(`${P}-speed`));
    for (const [id, chart] of [
      [`${P}-windup`, this.windupChart],
      [`${P}-speed`, this.speedChart],
    ] as const) {
      new ResizeObserver(() => {
        chart.resize();
        this.redraw();
      }).observe(host.el(id));
    }
  }

  closeUp(): CloseUp {
    // From higher above the front than the other scenes, so that the way each wheel points and the force on it are both
    // seen; the box is the whole car with room for what stands over the stage.
    const { wheelbaseM, trackFrontM } = this.host.records.car.body;
    const [ahead, aside] = [0.62 * wheelbaseM, 0.9 * trackFrontM];
    return { home: HOME_ABOVE, from: [ahead, aside, 0], to: [-wheelbaseM - ahead, -aside, 1.2] };
  }

  enter(): void {
    const { records, stage } = this.host;
    const { car } = records;
    this.present = true;
    this.turn = tightTurnOf(car.id);
    const weight = drivingMassKg(car) * G;
    this.car = turnCarOf(twoAxleDrive(records), stage.props, [Newtons(weight * car.body.frontShare), Newtons(weight * (1 - car.body.frontShare))]);
    this.surface = 'dry';
    this.tied = true;
    this.run = this.other = null;
    this.at = 0;
    // With less motion asked for, the car waits at the start for 'Go'.
    this.playing = !this.host.ctx.time.calm;
    this.lightWindUp(true);
    this.write();
    void this.load();
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    this.ticket++;
    this.lightWindUp(false);
    this.host.ctx.status.card(P).show(false);
  }

  /** The page's panel sets nothing here. */
  edited(): void {}

  toggle(): void {
    if (!this.run) return;
    if (this.playing) {
      this.playing = false;
      this.redraw();
    } else this.play(this.at >= this.end ? 0 : this.at);
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  /** The run shown, for checks in the browser. */
  get shown(): { run: TurnRun | null; at: number; playing: boolean } {
    return { run: this.run, at: this.at, playing: this.playing };
  }

  /** Puts the head at a moment of the run and stops it there, for checks in the browser. */
  hold(at: number): void {
    this.playing = false;
    this.at = Math.min(at, this.end);
    this.redraw();
  }

  frame(dt: number): void {
    const { host, run, moment, pose } = this;
    const { time } = host.ctx;
    if (!run) {
      host.stage.draw(pose);
      return;
    }
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (this.playing && dt > 0) {
      const from = this.at;
      this.at += Math.min(MAX_STEP_S, dt * factor);
      host.voice.motors([], factor);
      host.voice.knock(knocksBetween(run.record.knocks ?? [], from as Seconds, this.at as Seconds));
      if (this.at >= this.end) {
        this.at = this.end;
        this.playing = false;
        this.redraw();
      }
    }
    sampleK2(run.record, this.at as Seconds, moment);
    turnFrame(run, this.at as Seconds, moment, this.car, pose);
    turnOverlay(run, moment, this.car, host.stage.overlay);
    host.stage.draw(pose);
    this.since += dt;
    const settled = this.since < FIGURES_EVERY;
    if (this.playing || !settled) {
      this.windupChart.draw(this.at);
      this.speedChart.draw(this.at);
      this.placeSlider();
    }
    if (settled) return;
    this.since = 0;
    this.write();
    this.writeMoment();
  }

  // ---- The run ----

  private get end(): number {
    return this.run ? (this.run.record.samples - 1) * this.run.record.sampleS : TURN_MAX_S;
  }

  private request(tied: boolean): K2Request {
    const { car } = this.host.records;
    const mu = TURN_MU[this.surface];
    return {
      car: car.id, lane: 'own', figures: { cgHeightM: cgHeightOf(car).m }, surfaceMu: [mu, mu, mu, mu], lockCentre: tied, lashScale: TURN_LASH,
      run: { kind: 'tight-turn', radiusM: Metres(this.turn.radiusM), speedKmh: KmPerH(this.turn.speedKmh), coastAtS: TURN_COAST_S, maxS: TURN_MAX_S },
    };
  }

  /** The turn as it is set, and the same with the axles the other way beside it. A moment looked at stays; a drive starts anew. */
  private async load(): Promise<void> {
    const ticket = ++this.ticket;
    const { surface, tied } = this;
    const again = this.playing || this.at >= this.end;
    this.run = this.other = null;
    this.write();
    try {
      const [run, other] = (await Promise.all([k2Singles.get(this.request(tied)), k2Singles.get(this.request(!tied))])).map((record, i) => turnRunOf(record, this.car.drive, surface, i ? !tied : tied));
      if (ticket !== this.ticket || !this.present) return;
      this.run = run!;
      this.other = other!;
      this.failed = false;
      this.host.el<HTMLInputElement>(`${P}-time`).max = String(this.end);
      this.at = Math.min(this.at, this.end);
      this.chart();
      if (again) this.play(0);
      this.redraw();
    } catch (error) {
      if (ticket !== this.ticket) return;
      this.failed = true;
      console.error(error);
      this.write();
    }
  }

  private play(from: number): void {
    if (!this.run) return;
    this.at = from;
    this.playing = true;
    this.redraw();
  }

  private redraw(): void {
    this.since = Number.POSITIVE_INFINITY;
  }

  /** The slider's thumb runs along the chart's own axis. */
  private placeSlider(): void {
    const { left, right } = this.windupChart.plot;
    const slider = this.host.el<HTMLInputElement>(`${P}-time`);
    if (document.activeElement !== slider || this.playing) slider.value = String(this.at);
    const width = `${Math.round(right - left + 2 * THUMB_PX)}px`;
    if (slider.style.width === width) return;
    slider.style.width = width;
    slider.style.marginLeft = `${left - THUMB_PX}px`;
  }

  /** The layer of the wind-up, off on the other scenes until the visitor asks: on here, and back to the visitor's own after. */
  private lightWindUp(on: boolean): void {
    const box = this.host.ctx.slots.root.querySelector<HTMLInputElement>('#dlp-legend [data-layer="windUp"]')!;
    if (on) this.windUpWas ??= box.checked;
    box.checked = on || (this.windUpWas ?? false);
    if (!on) this.windUpWas = null;
    this.host.stage.setLayer('windUp', box.checked);
  }

  // ---- What the page says ----

  private get partTime(): boolean {
    return this.host.setup.four!.car.partTime;
  }

  private chart(): void {
    const [run, other] = [this.run!, this.other!];
    const { samples, sampleS } = run.record;
    const endName = t('{s} с', { s: num(this.end, 1) });
    const mark = this.end > TURN_COAST_S ? { t: TURN_COAST_S, text: t('нейтраль') } : null;
    // The other run on this one's samples: a run that ended first has come to a stand.
    const beside = Float64Array.from({ length: samples }, (_, i) => other.speedKmh[i] ?? 0);
    this.windupChart.set({
      samples, sampleS, endName, mark,
      lines: [
        { name: t('межа шин'), colour: DRIVE_OVERLAY.circleFull, values: run.capNm, width: 1.5, dashed: true },
        { name: t('у валах'), colour: DRIVE_OVERLAY.windUp, values: run.windupNm.map((nm) => Math.max(0, nm)), width: 3 },
      ],
    });
    this.speedChart.set({
      samples, sampleS, endName, mark: null,
      lines: [
        { name: run.tied ? t('нарізно') : t('зв’язані'), colour: DRIVE_OVERLAY.circle, values: beside, width: 1.5, dashed: true },
        { name: t('зараз'), colour: DRIVE_OVERLAY.along, values: run.speedKmh, width: 3 },
      ],
    });
    const { steady } = run;
    this.host.el(`${P}-windup`).setAttribute('aria-label', t('Закручування валів під газом {nm} Н·м, шини дозволять не більше {cap} Н·м', { nm: num(Math.abs(steady.windupNm)), cap: num(steady.capNm) }));
    this.host.el(`${P}-speed`).setAttribute('aria-label', this.costText());
  }

  private state(): string {
    const { run, moment: m } = this;
    if (this.failed) return t('Поворот порахувати не вдалося');
    if (!run) return t('Рахую поворот…');
    if (this.at <= TURN_COAST_S) return this.at < 1 ? t('Рушає на першій передачі') : t('Тримає {v} км/год по колу', { v: num(this.turn.speedKmh) });
    if (m.v * KMH_PER_MPS < 0.5) return run.tied ? t('Стоїть, а вали лишилися закручені') : t('Зупинилося само');
    return run.tied ? t('На нейтралі: осі гальмують одна одну') : t('На нейтралі: котиться');
  }

  private write(): void {
    const { host, run, surface, tied, turn } = this;
    this.action.setLabel(this.playing && run ? t('Пауза') : t('Їхати'), this.playing && run !== null);
    this.action.setStatus(this.state());
    for (const id of [`${P}-go`, `${P}-restart`, `${P}-time`]) host.el<HTMLButtonElement>(id).disabled = !run;
    for (const button of host.el(`${P}-tied`).querySelectorAll<HTMLElement>('button[data-v]')) {
      const on = button.dataset.v === '1';
      const name = centreName(on ? 'locked' : 'open', this.host.setup.four!);
      if (button.textContent !== name) button.textContent = name;
      button.setAttribute('aria-pressed', String(on === tied));
    }
    for (const button of host.el(`${P}-surface`).querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String(button.dataset.v === surface));
    host.put(
      `${P}-road-note`,
      surface === 'dry' ? t('Шини тримають найдужче.') : t('Зчеплення — {n} % від того, що на сухому асфальті{estimate}.', { n: num(100 * TURN_MU[surface]), estimate: surface === 'gravel' ? t(' (оцінка)') : '' }),
    );
    host.put(`${P}-radius`, num(turn.radiusM, 1));
    host.put(`${P}-formula`, num(100 * (this.ratio - 1), 1));
    host.put(
      `${P}-unknown`,
      `${turn.fullLock ? t('Кермо вивернуто до упору: радіус пораховано з 5 м по зовнішньому передньому колесу. Обидва передні колеса моделі повертаються на однаковий кут, а не кожне на свій.') : t('Обидва передні колеса моделі повертаються на однаковий кут, а не кожне на свій.')} ${t('Шини для всіх авто сайту одні й ті самі, лише підігнані під навантаження, а розміри валів — оцінка. Сипке покриття під колесом не зсувається: гравій і сніг тут лише тримають слабше.')}${this.partTime ? ` ${t('Для ЛуАЗ модель бере найближчу підвіску з тих, що має: на поздовжніх важелях спереду й ззаду.')}` : ''}`,
    );
    const card = host.ctx.status.card(P);
    card.show(run !== null);
    if (run) {
      card.set({ title: this.verdict(run), text: this.reason(run) });
      host.put(`${P}-cost`, this.costText());
    }
  }

  /** How many times faster the front axle has to go, by the closed form. */
  private get ratio(): number {
    return axleSpeedRatio(this.host.records.car.body.wheelbaseM, Metres(this.turn.radiusM));
  }

  private verdict({ tied, steady }: TurnRun): string {
    if (!tied) return this.partTime ? t('Задню вісь від’єднано: валам нічого ділити') : t('Вали крутяться нарізно, закручувати нічого');
    return t('Вали закручено на {nm} Н·м', { nm: num(Math.abs(steady.windupNm)) });
  }

  /** The speed difference by the formula, the cap by the axle that slips first, the torque by the model. */
  private reason(run: TurnRun): string {
    const n = num(100 * (this.ratio - 1), 1);
    const { windupNm, capNm } = run.steady;
    if (!run.tied) {
      return this.partTime
        ? t('Передні колеса йдуть на {n} % довшим шляхом, та задні тепер просто котяться своїм. Вал до них крутиться повільніше, і шини не ковзають.', { n })
        : t('Передні колеса йдуть на {n} % довшим шляхом, і вільний міжосьовий дає передньому валу крутитися на стільки ж швидше.', { n });
    }
    const start = t('Передні колеса йдуть на {n} % довшим шляхом, а вали крутяться як один. Різницю беруть шини: передні гальмують, задні штовхають.', { n });
    const cap = num(capNm);
    if (Math.abs(windupNm) >= AT_CAP * capNm) {
      return `${start} ${run.surface === 'dry' ? t('Більше {cap} Н·м не буде: далі шини легшої осі вже ковзають.', { cap }) : t('Тут шини ковзають уже за {cap} Н·м, і зайве зникає під колесами.', { cap })}`;
    }
    return `${start} ${t('Шини осі зі слабшим зчепленням дозволять не більше {cap} Н·м.', { cap })}`;
  }

  /** What the tie costs the driver, against the same car on the same road with the axles the other way. */
  private costText(): string {
    const { run, other } = this;
    if (!run || !other) return '';
    const [tied, free] = run.tied ? [run, other] : [other, run];
    const rolled = (r: TurnRun): string => (r.stoodS === null ? t('понад {m} м', { m: num(r.rolledM, 1) }) : t('{m} м', { m: num(r.rolledM, 1) }));
    return t('Зі зв’язаними осями двигун дає {tied} Н·м, а коли осі крутяться нарізно — {free} Н·м. На нейтралі авто прокотиться {a} і {b} відповідно.', { tied: num(tied.steady.crankNm), free: num(free.steady.crankNm), a: rolled(tied), b: rolled(free) });
  }

  private writeMoment(): void {
    const { host, run, moment: m } = this;
    if (!run) return;
    const { put } = host;
    host.stage.caption();
    put(`${P}-clock`, t('{s} с', { s: num(this.at, 1) }));
    host.el(`${P}-time`).setAttribute('aria-valuetext', t('{s} с, закручування {nm} Н·м', { s: num(this.at, 1), nm: num(m.windupNm) }));
    const rolls = wayRatio(m) !== 1;
    put(`${P}-shafts`, rolls && m.shaftRearRad > 0 ? num(100 * (m.shaftFrontRad / m.shaftRearRad - 1), 1) : '—');
    ([m.shaftFrontRad, m.shaftRearRad] as const).forEach((w, a) => put(`${P}-rpm-${a}`, num(w * RPM_PER_RAD_S)));
    ([m.shaftFrontNm, m.shaftRearNm] as const).forEach((nm, a) => put(`${P}-nm-${a}`, num(nm)));
    for (const a of [0, 1] as const) {
      put(`${P}-fx-${a}`, signed(Math.round((m.fx[2 * a]! + m.fx[2 * a + 1]!) / 10) * 10, 0));
      put(`${P}-slip-${a}`, rolls ? signed(100 * axleSlip(m, a), 1) : '—');
    }
    const windup = Math.abs(m.windupNm) < NOTHING_NM ? 0 : Math.abs(m.windupNm);
    put(`${P}-nm`, num(windup));
    put(`${P}-cap`, num(run.capNm[Math.min(run.record.samples - 1, Math.round(this.at / run.record.sampleS))]!));
    put(`${P}-twist`, num(windup ? Math.abs(windupTwist(m)) * DEG_PER_RAD : 0, 1));
    put(`${P}-joules`, num(windup ? m.windupJ : 0, 1));
    put(`${P}-crank`, num(run.steady.crankNm));
    put(`${P}-rolled`, run.stoodS === null ? t('понад {n}', { n: num(run.rolledM, 1) }) : num(run.rolledM, 1));
  }
}
