// The engine systems in the X-ray: the switches under the stage, the readout card and the warm-up buttons.
// It owns the systems model and the layers of the model on stage. Layers show only in the X-ray of an assembled engine.

import type { Engine } from '../engine/kinematics.ts';
import { isDieselSystem } from '../engine/systems-spec.ts';
import { LAYER_CODE } from './engines/chunks.ts';
import { PHONE_QUERY } from '../shell/phone.ts';
import { rowItems } from '../shell/tool-row.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import type { EngineModel, ViewMode } from '../scene/model-types.ts';
import type { SystemsLayers } from '../scene/systems/index.ts';
import { LAYER_STYLES, type LayerId } from '../scene/systems/styles.ts';
import { RELIEF_BAR, reliefBarOf } from '../systems/oil.ts';
import { SystemsSim, type SystemsFrame, type SystemsState } from '../systems/sim.ts';
import { WARMUP_SPEED } from '../systems/thermal.ts';
import type { CycleMarkers } from './firing-diagram.ts';

export interface SystemsHost {
  /** Asked when a layer is switched on outside the X-ray. */
  wantXray(): void;
  /** Asked when a layer is switched on while the engine is pulled apart. */
  wantAssembled(): void;
  /** Injection and spark marks for the cycle diagram while the fuel layer shows; null clears them. */
  markers?(markers: CycleMarkers | null): void;
  /** After a layer was switched on or off, so the address can say which are on. */
  switched?(): void;
  /** The layers' code is on its way: the page says so, and offers `retry` when it does not come. */
  loading?(code: Promise<unknown>, retry: () => void): void;
  /**
   * Shows or hides the readout, for a page that holds it in a card of its own (a status card). Left out, the readout
   * element itself is shown and hidden.
   */
  showReadout?(on: boolean): void;
  /**
   * Puts the announcements' live region where it stays rendered, for a page whose readout card can hide while the
   * layers still announce (the oil page hides the card but not the oil's warnings). Left out, it follows the readout.
   */
  placeLive?(live: HTMLElement): void;
  /** The switches went to the corner of the stage or left it (data-over-stage), so the model has another room. */
  placed?(): void;
}

/** Layers in the order of their keys, 4 to 7. */
const LAYERS: Array<{ id: LayerId; label: string; title: string }> = [
  { id: 'oil', label: t('Олива'), title: t('Шлях оливи: насос, фільтр, магістраль, підшипники, головка') },
  { id: 'coolant', label: t('Охолодження'), title: t('Охолодження: насос, сорочка, термостат, патрубки радіатора') },
  { id: 'fuel', label: t('Паливо'), title: t('Паливо і запалювання: форсунки, свічки, котушки') },
  { id: 'air', label: t('Повітря'), title: t('Повітря: фільтр, дросель, ресивер, патрубки, наддув') },
];

/** Small pictures for the switches, beside their names: a drop, a thermometer, a flame and gusts. */
const ICONS: Record<LayerId, string> = {
  oil: '<path d="M8 1.6C6.4 4.2 3.8 7 3.8 10a4.2 4.2 0 0 0 8.4 0C12.2 7 9.6 4.2 8 1.6z"/>',
  coolant: '<path d="M6.4 2.6a1.6 1.6 0 0 1 3.2 0v6.6a3.2 3.2 0 1 1-3.2 0z"/>',
  fuel: '<path d="M8.4 1.4c.4 2.6 3.8 4.4 3.8 8.2a4.2 4.2 0 0 1-8.4 0c0-2.2 1.4-3.4 2-5 .9 1 1.2 2 1.2 3 1.4-1.6 1.8-3.6 1.4-6.2z"/>',
  air: '<path d="M2 5.5h7.5a2 2 0 1 0-2-2M2 8.5h11a2 2 0 1 1-2 2M2 11.5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
};

const STORAGE_KEY = 'systems-layers';
/** How long a flag must hold before the screen reader hears about it, ms: the relief valve flickers at its opening. */
const ANNOUNCE_HOLD = 1200;
/** Top of the oil gauge, bar. */
const GAUGE_BAR = 7;

/** Degrees before top dead centre, or after it when negative. */
const beforeTdc = (deg: number): string => (deg >= 0 ? t('{deg}° до ВМТ', { deg: Math.round(deg) }) : t('{deg}° після ВМТ', { deg: Math.round(-deg) }));

const fmt = (value: number, digits = 1): string => value.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** How far right the title block's words and buttons reach between two heights of the screen, px. */
function titleRight(title: HTMLElement | null, top: number, bottom: number): number {
  if (!title) return 0;
  let right = title.getBoundingClientRect().left;
  for (const el of title.querySelectorAll<HTMLElement>('h1, p, a, button, .item-types')) {
    // A line of words is as wide as its words, not as the block that holds it.
    const words = document.createRange();
    words.selectNodeContents(el);
    for (const r of [...words.getClientRects(), ...(el.matches('a, button') ? [el.getBoundingClientRect()] : [])]) if (r.width > 0 && r.bottom > top && r.top < bottom) right = Math.max(right, r.right);
  }
  return right;
}

/** One layer's block in the readout. Built once; the numbers change in place. */
interface Section {
  root: HTMLElement;
  lines: HTMLElement[];
  gauge?: { fill: HTMLElement; mark: HTMLElement };
  flags: HTMLElement;
  warning: HTMLElement;
}

export class SystemsView {
  readonly sim = new SystemsSim();
  private layers: SystemsLayers | null = null;
  /** The engine and model on stage, which the layers are built for. */
  private target: { engine: Engine; model: EngineModel } | null = null;
  private readonly on = new Set<LayerId>();
  private readonly tool: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly live: HTMLElement;
  private readonly mode: HTMLElement;
  private readonly sections = new Map<LayerId, Section>();
  private readonly host: SystemsHost;
  private view: ViewMode = 'xray';
  private explode = 0;
  private lastText = 0;
  private lastAnnounce = '';
  private pendingAnnounce = '';
  private pendingSince = 0;
  private readonly reducedMotion: boolean;
  /** Whether the readout is in sight: a layer is on and shows. */
  private readoutShown = false;
  /** Puts the switches in the row or at the stage's top right; the section asks after a layout, since a side panel that
   * opens or closes moves them against the title block without changing any size observed here. */
  place: () => void = () => undefined;

  constructor(tool: HTMLElement, readout: HTMLElement, host: SystemsHost) {
    this.tool = tool;
    this.readout = readout;
    this.host = host;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    tool.innerHTML = `<span class="tool-label">${t('Системи')}</span>
      <div class="segmented systems-toggles" role="group" aria-label="${t('Шари систем у рентгені')}">
        ${LAYERS.map((l, i) => `<button type="button" data-layer="${l.id}" aria-pressed="false" aria-label="${l.label}" title="${l.title} (${i + 4})"><svg class="systems-icon" viewBox="0 0 16 16" aria-hidden="true" style="color:${LAYER_STYLES[l.id].color}" fill="currentColor">${ICONS[l.id]}</svg><span class="systems-name">${l.label}</span></button>`).join('')}
      </div>`;
    tool.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-layer]');
      if (button) this.toggle(button.dataset.layer as LayerId);
    });

    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'off');
    readout.setAttribute('aria-label', t('Стан систем двигуна'));
    this.mode = el('p', 'systems-mode');
    readout.append(this.mode);
    for (const layer of LAYERS) {
      const section = this.section(layer.id);
      this.sections.set(layer.id, section);
      readout.append(section.root);
    }
    const warm = el('div', 'systems-warm');
    const cold = el('button', 'btn', t('Холодний пуск'));
    const hot = el('button', 'btn', t('Прогріти'));
    cold.type = hot.type = 'button';
    cold.addEventListener('click', () => this.reset('cold'));
    hot.addEventListener('click', () => this.reset('warm'));
    warm.append(cold, hot, el('span', 'systems-note', t('Прогрів показано у {n} разів швидше', { n: WARMUP_SPEED })));
    readout.append(warm);
    this.live = el('div', 'visually-hidden');
    this.live.setAttribute('aria-live', 'polite');
    if (host.placeLive) host.placeLive(this.live);
    else readout.after(this.live);
    // Where the switches would add a line to the row of view options, they move to the top right of the stage: in one
    // line beside the title block, or two by two where that is too wide. A row that takes a second line anyway keeps
    // them on it, two by two if need be; only where neither fits do they stand without their names. Whatever the
    // row takes, the first-visit hint and the scale bar stay above it.
    // The shell's tool row, whose groups dissolve into it on a desktop (tool-row.ts): the switches stand among its items.
    const row = tool.closest<HTMLElement>('.view-tools') ?? tool.parentElement;
    if (row && typeof ResizeObserver !== 'undefined') {
      const root = document.documentElement;
      const phone = window.matchMedia?.(PHONE_QUERY);
      const title = document.querySelector<HTMLElement>('[data-region="title-block"]');
      /** Where the switches stand over the stage, as the model was last framed beside them. */
      let stands = '';
      const place = (): void => {
        const style = getComputedStyle(row);
        // Measured in one line in the row, wherever they stand now.
        tool.classList.remove('aside', 'pairs', 'bare');
        const others = rowItems(row).filter((c) => c !== tool && c.offsetParent !== null);
        const gap = parseFloat(style.columnGap) || 0;
        const needed = others.reduce((sum, c) => sum + c.offsetWidth + gap, tool.offsetWidth);
        // The row's backing takes its padding and border out of its width.
        const room = parseFloat(style.maxWidth) - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0) - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0);
        // Whether they cost the row a line of its own, as they stand now, and not just the few pixels by which they are
        // taller than their neighbours.
        const addsLine = (): boolean => {
          const height = row.offsetHeight;
          tool.classList.add('aside');
          const adds = height - row.offsetHeight > tool.offsetHeight / 2;
          tool.classList.remove('aside');
          return adds;
        };
        const meetsTitle = (): boolean => {
          const box = tool.getBoundingClientRect();
          return titleRight(title, box.top, box.bottom) + gap > box.left;
        };
        if (!phone?.matches && !row.matches('.menus, .more-menu') && needed > room && addsLine()) {
          tool.classList.add('aside');
          if (meetsTitle()) tool.classList.add('pairs');
          if (tool.classList.contains('pairs') && meetsTitle()) {
            // A narrow window: two by two on the row's second line, else only the pictures, whose hints still name them.
            tool.classList.remove('aside');
            if (addsLine()) {
              tool.classList.add('aside', 'bare');
              tool.classList.remove('pairs');
            }
          }
        }
        const aside = tool.classList.contains('aside');
        root.style.setProperty('--systems-aside-h', `${aside ? tool.offsetHeight : 0}px`);
        tool.toggleAttribute('data-over-stage', aside);
        // The row's own --dash-h: the shell writes it on the body, which the root does not see.
        const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
        root.style.setProperty('--tools-h', `${Math.round(row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
        const box = tool.getBoundingClientRect();
        const now = aside && box.width > 0 ? [box.left, box.top, box.right, box.bottom].map(Math.round).join(' ') : '';
        if (now === stands) return;
        stands = now;
        host.placed?.();
      };
      const observer = new ResizeObserver(place);
      observer.observe(row);
      observer.observe(root);
      // Hidden while another section is shown, the switches measure nothing; they place themselves again on coming back.
      observer.observe(tool);
      if (title) observer.observe(title);
      const hint = document.querySelector('.hint');
      if (hint) observer.observe(hint);
      this.place = place;
    }

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) for (const id of saved) if (LAYERS.some((l) => l.id === id)) this.on.add(id as LayerId);
    } catch {
      // Storage may be blocked; the layers then start off.
    }
    this.syncButtons();
  }

  private section(id: LayerId): Section {
    const root = el('div', 'systems-section');
    root.style.setProperty('--swatch', LAYER_STYLES[id].color);
    const lines = [el('div', 'systems-line')];
    root.append(...lines);
    let gauge: Section['gauge'];
    if (id === 'oil') {
      const track = el('div', 'systems-gauge');
      track.setAttribute('aria-hidden', 'true');
      gauge = { fill: el('u'), mark: el('b') };
      track.append(gauge.fill, gauge.mark);
      root.append(track);
    }
    const flags = el('div', 'systems-flags');
    const warning = el('div', 'systems-warning');
    root.append(flags, warning);
    // A finger has no hover: a tap opens the line the compact card cuts, and closes it again.
    root.addEventListener('click', () => root.classList.toggle('open'));
    return { root, lines, gauge, flags, warning };
  }

  /** Whether the visitor has this layer switched on. */
  isOn(id: LayerId): boolean {
    return this.on.has(id);
  }

  /** The layers switched on, in the order of their keys. */
  get shown(): LayerId[] {
    return LAYERS.map((l) => l.id).filter((id) => this.on.has(id));
  }

  get state(): SystemsState {
    return this.sim.state;
  }

  /** The systems layers of the model on stage, for the oil-sump hooks and checks in the console. */
  get sceneLayers(): SystemsLayers | null {
    return this.layers;
  }

  /** A new model on stage. Temperatures carry over, so a designer slider doesn't restart the warm-up. */
  attach(engine: Engine, model: EngineModel): void {
    this.layers?.dispose();
    this.layers = null;
    this.sim.configure(engine);
    this.target = { engine, model };
    if (this.on.size) this.buildLayers();
    this.lastText = 0;
  }

  private readonly layersAgain = (): void => this.buildLayers();

  /** Loads the layers' code if need be and builds the layers of the model on stage. */
  private buildLayers(): void {
    const target = this.target;
    if (!target || this.layers) return;
    // Loaded the first time a layer is wanted, as most visits never switch one on; an address with `l=` starts it early.
    const code = LAYER_CODE.load();
    if (!LAYER_CODE.value) this.host.loading?.(code, this.layersAgain);
    code.then(({ SystemsLayers }) => {
      // Another engine may have come on stage meanwhile; its own attach builds its layers.
      if (this.target !== target || this.layers) return;
      const layers = new SystemsLayers(target.engine, target.model, this.reducedMotion);
      layers.setView(this.view);
      layers.setExplode(this.explode);
      for (const id of this.on) layers.set(id, true);
      this.layers = layers;
    }, () => undefined);
  }

  /** Same model on stage, new figures: the designer's mixture, ignition or boost moved. */
  retune(engine: Engine): void {
    this.sim.configure(engine);
  }

  reset(kind: 'warm' | 'cold'): void {
    this.sim.reset(kind);
    this.lastText = 0;
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.layers?.setView(view);
    this.syncButtons();
  }

  setExplode(amount: number): void {
    this.explode = amount;
    this.layers?.setExplode(amount);
    this.syncButtons();
  }

  /** Switches a layer. A page that switches one for itself passes `remember = false`, so the visitor's choice stays. */
  toggle(id: LayerId, remember = true): void {
    if (!LAYERS.some((l) => l.id === id)) return;
    const next = !this.on.has(id);
    if (next) {
      this.on.add(id);
      // A layer is only visible in the X-ray of an assembled engine: switching one on takes the visitor there.
      if (this.view !== 'xray') this.host.wantXray();
      if (this.explode > 0.01) this.host.wantAssembled();
    } else {
      this.on.delete(id);
    }
    if (this.layers) this.layers.set(id, next);
    else if (next) this.buildLayers();
    if (id === 'fuel' && !next) this.host.markers?.(null);
    try {
      if (remember) localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.on]));
    } catch {
      // Only a convenience.
    }
    this.syncButtons();
    this.lastText = 0;
    this.host.switched?.();
  }

  private syncButtons(): void {
    const showing = this.view === 'xray' && this.explode <= 0.01;
    if (!showing || !this.on.has('fuel')) this.host.markers?.(null);
    this.tool.classList.toggle('dimmed', !showing);
    this.tool.title = showing ? '' : t('Шари систем видно в рентгені');
    this.tool.querySelectorAll<HTMLButtonElement>('button[data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(this.on.has(b.dataset.layer as LayerId))));
    this.readoutShown = showing && this.on.size > 0;
    if (this.host.showReadout) this.host.showReadout(this.readoutShown);
    else this.readout.hidden = !this.readoutShown;
    // With three or four layers the card keeps to one line each, so it doesn't cover the engine.
    this.readout.classList.toggle('compact', this.on.size > 2);
    for (const [id, section] of this.sections) section.root.hidden = !this.on.has(id);
  }

  private renderFuel(s: SystemsState, section: Section): void {
    const f = s.fuel;
    const engine = this.sim.engine;
    const systems = this.sim.systems;
    if (!engine || !systems) return;
    const system = systems.fuelSystem;
    const diesel = isDieselSystem(system);
    const ms = fmt(f.pulseMs, 1);
    let first: string;
    if (system === 'carburettor') first = t('Карбюратор: потік повітря підхоплює паливо в дифузорі');
    else if (system === 'mechanical') first = t('Безперервне впорскування: форсунки бризкають весь час');
    else if (system === 'mechanical-timed') first = t('Дозувальний насос відміряє кожному циліндру порцію раз на цикл');
    else if (system === 'mechanical-direct') first = t('Плунжер насоса штовхає порцію прямо в камеру на такті впуску, рампи немає');
    else if (diesel) {
      const btdc = (((engine.cycle - f.injectStart) % engine.cycle) + engine.cycle) % engine.cycle;
      const main = t('основне впорскування {a}', { a: beforeTdc(btdc > engine.cycle / 2 ? btdc - engine.cycle : btdc) });
      first = f.railBar !== null ? `${t('Тиск у рампі {p} бар', { p: Math.round(f.railBar) })} · ${main}` : main.charAt(0).toLocaleUpperCase() + main.slice(1);
      if (f.pilotEnd > f.pilotStart) first += ` · ${t('пілотне перед ним')}`;
    } else if (system === 'port') {
      first = engine.isRotary
        ? t('Впорскування {ms} мс, закінчується за {deg}° до відкриття впускного вікна', { ms, deg: 20 })
        : t('Впорскування {ms} мс, закінчується за {deg}° до відкриття впускного клапана', { ms, deg: 20 });
    } else if (system === 'direct') first = `${t('Тиск {p} бар', { p: Math.round(f.railBar ?? 0) })} · ${t('впорскування на такті впуску, {ms} мс', { ms })}`;
    else first = `${t('У канали {share} %, решта в циліндри', { share: Math.round(f.portShare * 100) })} · ${t('Тиск {p} бар', { p: Math.round(f.railBar ?? 0) })}`;
    const turning = s.running || s.cranking;
    section.lines[0]!.textContent = turning ? first : t('Двигун стоїть: палива немає');
    const second = diesel
      ? f.glow
        ? t('Свічки розжарювання ввімкнено')
        : ''
      : engine.isRotary && systems.sparkPlugs === 2
        ? t('Перша свічка {a}, друга {b}', { a: beforeTdc(f.advance), b: beforeTdc(f.trailingAdvance) })
        : t('Іскра {a}', { a: beforeTdc(f.advance) });
    section.flags.textContent = second;
    section.flags.hidden = !second;
    section.warning.hidden = true;
    const cycle = engine.cycle;
    const window = (a: number, b: number): [number, number] | null => (((b - a) % cycle) + cycle) % cycle > 0 ? [a, b] : null;
    const sparks = diesel ? [] : engine.isRotary && systems.sparkPlugs === 2 ? [cycle - f.advance, cycle - f.trailingAdvance] : systems.ignition === 'wasted-spark' ? [cycle - f.advance, 360 - f.advance] : [cycle - f.advance];
    this.host.markers?.(turning ? { inject: window(f.injectStart, f.injectEnd), pilot: window(f.pilotStart, f.pilotEnd), second: window(f.secondStart, f.secondEnd), sparks } : { inject: null, pilot: null, second: null, sparks: [] });
  }

  frame(frame: SystemsFrame): void {
    const state = this.sim.step(frame);
    this.layers?.update(state, frame.theta, frame.dt, frame.hold);
    if (!this.readoutShown) return;
    const now = performance.now();
    if (now - this.lastText < 200) return;
    this.lastText = now;
    this.render(state, frame);
  }

  private render(s: SystemsState, frame: SystemsFrame): void {
    this.mode.textContent = frame.live ? '' : frame.demo ? t('Двигун не заведено: показано холостий хід') : frame.running ? t('Сповільнено: як на холостому ходу') : '';
    this.mode.hidden = !this.mode.textContent;
    const oil = this.sections.get('oil');
    if (oil && this.on.has('oil')) {
      const o = s.oil;
      const spec = this.sim.engine?.spec;
      const relief = spec ? reliefBarOf(spec) : RELIEF_BAR;
      oil.lines[0]!.textContent = `${t('Тиск оливи {p} бар', { p: fmt(o.pressure) })} · ${t('олива {t} °C', { t: Math.round(s.thermal.oilC) })}`;
      oil.gauge!.fill.style.width = `${Math.min(100, (o.pressure / GAUGE_BAR) * 100)}%`;
      oil.gauge!.mark.style.left = `${(relief / GAUGE_BAR) * 100}%`;
      const flags: string[] = [];
      if (o.reliefOpen) flags.push(t('Редукційний клапан відкритий'));
      if (o.jetsOpen > 0.05) flags.push(t('Форсунки поршнів працюють'));
      oil.flags.textContent = flags.join(' · ');
      oil.flags.hidden = !flags.length;
      oil.warning.textContent = o.warning ? t('Тиск оливи майже нульовий') : '';
      oil.warning.hidden = !o.warning;
    }
    const coolant = this.sections.get('coolant');
    if (coolant && this.on.has('coolant')) {
      const th = s.thermal;
      const liquid = this.sim.systems?.cooling === 'liquid' || this.sim.engine?.isRotary;
      coolant.lines[0]!.textContent = liquid
        ? `${t('Рідина {t} °C', { t: Math.round(th.engineC) })} · ${t('термостат {s} %', { s: Math.round(th.thermostat * 100) })}`
        : t('Повітряне охолодження · олива {t} °C', { t: Math.round(th.oilC) });
      const flaps = this.sim.systems?.cooling === 'fan' && !liquid;
      coolant.flags.textContent = !liquid
        ? !flaps
          ? ''
          : th.thermostat < 0.02
            ? t('Заслінки обдуву прикриті: двигун гріється')
            : t('Заслінки обдуву відкриті на {s} %', { s: Math.round(th.thermostat * 100) })
        : th.thermostat < 0.02
          ? t('мале коло: радіатор закритий')
          : th.thermostat < 0.9
            ? t('термостат відкривається: частина йде в радіатор')
            : t('велике коло: через радіатор');
      coolant.flags.hidden = !coolant.flags.textContent;
      coolant.warning.textContent = liquid && th.engineC > 112 ? t('Перегрів') : '';
      coolant.warning.hidden = !(liquid && th.engineC > 112);
    }
    const airSection = this.sections.get('air');
    if (airSection && this.on.has('air')) {
      const a = s.air;
      const boosted = a.pressureRatio > 1.005 || (this.sim.systems?.boostBar ?? 0) > 0;
      airSection.lines[0]!.textContent = s.running ? t('Повітря {g} г/с', { g: fmt(a.airGs, a.airGs < 10 ? 1 : 0) }) : t('Двигун стоїть: повітря не йде');
      airSection.flags.textContent = !s.running
        ? ''
        : boosted && (this.sim.systems?.intercooler ?? 0) > 0
          ? t('Наддув {b} бар · після компресора {t2} °C · після інтеркулера {t3} °C', { b: fmt((a.pressureRatio - 1) * 1.013, 2), t2: Math.round(a.compressorC), t3: Math.round(a.chargeC) })
          : boosted
            ? t('Наддув {b} бар · після компресора {t2} °C', { b: fmt((a.pressureRatio - 1) * 1.013, 2), t2: Math.round(a.compressorC) })
          : this.sim.engine?.spec.fuel === 'diesel'
            ? t('Дроселя немає: дизелем керує кількість палива')
            : t('Тиск у ресивері {p} бар', { p: fmt(a.manifoldBar, 2) });
      airSection.flags.hidden = !airSection.flags.textContent;
      airSection.warning.hidden = true;
    }
    const fuel = this.sections.get('fuel');
    if (fuel && this.on.has('fuel')) this.renderFuel(s, fuel);
    // A compact card cuts each layer to one line; the whole of it shows on hover, or after a tap (section()).
    for (const [id, section] of this.sections) {
      if (!this.on.has(id)) continue;
      const text = [section.lines[0]!.textContent, section.flags.hidden ? '' : section.flags.textContent].filter(Boolean).join(' · ');
      if (section.root.title !== text) section.root.title = text;
    }
    const announce = s.oil.warning ? t('Тиск оливи майже нульовий') : s.oil.reliefOpen && this.on.has('oil') ? t('Редукційний клапан відкрився') : '';
    // The warning is said at once; the valve only once it has held for a moment, so that a valve hovering at its
    // opening isn't announced over and over.
    const now = performance.now();
    if (announce !== this.pendingAnnounce) {
      this.pendingAnnounce = announce;
      this.pendingSince = now;
    }
    if (announce !== this.lastAnnounce && (s.oil.warning || now - this.pendingSince >= ANNOUNCE_HOLD)) {
      this.lastAnnounce = announce;
      if (announce) this.live.textContent = announce;
    }
  }
}
