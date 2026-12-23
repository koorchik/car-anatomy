// The oil in the sump, live (stage C6b; the whole-car plan, «the drive live», item 4): the oil page's physics stepped
// every 10 ms of the drive's clock from the car's accelerations and the body's lean (LiveOilFeed, bodyFelt), drawn as
// the gallery's pressure on the oil page's gauge and the pan cut across and along the car, its surface tilting and
// sloshing as the car brakes and turns. The build's own engine, sump and oil, as the car builder runs them on the lap
// (oilAndWearSteps). A rotary engine has no oil model, and the instrument says so.

import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { buildersRule } from '../../lubrication/bearings.ts';
import { bodyFelt, LiveOilFeed, type Accel3, type LiveOilPoint } from '../../lubrication/live.ts';
import { LubeRunner, newOilSample, type LiveOil } from '../../lubrication/run.ts';
import { setupFor } from '../../lubrication/scenario.ts';
import { FLUID } from '../../scene/palette.ts';
import { CrankRpm, MetresPerS2, Seconds, type BarGauge, type Milliseconds, type Radians } from '../../shared/units.ts';
import { RELIEF_BAR, reliefBarOf } from '../../systems/oil.ts';
import type { EngineMount } from '../../vehicle/vehicle.ts';
import { PressureGauge } from '../sump/gauges.ts';

/** Real milliseconds between two drawings of the instrument. */
const DRAW_EVERY_MS = 50;
/** The instruments' sizes, CSS px. */
const GAUGE = { w: 96, h: 84 };
const PAN = { w: 150, h: 84 };

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.55)';
const RULE = 'rgba(236, 230, 214, 0.35)';
const RED = '#ff5a3c';

const FORMATS = [0, 1].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));

/** The surface's slopes in the car's frame from the engine's (y = h + sX·X + sZ·Z, mount.ts carToEngine). */
export function carSlopes(mount: EngineMount, sX: number, sZ: number, out: { along: number; across: number }): { along: number; across: number } {
  switch (mount.front) {
    case 'forward':
      out.along = sZ;
      out.across = sX;
      break;
    case 'rearward':
      out.along = -sZ;
      out.across = -sX;
      break;
    case 'right':
      out.along = sX;
      out.across = -sZ;
      break;
    case 'left':
      out.along = -sX;
      out.across = sZ;
      break;
  }
  return out;
}

/** The pan cut across the car (seen from behind) and along it (seen from the left, the front to the right). */
class PanSections {
  readonly element = document.createElement('canvas');
  private readonly ctx = this.element.getContext('2d')!;

  constructor() {
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', t('Олива в піддоні: переріз поперек авто й уздовж'));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.element.width = Math.round(PAN.w * dpr);
    this.element.height = Math.round(PAN.h * dpr);
    this.element.style.width = `${PAN.w}px`;
    this.element.style.height = `${PAN.h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * `across`: the surface's rise per metre to the car's left; `along`: per metre forward. A schematic pan, the oil at
   * its middle height at rest; `starved`: the pickup draws air.
   */
  draw(across: number, along: number, starved: boolean): void {
    const c = this.ctx;
    c.clearRect(0, 0, PAN.w, PAN.h);
    const w = (PAN.w - 18) / 2;
    const h = PAN.h - 22;
    // From behind the car's right is the screen's right, so the surface rises to the left by `across`; from the left
    // side the front is to the right and the surface rises forward by `along`.
    this.section(6, w, h, -across, starved, t('поперек'));
    this.section(12 + w, w, h, along, starved, t('уздовж'));
  }

  private section(x0: number, w: number, h: number, rise: number, starved: boolean, label: string): void {
    const c = this.ctx;
    const top = 4;
    const bottom = top + h;
    const mid = top + h * 0.55;
    const k = Math.max(-1.5, Math.min(1.5, rise));
    const cx = x0 + w / 2;
    c.save();
    c.beginPath();
    c.moveTo(x0, top);
    c.lineTo(x0, bottom - 8);
    c.quadraticCurveTo(x0, bottom, x0 + 8, bottom);
    c.lineTo(x0 + w - 8, bottom);
    c.quadraticCurveTo(x0 + w, bottom, x0 + w, bottom - 8);
    c.lineTo(x0 + w, top);
    c.strokeStyle = RULE;
    c.lineWidth = 1.5;
    c.stroke();
    c.clip();
    // The oil under a surface through the middle at the slope (screen y grows down, so a rise to the right subtracts).
    c.beginPath();
    c.moveTo(x0 - 2, mid + k * (cx - x0 + 2));
    c.lineTo(x0 + w + 2, mid - k * (x0 + w + 2 - cx));
    c.lineTo(x0 + w + 2, bottom + 2);
    c.lineTo(x0 - 2, bottom + 2);
    c.closePath();
    c.fillStyle = FLUID.oil;
    c.globalAlpha = 0.85;
    c.fill();
    c.globalAlpha = 1;
    c.restore();
    // The pickup's bell near the floor, in the middle.
    c.fillStyle = starved ? RED : BONE;
    c.beginPath();
    c.arc(cx, bottom - 7, 3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = DIM;
    c.font = '10px Fira Sans, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillText(label, cx, bottom + 4);
  }
}

export class DriveOil {
  readonly element = document.createElement('div');
  private readonly gauge = new PressureGauge();
  private readonly pan = new PanSections();
  private readonly line = document.createElement('p');
  private feed: LiveOilFeed | null = null;
  private mount: EngineMount | null = null;
  private relief: BarGauge = RELIEF_BAR;
  private dry = false;
  private drawn = 0;
  private readonly point: LiveOilPoint = { time: Seconds(0), ...newOilSample() };
  private readonly felt: Accel3<'body'> = { ax: MetresPerS2(0), ay: MetresPerS2(0), av: MetresPerS2(0) };
  private readonly slopes = { along: 0, across: 0 };
  private shownLine = '';

  constructor() {
    this.element.className = 'drive-oil';
    const title = document.createElement('h4');
    title.textContent = t('Олива наживо');
    const row = document.createElement('div');
    row.className = 'drive-oil-row';
    this.gauge.resize(GAUGE.w, GAUGE.h);
    row.append(this.gauge.element, this.pan.element);
    this.line.className = 'drive-oil-line';
    this.element.append(title, row, this.line);
  }

  /** The oil of the build's engine, settled at rest; a rotary has none. */
  start(perf: CarPerformance): void {
    const engine = perf.engine;
    this.feed = null;
    this.drawn = 0;
    this.shownLine = '';
    if (engine.engine.isRotary) {
      this.line.textContent = t('Роторний двигун: модель оливи його не охоплює.');
      this.gauge.element.hidden = this.pan.element.hidden = true;
      return;
    }
    this.gauge.element.hidden = this.pan.element.hidden = false;
    const choice = { kind: engine.systems.sump, oilDeltaL: 0, accumulator: false, place: engine.systems.well?.place ?? 'middle' } as const;
    const setup = setupFor(engine.engine, engine.systems, perf.vehicle, choice);
    this.mount = setup.mount;
    this.dry = setup.kind === 'dry';
    const spec = engine.engine.spec;
    this.relief = reliefBarOf(spec);
    this.feed = new LiveOilFeed(new LubeRunner(setup, null, false));
  }

  stop(): void {
    this.feed = null;
  }

  /**
   * The car at simulation time `time`: its engine's speed and throttle, its accelerations forward and to the left,
   * and the body's roll and pitch from rest. Steps the oil; draws now and then.
   */
  frame(time: Seconds, rpm: CrankRpm, throttle: number, ax: MetresPerS2, ay: MetresPerS2, roll: Radians, pitch: Radians, nowMs: Milliseconds): void {
    const feed = this.feed;
    if (!feed) return;
    bodyFelt(ax, ay, MetresPerS2(0), roll, pitch, this.felt);
    const p = this.point;
    p.time = time;
    p.rpm = CrankRpm(Math.max(0, rpm));
    p.throttle = Math.min(1, Math.max(0, throttle));
    p.axF = this.felt.ax;
    p.ayF = this.felt.ay;
    p.avF = this.felt.av;
    feed.push(p);
    if (nowMs - this.drawn < DRAW_EVERY_MS) return;
    this.drawn = nowMs;
    this.draw(feed.now, rpm);
  }

  private draw(now: LiveOil, rpm: CrankRpm): void {
    this.gauge.draw(now.pressure, now.need, this.relief, buildersRule(CrankRpm(Math.max(0, rpm))), rpm > 0 ? '' : t('двигун стоїть'));
    const s = carSlopes(this.mount!, now.slopeX, now.slopeZ, this.slopes);
    const starved = now.pickupOil < 0.9;
    this.pan.draw(s.across, s.along, starved);
    const text = this.dry
      ? t('Сухий картер: у баку {l} л оливи', { l: FORMATS[1]!.format(Math.max(0, now.tankL)) })
      : starved
        ? t('Олива відходить від сітки забірника: насос хапає повітря')
        : t('Над сіткою забірника {mm} мм оливи', { mm: FORMATS[0]!.format(Math.max(0, now.immersion)) });
    if (text !== this.shownLine) {
      this.shownLine = text;
      this.line.textContent = text;
    }
  }
}
