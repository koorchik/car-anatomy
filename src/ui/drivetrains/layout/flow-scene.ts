// The scene 'Power flow' of a page of a car with one driven axle (`?s=flow`, stage V5b1): where the engine's
// power goes on its way to the road. The rig (OneAxleFlow, src/drive-layout/flow-rig.ts) steps the car's own driveline at
// 1/3000 s on this thread, the engine held at 2000 rpm in first as on the pages of the differentials and the four-wheel
// drives; there is no pedal, the slider 'Input torque' sets how much of the engine's torque the clutch lets in.
// The engine at one speed says nothing and is silent; the tyres are heard as they slide (voice.ts).
//
// The readable time steps the rig slower, so the picture, the strip and the figures stay one motion.

import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { groundAt, SETUP_RANGES, WHEEL_GROUNDS, type DrivelineSetup, type FourGrounds } from '../../../drive-layout/edit-driveline.ts';
import { OneAxleFlow, type FlowReadings } from '../../../drive-layout/flow-rig.ts';
import { slipState } from '../../../drive-layout/overlay-frame.ts';
import type { WheelGround } from '../../../drivetrain/diff-rig.ts';
import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { t } from '../../../i18n/t.ts';
import { KMH_PER_MPS, Metres, type Seconds } from '../../../shared/units.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { num, pct, signed, surfaceName, unitWhole } from '../words.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { kw, stripFigures, stripLabel, stripSvg } from './strip.ts';
import { voiceColumn } from './voice.ts';

export const READABLE = 0.25;
/** The longest step of a slow frame, s. */
export const MAX_STEP_S = 1 / 20;
/** The figures and the strip follow at this pace, s: a caption that changes every frame cannot be read. */
export const FIGURES_EVERY = 0.1;

export const WHEEL_NAMES = [() => t('Переднє ліве'), () => t('Переднє праве'), () => t('Заднє ліве'), () => t('Заднє праве')] as const;
export const WHEEL_SHORT = [() => t('ПЛ'), () => t('ПП'), () => t('ЗЛ'), () => t('ЗП')] as const;
/** What the short names stand for, under a table that uses them: a finger has no hover to ask with. */
export const wheelLegend = (): string => `<p class="dl-note dlp-wheel-legend">${WHEEL_SHORT.map((name, k) => `${name()}: ${WHEEL_NAMES[k]!().toLowerCase()}`).join(' · ')}</p>`;
export const groundName = (g: WheelGround): string => (g === 'air' ? t('У повітрі') : surfaceName(g));

/** What the buttons over the wheels set; `slot` is the left driven wheel. */
const PRESETS: ReadonlyArray<{ id: string; label: () => string; grounds: (slot: number) => FourGrounds }> = [
  { id: 'dry', label: () => t('Сухо'), grounds: () => ['dry', 'dry', 'dry', 'dry'] },
  { id: 'wet', label: () => t('Мокро'), grounds: () => ['wet', 'wet', 'wet', 'wet'] },
  { id: 'snow', label: () => t('Сніг'), grounds: () => ['snow', 'snow', 'snow', 'snow'] },
  { id: 'split', label: () => t('Одне ведуче на льоду'), grounds: (slot) => [0, 1, 2, 3].map((k) => (k === slot ? 'ice' : 'dry')) as unknown as FourGrounds },
];

/** The controls of the road, which every flow of power has: `p` starts their ids in a scene of its own (awd-flow-scene.ts). */
export const slider = (key: 'input' | 'grade', label: string, p = 'dlp'): string => {
  const { min, max, step } = SETUP_RANGES[key];
  return `<label class="dl-ctl-head" for="${p}-${key}"><span>${label}</span><output id="${p}-${key}-value" for="${p}-${key}"></output></label>
      <input type="range" id="${p}-${key}" min="${min}" max="${max}" step="${step}" />`;
};

export const wheelSelect = (k: number, p = 'dlp'): string =>
  `<label class="dlp-wheel"><span>${WHEEL_SHORT[k]!()}</span><select id="${p}-wheel-${k}" aria-label="${WHEEL_NAMES[k]!()}">${WHEEL_GROUNDS.map((g) => `<option value="${g}">${groundName(g)}</option>`).join('')}</select></label>`;

export const row = (id: string, label: string): string => `<div><dt>${label}</dt><dd id="${id}"></dd></div>`;
export const loadRow = (axle: 'front' | 'rear', label: string, p = 'dlp'): string =>
  `<div class="dlp-load"><span>${label}</span><b id="${p}-load-${axle}"></b><span class="dlp-load-bar" aria-hidden="true"><i id="${p}-load-${axle}-bar"></i><i class="dlp-load-tick" id="${p}-load-${axle}-tick"></i></span><small id="${p}-load-${axle}-note"></small></div>`;

export class FlowScene implements LayoutScene {
  readonly id = 'flow' as const;
  private host!: SceneHost;
  private rig!: OneAxleFlow;
  private action!: ActionColumn;
  private readonly pose = newDrivelineFrame();
  private readings!: FlowReadings;
  private since = Number.POSITIVE_INFINITY;
  /** The driven wheels' slots, left and right. */
  private driven: [number, number] = [2, 3];
  /** The car has not gone since the scene opened: the card says where to look first. */
  private untouched = true;
  private strip = { width: 0, height: 0 };

  dash(): string {
    return `${actionColumnHtml({ id: 'dlp-flow-action', label: t('Їхати'), primaryId: 'dlp-go', more: [{ id: 'dlp-restart', label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlp-sliders">
      <div>${slider('input', t('Момент на вході'))}<p class="dl-note" id="dlp-input-note"></p></div>
      <div>${slider('grade', t('Ухил'))}</div>
    </section>
    <section class="dash-col dlp-wheels">
      <h4>${t('Дорога під колесами')}</h4>
      <div class="dlp-presets" id="dlp-presets" role="group" aria-label="${t('Дорога під колесами')}">${PRESETS.map((p) => `<button type="button" class="chip" data-v="${p.id}" aria-pressed="false">${p.label()}</button>`).join('')}</div>
      <div class="dlp-wheel-grid">${[0, 1, 2, 3].map((k) => wheelSelect(k)).join('')}</div>
    </section>
    <section class="dash-col dlp-strip-col">
      <h4>${t('Куди йде потужність')}<span id="dlp-speed"></span></h4>
      <svg id="dlp-strip" role="img"></svg>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Навантаження на осі')}</h3>
    <div class="dlp-loads">${loadRow('front', t('Передня'))}${loadRow('rear', t('Задня'))}</div>
    <p class="dl-note" id="dlp-load-text"></p>
    <h3>${t('Ведучі колеса')}</h3>
    <table class="dl-table dlp-wheel-table">
      <thead><tr><th scope="col"></th><th scope="col" id="dlp-head-0"></th><th scope="col" id="dlp-head-1"></th></tr></thead>
      <tbody>
        ${([
          ['nm', t('Момент піввісі, Н·м')],
          ['fx', t('Тяга, Н')],
          ['use', t('Від межі шини, %')],
          ['slip', t('Ковзання, м/с')],
        ] as const)
          .map(([key, label]) => `<tr><th scope="row">${unitWhole(label)}</th><td id="dlp-${key}-0"></td><td id="dlp-${key}-1"></td></tr>`)
          .join('')}
      </tbody>
    </table>
    <h3>${t('Потужність, кВт')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row('dlp-p-engine', t('дає двигун'))}
      ${row('dlp-p-clutch', t('гріє зчеплення'))}
      ${row('dlp-p-gears', t('втрачають шестерні'))}
      ${row('dlp-p-device', t('гріє самоблок'))}
      ${row('dlp-p-stored', t('розкручує вали й колеса'))}
      ${row('dlp-p-tyres', t('гріє шини ковзання'))}
      ${row('dlp-p-push', t('штовхає авто'))}
    </dl>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el('dlp-flow-action'), { primary: () => this.toggle() });
    host.el('dlp-restart').addEventListener('click', () => {
      this.rig.restart();
      this.go(true);
    });
    for (const key of ['input', 'grade'] as const) host.el<HTMLInputElement>(`dlp-${key}`).addEventListener('input', (event) => host.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    for (const k of [0, 1, 2, 3]) {
      host.el<HTMLSelectElement>(`dlp-wheel-${k}`).addEventListener('change', (event) => host.edit({ grounds: groundAt(host.setup, k, (event.target as HTMLSelectElement).value as WheelGround) }));
    }
    host.el('dlp-presets').addEventListener('click', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      const preset = PRESETS.find((p) => p.id === id);
      if (preset) host.edit({ grounds: preset.grounds(this.driven[0]) });
    });
    const strip = host.el('dlp-strip');
    new ResizeObserver(() => {
      this.strip = { width: strip.clientWidth, height: strip.clientHeight };
      this.since = Number.POSITIVE_INFINITY;
    }).observe(strip);
  }

  enter(): void {
    const { records, setup } = this.host;
    this.rig = new OneAxleFlow(records, { cgHeightM: Metres(cgHeightOf(records.car).m) });
    this.rig.apply(setup);
    this.driven = this.rig.axle === 'front' ? [0, 1] : [2, 3];
    this.readings = this.rig.readings();
    this.untouched = true;
    this.driven.forEach((slot, i) => this.host.put(`dlp-head-${i}`, WHEEL_NAMES[slot]!()));
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  leave(): void {
    this.rig.go(false);
    this.card(false);
  }

  /** The rig, for checks in the browser. */
  get flow(): OneAxleFlow {
    return this.rig;
  }

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    const going = this.rig.isGoing;
    // The clutch has closed and the car follows the engine: another torque shows only in another start.
    const again = going && now.input !== was.input && !this.rig.readings(this.readings).clutchSlips;
    this.rig.apply(now);
    if (again) this.rig.restart();
    // Another device is another drivetrain, which starts from rest; a car that was going goes on by itself.
    if (going) this.rig.go(true);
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
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  frame(dt: number): void {
    const { time } = this.host.ctx;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (dt > 0) this.rig.advance(Math.min(MAX_STEP_S, dt * factor) as Seconds);
    this.host.voice.rig(this.rig.rig.veh, factor);
    this.rig.frame(this.pose);
    const { stage } = this.host;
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

  /** The controls as the setup has them, and the state line. */
  private write(): void {
    const { host, rig } = this;
    const { setup } = host;
    const text = {
      input: t('{n} % · {nm} Н·м', { n: pct(setup.input), nm: num(setup.input * rig.fullNm) }),
      grade: setup.grade < 0 ? t('{n} % униз', { n: pct(-setup.grade) }) : setup.grade > 0 ? t('{n} % угору', { n: pct(setup.grade) }) : t('рівно'),
    };
    for (const key of ['input', 'grade'] as const) {
      const input = host.el<HTMLInputElement>(`dlp-${key}`);
      if (Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', text[key]);
      host.put(`dlp-${key}-value`, text[key]);
    }
    host.put('dlp-input-note', t('Скільки моменту двигуна пропускає зчеплення на першій передачі. Двигун тримає 2000 об/хв.'));
    setup.grounds.forEach((g, k) => {
      const select = host.el<HTMLSelectElement>(`dlp-wheel-${k}`);
      if (select.value !== g) select.value = g;
    });
    for (const button of host.el('dlp-presets').querySelectorAll<HTMLElement>('button[data-v]')) {
      const preset = PRESETS.find((p) => p.id === button.dataset.v)!;
      button.setAttribute('aria-pressed', String(preset.grounds(this.driven[0]).every((g, k) => g === setup.grounds[k])));
    }
    this.action.setLabel(rig.isGoing ? t('Стоп') : t('Їхати'), rig.isGoing);
    this.action.setStatus(this.state());
    this.card(this.untouched);
  }

  /** What the car does now, in a line under the button. */
  private state(): string {
    const { rig, readings: r } = this;
    if (rig.hangs) return t('Усі колеса в повітрі: авто висить на місці');
    if (!rig.isGoing) {
      if (Math.abs(r.v) <= 0.05) return t('Стоїть на гальмах');
      return r.v * r.ax > 0 || r.v < 0 ? t('Гальма не тримають: авто сповзає') : t('Гальмує');
    }
    if (r.v < -0.1) return t('Тяги бракує: авто котиться назад');
    const slides = this.driven.filter((k) => slipState(this.host.stage.overlay, k) === 'past');
    if (rig.flow.engineW < -500) {
      const back = t('Авто підганяє двигун: потужність іде назад');
      return slides.length ? t('{back}. Ковзає: {wheels}', { back, wheels: slides.map((k) => WHEEL_NAMES[k]!().toLowerCase()).join(', ') }) : back;
    }
    if (slides.length === 2) return t('Обидва ведучі колеса буксують');
    if (slides.length === 1) return t('Буксує: {wheel}', { wheel: WHEEL_NAMES[slides[0]!]!().toLowerCase() });
    if (r.v < 0.05 && this.host.setup.input === 0) return t('Зчеплення розімкнене: моменту немає');
    if (r.held) return t('Гальма тримають авто, доки зчеплення не потягне');
    if (r.clutchSlips) return t('Зчеплення ковзає й підтягує авто до двигуна');
    return t('Зчеплення замкнулося: колеса йдуть за двигуном');
  }

  /** Before the first start: the thing the page is about can be seen with the car still standing. */
  private card(on: boolean): void {
    const card = this.host.ctx.status.card('dlp-first');
    card.show(on);
    if (!on) return;
    const { restFrontN, restRearN } = this.readings;
    const rear = restRearN / (restFrontN + restRearN);
    const drivenRear = this.rig.axle === 'rear';
    const share = pct(drivenRear ? rear : 1 - rear);
    card.set({
      title: t('Ще до старту'),
      text: `${
        drivenRear === rear > 0.5
          ? t('Ведуча вісь на рівному вже несе {n} % ваги: її стовпчики найвищі.', { n: share })
          : t('Ведуча вісь на рівному несе лише {n} % ваги: її стовпчики нижчі.', { n: share })
      } ${drivenRear ? t('Рушайте: розгін переносить вагу назад, і вони виростуть.') : t('Рушайте: розгін переносить вагу назад, і вони покоротшають.')}`,
    });
  }

  private writeFigures(): void {
    const { host, rig, readings: r } = this;
    const { put } = host;
    host.stage.caption();
    const { flow } = rig;
    const overlay = host.stage.overlay;
    const scaleN = 1.25 * (r.restFrontN + r.restRearN);
    for (const [axle, now, rest] of [
      ['front', r.frontN, r.restFrontN],
      ['rear', r.rearN, r.restRearN],
    ] as const) {
      put(`dlp-load-${axle}`, t('{n} кН', { n: num(now / 1000, 1) }));
      host.el(`dlp-load-${axle}-bar`).style.width = `${((100 * now) / scaleN).toFixed(1)}%`;
      host.el(`dlp-load-${axle}-tick`).style.left = `${((100 * rest) / scaleN).toFixed(1)}%`;
      const moved = Math.abs(now - rest) < 50;
      put(`dlp-load-${axle}-note`, moved ? t('як у спокої, {n} % ваги', { n: pct(rest / (r.restFrontN + r.restRearN)) }) : t('{d} кН проти спокою на рівному', { d: signed((now - rest) / 1000, 1) }));
    }
    const rearShare = r.rearN / Math.max(1, r.frontN + r.rearN);
    put(
      'dlp-load-text',
      t('Зараз на ведучій осі {n} % притиску. Більше притиску — більша сила, яку тримають її шини.', { n: pct(rig.axle === 'rear' ? rearShare : 1 - rearShare) }),
    );
    this.driven.forEach((k, i) => {
      const limit = overlay.dx[k]!;
      put(`dlp-nm-${i}`, num(rig.rig.veh.bus.driveNm[k]!));
      put(`dlp-fx-${i}`, num(overlay.fx[k]!));
      put(`dlp-use-${i}`, limit > 1 ? num(Math.min(100, (100 * Math.abs(overlay.fx[k]!)) / limit)) : '—');
      const { bus } = rig.rig.veh;
      put(`dlp-slip-${i}`, num(bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!, 1));
    });
    const sum = (a: Float64Array): number => a.reduce((s, v) => s + v, 0);
    for (const [id, w] of [
      ['engine', flow.engineW],
      ['clutch', flow.clutchW],
      ['gears', flow.gearboxW + flow.finalDriveW],
      ['device', flow.deviceW],
      ['stored', flow.storedW + flow.spinW],
      ['tyres', sum(flow.tyreW)],
      ['push', sum(flow.pushW)],
    ] as const) put(`dlp-p-${id}`, kw(w));
    put('dlp-speed', t('{v} км/год', { v: num(KMH_PER_MPS * r.v, 1) }));
    if (this.strip.width > 0) {
      const figures = stripFigures(flow, this.driven);
      const svg = host.el('dlp-strip');
      svg.setAttribute('viewBox', `0 0 ${this.strip.width} ${this.strip.height}`);
      svg.innerHTML = stripSvg(figures, rig.fullW, this.strip, this.driven.map((k) => WHEEL_SHORT[k]!()) as [string, string]);
      svg.setAttribute('aria-label', stripLabel(figures));
    }
  }
}

