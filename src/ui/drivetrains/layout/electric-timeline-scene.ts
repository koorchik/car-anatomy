// The scene 'Who is first' of the page of a car with a motor on each axle (`?s=timeline`, stage V8d): one wheel runs onto
// ice under thrust, and the charts show how soon the other axle takes over and how far the wheel runs away meanwhile,
// with the car's own motors and with their torque lagging as long as Porsche's PTM plates and an electromagnetic
// coupling do (electric-timeline.ts). The three runs are written down whole, a piece a frame; the car in 3D plays the
// one chosen beside them by the same script, so the head on the charts and the car agree.
//
// The car is the page's setup: the program, the torques and the lag moved in the panel play it anew. The pedal, the hill
// and the ground belong to the script.

import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import type { ElectricReadings } from '../../../drive-layout/electric-flow.ts';
import { ELECTRIC_STEP } from '../../../drive-layout/electric-rig.ts';
import {
  ACTUATORS, electricTimelineFacts, ElectricTimelineRecorder, ElectricTimelineRun, END_S, ICE_AT_S, PULL, RIVAL_LAG_S, SAMPLE_S, takeoverNm, type Actuator, type ElectricTimeline, type IcyWheel,
} from '../../../drive-layout/electric-timeline.ts';
import { t } from '../../../i18n/t.ts';
import { ACTUATOR_CHART } from '../../../scene/palette.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { num, pct } from '../words.ts';
import { electricFiguresHtml, writeElectricFigures } from './electric-figures.ts';
import { pressChips } from './electric-panel.ts';
import { actuatorChip, actuatorName, factTexts, ms, timelineResult } from './electric-timeline-words.ts';
import { FIGURES_EVERY, MAX_STEP_S } from './flow-scene.ts';
import { MotorVoice } from './motor-voice.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { TimeChart } from './time-chart.ts';
import { voiceColumn } from './voice.ts';
import { KMH_PER_MPS } from '../../../shared/units.ts';

const P = 'dlm';
/** The run is a second long: slower than the other scenes, so that ten milliseconds are not over before they are seen. */
const READABLE = 0.12;
/** How long a frame may work on the records, ms. */
const WORK_MS = 6;
/** Records kept, the last ones used. */
const KEPT = 12;

const WHEELS: ReadonlyArray<{ id: string; wheel: IcyWheel; label: () => string }> = [
  { id: 'rear', wheel: 2, label: () => t('Заднє ліве на лід') },
  { id: 'front', wheel: 0, label: () => t('Переднє ліве на лід') },
];

const FACTS = [
  ['pick', () => t('Підхопила через')],
  ['slip', () => t('Найбільше ковзання, км/год')],
  ['spun', () => t('Буксувало')],
  ['gain', () => t('Приріст швидкості авто, км/год')],
] as const;

const chipOf = (event: Event): string | null => (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v ?? null;

export class ElectricTimelineScene implements LayoutScene {
  readonly id = 'timeline' as const;
  /** The pedal is down for the whole run: the recovery never shows. */
  readonly motorControls = ['mode', 'frontNm', 'rearNm', 'lagS'] as const;
  private host!: SceneHost;
  private action!: ActionColumn;
  private pickChart!: TimeChart;
  private slipChart!: TimeChart;
  private motors!: MotorVoice;
  private run!: ElectricTimelineRun;
  private wheel: IcyWheel = 2;
  private who: Actuator = 'motor';
  private playing = false;
  private present = false;
  private carryS = 0;
  private readonly records = new Map<string, ElectricTimeline>();
  private work: { key: string; recorder: ElectricTimelineRecorder } | null = null;
  /** The records on the charts now, by their keys. */
  private drawn = '';
  private readonly pose = newDrivelineFrame();
  private readings!: ElectricReadings;
  private readonly slip = [0, 0, 0, 0];
  private since = Number.POSITIVE_INFINITY;

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Старт'), primaryId: `${P}-go`, more: [{ id: `${P}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlm-told" tabindex="0">
      <div class="dlp-presets" id="${P}-wheels" role="group" aria-label="${t('Яке колесо їде на лід')}">${WHEELS.map((w) => `<button type="button" class="chip" data-v="${w.id}" aria-pressed="false">${w.label()}</button>`).join('')}</div>
      <div class="dlp-presets dlm-who" id="${P}-who" role="group" aria-label="${t('Що передає момент в авто на сцені')}">${ACTUATORS.map((who) => `<button type="button" class="chip" data-v="${who}" aria-pressed="false"><i style="background:${ACTUATOR_CHART[who]}" aria-hidden="true"></i><span id="${P}-who-${who}"></span></button>`).join('')}</div>
      <p class="dla-result" id="${P}-result" role="status"></p>
    </section>
    <section class="dash-col dlm-chart">
      <h4><b id="${P}-pick-name"></b><span class="dla-speed" id="${P}-clock"></span></h4>
      <canvas id="${P}-pick" role="img"></canvas>
    </section>
    <section class="dash-col dlm-chart">
      <h4>${t('Наскільки обід на льоду швидший за дорогу, км/год')}</h4>
      <canvas id="${P}-slip" role="img"></canvas>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Після льоду')}</h3>
    <table class="dl-table dlm-facts">
      <thead><tr><th scope="col"></th>${ACTUATORS.map((who) => `<th scope="col">${actuatorName(who)}</th>`).join('')}</tr></thead>
      <tbody>${FACTS.map(([key, label]) => `<tr><th scope="row">${label()}</th>${ACTUATORS.map((who) => `<td id="${P}-${key}-${who}">…</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="dl-note" id="${P}-note"></p>
    ${electricFiguresHtml(P)}`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-restart`).addEventListener('click', () => this.play());
    host.el(`${P}-wheels`).addEventListener('click', (event) => {
      const picked = WHEELS.find((w) => w.id === chipOf(event));
      if (!picked) return;
      this.wheel = picked.wheel;
      this.play();
    });
    host.el(`${P}-who`).addEventListener('click', (event) => {
      const who = ACTUATORS.find((id) => id === chipOf(event));
      if (!who) return;
      this.who = who;
      this.play();
    });
    this.pickChart = new TimeChart(host.el<HTMLCanvasElement>(`${P}-pick`));
    this.slipChart = new TimeChart(host.el<HTMLCanvasElement>(`${P}-slip`));
    for (const [id, chart] of [
      [`${P}-pick`, this.pickChart],
      [`${P}-slip`, this.slipChart],
    ] as const) {
      new ResizeObserver(() => chart.resize()).observe(host.el(id));
    }
  }

  enter(): void {
    const { electric, stage } = this.host;
    this.present = true;
    this.records.clear();
    this.work = null;
    this.drawn = '';
    this.motors = new MotorVoice(electric!.driveline, stage.model.plan);
    this.play();
    // With less motion asked for, the run waits for 'Start'.
    if (this.host.ctx.time.calm) this.playing = false;
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    this.work = null;
  }

  edited(): void {
    if (this.present) this.play();
  }

  /** The run shown, for checks in the browser. */
  get shown(): ElectricTimelineRun {
    return this.run;
  }

  toggle(): void {
    if (this.run.ended) this.play();
    else {
      this.playing = !this.playing;
      this.since = Number.POSITIVE_INFINITY;
    }
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут немає двигуна, оберти якого можна притримати: авто сповільнює «Уповільнення»') },
    };
  }

  /** The run from its beginning. */
  private play(): void {
    this.run = new ElectricTimelineRun(this.host.electric!, this.host.setup, this.wheel, this.who);
    this.readings = this.run.flow.readings();
    this.carryS = 0;
    this.playing = true;
    this.since = Number.POSITIVE_INFINITY;
  }

  // ---- The records ----

  /** What a record depends on: the wheel, the lag's owner, the motors and the masses. */
  private key({ electric, cgHeightM, frontShare }: DrivelineSetup, who: Actuator): string {
    const { lagS, regenG: _g, regenKw: _kw, ...motors } = electric!;
    return JSON.stringify([this.wheel, who, who === 'motor' ? lagS : null, motors, cgHeightM, frontShare]);
  }

  /** The record of one of the three; while there is none yet it is worked on, a few milliseconds a frame. */
  private recordOf(who: Actuator, until: number): ElectricTimeline | null {
    const { electric, setup } = this.host;
    const key = this.key(setup, who);
    const known = this.records.get(key);
    if (known) return known;
    if (performance.now() >= until) return null;
    if (this.work?.key !== key) this.work = { key, recorder: new ElectricTimelineRecorder(electric!, setup, this.wheel, who) };
    const record = this.work.recorder.work(() => performance.now() < until);
    if (!record) return null;
    this.work = null;
    this.records.set(key, record);
    if (this.records.size > KEPT) this.records.delete(this.records.keys().next().value!);
    return record;
  }

  frame(dt: number): void {
    const { host, run } = this;
    const { time } = host.ctx;
    const until = performance.now() + WORK_MS;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (!run.ready) run.runIn(() => performance.now() < until);
    else if (this.playing && dt > 0) {
      this.carryS += Math.min(MAX_STEP_S, dt * factor);
      const steps = Math.floor(this.carryS / ELECTRIC_STEP);
      this.carryS -= steps * ELECTRIC_STEP;
      run.advance(steps);
      this.motors.say(host.voice, run.flow.rig, factor);
      if (run.ended) {
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      }
    }
    // Until the car has gathered speed the picture keeps the run before it.
    if (run.ready) {
      run.flow.frame(this.pose);
      run.flow.overlay(host.stage.overlay);
    }
    host.stage.draw(this.pose);
    this.chart(until);
    this.pickChart.draw(run.t);
    this.slipChart.draw(run.t);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    this.write();
    if (run.ready) this.writeFigures();
  }

  /** Sets the charts, the table and the result once all three records are whole. */
  private chart(until: number): void {
    const { host, wheel } = this;
    const records: ElectricTimeline[] = [];
    for (const who of ACTUATORS) {
      const record = this.recordOf(who, until);
      if (!record) return;
      records.push(record);
    }
    const key = ACTUATORS.map((who) => this.key(host.setup, who)).join();
    if (key === this.drawn) return;
    this.drawn = key;
    const common = { sampleS: SAMPLE_S, samples: records[0]!.samples, endName: t('{s} с', { s: num(END_S, 1) }), mark: { t: ICE_AT_S, text: t('лід') } };
    const lines = (values: (r: ElectricTimeline) => Float64Array) => ACTUATORS.map((who, i) => ({ name: actuatorName(who), colour: ACTUATOR_CHART[who], values: values(records[i]!), width: who === 'motor' ? 2.5 : 2 }));
    this.pickChart.set({ ...common, lines: lines((r) => r.pickNm) });
    this.slipChart.set({ ...common, lines: lines((r) => r.slip.map((v) => KMH_PER_MPS * v)) });
    const taken = takeoverNm(records);
    const facts = Object.fromEntries(ACTUATORS.map((who, i) => [who, electricTimelineFacts(records[i]!, taken?.level ?? null)])) as Record<Actuator, ReturnType<typeof electricTimelineFacts>>;
    for (const who of ACTUATORS) {
      const texts = factTexts(facts[who]);
      for (const [id] of FACTS) host.put(`${P}-${id}-${who}`, texts[id]);
    }
    const result = timelineResult(wheel, facts, taken !== null);
    host.put(`${P}-result`, result);
    host.put(`${P}-pick-name`, wheel === 2 ? t('Момент на передніх колесах, Н·м') : t('Момент на задніх колесах, Н·м'));
    host.put(
      `${P}-note`,
      `${t('«Підхопила» — друга вісь набрала 80 % того, що їй дає найшвидше з трьох авто. Педаль натиснуто на {n} %.', { n: pct(PULL) })} ${t('В усіх трьох авто ті самі мотори й програма, різне лише запізнення моменту: {a} у мотора, {b} у дисків PTM (Porsche обіцяє для 911 Turbo 997 відповідь за 100 мс, і ми вважаємо, що за цей час набирається 90 % моменту), {c} в електромагнітної муфти (оцінка). Це час, за який момент проходить 63 % шляху. Повільнішу ланку програма й веде повільніше, інакше момент розгойдався б. Інших відмінностей муфти від мотора модель не враховує.', { a: ms(host.setup.electric!.lagS), b: ms(RIVAL_LAG_S.plates), c: ms(RIVAL_LAG_S.coupling) })} ${t('Різниця у швидкості невелика: головний виграш мотора в іншому, бо колесо, що крутиться набагато швидше за дорогу, майже не тримає авто збоку.')}`,
    );
    for (const id of [`${P}-pick`, `${P}-slip`]) host.el(id).setAttribute('aria-label', result);
  }

  // ---- What the page says ----

  private state(): string {
    const { run, playing } = this;
    if (!run.ready) return t('Авто набирає швидкість…');
    if (run.ended) return t('Кінець запису');
    if (!playing) return t('Пауза');
    if (!run.happened) return t('Тягне на сухому');
    return this.wheel === 2 ? t('Заднє ліве на льоду') : t('Переднє ліве на льоду');
  }

  private write(): void {
    const { host, run } = this;
    pressChips(host.el(`${P}-wheels`), WHEELS.find((w) => w.wheel === this.wheel)!.id);
    pressChips(host.el(`${P}-who`), this.who);
    for (const who of ACTUATORS) host.put(`${P}-who-${who}`, actuatorChip(who, host.setup));
    this.action.setLabel(this.playing ? t('Пауза') : t('Старт'), this.playing);
    this.action.setStatus(this.state());
    host.put(`${P}-clock`, t('{s} с, {v} км/год', { s: num(Math.max(0, run.t), 2), v: num(KMH_PER_MPS * run.flow.rig.chassis.v, 1) }));
  }

  private writeFigures(): void {
    const { host, run } = this;
    const { flow } = run;
    host.stage.caption();
    const { bus } = flow.rig.veh;
    for (let k = 0; k < 4; k++) this.slip[k] = bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!;
    writeElectricFigures(host, P, flow.readings(this.readings), flow.setup.electric!.mode, this.slip, host.stage.overlay, flow.setup.grounds);
  }
}
