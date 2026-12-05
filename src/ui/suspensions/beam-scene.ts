// The travel scene of a twist-beam page (stage P6a): the beam itself on the stage (TwistBeamModel) instead of a corner.
// The tools' travel slider moves the left wheel alone, so the beam twists, or both wheels together, so it only turns
// with the arms; the panel moves the beam along the arms between the bushes and the wheels, and the dash draws the
// roll centre against that place, the axle from behind and the numbers. The section owns the stage and the slider;
// this module owns the beam's model, gives it to the section to show (BeamSceneHost) and tells it nothing else.
//
// The beam's place moves only its shear centre (beam-page.ts, beamAt), so dragging it costs a model and no chassis.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { axleFrame } from '../../scene/suspension/axle-model.ts';
import { TwistBeamModel } from '../../scene/suspension/twist-beam-model.ts';
import { newBeamSample, TwistBeamAxle, type BeamSample } from '../../suspension/beam-kinematics.ts';
import { TwistBeamSolver } from '../../suspension/solve-twist-beam.ts';
import type { AxleSpec, TwistBeamLinkage } from '../../suspension/spec.ts';
import { beamAt, beamIntent, beamSpec, rollCentreByBeamPos, withBeamPos } from '../../suspension-designer/beam-page.ts';
import { axleOf, type AxleEnd, type ChassisDesign } from '../../suspension-designer/design.ts';
import type { PageChoice } from './pages.ts';

const DEG = 180 / Math.PI;
/** Places of the beam the roll centre curve is drawn through: 0 at the bushes … 1 at the wheels. */
const CURVE_STEPS = 20;

// A typographic minus, as the rest of the page writes it; no minus on a value that rounds to zero.
const fmt = (v: number, digits: number): string =>
  (Math.abs(v) < 0.5 / 10 ** digits ? 0 : v).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};

export type BeamMode = 'one' | 'both';

/** The panel's part of the scene. */
export const beamPanelHtml = (): string => `<section class="susp-only-beam susp-beam-controls">
      <p>${t('Рухай повзунок «Хід колеса». Коли піднімається одне колесо, друге лишається на місці, і балка між важелями закручується: жовта смужка на ній перекошується. Коли обидва колеса йдуть угору разом, балка лише повертається з важелями.')}</p>
      <dl class="susp-numbers susp-travel-numbers-phone" id="susp-beam-numbers-phone"></dl>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Хід')}</span></span>
        <div class="segmented" role="group" aria-label="${t('Хід')}" id="susp-beam-mode">
          <button type="button" data-v="one" aria-pressed="true">${t('Одне колесо')}</button>
          <button type="button" data-v="both" aria-pressed="false">${t('Обидва колеса')}</button>
        </div>
      </div>
      <label class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Де балка з’єднує важелі')}</span><output id="susp-beam-pos-value" for="susp-beam-pos"></output></span>
        <input type="range" id="susp-beam-pos" min="0" max="1" step="0.05" value="0.35" />
      </label>
      <p class="susp-caption" id="susp-beam-pos-caption"></p>
      <button type="button" class="btn" id="susp-beam-designer">${t('Відкрити в конструкторі')}</button>
      <p class="susp-note">${t('Модель балки — аналогія з двома осями: у спільному ході обидва важелі хитаються навколо лінії через сайлентблоки, а на крені кожен повертається навколо лінії від свого сайлентблока до центра згину балки. Сама балка тут не гнеться, а закручування між важелями намальовано рівномірним.')}</p>
    </section>`;

/** The scene's dash: the roll centre against the beam's place, the axle from behind and the numbers. */
export const beamDashHtml = (): string => `<footer class="susp-dash susp-travel-dash susp-beam-dash" id="susp-beam-dash" hidden>
      <section class="susp-dash-chart">
        <h4>${t('Центр крену від місця балки')}</h4>
        <div class="susp-beam-chart" id="susp-beam-chart"></div>
      </section>
      <section class="susp-fv-box">
        <h4>${t('Вид ззаду')}</h4>
        <div class="susp-fv-host" id="susp-beam-rear"></div>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-beam-numbers"></dl>
      </section>
    </footer>`;

/** What the scene asks of the section. */
export interface BeamSceneHost {
  /** Shows a new model of the beam in place of the last; false when the scene is not on the stage (the caller then frees the last one). */
  showModel(model: TwistBeamModel, keepCamera: boolean): boolean;
  /** Opens a design in the designer. */
  openDesigner(design: ChassisDesign): void;
}

/** The roll centre curve and the axle from behind, as SVG text (no DOM, so a test can read it). */
export function beamChartSvg(curveMm: readonly number[], beamPos: number, wheelCentreMm: number, width: number, height: number): string {
  const pad = { l: 34, r: 8, t: 8, b: 22 };
  const top = Math.max(wheelCentreMm, ...curveMm) * 1.12;
  const x = (p: number): number => pad.l + p * (width - pad.l - pad.r);
  const y = (mm: number): number => height - pad.b - (Math.max(0, mm) / top) * (height - pad.t - pad.b);
  const pts = curveMm.map((mm, i) => `${x(i / (curveMm.length - 1)).toFixed(1)},${y(mm).toFixed(1)}`).join(' ');
  const at = Math.round(beamPos * (curveMm.length - 1));
  const rc = curveMm[Math.min(curveMm.length - 1, Math.max(0, at))]!;
  const ticks = [0, Math.round(top / 2 / 50) * 50, Math.floor(top / 50) * 50].filter((v, i, a) => a.indexOf(v) === i);
  return `<svg class="susp-fv susp-beam-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${t('Висота центра крену залежно від того, де балка з’єднує важелі')}">
    <line class="susp-fv-road" x1="${pad.l}" y1="${y(0)}" x2="${width - pad.r}" y2="${y(0)}" />
    ${ticks.map((v) => `<text class="susp-beam-tick" x="${pad.l - 4}" y="${y(v) + 3}" text-anchor="end">${fmt(v, 0)}</text>`).join('')}
    <line class="susp-beam-ref" x1="${pad.l}" y1="${y(wheelCentreMm)}" x2="${width - pad.r}" y2="${y(wheelCentreMm)}" />
    <text class="susp-beam-tick" x="${width - pad.r}" y="${y(wheelCentreMm) - 4}" text-anchor="end">${t('центр колеса')}</text>
    <polyline class="susp-beam-curve" points="${pts}" />
    <line class="susp-fv-rc-line" x1="${x(beamPos)}" y1="${y(0)}" x2="${x(beamPos)}" y2="${y(rc)}" />
    <circle class="susp-fv-rc" cx="${x(beamPos)}" cy="${y(rc)}" r="4.5" />
    <text class="susp-beam-tick" x="${pad.l}" y="${height - 6}">${t('біля опор')}</text>
    <text class="susp-beam-tick" x="${width - pad.r}" y="${height - 6}" text-anchor="end">${t('біля коліс')}</text>
  </svg>`;
}

/** One wheel as the rear view draws it, m: its centre, its camber (negative: top inward), its contact patch. */
interface RearWheel {
  y: number;
  z: number;
  camber: number;
  cy: number;
  cz: number;
}

/** The axle from behind: the road, both wheels at their camber, the beam between the arms, the roll centre lines. */
export function beamRearSvg(
  input: { left: RearWheel; right: RearWheel; beam: [[number, number], [number, number]]; rcM: number; radiusM: number; tyreWidthM: number; trackM: number },
  width: number,
  height: number,
): string {
  const { left, right, radiusM: r, tyreWidthM: w } = input;
  const spanY = input.trackM / 2 + w;
  const spanZ = 2 * r + 0.12;
  const s = Math.min(width / (2 * spanY), height / spanZ);
  // From behind the car's left is on the left.
  const X = (y: number): number => width / 2 - y * s;
  const Y = (z: number): number => height - 6 - z * s;
  const wheel = (wh: RearWheel, side: 1 | -1): string => {
    // Up along the wheel's plane, top tilted inward for negative camber.
    const uy = side * Math.sin(wh.camber);
    const uz = Math.cos(wh.camber);
    // Across the wheel, outward.
    const ay = side * Math.cos(wh.camber);
    const az = -Math.sin(wh.camber);
    const corners = [
      [wh.y + uy * r - (ay * w) / 2, wh.z + uz * r - (az * w) / 2],
      [wh.y + uy * r + (ay * w) / 2, wh.z + uz * r + (az * w) / 2],
      [wh.y - uy * r + (ay * w) / 2, wh.z - uz * r + (az * w) / 2],
      [wh.y - uy * r - (ay * w) / 2, wh.z - uz * r - (az * w) / 2],
    ];
    return `<polygon class="susp-fv-wheel" points="${corners.map(([y, z]) => `${X(y!).toFixed(1)},${Y(z!).toFixed(1)}`).join(' ')}" />`;
  };
  const rcOn = Number.isFinite(input.rcM) && Math.abs(input.rcM) < 3;
  const [bl, br] = input.beam;
  return `<svg class="susp-fv" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${t('Вид ззаду: колеса, балка й центр крену')}">
    <line class="susp-fv-road" x1="0" y1="${Y(0)}" x2="${width}" y2="${Y(0)}" />
    <line class="susp-fv-centre" x1="${X(0)}" y1="${Y(0)}" x2="${X(0)}" y2="0" />
    ${wheel(left, 1)}${wheel(right, -1)}
    <line class="susp-fv-link" x1="${X(bl[0])}" y1="${Y(bl[1])}" x2="${X(br[0])}" y2="${Y(br[1])}" />
    ${rcOn ? `<line class="susp-fv-rc-line" x1="${X(left.cy)}" y1="${Y(left.cz)}" x2="${X(0)}" y2="${Y(input.rcM)}" /><line class="susp-fv-rc-line" x1="${X(right.cy)}" y1="${Y(right.cz)}" x2="${X(0)}" y2="${Y(input.rcM)}" /><circle class="susp-fv-rc" cx="${X(0)}" cy="${Y(input.rcM)}" r="3.5" />` : ''}
  </svg>`;
}

export class BeamScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: BeamSceneHost;
  private choice: PageChoice | null = null;
  private design: ChassisDesign | null = null;
  private end: AxleEnd = 'R';
  /** The beam as its design has it, and as the slider has moved it. */
  private base: AxleSpec<TwistBeamLinkage> | null = null;
  private spec: AxleSpec<TwistBeamLinkage> | null = null;
  private bar = false;
  private axle: TwistBeamAxle | null = null;
  private curveMm: number[] = [];
  private beamPos = 0;
  private restRcMm = 0;
  /** The model shown or last shown; the section puts it on the stage. */
  model: TwistBeamModel | null = null;
  private mode: BeamMode = 'one';
  private travel = 0;
  private readonly frameData = axleFrame();
  private readonly state = TwistBeamSolver.rest();
  private readonly sL: BeamSample = newBeamSample();
  private readonly sR: BeamSample = newBeamSample();
  /** The travels and place last drawn; NaN draws on the next frame. */
  private readonly drawn = [Number.NaN, Number.NaN, Number.NaN];

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: BeamSceneHost) {
    this.$ = $;
    this.host = host;
    onSegment($('susp-beam-mode'), (v) => this.setMode(v as BeamMode));
    $<HTMLInputElement>('susp-beam-pos').addEventListener('input', (e) => {
      // A drag fires many events on one step of the slider; each new place builds a model.
      const p = Number((e.target as HTMLInputElement).value);
      if (Math.round(p * 100) / 100 !== this.beamPos) this.setBeamPos(p);
    });
    $('susp-beam-designer').addEventListener('click', () => {
      if (this.design) this.host.openDesigner(withBeamPos(this.design, this.end, this.beamPos));
    });
  }

  /** The wheels' travel range, mm: the beam's own. */
  get rangeMm(): { min: number; max: number } {
    const t = this.spec?.travel ?? { bumpM: 0.12, droopM: 0.1 };
    return { min: -Math.round(t.droopM * 1000), max: Math.round(t.bumpM * 1000) };
  }

  /** The travel the slider holds, mm. */
  get travelMm(): number {
    return Math.round(this.travel * 1000);
  }

  /** The beam's numbers and pose shown, for checks in the browser. */
  get current(): { mode: BeamMode; travelMm: number; beamPos: number; twistDeg: number; rcMm: number; restRcMm: number; camberDeg: [number, number] } {
    return {
      mode: this.mode,
      travelMm: this.travelMm,
      beamPos: this.beamPos,
      twistDeg: this.sL.beamTwist * DEG,
      rcMm: this.sL.rcHeight * 1000,
      restRcMm: this.restRcMm,
      camberDeg: [this.sL.camber * DEG, this.sR.camber * DEG],
    };
  }

  /** A page or car with a twist beam: its beam at its own place, the wheels at rest. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.design = choice.car?.design ?? choice.page.base.design?.() ?? null;
    this.end = choice.car?.link.end ?? choice.page.base.end;
    if (!this.design) return;
    const { axle, bar } = beamSpec(this.design, this.end);
    this.base = axle;
    this.bar = bar;
    const steps = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => i / CURVE_STEPS);
    this.curveMm = rollCentreByBeamPos(axle, steps).map((m) => m * 1000);
    this.travel = 0;
    this.setBeamPos(beamIntent(axle).beamPos, false);
  }

  setMode(mode: BeamMode): void {
    this.mode = mode;
    setSegment(this.$('susp-beam-mode'), mode);
    this.drawn[0] = Number.NaN;
  }

  /** Moves the slider's wheel (or both) to `mm` of travel, clamped to the beam's range. */
  setTravel(mm: number): void {
    const r = this.rangeMm;
    this.travel = Math.min(r.max, Math.max(r.min, mm)) / 1000;
  }

  /** Moves the beam along the arms (0 at the bushes … 1 at the wheels); `keep` keeps the camera on the new model. */
  setBeamPos(p: number, keep = true): void {
    if (!this.base) return;
    this.beamPos = Math.round(Math.min(1, Math.max(0, p)) * 100) / 100;
    this.spec = beamAt(this.base, this.beamPos);
    this.axle = new TwistBeamAxle(this.spec);
    this.restRcMm = this.axle.rollCentre() * 1000;
    TwistBeamSolver.rest(this.state);
    const a = this.design ? axleOf(this.design, this.end) : null;
    const tyreWidthM = (a?.tyreWidthMm ?? 205) / 1000;
    const model = new TwistBeamModel({
      which: this.end === 'F' ? 'front' : 'rear',
      spec: this.spec,
      wheel: { rimRadiusM: ((a?.rimIn ?? 15) * 0.0254) / 2, rimWidthM: tyreWidthM * 0.85, tyreWidthM },
      bar: this.bar,
      construction: true,
    });
    const old = this.model;
    this.model = model;
    if (!this.host.showModel(model, keep)) old?.dispose();
    const slider = this.$<HTMLInputElement>('susp-beam-pos');
    if (document.activeElement !== slider) slider.value = String(this.beamPos);
    this.$('susp-beam-pos-value').textContent = fmt(this.beamPos, 2);
    this.$('susp-beam-pos-caption').textContent = t('Центр крену в спокої {rc} мм. 0 — балка біля сайлентблоків, і вісь працює як два поздовжні важелі з центром крену на дорозі; 1 — біля коліс, як нерозрізний міст із центром крену на висоті балки.', {
      rc: fmt(this.restRcMm, 0),
    });
    this.drawn[0] = Number.NaN;
  }

  /** Poses the model at the slider's travel and draws the dash when anything changed. */
  frame(): void {
    const model = this.model;
    const axle = this.axle;
    if (!model || !axle) return;
    const zL = this.travel;
    const zR = this.mode === 'both' ? this.travel : 0;
    const d = this.drawn;
    if (d[0] === zL && d[1] === zR && d[2] === this.beamPos) return;
    d[0] = zL;
    d[1] = zR;
    d[2] = this.beamPos;
    this.frameData.travel[0] = zL;
    this.frameData.travel[1] = zR;
    model.update(this.frameData);
    try {
      axle.solve(this.state, zL, zR);
    } catch {
      return;
    }
    axle.measure(this.state, 'left', this.sL);
    axle.measure(this.state, 'right', this.sR);
    model.setRollCentre(this.sL.rcHeight);
    this.writeDash();
  }

  private writeDash(): void {
    const L = this.sL;
    const R = this.sR;
    const spec = this.spec!;
    const tau = L.beamTwist;
    const rows: Array<[string, string]> = [
      [t('Закручування балки'), `${signed(tau * DEG, 1)}°`],
      [t('Момент у балці'), t('{value} Н·м', { value: fmt(Math.abs(tau) * spec.linkage.torsionNmPerRad, 0) })],
      [t('Хід коліс: ліве / праве'), t('{l} / {r} мм', { l: signed(L.travel * 1000, 0), r: signed(R.travel * 1000, 0) })],
      [t('Розвал: ліве / праве'), `${signed(L.camber * DEG, 2)}° / ${signed(R.camber * DEG, 2)}°`],
      [t('Сходження: ліве / праве'), `${signed(L.toe * DEG, 2)}° / ${signed(R.toe * DEG, 2)}°`],
      [t('Центр крену зараз'), t('{value} мм', { value: fmt(L.rcHeight * 1000, 0) })],
      [t('Центр крену в спокої'), t('{value} мм', { value: fmt(this.restRcMm, 0) })],
    ];
    const html = rows.map(([label, value]) => `<div class="susp-number"><dt>${label}</dt><dd>${value}</dd></div>`).join('');
    this.$('susp-beam-numbers').innerHTML = html;
    this.$('susp-beam-numbers-phone').innerHTML = html;
    const chart = this.$('susp-beam-chart');
    const cb = chart.getBoundingClientRect();
    chart.innerHTML = beamChartSvg(this.curveMm, this.beamPos, spec.wheelCentre[2] * 1000, Math.max(160, Math.round(cb.width || 300)), Math.max(90, Math.round(cb.height || 130)));
    const host = this.$('susp-beam-rear');
    const box = host.getBoundingClientRect();
    // The beam's ends ride on the arm lines at the beam's share of the way from the bushes to the wheels.
    const B = spec.linkage.bush;
    const p = this.beamPos;
    const end = (s: BeamSample, side: 1 | -1): [number, number] => [side * (B[1] + p * (Math.abs(s.wheelY) - B[1])), B[2] + p * (s.wheelZ - B[2])];
    const wheel = (s: BeamSample): RearWheel => ({ y: s.wheelY, z: s.wheelZ, camber: s.camber, cy: s.contactY, cz: s.contactZ });
    host.innerHTML = beamRearSvg(
      { left: wheel(L), right: wheel(R), beam: [end(L, 1), end(R, -1)], rcM: L.rcHeight, radiusM: spec.wheelCentre[2], tyreWidthM: (this.design ? axleOf(this.design, this.end).tyreWidthMm : 205) / 1000, trackM: spec.track },
      Math.max(80, Math.round(box.width || 160)),
      Math.max(60, Math.round(box.height || 120)),
    );
  }

  resize(): void {
    this.drawn[0] = Number.NaN;
  }
}
