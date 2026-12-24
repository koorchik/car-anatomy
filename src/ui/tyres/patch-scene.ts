// The scene «Patch» of a type's page (#/tyres/<type>, stage T3a): one wheel of the car on a glass road, its patch under it
// and the factory tyre's patch as a ghost. The picture leads: load, width, pressure and camber change it under the hand,
// and the curves wait folded in the left panel. «Load it» presses the wheel from 2 to 8 kN: the force it can hold grows,
// the share of the load that force is falls. Every figure comes from patch-reading.ts.

import * as THREE from 'three';
import { t } from '../../i18n/t.ts';
import { treadColour } from '../../scene/tyres/heat-colour.ts';
import { PatchModel } from '../../scene/tyres/patch-model.ts';
import { BIAS_CORD_DEG, type Carcass } from '../../scene/suspension/tyre-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { TimeCapabilities } from '../../shell/section.ts';
import { degToRad, G, Newtons, Seconds } from '../../shared/units.ts';
import { treadState } from '../../tyres/warmth.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { Chart } from '../widgets/line-chart.ts';
import { pastCurves, PatchCurves, ticks } from './patch-curves.ts';
import { PrintView } from './patch-draw.ts';
import { FIGURES, patchAboutHtml, patchDashHtml, patchFiguresHtml, patchSetupHtml, type FigureRow } from './patch-markup.ts';
import { asMade, factoryPrint, FORCE_CAMBER_MAX, loadCurves, loadCurvesKey, measuredTo, patchShares, readPatch, standingLoad, SWEPT_LOADS, type LoadCurves, type Reading } from './patch-reading.ts';
import { DEFAULT_SETTINGS, LOAD, type WheelSettings } from './state-code.ts';
import type { CompareState } from './state.ts';
import type { TypeHost, TypeScene } from './type-scene.ts';
import { degrees, num, signed } from './words.ts';
import { carNamed } from './state.ts';

/** From below the glass, a little ahead of the wheel: the patch looks at the visitor. */
const HOME: readonly [number, number, number] = [0.4, -0.86, 0.42];
/** Where the cut layers are seen from. */
const CUT_FROM: readonly [number, number, number] = [0.75, 0.45, 0.85];
/** The sweep: up to the heaviest load, a moment there, and back to the visitor's own. */
const SWEEP = { up: Seconds(4), hold: Seconds(1), back: Seconds(1) };
const SWEEP_S = SWEEP.up + SWEEP.hold + SWEEP.back;
const INK = '#f1efe6';
const DIM = '#8fa4ab';

/** The load `clock` seconds into the sweep, which goes back to `own`; it never falls on its way up. */
export function sweptLoad(clock: Seconds, own: Newtons): Newtons {
  const up = Math.min(1, clock / SWEEP.up);
  if (up < 1) return (LOAD.min + (LOAD.max - LOAD.min) * up) as Newtons;
  const back = Math.min(1, Math.max(0, clock - SWEEP.up - SWEEP.hold) / SWEEP.back);
  return (LOAD.max + (own - LOAD.max) * back) as Newtons;
}

type WheelKey = Exclude<keyof WheelSettings, 'axle'>;
const WHEEL_KEYS: readonly WheelKey[] = ['load', 'camber', 'slip', 'along'];
const kilonewtons = (force: number, digits = 1): string => num(force / 1000, digits);

export class PatchScene implements TypeScene {
  readonly id = 'patch' as const;
  readonly opens = 'real' as const;
  readonly goLabel = t('Навантажити колесо');
  readonly setup = patchSetupHtml;
  readonly about = patchAboutHtml;
  readonly figures = patchFiguresHtml;
  readonly dash = patchDashHtml;
  private host!: TypeHost;
  private state!: CompareState;
  private model: PatchModel | null = null;
  private carcass: Carcass = 'radial';
  private curves!: PatchCurves;
  private print!: PrintView;
  private holds!: Chart;
  private friction!: Chart;
  private byLoad!: LoadCurves;
  private madeByLoad!: LoadCurves;
  /** What the two were worked out for: each is a search for the peak at every load, too dear for a slider that moves neither. */
  private byLoadKey = '';
  private madeKey = '';
  private reading!: Reading;
  /** Seconds into the sweep; null while the wheel stands at the visitor's load. */
  private sweep: Seconds | null = null;
  private dirty = true;
  private unsized = true;
  private readonly heat = new THREE.Color();

  mount(host: TypeHost): void {
    this.host = host;
    this.print = new PrintView(host.el<HTMLCanvasElement>('typ-print'));
    this.holds = new Chart(host.el<HTMLCanvasElement>('typ-holds'));
    this.friction = new Chart(host.el<HTMLCanvasElement>('typ-friction'));
    this.curves = new PatchCurves(host.el<HTMLDetailsElement>('typ-curves'), (id, text) => host.put(id, text), () => (this.dirty = true));
    new ActionColumn(host.el('typ-action'), { primary: () => this.go() });
    for (const key of WHEEL_KEYS) {
      this.control(key).querySelector('input')!.addEventListener('input', (event) => {
        this.sweep = null;
        host.edit({ [key]: Number((event.target as HTMLInputElement).value) });
      });
    }
    onSegment(host.el('typ-axle'), (axle) => host.edit({ axle: Number(axle) as 0 | 1 }, null));
    onSegment(host.el('typ-carcass'), (carcass) => {
      this.carcass = carcass as Carcass;
      this.dirty = true;
    });
    host.el('typ-xray').addEventListener('click', () => {
      host.ctx.view.set('xray');
      // The layers open at the wheel's top, which the look from below the road does not show.
      if (this.model) host.ctx.stage.focus(this.model.whole(), { direction: CUT_FROM });
    });
    host.el('typ-car').addEventListener('change', (event) => host.edit({ car: carNamed((event.target as HTMLSelectElement).value) }, null));
    host.el('typ-reset').addEventListener('click', () => {
      this.sweep = null;
      host.edit(DEFAULT_SETTINGS, null);
    });
  }

  private control(key: WheelKey): HTMLElement {
    return this.host.ctx.slots.root.querySelector<HTMLElement>(`[data-wheel="${key}"]`)!;
  }

  enter(state: CompareState): void {
    this.sweep = null;
    this.change(state);
    this.read();
    const { type, size, depth } = this.reading;
    // Posed before the stage gets it: the stage frames a model by its bounds at once.
    this.model = new PatchModel({ type, size, depth, carcass: this.carcass });
    this.pose();
    this.host.show(this.model, { home: HOME });
  }

  leave(): void {
    this.sweep = null;
    this.model = null;
  }

  change(state: CompareState): void {
    this.state = state;
    const made = asMade(state);
    const [key, madeKey] = [loadCurvesKey(state), loadCurvesKey(made)];
    if (key !== this.byLoadKey) this.byLoad = loadCurves(state);
    if (madeKey !== this.madeKey) this.madeByLoad = key === madeKey ? this.byLoad : loadCurves(made);
    [this.byLoadKey, this.madeKey] = [key, madeKey];
    this.curves.change();
    this.dirty = true;
  }

  go(): void {
    this.sweep = Seconds(0);
    this.dirty = true;
  }

  rest(): void {
    this.sweep = null;
  }

  laidOut(): void {
    this.unsized = true;
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'slowdown'],
      slowdown: [0.5, 0.25, 0.1],
      unavailable: {
        slow: t('Тут немає двигуна: навантаження росте з часом, його сповільнює «Уповільнення»'),
        readable: t('Колесо тут стоїть, тож сповільнювати оберти нема чого'),
      },
    };
  }

  frame(dt: number): void {
    if (this.sweep !== null && dt > 0) {
      this.sweep = Seconds(this.sweep + dt * this.host.ctx.time.factor);
      if (this.sweep >= SWEEP_S) this.sweep = null;
      this.dirty = true;
    }
    if (this.unsized) {
      this.unsized = false;
      this.print.resize();
      this.holds.resize();
      this.friction.resize();
      this.curves.resize();
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.read();
    this.pose();
    this.draw();
    this.write();
  }

  private get load(): Newtons {
    return this.sweep === null ? this.state.load : sweptLoad(this.sweep, this.state.load);
  }

  private read(): void {
    this.reading = readPatch(this.state, this.load);
  }

  private pose(): void {
    const { state, reading, model } = this;
    if (!model) return;
    const { type, size, depth } = reading;
    model.setLook({ type, size, depth, carcass: this.carcass });
    model.update({ ...reading, slip: degToRad(state.slip), camber: degToRad(state.camber), ghost: factoryPrint(state, reading.load) });
  }

  private draw(): void {
    const { reading, state } = this;
    this.print.draw({ ...reading, ghost: factoryPrint(state, reading.load) });
    const xs = SWEPT_LOADS.map((load) => load / 1000);
    const at = reading.load / 1000;
    // Past the end of the set's range the model only holds on to its last friction: that stretch is dotted.
    const end = Math.max(0, SWEPT_LOADS.filter((load) => load <= measuredTo(reading)).length - 1);
    const chart = (into: Chart, now: readonly number[], made: readonly number[], y: number, from: number): void => {
      const top = 1.08 * Math.max(...now, ...made);
      into.draw({
        x: [2, 8], y: [from, top], xTicks: [2, 4, 6, 8], yTicks: ticks(top).filter((v) => v >= from), xTitle: t('навантаження, кН'), yTitle: '',
        series: [{ xs, ys: made, color: DIM, width: 1.5, dash: [5, 4] },
          { xs: xs.slice(0, end + 1), ys: now.slice(0, end + 1), color: INK, width: 2.2 }, { xs: xs.slice(end), ys: now.slice(end), color: INK, width: 1.6, dash: [2, 4] }],
        marks: [{ kind: 'dot', x: at, y, color: INK }],
      });
    };
    const kn = (forces: readonly number[]): number[] => forces.map((force) => force / 1000);
    chart(this.holds, kn(this.byLoad.holds), kn(this.madeByLoad.holds), reading.holds / 1000, 0);
    chart(this.friction, this.byLoad.friction, this.madeByLoad.friction, reading.friction, 0.4);
    this.curves.draw(reading, state);
  }

  // ---- What the scene says

  private write(): void {
    const { host, reading, state } = this;
    const { print, edges, temperature, type } = reading;
    const size = `${num(print.length)} × ${num(print.width)}`;
    const leaning = Math.abs(edges.inner - edges.outer) >= 1;
    host.put('typ-print-text', leaning ? t('краї {inner} і {outer} мм завдовжки', { inner: num(edges.inner), outer: num(edges.outer) }) : t('{size} мм', { size }));

    const { stick, slide } = patchShares(reading);
    host.put('typ-stick', t('{n} %', { n: num(stick) }));
    host.put('typ-slide', t('{n} %', { n: num(slide) }));

    const made = readPatch(asMade(state), reading.load);
    const cells = (of: Reading): Record<FigureRow, string> => ({
      print: `${num(of.print.length)} × ${num(of.print.width)}`,
      area: num((of.print.length * of.print.width) / 100),
      friction: num(of.friction, 2),
      holds: kilonewtons(of.holds),
      across: kilonewtons(of.across),
      along: kilonewtons(of.along),
      moment: num(of.moment),
      stick: num(patchShares(of).stick),
      sag: num(of.print.sag),
      spring: num(of.spring / 1000),
    });
    const [now, then] = [cells(reading), cells(made)];
    const table = host.el('typ-figures');
    for (const row of FIGURES) {
      const line = table.querySelector<HTMLElement>(`tr[data-row="${row}"]`)!;
      line.classList.toggle('typ-moved', now[row] !== then[row]);
      line.querySelector('[data-cell="now"]')!.textContent = now[row];
      line.querySelector('[data-cell="made"]')!.textContent = then[row];
    }

    host.el('typ-heat').style.background = `#${treadColour(type, temperature, this.heat).getHexString()}`;
    const at = { at: degrees(temperature) };
    host.put('typ-heat-text', {
      cold: () => t('Протектор {at}: холодний для цього типу.', at),
      working: () => t('Протектор {at}: у робочому вікні.', at),
      overheated: () => t('Протектор {at}: перегрітий для цього типу.', at),
    }[treadState(type, temperature)]());

    const wheel = (key: WheelKey, value: number, text: string, note?: string): void => {
      const box = this.control(key);
      const input = box.querySelector('input')!;
      if (Number(input.value) !== value) input.value = String(value);
      input.setAttribute('aria-valuetext', text);
      box.querySelector('output')!.textContent = text;
      if (note !== undefined) box.querySelector('.ty-note')!.textContent = note;
    };
    const { load, camber, slip, along } = { ...state, load: reading.load };
    wheel('load', Math.round(load / LOAD.step) * LOAD.step, t('{n} кН', { n: kilonewtons(load) }), load <= measuredTo(reading) ? t('Стільки важать {kg} кг. Коли це авто стоїть, на колесо припадає {own} кН.', { kg: num(load / G), own: kilonewtons(standingLoad(state)) }) : t('Криві моделі для цієї шини дійсні лише до {n} кН: далі вважаємо тертя сталим, хоча насправді воно падало б.', { n: kilonewtons(measuredTo(reading)) }));
    wheel('camber', camber, `${signed(camber, 1)}°`, pastCurves(camber)
      ? t('Сили рахуємо для {n}°: далі криві моделі втрачають фізичний зміст.', { n: signed(FORCE_CAMBER_MAX, 1) })
      : camber < 0 ? t('Верх нахилено до авто.') : camber > 0 ? t('Верх нахилено від авто.') : t('Колесо стоїть рівно.'));
    wheel('slip', slip, t('{n}°', { n: num(slip, 1) }));
    wheel('along', along, t('{n} %', { n: signed(along) }));
    setSegment(host.el('typ-axle'), String(state.axle));
    setSegment(host.el('typ-carcass'), this.carcass);
    host.put('typ-carcass-note', this.carcass === 'radial'
      ? t('Нитки йдуть поперек, а протектор тримає сталевий брекер. Так зроблено майже всі сучасні шини.')
      : t('Два шари ниток навхрест під {n}° до напрямку кочення (оцінка), брекера немає. Міняється лише розріз, а не сили.', { n: BIAS_CORD_DEG }));
    host.el<HTMLSelectElement>('typ-car').value = state.car;
    host.el('typ-action').querySelector('.action-status')!.textContent = this.said();
  }

  /** The line under the button: what the load has just done, or what the button will do. */
  private said(): string {
    const { reading } = this;
    return t('{load} кН: втримає {holds} кН, тертя {mu}', { load: kilonewtons(reading.load), holds: kilonewtons(reading.holds), mu: num(reading.friction, 2) });
  }

  /** For checks in the browser. */
  get shown(): Reading {
    return this.reading;
  }
}
