// The solid-axle pages' rig (stage P6b): the live axle or the de Dion tube of the page or its car under a body rolled
// by a slider, the road raised by another (heave) and a block under the left wheel (bump). The rig (solid-rig.ts) puts
// the wheels on the road and solves the axle; the 3D (solid-rig-model.ts) draws that, the bushes of a rod reddening with
// its stretch. The numbers say the camber of each wheel to the road beside the same car on an independent axle, how
// much the rods bind and which one most, the axle's sideways shift, its roll centre and its own steer, and a de Dion
// half-shaft's plunge and joint angles. The panel changes what holds the axle and the slope of the upper links, so the
// visitor can make four parallel links and a Panhard rod bind by heave or by links that are no longer parallel.
//
// The section owns the stage; this module owns the rig's model while its scene is shown and tells the section when the
// model on the stage changes, as the roll scene does.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { BIND_FULL_M } from '../../scene/suspension/solid-axle-model.ts';
import { solidBar, SolidRigModel, solidWheel } from '../../scene/suspension/solid-rig-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { Axle } from '../../suspension/kinematics.ts';
import { cornerCamberRoad, SolidRig, type SolidRigInput, type SolidRigOut } from '../../suspension/solid-rig.ts';
import type { AxleSpec, SolidAxleLinkage, Vec3 } from '../../suspension/spec.ts';
import { axleKey, axleOf, type AxleEnd, type AxleParams, type ChassisDesign } from '../../suspension-designer/design.ts';
import { editChassis } from '../../suspension-designer/edit.ts';
import { brakeInboardAt, choiceDesign, designCorner, independentTwin, solidSpec } from '../../suspension-designer/page-cars.ts';
import type { PageChoice } from './pages.ts';
import { SolidChart, type SolidChartSeries } from './solid-chart.ts';
import { PAGE_COLORS } from './page-colors.ts';
import './solid-scene.css';

/** The sliders' reach: roll, degrees; heave and bump, mm. */
export const SOLID_ROLL_DEG: readonly [number, number] = [-6, 6];
export const SOLID_HEAVE_MM: readonly [number, number] = [-60, 60];
export const SOLID_BUMP_MM: readonly [number, number] = [0, 100];
/** The upper links' side-view slope the panel reaches, degrees. */
export const SOLID_UPPER_DEG: readonly [number, number] = [-6, 10];
/** A stretch the numbers call binding, m: a tenth of a millimetre of rubber, a fifth of the bushes' full red. */
export const BIND_SHOWN_M = 0.0001;
/** Points of the chart's sweep over the roll. */
const SWEEP_N = 25;
/** The demonstration of binding: four links and a lateral locator (the axle's own when it already has four links, so a
 *  de Dion keeps its Watt's linkage; a Panhard rod otherwise), the upper links level against the lower ones' slope, the
 *  body rolled by 3°. */
const BIND_DEMO = { locator: 'panhard4' as const, upperDeg: 0, rollDeg: 3, heaveMm: 0, bumpMm: 0 };

/** The locator the demonstration of binding sets on an axle whose own is `own`. */
export const bindDemoLocator = (own: SolidLocator): SolidLocator => (redundant(own) ? own : BIND_DEMO.locator);

/** What holds the axle, as the panel offers it. */
export type SolidLocator = 'panhard4' | 'panhard3' | 'watt4' | 'triangulated' | 'leaf';
export const SOLID_LOCATORS: readonly SolidLocator[] = ['panhard4', 'panhard3', 'watt4', 'triangulated', 'leaf'];

const LOCATOR_PATCH: Record<SolidLocator, Pick<AxleParams, 'solidLateral' | 'solidLinks'>> = {
  panhard4: { solidLateral: 'panhard', solidLinks: 'four' },
  panhard3: { solidLateral: 'panhard', solidLinks: 'three' },
  watt4: { solidLateral: 'watt', solidLinks: 'four' },
  triangulated: { solidLateral: 'triangulated', solidLinks: 'four' },
  leaf: { solidLateral: 'leaf', solidLinks: 'four' },
};

/** The panel's choice an axle's own locator is (a three-link Watt shows as the Watt). */
export function locatorOf(a: Pick<AxleParams, 'solidLateral' | 'solidLinks'>): SolidLocator {
  if (a.solidLateral === 'panhard') return a.solidLinks === 'three' ? 'panhard3' : 'panhard4';
  if (a.solidLateral === 'watt') return 'watt4';
  return a.solidLateral;
}

const locatorLabel = (l: SolidLocator): string =>
  ({
    panhard4: t('Чотири тяги й Панар'),
    panhard3: t('Три тяги й Панар'),
    watt4: t('Чотири тяги й Ватт'),
    triangulated: t('Трикутні тяги'),
    leaf: t('Ресори'),
  })[l];

/** A rod of the solver by its row name, for the numbers. */
export const rodName = (row: string): string =>
  ({
    'lower-left': t('ліва нижня тяга'),
    'lower-right': t('права нижня тяга'),
    'upper-left': t('ліва верхня тяга'),
    'upper-right': t('права верхня тяга'),
    upper: t('верхня тяга'),
    panhard: t('тяга Панара'),
    'watt.upper': t('верхня тяга Ватта'),
    'watt.lower': t('нижня тяга Ватта'),
  })[row] ?? row;

/** Whether a set of rods holds the axle with more constraints than it has freedoms to lose (four links and a lateral
 *  locator: five for four). */
export const redundant = (l: SolidLocator): boolean => l === 'panhard4' || l === 'watt4';

// A typographic minus, as the rest of the page writes it.
const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};
const deg = (rad: number): string => `${signed(rad / RAD_PER_DEG, 2)}°`;
const mm = (m: number, digits = 0): string => t('{value} мм', { value: signed(m * 1000, digits) });

/** The scene's sliders under the stage. */
export const solidToolsHtml = (): string => `<label class="tool susp-solid-tool susp-only-axle" for="susp-solid-roll">
      <span class="tool-label">${t('Крен кузова')}: <output id="susp-solid-roll-value" for="susp-solid-roll"></output></span>
      <input type="range" id="susp-solid-roll" min="${SOLID_ROLL_DEG[0]}" max="${SOLID_ROLL_DEG[1]}" step="0.5" value="0" />
    </label>
    <label class="tool susp-solid-tool susp-only-axle" for="susp-solid-heave">
      <span class="tool-label">${t('Підйом обох коліс')}: <output id="susp-solid-heave-value" for="susp-solid-heave"></output></span>
      <input type="range" id="susp-solid-heave" min="${SOLID_HEAVE_MM[0]}" max="${SOLID_HEAVE_MM[1]}" step="5" value="0" />
    </label>
    <label class="tool susp-solid-tool susp-only-axle" for="susp-solid-bump">
      <span class="tool-label">${t('Горб під лівим колесом')}: <output id="susp-solid-bump-value" for="susp-solid-bump"></output></span>
      <input type="range" id="susp-solid-bump" min="${SOLID_BUMP_MM[0]}" max="${SOLID_BUMP_MM[1]}" step="5" value="0" />
    </label>`;

/** The scene's dash: the demonstrations, the chart, the numbers. */
export const solidDashHtml = (): string => `<footer class="susp-dash susp-solid-dash" id="susp-solid-dash" hidden>
      ${actionColumnHtml({ id: 'susp-solid-action', label: t('Показати закушування'), primaryId: 'susp-solid-bind', more: [{ id: 'susp-solid-level', label: t('Рівно') }] })}
      <p class="susp-dash-what" id="susp-solid-what" hidden></p>
      <span class="susp-solid-bind-short" id="susp-solid-bind-short" hidden></span>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend" id="susp-solid-legend"></div>
        <canvas id="susp-solid-chart" role="img" aria-label="${t('Розвал зовнішнього колеса відносно дороги залежно від крену кузова: на мосту й на незалежній підвісці того самого авто')}"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-solid-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-solid-live" aria-live="polite"></p>
    </footer>`;

/** The scene's part of the panel. */
export const solidPanelHtml = (): string => `<section class="susp-solid-controls susp-only-axle">
      <h3>${t('Міст на стенді')}</h3>
      <p class="susp-caption" id="susp-solid-car"></p>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Що тримає міст')}</span></span>
        <div class="segmented susp-solid-locator" role="group" aria-label="${t('Що тримає міст')}" id="susp-solid-locator">
          ${SOLID_LOCATORS.map((l) => `<button type="button" data-v="${l}" aria-pressed="false">${locatorLabel(l)}</button>`).join('')}
        </div>
      </div>
      <label class="susp-ctl" id="susp-solid-upper-ctl" for="susp-solid-upper">
        <span class="susp-ctl-head"><span>${t('Нахил верхніх тяг')}</span><output id="susp-solid-upper-value" for="susp-solid-upper"></output></span>
        <input type="range" id="susp-solid-upper" min="${SOLID_UPPER_DEG[0]}" max="${SOLID_UPPER_DEG[1]}" step="0.5" />
      </label>
      <button type="button" class="btn" id="susp-solid-reset"></button>
      <p class="susp-caption" id="susp-solid-caption"></p>
      <dl class="susp-numbers susp-solid-numbers-phone" id="susp-solid-numbers-phone"></dl>
      <p><a href="#" id="susp-solid-designer">${t('Відкрити в конструкторі')}</a></p>
    </section>`;

/** What the section lends the scene. */
export interface SolidHost {
  viewMode(): ViewMode;
  /** The rig's model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: SolidRigModel, keepCamera: boolean): void;
  /** Opens a design in the designer. */
  openDesigner(design: ChassisDesign): void;
}

/** A de Dion half-shaft at the rig's state: its plunge from design and its joints' angles. */
export interface ShaftState {
  plungeM: number;
  innerRad: number;
  outerRad: number;
}

/** The wheel end of the de Dion half-shaft at a state: plunge and joint angles of the left one. */
export function shaftState(rig: SolidRig, spec: AxleSpec<SolidAxleLinkage>): ShaftState | null {
  const hs = spec.halfshaft;
  if (!hs) return null;
  const solver = rig.axle.solver;
  const p = new Float64Array(3);
  const w = new Float64Array(3);
  solver.point(rig.state, hs.outerJoint, p);
  solver.point(rig.state, spec.wheelCentre, w);
  const inner: Vec3 = hs.diffOutput;
  const shaft = [p[0]! - inner[0], p[1]! - inner[1], p[2]! - inner[2]];
  const len = Math.hypot(shaft[0]!, shaft[1]!, shaft[2]!);
  const len0 = Math.hypot(hs.outerJoint[0] - inner[0], hs.outerJoint[1] - inner[1], hs.outerJoint[2] - inner[2]);
  const hub = [w[0]! - p[0]!, w[1]! - p[1]!, w[2]! - p[2]!];
  const hubLen = Math.hypot(hub[0]!, hub[1]!, hub[2]!);
  const dot = (shaft[0]! * hub[0]! + shaft[1]! * hub[1]! + shaft[2]! * hub[2]!) / (len * hubLen);
  return {
    plungeM: len - len0,
    // The differential's output turns about the car's y axis.
    innerRad: Math.acos(Math.min(1, Math.abs(shaft[1]!) / len)),
    outerRad: Math.acos(Math.min(1, Math.max(-1, dot))),
  };
}

/** The camber to the road of the outer (right) wheel over the roll range, the rig's heave held: the axle's own line
 *  and the independent one's. */
export function camberSweep(rig: SolidRig, indep: Axle, heaveM: number): { roll: number[]; solid: number[]; indep: number[] } {
  const roll: number[] = [];
  const solid: number[] = [];
  const other: number[] = [];
  for (let i = 0; i < SWEEP_N; i++) {
    const r = (SOLID_ROLL_DEG[0] + ((SOLID_ROLL_DEG[1] - SOLID_ROLL_DEG[0]) * i) / (SWEEP_N - 1)) * RAD_PER_DEG;
    try {
      const out = rig.solve({ rollRad: r, heaveM, bumpM: 0 });
      roll.push(r);
      solid.push(out.camberRoad[1]);
      other.push(cornerCamberRoad(indep, r, heaveM)[1]);
    } catch {
      // Past where the axle can go: the line stops there.
    }
  }
  return { roll, solid, indep: other };
}

interface Built {
  key: string;
  design: ChassisDesign;
  spec: AxleSpec<SolidAxleLinkage>;
  rig: SolidRig;
}

export class SolidScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: SolidHost;
  private readonly chart: SolidChart;
  private choice: PageChoice | null = null;
  /** The visitor's change of what holds the axle and of the upper links' slope; null: the axle's own. */
  private locator: SolidLocator | null = null;
  private upperDeg: number | null = null;
  private input: SolidRigInput = { rollRad: 0, heaveM: 0, bumpM: 0 };
  private built: Built | null = null;
  /** The same car on an independent axle (independentTwin): its table, built once a choice. */
  private indep: { key: PageChoice; axle: Axle } | null = null;
  private model: SolidRigModel | null = null;
  private modelKey = '';
  private modelChoice: PageChoice | null = null;
  private sweepKey = '';
  private out: SolidRigOut | null = null;
  private dirty = true;
  private active = false;
  private shownLive = '';

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: SolidHost) {
    this.$ = $;
    this.host = host;
    this.chart = new SolidChart($<HTMLCanvasElement>('susp-solid-chart'));
    $<HTMLInputElement>('susp-solid-roll').addEventListener('input', (e) => this.setInput({ rollRad: Number((e.target as HTMLInputElement).value) * RAD_PER_DEG }));
    $<HTMLInputElement>('susp-solid-heave').addEventListener('input', (e) => this.setInput({ heaveM: Number((e.target as HTMLInputElement).value) / 1000 }));
    $<HTMLInputElement>('susp-solid-bump').addEventListener('input', (e) => this.setInput({ bumpM: Number((e.target as HTMLInputElement).value) / 1000 }));
    onSegment($('susp-solid-locator'), (v) => this.setLocator(v as SolidLocator));
    $<HTMLInputElement>('susp-solid-upper').addEventListener('input', (e) => this.setUpper(Number((e.target as HTMLInputElement).value)));
    $('susp-solid-reset').addEventListener('click', () => {
      this.locator = null;
      this.upperDeg = null;
      this.dirty = true;
    });
    $('susp-solid-bind').addEventListener('click', () => this.demoBind());
    $('susp-solid-level').addEventListener('click', () => this.setInput({ rollRad: 0, heaveM: 0, bumpM: 0 }));
    $('susp-solid-designer').addEventListener('click', (e) => {
      e.preventDefault();
      if (this.built) this.host.openDesigner(this.built.design);
    });
  }

  /** The page and car shown; a new one starts from its own axle, level. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.locator = null;
    this.upperDeg = null;
    this.input = { rollRad: 0, heaveM: 0, bumpM: 0 };
    this.dirty = true;
  }

  /** The scene is shown: builds what changed and puts the model on the stage. */
  enter(): void {
    this.active = true;
    this.modelKey = '';
    this.dirty = true;
    this.apply();
  }

  /** The scene is no longer shown: the section has freed its model. */
  leave(): void {
    this.active = false;
    this.model = null;
    this.modelKey = '';
  }

  get current(): SolidRigModel | null {
    return this.model;
  }

  /** For checks in the browser and the tests. */
  get debug(): { input: SolidRigInput; out: SolidRigOut | null; design: ChassisDesign | null; locator: SolidLocator | null; residuals: Float64Array | null } {
    return { input: this.input, out: this.out, design: this.built?.design ?? null, locator: this.locator, residuals: this.model?.axle.residuals ?? null };
  }

  setInput(patch: Partial<SolidRigInput>): void {
    this.input = { ...this.input, ...patch };
    this.dirty = true;
  }

  setLocator(l: SolidLocator): void {
    this.locator = l;
    this.dirty = true;
  }

  setUpper(deg: number): void {
    this.upperDeg = Math.min(SOLID_UPPER_DEG[1], Math.max(SOLID_UPPER_DEG[0], deg));
    this.dirty = true;
  }

  /** Four links and a lateral locator, the upper ones no longer parallel, and the body rolled: the bushes bind. */
  demoBind(): void {
    const base = this.choice ? choiceDesign(this.choice.page, this.choice.car) : null;
    this.locator = bindDemoLocator(base ? locatorOf(axleOf(base, this.end)) : BIND_DEMO.locator);
    this.upperDeg = BIND_DEMO.upperDeg;
    this.input = { rollRad: BIND_DEMO.rollDeg * RAD_PER_DEG, heaveM: BIND_DEMO.heaveMm / 1000, bumpM: BIND_DEMO.bumpMm / 1000 };
    this.dirty = true;
  }

  private get end(): AxleEnd {
    return this.choice?.car?.link.end ?? this.choice?.page.base.end ?? 'R';
  }

  /** The design shown: the choice's own with the visitor's locator and upper links. */
  private designNow(base: ChassisDesign): ChassisDesign {
    const end = this.end;
    const patch: Record<string, unknown> = {};
    if (this.locator) {
      const p = LOCATOR_PATCH[this.locator];
      patch[axleKey('solidLateral', end)] = p.solidLateral;
      patch[axleKey('solidLinks', end)] = p.solidLinks;
    }
    if (this.upperDeg !== null) patch[axleKey('upperLinkAngleDeg', end)] = this.upperDeg;
    return Object.keys(patch).length ? editChassis(base, patch) : base;
  }

  private apply(): void {
    this.dirty = false;
    const choice = this.choice;
    if (!choice) return;
    const base = choiceDesign(choice.page, choice.car);
    if (!base) return;
    const end = this.end;
    const design = this.designNow(base);
    const key = JSON.stringify(axleOf(design, end));
    if (!this.built || this.built.key !== key) {
      const spec = solidSpec(design, end);
      this.built = { key, design, spec, rig: new SolidRig(spec) };
      this.sweepKey = '';
    }
    if (!this.indep || this.indep.key !== choice) {
      this.indep = { key: choice, axle: new Axle(designCorner(independentTwin(base, end), end).axle) };
    }
    const b = this.built;
    const a = axleOf(design, end);
    // The chart's sweep, for this axle at this heave (it moves the rig's warm state, so it goes first).
    const sweepKey = `${key}|${this.input.heaveM}`;
    if (sweepKey !== this.sweepKey) {
      this.sweepKey = sweepKey;
      const s = camberSweep(b.rig, this.indep.axle, this.input.heaveM);
      const own = choice.page.id;
      const series: SolidChartSeries[] = [
        { color: 'rgba(236, 230, 214, 0.75)', faint: true, roll: s.roll, camber: s.indep },
        { color: PAGE_COLORS[own], faint: false, roll: s.roll, camber: s.solid },
      ];
      this.chart.set(series);
      this.$('susp-solid-legend').innerHTML =
        `<span style="--c: ${PAGE_COLORS[own]}">${choice.car ? choice.car.link.name : t('Цей міст')}</span>` +
        `<span class="faint" style="--c: rgba(236, 230, 214, 0.75)">${t('те саме авто на багатоважільній підвісці')}</span>`;
    }
    let out: SolidRigOut;
    try {
      out = b.rig.solve(this.input);
    } catch {
      // Where the axle cannot go: back to level, which it always reaches.
      this.input = { rollRad: 0, heaveM: 0, bumpM: 0 };
      out = b.rig.solve(this.input);
    }
    this.out = out;
    // The model: rebuilt when the axle's geometry changed.
    if (key !== this.modelKey || !this.model) {
      // The same page's axle with other links keeps the camera; another page is framed afresh.
      const keep = !!this.model && this.modelChoice === choice;
      if (this.model && !this.active) this.model.dispose();
      this.modelKey = key;
      this.modelChoice = choice;
      this.model = new SolidRigModel({
        which: end === 'F' ? 'front' : 'rear',
        spec: b.spec,
        wheel: solidWheel(a),
        brakeInboard: brakeInboardAt(design, end),
        bar: solidBar(a),
      });
      this.model.setView(this.host.viewMode());
      if (this.active) this.host.showModel(this.model, keep);
    }
    this.model.show(b.rig.state, this.input);
    this.chart.draw(this.input.rollRad);
    this.write(base, design, out);
  }

  /** The controls, the numbers and the captions for the state shown. */
  private write(base: ChassisDesign, design: ChassisDesign, out: SolidRigOut): void {
    const end = this.end;
    const a = axleOf(design, end);
    const own = locatorOf(axleOf(base, end));
    const now = locatorOf(a);
    const choice = this.choice!;
    const $ = this.$;
    // Sliders and their values.
    const roll = $<HTMLInputElement>('susp-solid-roll');
    if (document.activeElement !== roll) roll.value = String(Math.round(this.input.rollRad / RAD_PER_DEG / 0.5) * 0.5);
    $<HTMLInputElement>('susp-solid-heave').value = String(Math.round(this.input.heaveM * 1000));
    $<HTMLInputElement>('susp-solid-bump').value = String(Math.round(this.input.bumpM * 1000));
    $('susp-solid-roll-value').textContent = `${signed(this.input.rollRad / RAD_PER_DEG, 1)}°`;
    $('susp-solid-heave-value').textContent = mm(this.input.heaveM);
    $('susp-solid-bump-value').textContent = t('{value} мм', { value: fmt(this.input.bumpM * 1000, 0) });
    // The panel.
    setSegment($('susp-solid-locator'), now);
    const upperShown = now === 'panhard4' || now === 'watt4' || now === 'panhard3';
    $('susp-solid-upper-ctl').hidden = !upperShown;
    const upper = $<HTMLInputElement>('susp-solid-upper');
    if (document.activeElement !== upper) upper.value = String(a.upperLinkAngleDeg);
    const parallel = Math.abs(a.upperLinkAngleDeg - a.linkAngleDeg) < 1e-6;
    $('susp-solid-upper-value').textContent =
      `${signed(a.upperLinkAngleDeg, 1)}°` + (now !== 'panhard3' ? ` · ${parallel ? t('паралельні нижнім') : t('нижні {value}°', { value: signed(a.linkAngleDeg, 1) })}` : '');
    const changed = now !== own || Math.abs(a.upperLinkAngleDeg - axleOf(base, end).upperLinkAngleDeg) > 1e-6;
    const reset = $<HTMLButtonElement>('susp-solid-reset');
    reset.textContent = choice.car ? t('Як у цього авто') : t('Як у типового моста');
    reset.disabled = !changed;
    const what = choice.page.id === 'de-dion' ? t('Труба де Діона') : t('Нерозрізний міст');
    $('susp-solid-car').textContent = [what, locatorLabel(own), choice.car ? choice.car.link.name : t('типова геометрія')].join(' · ');
    // The numbers.
    const indep = cornerCamberRoad(this.indep!.axle, this.input.rollRad, this.input.heaveM, this.input.bumpM);
    const L = out.left;
    const rows: Array<{ id: string; label: string; value: string; alarm?: boolean }> = [
      { id: 'camber', label: t('Розвал відносно дороги, ліве / праве'), value: `${deg(out.camberRoad[0])} / ${deg(out.camberRoad[1])}` },
      { id: 'indep', label: t('На багатоважільній, ліве / праве'), value: `${deg(indep[0])} / ${deg(indep[1])}` },
      {
        id: 'bind',
        label: t('Закушування'),
        value: out.bindM >= BIND_SHOWN_M ? `${t('{value} мм', { value: fmt(out.bindM * 1000, 2) })}, ${rodName(out.worst)}` : t('немає'),
        alarm: out.bindM >= BIND_SHOWN_M,
      },
      { id: 'shift', label: t('Зсув моста вбік'), value: mm(L.axleShiftY, 1) },
      { id: 'rc', label: t('Центр крену над дорогою'), value: t('{value} мм', { value: fmt(L.rcHeight * 1000, 0) }) },
      { id: 'steer', label: t('Підрулювання моста'), value: deg(L.axleSteer) },
    ];
    const shaft = this.built ? shaftState(this.built.rig, this.built.spec) : null;
    if (shaft) {
      rows.push({ id: 'plunge', label: t('Хід піввісі в шарнірі'), value: mm(shaft.plungeM, 1) });
      rows.push({ id: 'joints', label: t('Кути шарнірів піввісі'), value: `${fmt(shaft.innerRad / RAD_PER_DEG, 1)}° / ${fmt(shaft.outerRad / RAD_PER_DEG, 1)}°` });
    }
    const html = rows.map((r) => `<div class="susp-number${r.alarm ? ' alarm' : ''}" data-row="${r.id}"><dt>${r.label}</dt><dd>${r.value}</dd></div>`).join('');
    $('susp-solid-numbers').innerHTML = html;
    $('susp-solid-numbers-phone').innerHTML = html;
    // The captions.
    const binding = out.bindM >= BIND_SHOWN_M;
    const full = Math.min(100, Math.round((out.bindM / BIND_FULL_M) * 100));
    let caption: string;
    if (binding) {
      caption = t('Тяг більше, ніж ступенів свободи в моста: щоб стати так, міст мусить розтягнути чи стиснути «{rod}» на {value} мм. Цю різницю беруть на себе сайлентблоки, і на моделі вони червоніють: зараз на {share} %.', {
        rod: rodName(out.worst),
        value: fmt(out.bindM * 1000, 2),
        share: fmt(full, 0),
      });
    } else if (redundant(now) && parallel) {
      caption = t('Чотири тяги, паралельні на вигляді збоку, і поперечний механізм: п’ять зв’язків на чотири ступені свободи, які треба забрати. У чистому крені обидві сторони провертають міст однаково, тож майже нічого не закушує. Додай підйом обох коліс або нахили верхні тяги, і сайлентблоки почервоніють.');
    } else if (redundant(now)) {
      caption = t('Верхні тяги не паралельні нижнім: у крені кожна сторона просить міст провернутися на свій кут. Поки крену немає, закушування теж немає.');
    } else if (now === 'leaf') {
      caption = t('Ресори тримають міст і вздовж, і впоперек, тож тяг немає. На ході ресора прогинається, а міст на ній трохи провертається й зсувається.');
    } else {
      caption = t('Зв’язків рівно стільки, скільки ступенів свободи треба забрати: мосту лишаються підйом і крен, і він рухається, нічого не розтягуючи.');
    }
    $('susp-solid-caption').textContent = caption;
    const tilt = Math.abs(out.camberRoad[0]) > 0.05 * RAD_PER_DEG;
    $('susp-solid-what').textContent = tilt
      ? t('Горб нахиляє міст разом з обома колесами.')
      : t('Крен не нахиляє коліс: вони стоять на мосту.');
    // The phone keeps the numbers in the panel: the binding stays in sight next to its button.
    $('susp-solid-bind-short').textContent = binding ? `${t('Закушування')}: ${t('{value} мм', { value: fmt(out.bindM * 1000, 2) })}` : '';
    const live = binding ? t('Тяги закушують.') : '';
    if (live !== this.shownLive) {
      this.shownLive = live;
      $('susp-solid-live').textContent = live;
    }
  }

  frame(_dt: number): void {
    if (this.dirty) this.apply();
  }

  resize(): void {
    this.chart.resize();
  }
}
