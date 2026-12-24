// What cylinder-gas.ts is to a petrol engine's cylinder: everything between the piston and the head of a diesel's, without
// the metal. The air, the jets of fuel, the pause, the fire about the jets, the dots of the charge and the heat into the
// walls. Used the same way: setCycle(record, hole) for each cycle, update(moment) in every frame, which makes nothing.

import * as THREE from 'three';
import { chamberOf, pistonTravel, type Chamber } from '../../combustion/chamber.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder } from '../../combustion/cylinder.ts';
import type { CrankDegrees, Metres } from '../../shared/units.ts';
import { tag } from '../model-types.ts';
import { GAS_COLORS } from '../palette.ts';
import { Bowl } from './bowl.ts';
import { ChargeDots, type DotScene } from './charge-dots.ts';
import type { CylinderGasOptions } from './cylinder-gas.ts';
import { DotsView, STREAK_DEG } from './dots-view.ts';
import { gasColor } from './gas-color.ts';
import type { CylinderMoment } from './moment.ts';
import { smooth, UNITS } from './scale.ts';
import { SprayShape } from './spray-shape.ts';
import { SprayVolume } from './spray-volume.ts';
import { DIESEL_ASIDE, placeValves } from './valve-places.ts';
import { WallHeat } from './wall-heat.ts';

/** The burning at which the soot's light is at its fullest, share of the fuel per degree. */
const BRIGHT = 0.045;
/** The mixing of the burnt gas with the air it left aside is drawn over so many degrees before the exhaust opens. */
const MIXES_DEG = 45;

export class DieselGas {
  readonly group = new THREE.Group();
  readonly chamber: Chamber;
  readonly bowl: Bowl;
  readonly shape: SprayShape;
  readonly spray: SprayVolume;
  readonly dots: ChargeDots;
  readonly dotsView = new DotsView();
  readonly heat: WallHeat;
  private readonly calm: boolean;
  private readonly lamp: THREE.PointLight | null;
  private opens = 720;
  private readonly now: DotScene = { angle: 0, crownY: 0, intakeLift: 0, exhaustLift: 0, flameRadius: 0, lit: false };
  private readonly before: DotScene = { angle: 0, crownY: 0, intakeLift: 0, exhaustLift: 0, flameRadius: 0, lit: false };

  constructor(cylinder: Cylinder, options: CylinderGasOptions = {}) {
    const { calm = false, lamp = true, cutWall = 0 } = options;
    this.calm = calm;
    const ch = chamberOf(cylinder);
    this.chamber = ch;
    const bore = cylinder.bore * UNITS;
    this.bowl = new Bowl(ch);
    this.shape = new SprayShape(ch, this.bowl);
    this.spray = new SprayVolume({ radius: ch.radius * UNITS - 0.003, ridge: ch.ridge * UNITS, slope: ch.ridge / ch.radius }, this.bowl);
    tag(this.spray.mesh, 'cyl.spray');
    this.dots = new ChargeDots(ch, placeValves(cylinder, ch, DIESEL_ASIDE), calm, { bowl: this.bowl, burning: (x, y, z) => this.shape.burning(x, y, z) });
    this.heat = new WallHeat(ch, cutWall, this.bowl);
    this.group.add(this.heat.mesh, this.spray.mesh, this.dotsView.mesh);
    for (const o of this.group.children) o.userData.noFit = true;
    this.lamp = lamp ? new THREE.PointLight(GAS_COLORS.flame, 0, bore * 4, 2) : null;
    if (this.lamp) this.group.add(this.lamp);
  }

  setCycle(record: CycleRecord, hole: Metres): void {
    this.dots.setCycle(record);
    this.shape.setCycle(record, hole);
    this.opens = record.cylinder.exhaust.opens;
  }

  hide(): void {
    for (const o of this.group.children) if (o !== this.lamp) o.visible = false;
    if (this.lamp) this.lamp.intensity = 0;
  }

  update(m: CylinderMoment): void {
    const { shape, spray } = this;
    shape.update(m);
    const { crownY } = shape;

    // The air and the burnt gas mix before the exhaust opens, which in the model happens at once.
    const mix = m.angle < this.opens ? smooth(this.opens - MIXES_DEG, this.opens, m.angle) : 1;
    const mean = 1 / (m.fire / m.burntTemperature + (1 - m.fire) / m.freshTemperature);
    const cold = m.freshTemperature + (mean - m.freshTemperature) * (m.fire > 0 ? mix : 0);
    const hot = m.burntTemperature + (mean - m.burntTemperature) * mix;
    gasColor(cold, spray.air);
    gasColor(hot, spray.fire);
    spray.mesh.visible = true;
    // As in the petrol engine's gas (cylinder-gas.ts): denser gas is drawn denser, the hottest glows. A jet has to be
    // seen through the air round it, so that this is thinner here.
    const dense = (kelvin: number): number => Math.min(1.1, 0.35 + 0.11 * Math.sqrt(m.pressure / 1e5 / (kelvin / 300)));
    const shine = Math.sqrt(Math.min(1, m.burning / BRIGHT));
    spray.set(shape, dense(cold), dense(hot) + 2.2 * smooth(1300, 2200, hot) * (1 - mix), smooth(1900, 2700, hot), 14 * shine);
    spray.roll(this.calm ? 0 : (m.angle * Math.PI) / 180);

    this.updateDots(m, crownY, cold, hot, mix);
    this.heat.update(m, crownY);
    if (this.lamp) {
      this.lamp.position.set(0, crownY - 0.3 * this.bowl.depth, this.bowl.radius * 0.5);
      this.lamp.color.copy(spray.fire);
      this.lamp.intensity = 1.3 * shine * Math.min(1, 4 * m.fire);
    }
  }

  private updateDots(m: CylinderMoment, crownY: number, cold: number, hot: number, mix: number): void {
    const { now, before, dots, dotsView } = this;
    dotsView.mesh.visible = dots.count > 0;
    if (dots.count === 0) return;
    now.angle = m.angle;
    now.crownY = crownY;
    now.intakeLift = m.intakeLift * UNITS;
    now.exhaustLift = m.exhaustLift * UNITS;
    now.lit = m.fire > 0;
    before.angle = Math.max(0, m.angle - STREAK_DEG);
    before.crownY = -this.bowl.squish - pistonTravel(this.chamber, before.angle as CrankDegrees) * UNITS;
    before.intakeLift = now.intakeLift;
    before.exhaustLift = now.exhaustLift;
    before.lit = now.lit;
    gasColor(cold, dotsView.fresh);
    gasColor(hot, dotsView.burnt);
    // Pressed into the bowl the dots stand close and would hide the jets.
    dotsView.update(dots, now, before, 0.28 + 0.42 * smooth(0.12, 0.8, -crownY), 0.16 + 0.44 * mix);
  }

  dispose(): void {
    this.spray.dispose();
    this.dotsView.dispose();
    this.heat.dispose();
    this.lamp?.dispose();
  }
}
