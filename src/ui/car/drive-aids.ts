// The stability and the traction control of the drive (brakes plan, stage BE4), in the brakes' column: their switch with
// the lamp of a real dash in it, which blinks while they work and stays lit once they are switched off, and a line that
// says what they do now. The wheel they brake is lit in the 3D (wheel-lights.ts). What they do is the load's
// (vehicle-frame.ts, brakes.aids); this only shows it. A car that never had them says so.

import type { Drive } from '../../audio/drive.ts';
import type { AidsFrame } from '../../brakes/aids.ts';
import { plural, t } from '../../i18n/t.ts';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import { WheelLights } from '../../scene/car/wheel-lights.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';

/** What was done so lately, s of the car's time, still shows: an intervention may be over between two pictures. */
const LAMP_S = 0.4;
const WHEEL_S = 0.12;

/** Whether the car on the road has them: 'none' for one whose brakes are written down without. */
export type AidsOf = 'has' | 'none';

const wheelName = (w: number): string => [t('переднє ліве'), t('переднє праве'), t('заднє ліве'), t('заднє праве')][w]!;

/** Whether the lamp blinks. */
export function works({ on, braked, cut }: AidsFrame): boolean {
  let since: number = cut;
  for (let w = 0; w < WHEELS; w++) since = Math.min(since, braked[w]!);
  return on && since < LAMP_S;
}

/** The line under the switch. Pure, so the test reads every state of it. */
export function aidsText(a: AidsFrame): string {
  if (!a.on) return t('ESP вимкнено');
  if (a.asleep) return t('ESP не втручається в заїзд');
  if (works(a)) {
    const wheel = a.braked.reduce((last, since, w) => (since < a.braked[last]! ? w : last), 0);
    const cuts = a.cut < LAMP_S;
    if (a.braked[wheel]! >= LAMP_S) return t('ESP стримує двигун');
    return cuts ? t('ESP стримує {wheel} і двигун', { wheel: wheelName(wheel) }) : t('ESP гальмує {wheel}', { wheel: wheelName(wheel) });
  }
  // Said where a phone shows it too: the switch's tooltip does not reach a finger.
  if (!a.count) return t('Проста ESP моделі напоготові');
  const n = String(a.count);
  return plural(a.count, { one: t('ESP спрацювала {n} раз', { n }), few: t('ESP спрацювала {n} рази', { n }), many: t('ESP спрацювала {n} разів', { n }) });
}

/** The lamp: a car from behind and the traces of its skid. */
const LAMP = `<svg class="esp-lamp" viewBox="0 0 24 20" aria-hidden="true"><path d="M7 2h10l2 5v5H5V7z M7.5 7h9 M7 12v2 M17 12v2 M9 15c-3 1-1 2-3 4 M17 15c-3 1-1 2-3 4" /></svg>`;

export class DriveAids {
  readonly button: HTMLButtonElement;
  readonly line: HTMLElement;
  /** The lamp alone, for a phone's first screen of the dash: this column is past its edge there. */
  readonly lamp: HTMLElement;
  private readonly drive: () => Drive | null;
  private on = true;
  private has = false;
  private lights: WheelLights | null = null;
  private readonly lit = new Array<boolean>(WHEELS).fill(false);
  private shown = '';

  constructor(drive: () => Drive | null) {
    this.drive = drive;
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'btn brake-cold esp-switch';
    this.button.title = t('Стабілізація руху й протибуксовна система: вимкни й порівняй. Лампа блимає, коли вони працюють, і світиться, коли їх вимкнено. Це проста ESP нашої моделі, а не система цього авто.');
    this.button.innerHTML = `${LAMP}<span>ESP</span>`;
    this.button.addEventListener('click', () => {
      this.on = !this.on;
      this.resend();
    });
    this.line = document.createElement('p');
    this.line.className = 'brake-line';
    this.lamp = document.createElement('span');
    this.lamp.className = 'esp-tell';
    this.lamp.setAttribute('aria-hidden', 'true');
    this.lamp.innerHTML = LAMP;
  }

  /** The car on the road; null puts everything away. `ready`: a ready car and not a build with brakes of its own. */
  setCar(of: AidsOf | null, model: CarAssembly | null = null, ready = true): void {
    this.lights?.dispose();
    this.has = of === 'has';
    this.lights = this.has && model ? new WheelLights(model.chassisModel) : null;
    this.button.hidden = !this.has;
    this.lamp.hidden = !this.has;
    this.light(false);
    this.write(of === 'none' ? (ready ? t('ESP на цьому авто не було') : t('У цих гальмах ESP немає')) : '');
    this.resend();
  }

  /** The visitor's switch again, for a new load of the same car. */
  resend(): void {
    this.button.setAttribute('aria-pressed', String(this.on));
    this.button.classList.toggle('off', !this.on);
    this.lamp.classList.toggle('off', !this.on);
    if (this.has) this.drive()?.loadCommand({ kind: 'vehicle', action: 'esp', on: this.on });
  }

  /** Every frame: the lamp and the wheels, with `spare` draws left for their light. */
  frame(a: AidsFrame | undefined, spare: number): void {
    if (!a || !this.has) return;
    this.light(works(a));
    for (let w = 0; w < WHEELS; w++) this.lit[w] = a.braked[w]! < WHEEL_S;
    this.lights?.show(this.lit, spare);
  }

  private light(on: boolean): void {
    this.button.classList.toggle('works', on);
    this.lamp.classList.toggle('works', on);
  }

  /** The line, as often as the column's figures are drawn. */
  tell(a: AidsFrame | undefined): void {
    if (a && this.has) this.write(aidsText(a));
  }

  private write(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    this.line.textContent = text;
  }
}
