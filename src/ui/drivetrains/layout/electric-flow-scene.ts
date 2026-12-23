// The scene 'Power flow' of a page of a car with a motor on each axle (`?s=flow`, stage V8d): the scene of
// awd-flow-scene.ts over ElectricFlow (src/drive-layout/electric-flow.ts). There is no engine held at a speed and no
// clutch: the slider is the pedal, the car pulls away to 100 km/h and holds it, and with the pedal up both motors
// brake it and the strip runs back to the battery. The chips choose the program that shares the thrust, the only thing
// there is between the axles.

import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { groundAt, type FourGrounds } from '../../../drive-layout/edit-driveline.ts';
import { ElectricFlow, type ElectricReadings } from '../../../drive-layout/electric-flow.ts';
import { slipState } from '../../../drive-layout/overlay-frame.ts';
import type { WheelGround } from '../../../drivetrain/diff-rig.ts';
import { t } from '../../../i18n/t.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { num, pct } from '../words.ts';
import { electricFiguresHtml, writeElectricFigures } from './electric-figures.ts';
import { chipMode, modeChips, modeNote, pressChips } from './electric-panel.ts';
import { electricStrip, electricStripLabel, electricStripSvg } from './electric-strip.ts';
import { FIGURES_EVERY, KMH, MAX_STEP_S, READABLE, row, slider, WHEEL_NAMES, WHEEL_SHORT, wheelSelect } from './flow-scene.ts';
import { MotorVoice } from './motor-voice.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { kw } from './strip.ts';
import { voiceColumn } from './voice.ts';

const P = 'dle';

const PRESETS: ReadonlyArray<{ id: string; label: () => string; grounds: FourGrounds }> = [
  { id: 'dry', label: () => t('Сухо'), grounds: ['dry', 'dry', 'dry', 'dry'] },
  { id: 'snow', label: () => t('Сніг'), grounds: ['snow', 'snow', 'snow', 'snow'] },
  { id: 'front-ice', label: () => t('Перед на льоду'), grounds: ['ice', 'ice', 'dry', 'dry'] },
  { id: 'rear-ice', label: () => t('Зад на льоду'), grounds: ['dry', 'dry', 'ice', 'ice'] },
  { id: 'diagonal', label: () => t('Діагональ у повітрі'), grounds: ['air', 'dry', 'dry', 'air'] },
];

const POWERS = [
  ['battery', () => t('дає батарея')],
  ['motors', () => t('гріє мотори й інвертори')],
  ['gears', () => t('втрачають шестерні')],
  ['brakes', () => t('гріє гальма')],
  ['stored', () => t('розкручує вали й колеса')],
  ['tyres', () => t('гріє шини ковзання')],
  ['push', () => t('штовхає авто')],
] as const;

const WH = 1 / 3600;

export class ElectricFlowScene implements LayoutScene {
  readonly id = 'flow' as const;
  private host!: SceneHost;
  private rig!: ElectricFlow;
  private motors!: MotorVoice;
  private action!: ActionColumn;
  private readonly pose = newDrivelineFrame();
  private readings!: ElectricReadings;
  private readonly slip = [0, 0, 0, 0];
  private since = Number.POSITIVE_INFINITY;
  private untouched = true;
  private strip = { width: 0, height: 0 };

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Їхати'), primaryId: `${P}-go`, more: [{ id: `${P}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlp-sliders">
      <div>${slider('input', t('Педаль'), P)}</div>
      <div>${slider('grade', t('Ухил'), P)}</div>
      <p class="dl-note">${t('Мотори чути у швидкості «Реально».')}</p>
    </section>
    <section class="dash-col dle-mode-col">
      <h4>${t('Програма моторів')}</h4>
      ${modeChips(`${P}-modes`)}
      <p class="dl-note" id="${P}-modes-note"></p>
    </section>
    <section class="dash-col dlp-wheels">
      <h4>${t('Дорога під колесами')}</h4>
      <div class="dlp-presets" id="${P}-presets" role="group" aria-label="${t('Дорога під колесами')}">${PRESETS.map((p) => `<button type="button" class="chip" data-v="${p.id}" aria-pressed="false">${p.label()}</button>`).join('')}</div>
      <div class="dlp-wheel-grid">${[0, 1, 2, 3].map((k) => wheelSelect(k, P)).join('')}</div>
    </section>
    <section class="dash-col dlp-strip-col dla-strip-col">
      <h4>${t('Куди йде потужність')}<span class="dla-speed" id="${P}-speed"></span></h4>
      <svg class="dla-strip" id="${P}-strip" role="img"></svg>
    </section>`;
  }

  figures(): string {
    return `${electricFiguresHtml(P)}
    <h3>${t('Потужність, кВт')}</h3>
    <dl class="dl-speeds dlp-power">
      ${POWERS.map(([id, label]) => row(`${P}-p-${id}`, label())).join('')}
    </dl>
    <h3>${t('Енергія від старту')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row(`${P}-used`, t('віддала батарея'))}
      ${row(`${P}-returned`, t('повернулося в неї'))}
    </dl>
    <p class="dl-note">${t('Мотор з інвертором у моделі має сталий ККД 90 %, а батарея приймає все, що їй повертають. Обидва числа — оцінки.')}</p>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-restart`).addEventListener('click', () => {
      this.rig.restart();
      this.go(true);
    });
    for (const key of ['input', 'grade'] as const) host.el<HTMLInputElement>(`${P}-${key}`).addEventListener('input', (event) => host.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    for (const k of [0, 1, 2, 3]) {
      host.el<HTMLSelectElement>(`${P}-wheel-${k}`).addEventListener('change', (event) => host.edit({ grounds: groundAt(host.setup, k, (event.target as HTMLSelectElement).value as WheelGround) }));
    }
    host.el(`${P}-modes`).addEventListener('click', (event) => {
      const mode = chipMode(event);
      if (mode) host.edit({ electric: { mode } });
    });
    host.el(`${P}-presets`).addEventListener('click', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      const preset = PRESETS.find((p) => p.id === id);
      if (preset) host.edit({ grounds: preset.grounds });
    });
    const strip = host.el(`${P}-strip`);
    new ResizeObserver(() => {
      this.strip = { width: strip.clientWidth, height: strip.clientHeight };
      this.since = Number.POSITIVE_INFINITY;
    }).observe(strip);
  }

  enter(): void {
    const { electric, setup, stage } = this.host;
    this.rig = new ElectricFlow(electric!, { cgHeightM: cgHeightOf(electric!.car).m });
    this.motors = new MotorVoice(electric!.driveline, stage.model.plan);
    this.rig.apply(setup);
    this.readings = this.rig.readings();
    this.untouched = true;
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  leave(): void {
    this.rig.go(false);
    this.card(false);
  }

  /** The rig, for checks in the browser. */
  get flow(): ElectricFlow {
    return this.rig;
  }

  edited(): void {
    this.rig.apply(this.host.setup);
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  toggle(): void {
    this.go(!this.rig.isGoing);
  }

  private go(on: boolean): void {
    this.rig.go(on);
    if (on) this.untouched = false;
    this.write();
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Двигуна з обертами тут немає: авто сповільнює «Уповільнення»') },
    };
  }

  frame(dt: number): void {
    const { time } = this.host.ctx;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (dt > 0) this.rig.advance(Math.min(MAX_STEP_S, dt * factor));
    const { stage, voice } = this.host;
    this.motors.say(voice, this.rig.rig, factor);
    this.rig.frame(this.pose);
    this.rig.overlay(stage.overlay);
    stage.draw(this.pose);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    this.rig.readings(this.readings);
    this.write();
    this.writeFigures();
  }

  // ---- What the page says ----

  private write(): void {
    const { host, rig } = this;
    const { setup } = host;
    const { mode } = setup.electric!;
    const text = {
      input: setup.input === 0 ? t('відпущено') : t('{n} %', { n: pct(setup.input) }),
      grade: setup.grade < 0 ? t('{n} % униз', { n: pct(-setup.grade) }) : setup.grade > 0 ? t('{n} % угору', { n: pct(setup.grade) }) : t('рівно'),
    };
    for (const key of ['input', 'grade'] as const) {
      const input = host.el<HTMLInputElement>(`${P}-${key}`);
      if (Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', text[key]);
      host.put(`${P}-${key}-value`, text[key]);
    }
    pressChips(host.el(`${P}-modes`), mode);
    host.put(`${P}-modes-note`, modeNote(mode));
    setup.grounds.forEach((g, k) => {
      const select = host.el<HTMLSelectElement>(`${P}-wheel-${k}`);
      if (select.value !== g) select.value = g;
    });
    pressChips(host.el(`${P}-presets`), PRESETS.find((p) => p.grounds.every((g, k) => g === setup.grounds[k]))?.id ?? '');
    this.action.setLabel(rig.isGoing ? t('Відпустити педаль') : t('Їхати'), rig.isGoing);
    this.action.setStatus(this.state());
    this.card(this.untouched);
  }

  /** What the car does now, in a line under the button. */
  private state(): string {
    const { rig, readings: r } = this;
    const { grounds, input } = this.host.setup;
    if (rig.hangs) return t('Усі колеса в повітрі: авто висить на місці');
    if (r.v < -0.1) return t('Тяги бракує: авто котиться назад');
    if (r.held) return rig.isGoing ? t('Гальма тримають авто, доки мотори не потягнуть') : t('Стоїть на гальмах');
    if (Math.abs(r.v) < 0.05 && !rig.isGoing) return t('Стоїть на гальмах');
    if (r.recovers) return t('Мотори гальмують, енергія повертається в батарею');
    if (!rig.isGoing) return t('Гальмує');
    const flying = [0, 1, 2, 3].filter((k) => grounds[k] === 'air' && Math.abs(this.slip[k]!) > 1);
    if (flying.length && r.v < 0.5) return t('Момент тікає в колеса, що висять: авто стоїть');
    if (r.front.limiting && r.rear.limiting) return t('Програма тримає обидві осі на межі шин');
    if (r.front.limiting) return t('Програма тримає передню вісь на межі шин');
    if (r.rear.limiting) return t('Програма тримає задню вісь на межі шин');
    const slides = [0, 1, 2, 3].filter((k) => grounds[k] !== 'air' && slipState(this.host.stage.overlay, k) === 'past');
    if (slides.length) return t('Буксує: {wheel}', { wheel: slides.map((k) => WHEEL_NAMES[k]!().toLowerCase()).join(', ') });
    if (input === 0) return t('Педаль відпущено');
    if (r.front.full || r.rear.full) return t('Мотор дає все, що може');
    return Math.abs(r.ax) < 0.1 && r.v > 25 ? t('Тримає 100 км/год') : t('Розганяється');
  }

  /** Before the first start: what there is between the axles, and what to try. */
  private card(on: boolean): void {
    const card = this.host.ctx.status.card('dle-first');
    card.show(on);
    if (on) card.set({ title: t('Ще до старту'), text: t('Між осями немає жодного вала: поділ сили робить програма двох моторів. Рушайте, потім поставте передню вісь на лід, а на швидкості відпустіть педаль.') });
  }

  private writeFigures(): void {
    const { host, rig, readings: r } = this;
    const { put } = host;
    host.stage.caption();
    const { bus } = rig.rig.veh;
    for (let k = 0; k < 4; k++) this.slip[k] = bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!;
    writeElectricFigures(host, P, r, host.setup.electric!.mode, this.slip, host.stage.overlay, host.setup.grounds);
    const { flow } = rig;
    const sum = (a: Float64Array): number => a.reduce((s, v) => s + v, 0);
    const watts: Record<(typeof POWERS)[number][0], number> = {
      battery: sum(flow.batteryW), motors: sum(flow.motorLossW), gears: sum(flow.gearW), brakes: sum(flow.brakeW), stored: sum(flow.storedW) + flow.spinW, tyres: sum(flow.tyreW), push: sum(flow.pushW),
    };
    for (const [id] of POWERS) put(`${P}-p-${id}`, kw(watts[id]));
    put(`${P}-speed`, t('{v} км/год', { v: num(KMH * r.v, 1) }));
    put(`${P}-used`, t('{n} Вт·год', { n: num(rig.usedJ * WH, 1) }));
    put(`${P}-returned`, t('{n} Вт·год', { n: num(rig.returnedJ * WH, 1) }));
    if (this.strip.width > 0) {
      const figures = electricStrip(flow);
      const svg = host.el(`${P}-strip`);
      svg.setAttribute('viewBox', `0 0 ${this.strip.width} ${this.strip.height}`);
      svg.innerHTML = electricStripSvg(figures, 1000 * (rig.peakKw[0] + rig.peakKw[1]), this.strip, WHEEL_SHORT.map((name) => name()));
      svg.setAttribute('aria-label', electricStripLabel(figures));
    }
  }
}
