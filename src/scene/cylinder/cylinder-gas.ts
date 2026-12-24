// Everything between the piston and the roof of one cylinder, without the metal: the gas, the flame, the dots of the charge,
// the spark, the rest of the charge flashing in a knock, the heat into the walls and the light they throw. The cylinder's page puts it into its cut cylinder
// (cylinder-model.ts); any other model with a cylinder may put it into its own, such as an engine in a car.
//
// How to use it. Its group's frame is the deck's: the bore's axis is Y with 0 at the deck, the roof's ridge runs along Z,
// the intake valves are at x < 0; one unit is 100 mm, so an engine model of this site needs no scale, only the bore's
// place and lean (and a half turn about Y where its intake is on the other side). setCycle(record) for each new
// cycle, also when the record is the last one written over; then update(moment, spark, knock) in every frame, which
// makes nothing; dispose() frees all it made. A view that hides the liner says so to heat.showLiner(). The parts carry the keys cyl.gas and cyl.flame (parts.ts).

import * as THREE from 'three';
import { chamberOf, pistonTravel, type Chamber } from '../../combustion/chamber.ts';
import { meanPistonSpeed, type CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder } from '../../combustion/cylinder.ts';
import type { Knock } from '../../combustion/knock.ts';
import type { CrankDegrees } from '../../shared/units.ts';
import { glowTexture } from '../materials.ts';
import { tag } from '../model-types.ts';
import { GAS_COLORS, KNOCK_FLASH, SPARK } from '../palette.ts';
import { ChargeDots, type DotScene } from './charge-dots.ts';
import { DotsView, STREAK_DEG } from './dots-view.ts';
import { FLAME_ENDS, FlameView } from './flame-view.ts';
import { gasColor } from './gas-color.ts';
import { GasVolume } from './gas-volume.ts';
import { KnockFlash } from './knock-flash.ts';
import { flashAt } from './knock-ring.ts';
import type { CylinderMoment } from './moment.ts';
import { smooth, UNITS } from './scale.ts';
import { placeValves } from './valve-places.ts';
import { WallHeat } from './wall-heat.ts';

/** Crank degrees the spark is seen for: the arc is over in a millisecond or two. */
const SPARK_SHOWN_DEG = 5;
/** Between these the burnt gas begins to glow and glows fully, and between those it is white-hot, kelvin. */
const GLOWS_K = [1300, 2200] as const;
const WHITE_K = [1900, 2700] as const;

export interface CylinderGasOptions {
  /** For a visitor who asked for less motion: the dots only go with the piston and through the valves, nothing swirls. */
  calm?: boolean;
  /** A lamp in the flame that lights the metal; a model with many cylinders on a phone does without. Default true. */
  lamp?: boolean;
  /** How far the heat shows in the liner's cut faces, scene units; 0 (the default) where the liner is not cut. */
  cutWall?: number;
}

export class CylinderGas {
  readonly group = new THREE.Group();
  readonly chamber: Chamber;
  readonly gas: GasVolume;
  readonly flame: FlameView;
  readonly dots: ChargeDots;
  readonly dotsView = new DotsView();
  readonly heat: WallHeat;
  readonly flash: KnockFlash;
  private readonly calm: boolean;
  private readonly spark: THREE.Sprite;
  private readonly lamp: THREE.PointLight | null;
  private readonly spare = new THREE.Color();
  private readonly flashColor = new THREE.Color(KNOCK_FLASH);
  private readonly now: DotScene = { angle: 0, crownY: 0, intakeLift: 0, exhaustLift: 0, flameRadius: 0, lit: false };
  private readonly before: DotScene = { angle: 0, crownY: 0, intakeLift: 0, exhaustLift: 0, flameRadius: 0, lit: false };

  constructor(cylinder: Cylinder, options: CylinderGasOptions = {}) {
    const { calm = false, lamp = true, cutWall = 0 } = options;
    this.calm = calm;
    const ch = chamberOf(cylinder);
    this.chamber = ch;
    const bore = cylinder.bore * UNITS;
    this.gas = new GasVolume({ radius: ch.radius * UNITS - 0.003, ridge: ch.ridge * UNITS, slope: ch.ridge / ch.radius });
    tag(this.gas.mesh, 'cyl.gas');
    this.flame = new FlameView(ch, calm);
    tag(this.flame.mesh, 'cyl.flame');
    this.dots = new ChargeDots(ch, placeValves(cylinder, ch), calm);
    this.heat = new WallHeat(ch, cutWall);
    this.flash = new KnockFlash(ch.radius * UNITS);
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: SPARK.plug, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    this.spark.position.copy(this.flame.mesh.position);
    this.spark.scale.setScalar(bore * 0.42);
    this.spark.renderOrder = 6;
    this.spark.raycast = () => {};
    this.spark.visible = false;
    this.group.add(this.heat.mesh, this.gas.mesh, this.flame.mesh, this.dotsView.mesh, this.flash.points, this.spark);
    for (const o of this.group.children) o.userData.noFit = true;
    this.lamp = lamp ? new THREE.PointLight(GAS_COLORS.flame, 0, bore * 4, 2) : null;
    if (this.lamp) {
      this.lamp.position.set(0, -0.02, bore * 0.1);
      this.group.add(this.lamp);
    }
  }

  /** A new cycle, or the same record written over: the dots are counted anew, the front's folds follow the revs. */
  setCycle(record: CycleRecord): void {
    this.dots.setCycle(record);
    this.flame.jets = record.operating.prechamber === true;
    this.flame.setSpeed(meanPistonSpeed(record.cylinder, record.operating.speed));
  }

  /** Nothing to show yet. */
  hide(): void {
    for (const o of this.group.children) if (o !== this.lamp) o.visible = false;
    if (this.lamp) this.lamp.intensity = 0;
  }

  /** The moment, with the spark's angle from firing TDC and the cycle's knock, if it has one. */
  update(m: CylinderMoment, spark: CrankDegrees, knock: Knock | null = null): void {
    const travel = pistonTravel(this.chamber, m.angle);
    const crownY = -(this.chamber.gap + travel) * UNITS;
    this.flame.update(m, travel);
    // How bright the rest of the charge flashes as it lights by itself.
    const flash = 0.85 * flashAt(knock, m.angle);
    this.updateGas(m, crownY, flash);
    this.updateDots(m, crownY, flash);
    this.flash.set(knock, m.angle, crownY / 2);
    this.heat.update(m, crownY);

    // The spark stands for a few degrees after it comes; the flame is still a point then.
    const since = (((m.angle - spark) % 720) + 720) % 720;
    this.spark.visible = since < SPARK_SHOWN_DEG;
    this.spark.material.opacity = 1 - 0.6 * (since / SPARK_SHOWN_DEG);

    if (this.lamp) {
      this.lamp.color.copy(this.flame.tint);
      this.lamp.intensity = m.flameRadius > 0 ? 1.1 * Math.min(1, m.flameRadius / this.chamber.radius) * this.flame.share : 0;
    }
  }

  private updateGas(m: CylinderMoment, crownY: number, flash: number): void {
    // What the flame has not reached is the fresh charge; once the last of it burns, all the gas is the burnt one.
    const { gas, flame } = this;
    const done = m.flameRadius > 0 ? smooth(FLAME_ENDS, 1, m.burnt) : 1;
    gasColor(m.freshTemperature, gas.tint);
    if (done > 0) gas.tint.lerp(gasColor(m.burntTemperature, this.spare), done);
    // What the flame has not reached is what lights by itself in a knock: all of it whitens, not only its edge.
    if (flash > 0) gas.tint.lerp(this.flashColor, flash * (1 - done));
    // Denser gas is drawn denser, though far less than by its mass: pressed twenty times it would be a wall.
    // Very hot gas glows on top of that. All of it goes by the gas's own state, so nothing jumps when the valves open.
    const kelvin = m.freshTemperature + (m.burntTemperature - m.freshTemperature) * done;
    const pressed = Math.sqrt(m.pressure / 1e5 / (kelvin / 300));
    gas.mesh.visible = true;
    gas.set(crownY, Math.min(2.2, 0.45 + 0.42 * pressed) + 1.9 * smooth(GLOWS_K[0], GLOWS_K[1], kelvin), smooth(WHITE_K[0], WHITE_K[1], kelvin));
    gas.roll(this.calm ? 0 : (m.angle * Math.PI) / 180);
    gas.fireTint.copy(flame.tint);
    gas.fire(this.chamber.plugHeight * UNITS, this.chamber.plugOffset * UNITS, m.flameRadius * UNITS, flame.share > 0 ? 0.32 * flame.share : 0, flame.share);
  }

  private updateDots(m: CylinderMoment, crownY: number, flash: number): void {
    const { now, before, dots, dotsView } = this;
    this.dotsView.mesh.visible = dots.count > 0;
    if (dots.count === 0) return;
    now.angle = m.angle;
    now.crownY = crownY;
    now.intakeLift = m.intakeLift * UNITS;
    now.exhaustLift = m.exhaustLift * UNITS;
    now.flameRadius = m.flameRadius * UNITS;
    now.lit = m.burnt > 0 || m.flameRadius > 0;
    // A moment ago all but the angle and the piston was the same to the eye.
    before.angle = Math.max(0, m.angle - STREAK_DEG);
    before.crownY = -(this.chamber.gap + pistonTravel(this.chamber, before.angle as CrankDegrees)) * UNITS;
    before.intakeLift = now.intakeLift;
    before.exhaustLift = now.exhaustLift;
    before.flameRadius = now.flameRadius;
    before.lit = now.lit;
    gasColor(m.freshTemperature, dotsView.fresh);
    if (flash > 0) dotsView.fresh.lerp(this.flashColor, flash);
    gasColor(m.burntTemperature, dotsView.burnt);
    // In the flame they are only grains of it.
    dotsView.update(dots, now, before, 0.85, 0.75 - 0.5 * smooth(1300, 2200, m.burntTemperature));
  }

  dispose(): void {
    this.gas.dispose();
    this.flame.dispose();
    this.dotsView.dispose();
    this.heat.dispose();
    this.flash.dispose();
    this.spark.material.dispose();
    this.lamp?.dispose();
  }
}
