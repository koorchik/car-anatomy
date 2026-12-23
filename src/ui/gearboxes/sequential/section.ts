// The sequential gearbox's page (stage K17a): `#/gearboxes/sequential`, the four-speed dog box of the Honda CG125. The
// motorcycle rides on the main thread in real time (src/drivetrain/bike-runs.ts: the catalogue's CG125 engine on a
// LoadedCrank, the primary drive, the wet clutch, the box, the chain and the rear wheel with its rider), stepped from
// each frame by the time since the last one, times the shell's slow-down. The rider has the gas (space, the pedal),
// E and Q for a tap up and down, N for a half tap into neutral and B for the brake; the flat-shift run hands the
// throttle and the lever to a scripted rider who taps up just short of the limiter, a flat shift on the ignition cut
// (EngineRequest.cutFuel) every time.
//
// The 3D turns every shaft and gear by the solver's angles and the drum by the control's position, so the forks and
// dog rings move as the drum's tracks say. Demonstration 15 (`?demo=dogs`) is the scripted run with captions; it slows
// the bike 25-fold around each shift, so the drum's 30 ms turn and the dogs going in can be seen.
//
// Sound: once the ignition is on, the engine at the bike's revs and the rider's throttle (none during a cut); the
// dogs' clunk is not voiced yet.

import type { Drive } from '../../../audio/drive.ts';
import { buildBikeDrive } from '../../../data/bike-drive.ts';
import { engineFacts } from '../../../data/engines.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { chainRatio } from '../../../drivetrain/bike.ts';
import { bikeRig, kmhAt, shiftRpmFor, type BikeDrive, type BikeRig, type BikeSample } from '../../../drivetrain/bike-runs.ts';
import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import { memberIndex } from '../../../drivetrain/core.ts';
import { drumNext, primaryRatio } from '../../../drivetrain/layouts/sequential.ts';
import { LOCKED } from '../../../drivetrain/solver.ts';
import { buildEngine, type Engine } from '../../../engine/kinematics.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { SEQUENTIAL_PARTS } from '../../../scene/gearbox/sequential-parts.ts';
import { SequentialModel, type SequentialFrame } from '../../../scene/gearbox/sequential-model.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { GearSelector } from '../../widgets/gear-selector.ts';
import { Pedal } from '../../widgets/pedal.ts';
import { Tacho } from '../../widgets/tacho.ts';
import { EngineColumn } from '../engine-column.ts';
import { OWN_KEY_CONTEXTS, sequentialKeys } from '../keys.ts';
import { figuresAction, ownPageFrame } from '../page-frame.ts';
import { demoTitle } from '../demo-card.ts';
import { sequentialArticleHtml, vmaxNote } from './article.ts';
import { rideChartSvg } from './chart.ts';
import { demoCaption } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, toolsHtml } from './markup.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import '../automatic/automatic.css';
import '../cvt/cvt.css';
import './sequential.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

const PAGE_ID = 'sequential';
const BIKE_ID = 'honda-cg125';
const KEY_CONTEXT = OWN_KEY_CONTEXTS.sequential;
const DEMO_ID = 'dogs';
const PHONE = 860;
const BOTH_PANELS = 1200;
/** The view from the model toward the camera: from behind on the sprocket's side, above, so the drum and forks show. */
const HOME: [number, number, number] = [0.75, 0.6, -0.7];
const FIT = 1.05;
const FIT_PHONE = 1.15;
/** Longest stretch one frame steps, s: a stalled tab does not run the bike for minutes when it wakes. */
const MAX_FRAME_S = 0.25;
/** Samples for the chart: one every SAMPLE_S of the bike's time, the last CHART_S seconds kept. */
const SAMPLE_S = 0.02;
const CHART_S = 14;
const SLOWDOWN = [0.5, 0.25, 0.1] as const;
/** The demonstration slows the bike this much from a tap until DEMO_AFTER_S after the dogs are in. */
const DEMO_SLOW = 0.04;
const DEMO_AFTER_S = 0.08;
/** A refused tap's note stays on the dash this long, s of wall time. */
const REFUSED_S = 2.5;
/** The model's top speed counts only at a floored throttle and a speed that has stopped changing (km/h over 1 s). */
const VMAX_PEDAL = 0.95;
const VMAX_STEADY_KMH = 0.2;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const RPM = 30 / Math.PI;

export class SequentialSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private page!: GearboxPage;
  private bd!: BikeDrive;
  private engine!: Engine;
  private rig!: BikeRig;
  private model: SequentialModel | null = null;
  private tacho!: Tacho;
  private ignition!: EngineColumn;
  /** The lever Q ▼ / E ▲ with the gear engaged between (the shared gear selector). */
  private lever!: GearSelector;
  /** The demonstration's words now, and the chip under them that says when the bike is slowed down. */
  private caption: { title: string; text: string } = { title: '', text: '' };
  private speedChip: HTMLElement | null = null;
  private sub = '';
  private pedal!: Pedal;
  private away = false;
  private throttle = 0;
  private brakeKey = false;
  /** The scripted rider: full throttle from a standstill, a tap up at shiftRpm. */
  private auto = false;
  /** Whether the visitor has asked anything of the bike yet: with reduced motion it stands, engine and all, until then. */
  private stirred = false;
  private demo = false;
  private shiftRpm = 0;
  private explode = 0;
  private glow = true;
  private volume = 0.8;
  private muted = false;
  private engineOn = false;
  private homedFor: FreezeOptions | null = null;
  private last = 0;
  private owed = 0;
  private nextSample = 0;
  private lastShiftAt = -1;
  private samples: BikeSample[] = [];
  /** Samples taken since the rig was made, and how many of them the chart last drew: the window itself stops growing. */
  private sampleCount = 0;
  private chartCount = -1;
  /** Wall-clock ms until which the dash shows why the last tap was refused. */
  private refusedUntil = 0;
  private vmax: number | null = null;
  private shiftNote = '';
  private memberMap: number[] = [];
  private angles!: Float64Array;
  private readonly frameState: SequentialFrame = { angles: new Float64Array(0), crank: 0, drum: 0, glow: 0, path: null };
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private fitScaleBefore = 0.68;
  private toolsHBefore = '';
  private readonly shown: Record<string, string> = {};
  /** The upshift under way: when it began, the revs before it and the cut seen so far. */
  private upshift: { t: number; from: string; rpm: number; cutS: number } | null = null;

  get drive(): Drive {
    return this.ctx.audio.drive(this.engine);
  }

  /** The bike's rig, for the browser checks (window.__engine.gearbox). */
  get current(): BikeRig {
    return this.rig;
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(SEQUENTIAL_PARTS);
    this.page = GEARBOX_PAGES.find((p) => p.id === PAGE_ID)!;
    if (this.page.base.layout.kind !== 'sequential') throw new Error(`${PAGE_ID}: not a sequential box`);
    this.bd = buildBikeDrive(BIKE_ID);
    this.engine = buildEngine(this.bd.engine);
    this.shiftRpm = Math.round(shiftRpmFor(this.bd.map) / 50) * 50;
    const { slots } = ctx;
    ctx.tools.add(toolsHtml());
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    const drive = ctx.audio.drive(this.engine);
    drive.setEngine(this.engine);
    this.tacho = new Tacho();
    this.el('gbq-tacho').append(this.tacho.element);
    this.tacho.configure(this.engine.spec.redlineRpm);
    this.ignition = new EngineColumn(this.el('gbq-action'), {
      primary: () => void this.toggleIgnition(),
      mute: (muted) => {
        this.muted = muted;
        this.syncSound();
      },
      volume: (value) => {
        this.volume = value;
        this.muted = value === 0;
        this.syncSound();
      },
    });
    this.lever = new GearSelector(this.el('gbq-lever'), { select: () => this.neutral(), shift: (direction) => this.tap(direction) });
    this.pedal = new Pedal(this.el('gbq-pedal-col'), { setThrottle: (value) => (this.throttle = value), press: () => void this.pressThrottle() });
    this.el('gbq-shift-rpm').textContent = num(this.shiftRpm);
    this.listen();
    ctx.keys.bind(
      KEY_CONTEXT,
      sequentialKeys({
        gas: (on) => this.pedal.holdKey(on),
        shift: (direction) => this.tap(direction),
        neutral: () => this.neutral(),
        brake: (on) => (this.brakeKey = on),
        ignition: () => void this.toggleIgnition(),
        mute: () => this.ignition.toggleMute(),
      }),
    );
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measureTools()).observe(slots.tools.parent);
    this.newRig();
    this.showPage();
    this.present();
  }

  enter(_route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it.
    if (from === null) this.explode = 0;
    this.ctx.tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    if (this.away) this.resume();
    if (from === null) this.ctx.time.refresh();
    this.showTitle();
  }

  /** What the page says of itself in the shared TitleBlock: its name and line and its demonstration. */
  private showTitle(): void {
    if (this.away) return;
    // One step whose words follow the run (demoCaption, demo.ts); Again rides the run from its start.
    const page = this;
    this.ctx.demos.offer([
      {
        id: DEMO_ID,
        title: demoTitle('sequential', DEMO_ID),
        get steps() {
          return [page.caption];
        },
        run: (_step, extra) => {
          // The chip that says when the bike is slowed down, under the words.
          const chip = document.createElement('span');
          chip.className = 'gbq-chip';
          extra.append(chip);
          this.speedChip = chip;
          if (this.demo) this.startRun();
          else this.setDemo(true);
        },
        close: () => this.setDemo(false),
      },
    ]);
    this.ctx.title.set({ title: t('Кулачкова коробка'), sub: this.sub, actions: [figuresAction(this.ctx.panels, BOTH_PANELS)] });
  }

  leave(): void {
    this.away = true;
    const drive = this.drive;
    drive.lock(null);
    drive.setPedal(0);
    drive.stop();
    this.engineOn = false;
    this.ignition.show(false);
    this.pedal.reset();
    // A brake held as the visitor leaves comes up on another page: it must not be down on coming back.
    this.brakeKey = false;
    this.ctx.keys.use([]);
    this.ctx.time.clock(null);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.model = null;
    for (const [el, was] of this.lent) {
      if (was.text !== undefined) el.textContent = was.text;
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
    const root = document.documentElement.style;
    if (this.toolsHBefore) root.setProperty('--tools-h', this.toolsHBefore);
    else root.removeProperty('--tools-h');
  }

  layout({ width }: Viewport): PanelSizes {
    const narrow = width < 1500;
    return { right: narrow ? 340 : 380, left: narrow ? 330 : 370, dash: this.ctx.slots.dash.parent.offsetHeight, rightLabel: t('Про коробку') };
  }

  time(): TimeCapabilities {
    return { modes: ['slowdown', 'real'], slowdown: SLOWDOWN };
  }

  // ---- The page ----

  private measureTools(): void {
    if (this.away) return;
    const row = this.ctx.slots.tools.parent;
    if (!row.offsetHeight) return;
    const style = getComputedStyle(row);
    const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
    document.documentElement.style.setProperty('--tools-h', `${Math.round(row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
  }

  private resume(): void {
    this.away = false;
    this.drive.setEngine(this.engine);
    this.present();
  }

  private newRig(): void {
    this.rig = bikeRig(this.bd);
    const core = this.rig.load.spec.drivetrain;
    this.memberMap = this.bd.box.members.map((id) => memberIndex(core, id));
    this.angles = new Float64Array(this.memberMap.length);
    this.frameState.angles = this.angles;
    this.samples = [];
    this.sampleCount = 0;
    this.nextSample = 0;
    this.lastShiftAt = -1;
    this.upshift = null;
    this.chartCount = -1;
    this.last = 0;
    // A moment at idle in neutral, so the engine has settled when the page shows.
    for (let t = 0; t < 0.3; t += this.rig.dt) this.rig.sim.step(this.rig.dt);
  }

  private showPage(): void {
    const record = this.page.base;
    const bd = this.bd;
    const facts = engineFacts(bd.bike.engine);
    const engineName = facts?.name ?? this.engine.spec.example;
    const href = `#/engines/${bd.bike.engine}`;
    this.sub = t('{gearbox} · мотоцикл {bike} · {engine}', {
      gearbox: record.name,
      bike: bd.bike.name,
      engine: `<a href="${href}">${t('двигун {name}, {hp} к.с.', { name: engineName, hp: num(facts?.powerHp ?? 0, 1) })}</a>`,
    });
    const ratios = bd.box.states.filter((s) => s.kind === 'gear').map((s) => Math.abs(s.ratio!));
    this.el('gbq-article').innerHTML = sequentialArticleHtml({
      page: this.page,
      desc: bd.desc,
      bike: bd.bike,
      ratios,
      primary: primaryRatio(bd.desc),
      chain: chainRatio(bd.bike),
      kmhAtLimit: ratios.map((r) => kmhAt(bd, bd.map.limitRpm, r)),
      limitRpm: bd.map.limitRpm,
      engine: { href, name: engineName, powerHp: facts?.powerHp ?? null },
      modelVmaxKmh: this.vmax,
    });
  }

  private present(): void {
    const { panels, stage, time } = this.ctx;
    // The shared frame names the panels: 'About the transmission' on the right, 'Performance' on the left.
    panels.frame(ownPageFrame());
    this.lend('#panel-toggle-closed', t('Про коробку'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: t('Кулачкова коробка') });
    this.fitScaleBefore = stage.fitScale;
    this.toolsHBefore = document.documentElement.style.getPropertyValue('--tools-h');
    this.measureTools();
    this.buildModel();
    const small = window.innerWidth <= PHONE;
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    panels.relayout();
    time.refresh();
    this.ctx.keys.use([KEY_CONTEXT]);
    this.chartCount = -1;
    this.last = 0;
    this.showTitle();
  }

  private buildModel(): void {
    const bike = this.bd.bike;
    const model = new SequentialModel(this.bd.box, this.bd.desc, { quality: window.innerWidth <= PHONE ? 'low' : 'high', sprocketTeeth: bike.chain.front });
    this.ctx.stage.setModel(model, { home: HOME, fitScale: window.innerWidth <= PHONE ? FIT_PHONE : FIT });
    this.model = model;
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
  }

  // ---- Controls ----

  /** A tap of the lever by the visitor: the scripted rider lets go. */
  private tap(dir: number): void {
    this.stopAuto();
    const r = this.rig;
    const c = r.load.control;
    const before = c.name;
    if (c.shift(dir, r.load.solver)) this.noteTap(before);
    else if (c.refusedRpm > 0) this.noteRefused(this.bd.desc.drum[drumNext(this.bd.desc.drum, c.detent, dir)]!, c.refusedRpm);
  }

  /** A tap the control refused because the lower gear would over-rev the engine: a note on the dash for a moment. */
  private noteRefused(gear: string, rpm: number): void {
    this.refusedUntil = performance.now() + REFUSED_S * 1000;
    const el = this.el('gbq-refused');
    el.textContent = t('понад межу: {rpm} об/хв', { rpm: num(Math.round(rpm / 100) * 100) });
    el.title = t('На {gear}-й двигун крутився б {rpm} об/хв, а його межа {limit}. Справжній барабан пустив би, але двигун такого не витримав би.', {
      gear,
      rpm: num(Math.round(rpm / 100) * 100),
      limit: num(this.bd.map.limitRpm),
    });
  }

  private neutral(): void {
    this.stopAuto();
    this.rig.load.control.neutral(this.rig.load.solver);
  }

  private noteTap(from: string): void {
    const c = this.rig.load.control;
    this.lastShiftAt = this.rig.load.time;
    if (c.phase === 'cut') this.upshift = { t: this.rig.load.time, from, rpm: this.rig.sim.rpm, cutS: 0 };
  }

  private stopAuto(): void {
    if (!this.auto) return;
    this.auto = false;
    this.pedal.reset();
    this.throttle = 0;
    if (this.demo) this.ctx.demos.open(null);
  }

  private startRun(): void {
    this.newRig();
    this.auto = true;
    const r = this.rig;
    r.load.control.shift(-1, r.load.solver);
    this.lastShiftAt = r.load.time;
  }

  private listen(): void {
    const { view } = this.ctx;
    view.onChange((mode) => {
      if (!this.away) this.model?.setView(mode);
    });
    this.el('gbq-neutral').addEventListener('click', () => this.neutral());
    this.el('gbq-run').addEventListener('click', () => this.startRun());
    this.el('gbq-reset').addEventListener('click', () => {
      this.stopAuto();
      this.newRig();
    });
    this.el<HTMLInputElement>('gbq-glow').addEventListener('change', (event) => {
      this.glow = (event.target as HTMLInputElement).checked;
    });
    this.el('gbq-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.ctx.demos.open(DEMO_ID);
    });
  }

  private setDemo(on: boolean): void {
    if (on === this.demo) return;
    this.demo = on;
    // The card's words come with the next frame.
    this.caption = { title: '', text: '' };
    if (!on) this.speedChip = null;
    if (on) this.startRun();
    else if (this.auto) {
      this.auto = false;
      this.throttle = 0;
    }
  }

  private syncSound(): void {
    this.drive.setVolume(this.volume, this.muted);
    this.ignition.setMuted(this.muted);
  }

  private async pressThrottle(): Promise<void> {
    this.stopAuto();
    if (!this.engineOn) await this.toggleIgnition();
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
    if (this.engineOn) {
      this.engineOn = false;
      drive.lock(null);
      drive.setPedal(0);
      drive.stop();
      this.ignition.show(false);
      return;
    }
    this.engineOn = true;
    this.ignition.show(true);
    drive.lock(Math.max(this.engine.spec.idleRpm, this.rig.sim.rpm));
    await drive.ensureAudio();
    if (!this.engineOn) return;
    drive.start();
  }

  // ---- Frame ----

  frame(dt: number, now: number): void {
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    this.pedal.frame(dt);
    // The bike runs by the wall clock (the shell clips its dt to 0.1 s, a slow renderer would slow the bike).
    const wall = this.last ? Math.min(MAX_FRAME_S, (now - this.last) / 1000) : Math.min(dt, MAX_FRAME_S);
    this.last = now;
    const factor = time.mode === 'slowdown' ? time.factor : 1;
    const c = this.rig.load.control;
    this.stirred ||= !time.calm || this.auto || this.engineOn || this.brakeKey || this.throttle > 0 || c.busy;
    if (!frozen && this.stirred) this.ride(wall * factor);
    this.draw();
    time.clock(this.rig.load.time);
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  /** Steps the bike on by `seconds` of its own time (less around a shift in the demonstration). */
  private ride(seconds: number): void {
    const r = this.rig;
    const { sim, load, dt } = r;
    const c = load.control;
    const s = load.solver;
    // Wall time owed to the bike: a slowed step may cost more than one frame gives, so the rest carries over.
    this.owed = Math.min(MAX_FRAME_S, this.owed + seconds);
    for (;;) {
      const slow = this.demo && (c.busy || c.cut || load.time - this.lastShiftAt < DEMO_AFTER_S + 0.05);
      // A slowed step costs 25 times the wall time it simulates.
      const cost = slow ? dt / DEMO_SLOW : dt;
      if (this.owed < cost) break;
      this.owed -= cost;
      if (this.auto) {
        const top = this.bd.desc.drum[this.bd.desc.drum.length - 1]!;
        sim.pedal = c.busy && c.name === 'N' ? 0 : 1;
        if (!c.busy && c.phase === 'ready' && c.name !== 'N' && c.name !== top && sim.rpm >= this.shiftRpm) {
          const from = c.name;
          if (c.shift(1, s)) this.noteTap(from);
        }
      } else {
        sim.pedal = this.throttle;
      }
      c.brake = this.brakeKey ? 1 : 0;
      sim.step(dt);
      if (this.upshift) {
        if (c.cut) this.upshift.cutS += dt;
        else if (!c.busy && load.time - this.upshift.t > 0.15) {
          const u = this.upshift;
          this.shiftNote = t('{from}→{to}: відсічка {ms} мс, {before} → {after} об/хв', { from: u.from, to: c.name, ms: num(u.cutS * 1000), before: num(u.rpm), after: num(sim.rpm) });
          this.upshift = null;
        }
      }
      if (load.time >= this.nextSample) {
        this.samples.push({ t: load.time, kmh: load.speed * 3.6, rpm: sim.rpm, gear: c.gearIn(s), drum: c.drum, cut: c.cut, clutch: c.clamp });
        this.sampleCount += 1;
        this.nextSample = load.time + SAMPLE_S;
        while (this.samples.length && this.samples[0]!.t < load.time - CHART_S) this.samples.shift();
      }
    }
    const kmh = load.speed * 3.6;
    const floored = sim.pedal >= VMAX_PEDAL && c.brake === 0;
    if (floored && c.name === this.bd.desc.drum[this.bd.desc.drum.length - 1] && !c.busy && this.samples.length > 50) {
      const back = this.samples[Math.max(0, this.samples.length - 50)]!;
      // Steady in top gear on a floored throttle: the speed changed by under 0.2 km/h over the last second. Only a
      // higher steady speed replaces the one shown, so a run that has not settled yet cannot lower it.
      if (Math.abs(kmh - back.kmh) < VMAX_STEADY_KMH && kmh > 60 && (this.vmax === null || kmh > this.vmax + 0.5)) {
        this.vmax = kmh;
        const el = this.root.querySelector<HTMLElement>('#gbq-vmax');
        if (el && this.bd.bike.published.vmaxKmh !== null) el.textContent = vmaxNote(this.bd.bike.published.vmaxKmh, Math.round(kmh));
      }
    }
  }

  private draw(): void {
    const r = this.rig;
    const { sim, load } = r;
    const c = load.control;
    const s = load.solver;
    for (let i = 0; i < this.memberMap.length; i++) this.angles[i] = s.memberAngle(this.memberMap[i]!);
    const f = this.frameState;
    f.crank = load.crankAngle;
    f.drum = c.drum;
    const gearIn = c.gearIn(s);
    f.glow = this.glow && gearIn !== 'N' && s.state[c.spec.clutch] === LOCKED && !c.cut ? Math.min(1, 0.3 + sim.pedal) : 0;
    f.path = gearIn === 'N' ? null : gearIn;
    this.model?.update(f);
    this.tacho.update(sim.rpm, false);
    if (this.engineOn) {
      const drive = this.drive;
      drive.setPedal(c.cut ? 0 : sim.pedal);
      drive.lock(Math.max(this.engine.spec.idleRpm, sim.rpm));
    }
    const kmh = load.speed * 3.6;
    this.lever.set(c.busy ? `${c.name}→${c.spec.detents[c.target]!.name}` : c.name);
    this.set('gbq-kmh', num(kmh));
    this.el('gbq-cut').hidden = !c.cut;
    this.el('gbq-refused').hidden = performance.now() > this.refusedUntil;
    const turn = this.model ? this.model.turnAt(c.drum) : c.drum;
    this.set('gbq-drum', t('{name}, поворот {deg}°', { name: c.busy ? `${c.name}→${c.spec.detents[c.target]!.name}` : c.name, deg: num(turn * 60) }));
    this.set('gbq-clutch', s.state[c.spec.clutch] === LOCKED ? t('тримає') : c.clamp <= 0 ? t('вичавлене') : t('ковзає, {rpm} об/хв', { rpm: num(Math.abs(s.slip[c.spec.clutch]!) * RPM * c.spec.primary) }));
    const knock = load.knocks[load.knocks.length - 1];
    this.set('gbq-knock', knock ? t('{gear}-а: Δω {rpm} об/хв, {j} Дж', { gear: knock.gear, rpm: num(knock.slip * RPM), j: num(knock.energyJ, 2) }) : '—');
    this.set('gbq-shift', this.shiftNote || '—');
    if (this.demo) {
      const cap = demoCaption({ control: c, solver: s, rpm: sim.rpm, kmh, knock, shiftRpm: this.shiftRpm, recentKnock: knock !== undefined && load.time - knock.t < 0.4 });
      if (cap.title !== this.caption.title || cap.text !== this.caption.text) {
        this.caption = cap;
        this.ctx.demos.follow(0, cap);
      }
      const slow = c.busy || c.cut || load.time - this.lastShiftAt < DEMO_AFTER_S + 0.05;
      const chip = slow ? t('уповільнено ×{k}', { k: num(1 / DEMO_SLOW) }) : '';
      if (this.speedChip && this.speedChip.textContent !== chip) this.speedChip.textContent = chip;
    }
    const count = this.sampleCount;
    if (count !== this.chartCount && (count - this.chartCount >= 5 || this.chartCount < 0)) {
      this.chartCount = count;
      this.el('gbq-chart').innerHTML = rideChartSvg(this.samples, CHART_S, Math.ceil(this.bd.map.limitRpm / 2000) * 2000);
    }
  }

  // ---- Helpers ----

  private set(id: string, text: string): void {
    if (this.shown[id] === text) return;
    this.shown[id] = text;
    this.el(id).textContent = text;
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  private lend(selector: string, text: string): void {
    const el = this.ctx.slots.root.querySelector<HTMLElement>(selector);
    if (!el) return;
    const was = this.lent.get(el) ?? {};
    if (was.text === undefined) was.text = el.textContent ?? '';
    this.lent.set(el, was);
    el.textContent = text;
  }

  private lendHidden(selector: string, hidden: boolean): void {
    const el = this.ctx.slots.root.querySelector<HTMLElement>(selector);
    if (!el) return;
    const was = this.lent.get(el) ?? {};
    if (was.hidden === undefined) was.hidden = el.hidden === true;
    this.lent.set(el, was);
    el.hidden = hidden;
  }
}
