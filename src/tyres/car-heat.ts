// The heat and the wear of the four tyres of a car that runs (docs/tyre-model.md): what stands between a car's
// wheel bus and TyreHeat. Whoever runs the tyre pass owns one: FreeCar, or VehicleStep for a chassis that leaves the pass
// to it. Three calls a step:
//
//   onRoad  after the chassis wrote the surfaces: each wheel's share of friction × what its temperature, tread and water do;
//   tyre    in the tyre pass: the wheel's own tyre, stiffer by its hot pressure and its worn tread;
//   after   after the body moved: the slip's work is gathered, and every 10 ms the heat, the tread and the shares step.
//
// The chassis' own surface share stays the friction at the temperature the type's figure belongs to, so with a tyre there
// the product is that share itself. Without one of these nothing is multiplied at all.
//
// It can stand switched off (the drive's «Tyres warm up», stage T5a): it then multiplies nothing and hands out the axle's
// own tyre, so the car goes bit for bit as one without it, and switched on it starts from cold, new tyres. The switch and
// the weather come by a command that only the thread that steps the car hears, so they are state too.
//
// The state is the temperatures, the treads, the shares, and the work of the 10 ms that are not over. What the tyres are
// made of follows from it, so a restored copy goes on bit for bit. Nothing allocates in a step: the audio worklet runs it.

import type { Celsius, Joules, MetresPerS, Millimetres, Newtons, Seconds, SquareMetres, Watts } from '../shared/units.ts';
import { SURFACE_IDS, type SurfaceId } from '../vehicle/surface.ts';
import { newTyreSlip, tyreSlip, type TyreSlip } from '../vehicle/tyre-slip.ts';
import type { Tyre } from '../vehicle/tyre.ts';
import type { AxleTyres } from '../vehicle/car-tyre.ts';
import { WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';
import { relativeToReference } from './friction.ts';
import { pressureStiffness, stiffenInto } from './size.ts';
import { TyreHeat, type HeatedTyre } from './thermal.ts';
import { dryShare, spinUpSpeed, type WetTyre } from './water.ts';
import { treadLost, treadWorn, wornDryPeak, wornOnSnow, wornStiffness } from './wear.ts';

/** The tyres and the weather, as plain data: it crosses to the audio thread. */
export interface CarHeatSpec {
  readonly front: HeatedTyre;
  readonly rear: HeatedTyre;
  readonly air: Celsius;
  readonly road: Celsius;
  /** What lies under each wheel, FL, FR, RL, RR; a dry road without. For the whole run: a load's 'road' command changes
   *  the chassis' friction alone, not this. */
  readonly surface?: readonly SurfaceId[];
  /** Water standing on a wet road; none without. */
  readonly water?: Millimetres;
  /** False: switched off until `weather` says otherwise; on without. */
  readonly on?: boolean;
}

/** What a page shows of the tyres, FL, FR, RL, RR (VehicleFrame.tyres). */
export interface CarHeatFrame {
  on: boolean;
  /** The temperature friction goes by, °C, and the gauge pressure now, bar. */
  readonly tread: Float64Array;
  readonly pressure: Float64Array;
  /** Friction over that at the temperature the type's figure belongs to. */
  readonly share: Float64Array;
}

/** The heat's own step. @source tyres/numerics */
export const HEAT_STEP_S = 0.01;
/** What the sum of a car's steps may miss it by. @source tyres/numerics */
const ROUNDING_S = 1e-9;

export class CarHeat {
  readonly heat: TyreHeat;
  readonly surface: SurfaceId[];
  private running: boolean;
  /** Tread that is left, mm. */
  readonly tread: Float64Array;
  /** What each wheel's friction is over the surface's at its reference. */
  readonly share = new Float64Array(WHEELS).fill(1);
  /** Each wheel's tyre as its pressure and tread make it; null where nobody turns the car by them. */
  private readonly tyres: readonly Tyre[] | null;
  private readonly made: AxleTyres | null;
  private readonly wheel: readonly HeatedTyre[];
  private readonly water: Millimetres;
  /** Each wheel's tyre as the water meets it, rewritten in the step. */
  private readonly wet: ReadonlyArray<{ -readonly [K in keyof WetTyre]: WetTyre[K] }>;
  private readonly slip: TyreSlip = newTyreSlip();
  private readonly work = new Float64Array(WHEELS);
  private readonly speed = new Float64Array(WHEELS);
  private elapsed = 0;

  /** `tyres`: the Magic Formula tyres of the axles, for a car that turns. */
  constructor(spec: CarHeatSpec, tyres: AxleTyres | null = null) {
    const { front, rear } = spec;
    this.wheel = [front, front, rear, rear];
    this.heat = new TyreHeat(this.wheel, spec.air, spec.road);
    this.surface = spec.surface ? [...spec.surface] : ['dry', 'dry', 'dry', 'dry'];
    this.water = spec.water ?? (0 as Millimetres);
    this.running = spec.on ?? true;
    this.tread = Float64Array.from(this.wheel, (tyre) => tyre.tread ?? tyre.rubber.tread);
    this.wet = this.wheel.map(({ rubber, width, pressure }, i) => ({ width, pressure, tread: this.tread[i]! as Millimetres, grooves: rubber.grooves }));
    this.made = tyres;
    this.tyres = tyres && this.wheel.map((_, i) => ({ ...tyres[i < 2 ? 0 : 1], set: { ...tyres[i < 2 ? 0 : 1].set } }));
    this.settle();
  }

  /** Whether the tyres warm, cool and wear now. */
  get on(): boolean {
    return this.running;
  }

  /** Shares and stiffnesses from the state as it stands. */
  private settle(): void {
    for (let i = 0; i < WHEELS; i++) {
      this.share[i] = this.shareOf(i);
      this.refit(i);
    }
  }

  /**
   * Switches the heat and sets the weather. The tyres stay as warm as they are while only the road changes; switched on,
   * or in other air, the car has cold and new ones: their cold pressure is the one set at that air.
   */
  weather(on: boolean, air: Celsius, road: Celsius): void {
    const { heat } = this;
    const fresh = (on && !this.running) || air !== heat.air;
    this.running = on;
    heat.road = road;
    if (!fresh) return;
    heat.chill(air);
    for (let i = 0; i < WHEELS; i++) this.tread[i] = this.wheel[i]!.tread ?? this.wheel[i]!.rubber.tread;
    this.work.fill(0);
    this.speed.fill(0);
    this.elapsed = 0;
    this.settle();
  }

  onRoad(bus: WheelBus): void {
    if (!this.running) return;
    for (let i = 0; i < WHEELS; i++) bus.surfaceMu[i]! *= this.share[i]!;
  }

  tyre(wheel: number): Tyre {
    return this.running ? this.tyres![wheel]! : this.made![wheel < 2 ? 0 : 1];
  }

  /** The wheels have turned: `bus` as the car's step left it. */
  after(bus: WheelBus, dt: number): void {
    if (!this.running) return;
    tyreSlip(bus, this.slip);
    for (let i = 0; i < WHEELS; i++) this.work[i]! += this.slip.powerW[i]! * dt;
    this.elapsed += dt;
    if (this.elapsed < HEAT_STEP_S - ROUNDING_S) return;
    const { elapsed } = this;
    for (let i = 0; i < WHEELS; i++) {
      const vx = bus.vx[i]!;
      const vy = bus.vy[i]!;
      const speed = Math.sqrt(vx * vx + vy * vy);
      const work = this.work[i]!;
      this.speed[i] = speed;
      this.heat.step(elapsed as Seconds, i, (work / elapsed) as Watts, bus.fz[i]! as Newtons, speed as MetresPerS, Math.abs(bus.omega[i]! * bus.rEff[i]!) as MetresPerS, this.surface[i]!);
      this.tread[i] = Math.max(0, this.tread[i]! - treadWorn(this.wheel[i]!.rubber, work as Joules, this.heat.area[i]! as SquareMetres));
      this.work[i] = 0;
      this.share[i] = this.shareOf(i);
      this.refit(i);
    }
    this.elapsed = 0;
  }

  /** What the temperature, the tread and the water leave of the friction the surface gives this type at its reference. */
  private shareOf(i: number): number {
    const { rubber } = this.wheel[i]!;
    const on = this.surface[i]!;
    const tread = this.tread[i]! as Millimetres;
    const lost = treadLost(rubber, tread);
    const warm = relativeToReference(rubber, on, this.heat.gripTemperature(i, on));
    if (on === 'dry') return warm * wornDryPeak(lost);
    if (on === 'snow') return warm * wornOnSnow(lost);
    if (on !== 'wet' || this.water === 0) return warm;
    const wet = this.wet[i]!;
    wet.pressure = this.heat.pressure(i);
    wet.tread = tread;
    return warm * dryShare(this.speed[i]! as MetresPerS, spinUpSpeed(wet, this.water));
  }

  private refit(i: number): void {
    if (!this.tyres) return;
    const { rubber, pressure } = this.wheel[i]!;
    stiffenInto(this.tyres[i]!, this.made![i < 2 ? 0 : 1], pressureStiffness(this.heat.pressure(i) / pressure) * wornStiffness(treadLost(rubber, this.tread[i]! as Millimetres)));
  }

  snapshotSize(): number {
    return this.heat.snapshotSize() + 4 * WHEELS + 4;
  }

  snapshot(out: Float64Array, offset: number): void {
    this.heat.snapshot(out, offset);
    let o = offset + this.heat.snapshotSize();
    for (let i = 0; i < WHEELS; i++) {
      out[o++] = this.tread[i]!;
      out[o++] = this.share[i]!;
      out[o++] = this.work[i]!;
      out[o++] = SURFACE_IDS.indexOf(this.surface[i]!);
    }
    out[o++] = this.elapsed;
    out[o++] = this.running ? 1 : 0;
    out[o++] = this.heat.air;
    out[o] = this.heat.road;
  }

  restore(from: Float64Array, offset: number): void {
    this.heat.restore(from, offset);
    let o = offset + this.heat.snapshotSize();
    // First the weather: the pressures below are of its air.
    const last = o + 4 * WHEELS;
    this.elapsed = from[last]!;
    this.running = from[last + 1] === 1;
    this.heat.air = from[last + 2] as Celsius;
    this.heat.road = from[last + 3] as Celsius;
    for (let i = 0; i < WHEELS; i++) {
      this.tread[i] = from[o++]!;
      this.share[i] = from[o++]!;
      this.work[i] = from[o++]!;
      this.surface[i] = SURFACE_IDS[from[o++]!]!;
      this.refit(i);
    }
  }

  /** For a page: new, or into the frame it had before. */
  frame(into: CarHeatFrame = { on: false, tread: new Float64Array(WHEELS), pressure: new Float64Array(WHEELS), share: new Float64Array(WHEELS) }): CarHeatFrame {
    into.on = this.running;
    for (let i = 0; i < WHEELS; i++) {
      into.tread[i] = this.heat.gripTemperature(i, this.surface[i]!);
      into.pressure[i] = this.heat.pressure(i);
    }
    if (this.running) into.share.set(this.share);
    else into.share.fill(1);
    return into;
  }
}
