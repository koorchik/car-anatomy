// The drivetrain section's overlays (stage V6b) over the Subaru WRX STI's driveline: tyre forces with their friction
// circles, axle loads, the yaw moment, slip colours, the propshaft's wind-up and the heat of clutches and brakes. The
// sliders are the wheels' slips; the forces are the car's own tyre's (Magic Formula) at loads that the resulting
// accelerations move, so the picture is a state the tyres can be in, not a set of drawn numbers.

import * as THREE from 'three';
import { awdCarById } from '../../src/data/awd-cars.ts';
import { carById } from '../../src/data/cars.ts';
import { driveYawNm, newOverlayFrame, overlayCarOf, PeakSlip, twistEnergyJ, type OverlayFrame } from '../../src/drive-layout/overlay-frame.ts';
import { newAwdAngles, type AwdGround } from '../../src/drivetrain/awd-rig.ts';
import { AWD_PARTS } from '../../src/scene/gearbox/awd-parts.ts';
import { AwdModel, type AwdFrame } from '../../src/scene/gearbox/awd-model.ts';
import { DrivelineOverlays, OVERLAY_LAYERS } from '../../src/scene/driveline/overlays.ts';
import { OVERLAY_LEGEND } from '../../src/scene/driveline/overlay-legend.ts';
import { numberLocale } from '../../src/i18n/locale.ts';
import { G, Metres, NewtonMetres, Newtons, RAD_PER_DEG, Radians, SlipRatio, Watts } from '../../src/shared/units.ts';
import { cgHeightM, drivingMassKg, tyreRadiiM } from '../../src/vehicle/car.ts';
import { tubeTorsion } from '../../src/drivetrain/final-drive.ts';
import { lateralPeakN, longitudinalPeakN, mfForces, newMfForces, tyreFor } from '../../src/vehicle/tyre.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const CAR = 'subaru-wrx-sti-va';
/** Share of dry friction of the ice under a wheel, and the speed the heat and the turning wheels are drawn at, m/s. */
const ICE = 0.1;
const V = 5;

interface Pose {
  title: string;
  /** Slip of the front and the rear axle, %; slip angle, deg; braked. */
  front: number;
  rear: number;
  alpha: number;
  brake: boolean;
}

const POSES: Record<string, Pose> = {
  rest: { title: 'Стоїть', front: 0, rear: 0, alpha: 0, brake: false },
  launch: { title: 'Старт', front: 3, rear: 6, alpha: 0, brake: false },
  corner: { title: 'Газ у повороті', front: 1.5, rear: 5, alpha: 4, brake: false },
  brake: { title: 'Гальмування', front: -9, rear: -4, alpha: 0, brake: true },
};

/** The torque of the propshaft as a sprite where the overlays put its label. A page writes it in its own text. */
class TorqueSprite {
  readonly sprite: THREE.Sprite;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private text = '';

  constructor() {
    this.canvas.width = 256;
    this.canvas.height = 72;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, depthTest: false, transparent: true, toneMapped: false }));
    this.sprite.scale.set(3.2, 0.9, 1);
    this.sprite.renderOrder = 40;
    this.sprite.raycast = () => {};
  }

  write(nm: number): void {
    const text = `${Math.round(nm).toLocaleString(numberLocale)} Н·м`;
    if (text === this.text) return;
    this.text = text;
    const c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, 256, 72);
    c.fillStyle = 'rgba(14, 42, 51, 0.82)';
    c.fillRect(0, 0, 256, 72);
    c.fillStyle = '#ece6d6';
    c.font = '600 42px "Fira Sans", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 38);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}

export default defineModel({
  title: 'Накладки приводу: сили, кола тертя, навантаження, ковзання, тепло',
  defaults: { view: 'xray' },
  controls: [
    { key: 'pose', label: 'Стан', kind: 'choice', buttons: true, value: 'corner', rebuild: true, options: Object.entries(POSES).map(([value, p]) => ({ value, label: p.title })) },
    { key: 'gain', label: 'Ковзання, % від стану', kind: 'range', min: 0, max: 300, step: 5, value: 100 },
    // The driveline model does not steer its wheels, so by default the overlays do not either.
    { key: 'steer', label: 'Кермо накладок, °', kind: 'range', min: -30, max: 30, step: 1, value: 0 },
    { key: 'ice', label: 'Лід під лівим заднім', kind: 'toggle', value: false },
    { key: 'lock', label: 'Гальмо заблокувало праве переднє', kind: 'toggle', value: false },
    { key: 'prop', label: 'Момент кардана, Н·м', kind: 'range', min: 0, max: 1500, step: 50, value: 900 },
    { key: 'centre', label: 'Пробуксовка міжосьової муфти, кВт', kind: 'range', min: 0, max: 20, step: 1, value: 6 },
    { key: 'calls', label: 'Викликів на накладки (телефон)', kind: 'range', min: 0, max: 10, step: 1, value: 10 },
    ...OVERLAY_LEGEND.map((g) => ({ key: `layer${g.layer}`, label: g.scale ? `${g.name} (${g.scale})` : g.name, kind: 'toggle' as const, value: true })),
  ],
  create(values) {
    const car = carById(CAR)!;
    const awd = awdCarById(CAR)!;
    const model = new AwdModel(car, awd);
    const points = awd.driveline.propshaft!.points;
    const tube = awd.rear.shaft;
    const k = tubeTorsion(tube.tubeOuterMm, tube.tubeWallMm, tube.lengthM);
    const axles = [awd.driveline.diffOutputs.front![0], awd.driveline.diffOutputs.rear![0]] as const;
    // The AWD model stands its wheels on the halfshafts' line.
    const overlayCar = { ...overlayCarOf(
      car,
      [{ id: 'prop-rear', points, radiusM: Metres(tube.tubeOuterMm / 2000), fullJ: twistEnergyJ(NewtonMetres(1500), k) }],
      [{ id: 'centre', at: points[0]!, axis: [1, 0, 0], radiusM: Metres(0.078), lengthM: Metres(0.14), fullW: Watts(20e3) }],
    ), axlesXM: axles };
    const overlays = new DrivelineOverlays(overlayCar).seat('gearbox', (axles[0] + axles[1]) / 2);
    const label = new TorqueSprite();
    label.sprite.position.copy(overlays.labels[0]!.at);
    overlays.group.add(label.sprite);
    const group = new THREE.Group();
    group.add(model.group, overlays.group);

    const tyre = tyreFor(car);
    const peak = new PeakSlip(tyre.set);
    const frame = newOverlayFrame(overlayCar);
    const mf = newMfForces();
    const angles = newAwdAngles();
    const grounds: AwdGround[] = ['dry', 'dry', 'dry', 'dry'];
    const radii = tyreRadiiM(car);
    const mass = drivingMassKg(car);

    /** Slips to forces, forces to accelerations, accelerations to loads, until they agree. */
    const solve = (v: Values, f: OverlayFrame): void => {
      const pose = POSES[v.pose as string]!;
      const gain = (v.gain as number) / 100;
      let ax = 0;
      let ay = 0;
      for (let n = 0; n < 40; n++) {
        let sumX = 0;
        let sumY = 0;
        for (let i = 0; i < 4; i++) {
          const axle = i < 2 ? 0 : 1;
          const left = i % 2 === 0;
          const along = ((axle === 0 ? -1 : 1) * mass * ax * cgHeightM(car)) / car.body.wheelbaseM / 2;
          const across = ((left ? -1 : 1) * mass * ay * cgHeightM(car) * (overlayCar.restN[axle]! / (mass * G))) / overlayCar.tracksM[axle]!;
          f.fz[i] = Math.max(0, overlayCar.restN[axle]! / 2 + along + across);
          const mu = v.ice && i === 2 ? ICE : 1;
          const locked = v.lock === true && i === 1;
          f.locked[i] = locked ? 1 : 0;
          f.kappa[i] = locked ? -1 : ((axle === 0 ? pose.front : pose.rear) * gain) / 100;
          f.steer[i] = axle === 0 ? (v.steer as number) * RAD_PER_DEG : 0;
          mfForces(tyre.set, left ? 'left' : 'right', SlipRatio(f.kappa[i]!), Radians(-pose.alpha * RAD_PER_DEG), Radians(0), Newtons(f.fz[i]!), mu, mf, 0);
          f.fx[i] = mf.fx;
          f.fy[i] = mf.fy;
          f.dx[i] = longitudinalPeakN(tyre.set, Newtons(f.fz[i]!), 0, mu);
          f.dy[i] = lateralPeakN(tyre.set, Newtons(f.fz[i]!), 0, mu);
          f.kappaPeak[i] = peak.at(Newtons(f.fz[i]!), mu);
          f.brakeW[i] = pose.brake && !locked ? -mf.fx * 25 * (1 + f.kappa[i]!) : 0;
          sumX += mf.fx;
          sumY += mf.fy;
        }
        ax += 0.4 * (sumX / mass - ax);
        ay += 0.4 * (sumY / mass - ay);
      }
      f.yawNm = driveYawNm(f.fx, overlayCar.tracksM);
      f.shaftNm[0] = v.prop as number;
      f.shaftJ[0] = twistEnergyJ(NewtonMetres(f.shaftNm[0]), k);
      f.clutchW[0] = (v.centre as number) * 1000;
    };
    const apply = (v: Values): void => {
      for (const layer of OVERLAY_LAYERS) overlays.setLayer(layer, v[`layer${layer}`] as boolean);
      overlays.fit(v.calls as number);
      grounds[2] = v.ice ? 'ice' : 'dry';
      solve(v, frame);
      overlays.update(frame);
      label.write(overlays.labels[0]!.torqueNm);
      label.sprite.visible = v.prop !== 0;
    };
    apply(values);
    const pose: AwdFrame = { angles, mode: 'open', locked: false, coupling: 0, range: 'high', grounds, glowWheels: [0, 0, 0, 0], glowFront: 0, glowRear: 0 };
    model.update(pose);
    return {
      group,
      groundY: 0,
      home: [-0.75, 0.62, 0.8],
      frame(_time, dt) {
        if (values.pose !== 'rest') {
          for (let i = 0; i < 4; i++) {
            const omega = (V * (1 + frame.kappa[i]!)) / (i < 2 ? radii.front : radii.rear);
            angles.wheels[i] = Radians(angles.wheels[i]! + omega * dt);
            const { sides } = angles.axles[i < 2 ? 0 : 1]!;
            sides[i % 2] = Radians(sides[i % 2]! + omega * dt);
            angles.roads[i] = Metres(angles.roads[i]! + V * dt);
          }
        }
        model.update(pose);
      },
      set: (_key, next) => apply(next),
      setView: (view) => model.setView(view),
      part: (key) => partIn(AWD_PARTS, key),
      dispose: () => {
        overlays.dispose();
        label.dispose();
        model.dispose();
      },
    };
  },
});
