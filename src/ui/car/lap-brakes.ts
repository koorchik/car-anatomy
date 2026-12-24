// The strip of the discs' temperature under the car's lap (stage B7b): the front and the rear disc along the circuit, on
// the first lap from cold as a dashed line and on the eighth in a row as a full one, and where the car is now. The same
// worker as the scene 'Heat' works the laps out (heat-runner.ts), after the lap itself is here, so nothing waits for it.
// A car whose brakes the site has no record of has no strip.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DISC_AXLE } from '../../scene/palette.ts';
import type { BrakeRecord } from '../../brakes/record.ts';
import { PEDAL_MAX } from '../../brakes/pedal.ts';
import { brakesOf } from '../../data/brake-records.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { HeatRunner } from '../brakes/heat-runner.ts';
import { discAt, HOT_LAP, lapDiscs, lapDiscsRequest, type LapDiscs } from './lap-discs.ts';
import type { CarId } from '../../data/ids.ts';

const DIM = 'rgba(236, 230, 214, 0.6)';
const RULE = 'rgba(236, 230, 214, 0.16)';
const PLATE = '#0e2a33';
const { front: FRONT, rear: REAR } = DISC_AXLE;
/** Room for the scale's numbers on the left and for the discs' names on the right, px. */
const LEFT = 30;
const RIGHT = 36;
const PAD = 7;
/** Less than this is no loss, s. */
const LOST = 0.005;

const formats = [0, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: number): string => formats[0]!.format(v);

export class LapBrakes {
  /** The dash's column. */
  readonly column: HTMLElement;
  /** What the strip shows in words, for the panel. */
  onWords: (text: string) => void = () => {};
  private readonly runner = new HeatRunner();
  private readonly canvas: HTMLCanvasElement;
  private readonly c: CanvasRenderingContext2D;
  private readonly layer = document.createElement('canvas');
  private readonly readout: HTMLElement;
  private asked = '';
  private lengthM = 1;
  private discs: LapDiscs | null = null;
  private w = 0;
  private h = 0;
  private drawnAt = NaN;

  constructor(onSeek: (s: number) => void) {
    this.column = document.createElement('section');
    this.column.className = 'dash-col car-lap-box car-lap-brakes';
    this.column.id = 'car-lap-brakes';
    this.column.hidden = true;
    this.column.innerHTML = `<h4>${t('Гальмівні диски, {n}-ме коло поспіль', { n: HOT_LAP })}</h4>
      <div class="car-lap-canvas"><canvas role="img" aria-label="${t('Температура передніх і задніх дисків уздовж кола')}"></canvas></div>
      <p class="car-lap-readout" id="car-lap-discs"></p>`;
    this.canvas = this.column.querySelector('canvas')!;
    this.c = this.canvas.getContext('2d')!;
    this.readout = this.column.querySelector('p')!;
    this.canvas.addEventListener('click', (e) => {
      const box = this.canvas.getBoundingClientRect();
      const share = (e.clientX - box.left - LEFT) / Math.max(1, box.width - LEFT - RIGHT);
      if (this.discs) onSeek(Math.min(1, Math.max(0, share)) * this.lengthM);
    });
  }

  /** The car whose lap is shown, its tyres and the circuit's length; null puts the strip away. */
  setLap(lap: { car: CarId; tyre: TyreId; lengthM: number } | null): void {
    const request = lap && lapDiscsRequest(lap.car, lap.tyre);
    this.column.hidden = !request;
    const key = request ? JSON.stringify(request) : '';
    if (key === this.asked) return;
    this.asked = key;
    this.discs = null;
    this.onWords('');
    this.draw();
    if (!lap || !request) {
      this.runner.forget('now');
      return;
    }
    this.lengthM = lap.lengthM;
    this.readout.textContent = t('Рахую нагрів…');
    this.runner.ask('now', request, (record, whole) => {
      if (!whole || this.asked !== key) return;
      this.discs = lapDiscs(record, this.lengthM);
      this.onWords(discsText(this.discs, brakesOf(lap.car)));
      this.draw();
    });
  }

  resize(): void {
    const { clientWidth, clientHeight } = this.canvas.parentElement!;
    if (clientWidth < 2 || clientHeight < 2) return;
    [this.w, this.h] = [clientWidth, clientHeight];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const el of [this.canvas, this.layer]) {
      el.width = Math.round(this.w * dpr);
      el.height = Math.round(this.h * dpr);
    }
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.draw();
  }

  /** The figures at `s` metres past the start: a few times a second. */
  write(s: number): void {
    const { discs } = this;
    if (!discs) return;
    const text = t('Спереду {f} °C, ззаду {r} °C', { f: num(discAt(discs.hot.front, discs, s)), r: num(discAt(discs.hot.rear, discs, s)) });
    if (this.readout.textContent !== text) this.readout.textContent = text;
  }

  /** The car at `s` metres past the start. */
  move(s: number): void {
    const { discs, c, w, h } = this;
    if (s === this.drawnAt || this.column.hidden || w === 0) return;
    this.drawnAt = s;
    const dpr = this.canvas.width / w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.drawImage(this.layer, 0, 0, w, h);
    if (!discs) return;
    const x = this.x(s);
    c.strokeStyle = DIM;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, PAD);
    c.lineTo(x, h - PAD);
    c.stroke();
    this.dot(x, discAt(discs.hot.rear, discs, s), REAR);
    this.dot(x, discAt(discs.hot.front, discs, s), FRONT);
  }

  private dot(x: number, celsius: number, color: string): void {
    const { c } = this;
    c.beginPath();
    c.arc(x, this.y(celsius), 4, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = PLATE;
    c.lineWidth = 1.5;
    c.stroke();
  }

  private readonly x = (s: number): number => LEFT + (s / this.lengthM) * (this.w - LEFT - RIGHT);
  private readonly y = (celsius: number): number => this.h - PAD - (celsius / this.top) * (this.h - 2 * PAD);

  /** The scale ends at a whole hundred over the hottest. */
  private get top(): number {
    return this.discs ? Math.ceil((this.discs.topC + 20) / 100) * 100 : 100;
  }

  /** What stands still under the car: the scale and the four curves. */
  private draw(): void {
    this.drawnAt = NaN;
    const { discs, w, h, top } = this;
    if (w === 0) return;
    const c = this.layer.getContext('2d')!;
    const dpr = this.layer.width / w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (!discs) {
      this.move(0);
      return;
    }
    c.font = '11px Fira Sans, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    const each = top > 500 ? 200 : 100;
    for (let celsius = 0; celsius <= top; celsius += each) {
      const y = this.y(celsius);
      c.strokeStyle = RULE;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(LEFT, y);
      c.lineTo(w - RIGHT, y);
      c.stroke();
      c.fillStyle = DIM;
      c.fillText(num(celsius), LEFT - 5, y);
    }
    const line = (curve: Float32Array, color: string, dash: number[], width: number): void => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.beginPath();
      for (let i = 0; i < curve.length; i++) c.lineTo(this.x(Math.min(this.lengthM, i * discs.everyM)), this.y(curve[i]!));
      c.stroke();
      c.setLineDash([]);
    };
    c.globalAlpha = 0.6;
    line(discs.cold.rear, REAR, [3, 3], 1.2);
    line(discs.cold.front, FRONT, [3, 3], 1.2);
    c.globalAlpha = 1;
    line(discs.hot.rear, REAR, [], 2);
    line(discs.hot.front, FRONT, [], 2);
    c.textAlign = 'left';
    const name = (curve: Float32Array, text: string, color: string): void => {
      c.fillStyle = color;
      c.fillText(text, w - RIGHT + 5, this.y(curve.at(-1)!));
    };
    name(discs.hot.front, t('перед'), FRONT);
    name(discs.hot.rear, t('зад'), REAR);
    // The dashed lines are one lap: named once, between the two ends of it.
    c.fillStyle = DIM;
    c.fillText(t('1-ше'), w - RIGHT + 5, (this.y(discs.cold.front.at(-1)!) + this.y(discs.cold.rear.at(-1)!)) / 2);
  }
}

/** The strip in a sentence or two, which discs they are, and what the heat costs the lap. */
export function discsText(discs: LapDiscs, record: Pick<BrakeRecord, 'spec' | 'options'> | undefined): string {
  const { cold, hot, pedalN, lostS } = discs;
  const most = (curve: Float32Array): string => num(Math.max(...curve));
  const heat = t('Гальмівні диски: на першому колі передні нагріваються до {a} °C, а на {n}-му поспіль — до {b} °C, задні — до {c} °C.', {
    a: most(cold.front), n: HOT_LAP, b: most(hot.front), c: most(hot.rear),
  });
  const cost =
    lostS < LOST
      ? t('На педаль досить тиснути з силою {f} Н, а можна й {max}, тож на час кола нагрів не впливає.', { f: num(pedalN), max: num(PEDAL_MAX) })
      : t('Гальма слабшають, і таке коло на {s} с довше за перше. Тут авто їде перше коло.', { s: formats[1]!.format(lostS) });
  const front = record?.spec.front;
  const optional = front?.kind === 'disc' && front.material === 'carbon-ceramic' && record!.options.some(({ spec }) => spec.front.kind === 'disc' && spec.front.material === 'iron');
  const which = optional ? `${t('На цьому авто стоять керамічні диски PCCB. Це опція, а стандартні чавунні можна вибрати в сцені «Нагрів» розділу «Гальма».')} ` : '';
  return `${heat} ${which}${cost} ${t('Це оцінка моделі без повітроводів до гальм: таких вимірів ніхто не опублікував.')}`;
}
