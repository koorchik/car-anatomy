// The drivetrain section's driveline in its car (stage V6a) for every car the core drives: the BMW, the Civic, the two
// Porsches, the three four-wheel-drive ones and one with a motor on each axle (../electric-demo.ts). The wheels roll at
// the given speed; each wheel's ground and slip are set by hand, so a wheel on ice can spin while the others roll, and the
// shafts follow from the wheels by the gears. A viewer's kinematics, not the core's: the drivetrain section drives the
// same model from its rig.

import { AWD_CARS, awdCarById } from '../../src/data/awd-cars.ts';
import { carById } from '../../src/data/cars.ts';
import { DRIVE_CARS } from '../../src/data/drive-cars.ts';
import { engineById } from '../../src/data/engines.ts';
import { gearboxById } from '../../src/data/gearboxes.ts';
import { gearboxSpec } from '../../src/drivetrain/catalogue.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, type AxleName } from '../../src/drivetrain/driveline-record.ts';
import { DRIVELINE_GROUNDS, newDrivelineFrame, type DrivelineGround } from '../../src/drive-layout/driveline-frame.ts';
import { buildEngine } from '../../src/engine/kinematics.ts';
import { DrivelineModel } from '../../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../../src/scene/driveline/parts.ts';
import type { ElectricInputs } from '../../src/scene/driveline/electric-plan.ts';
import type { DrivelineInputs } from '../../src/scene/driveline/plan.ts';
import { BODY_PARTS } from '../../src/scene/car/parts.ts';
import { ELECTRIC_DEMO } from '../electric-demo.ts';
import { defineModel, type Values } from '../model-api.ts';

const CARS = [
  { value: 'civic-type-r-fk8', label: 'Honda Civic Type R FK8 (передній)' },
  { value: 'bmw-m3-e30', label: 'BMW M3 E30 (задній)' },
  { value: 'porsche-718-cayman-gt4', label: 'Porsche 718 Cayman GT4 (двигун у базі)' },
  { value: 'porsche-911-carrera-t-992', label: 'Porsche 911 Carrera T (двигун позаду)' },
  { value: 'subaru-wrx-sti-va', label: 'Subaru WRX STI (повний, самоблок)' },
  { value: 'toyota-gr-yaris', label: 'Toyota GR Yaris (муфта)' },
  { value: 'toyota-land-cruiser-100', label: 'Toyota Land Cruiser 100 (роздавальна)' },
  { value: 'electric-demo', label: 'Мотор на кожній осі (без запису авто)' },
];
/** The Land Cruiser's rear axle is a beam; its record says so in words only. */
const SOLID: Record<string, readonly AxleName[]> = { 'toyota-land-cruiser-100': ['rear'] };
const GROUND_LABELS: Record<DrivelineGround, string> = { dry: 'сухо', snow: 'сніг', ice: 'лід', air: 'повітря', ramp: 'рампа' };
const WHEELS = ['fl', 'fr', 'rl', 'rr'] as const;
const WHEEL_LABELS = { fl: 'Переднє ліве', fr: 'Переднє праве', rl: 'Заднє ліве', rr: 'Заднє праве' };

/** Every record the model reads for a car. */
export function inputsOf(id: string): DrivelineInputs | ElectricInputs {
  if (id === 'electric-demo') return ELECTRIC_DEMO;
  const car = carById(id)!;
  const awd = AWD_CARS.some((a) => a.car === id) ? awdCarById(id)! : null;
  const driveline = awd ? drivelineOfAwdCar(awd) : drivelineOfDriveCar(DRIVE_CARS[id]!);
  if (!('gearbox' in driveline.power)) throw new Error(`${id}: no gearbox`);
  return { car, driveline, engine: buildEngine(engineById(car.engine)!), gearbox: gearboxSpec(gearboxById(driveline.power.gearbox)!), solidAxles: SOLID[id] ?? [] };
}

export default defineModel({
  title: 'Привід у авто: двигун, коробка, вали, мости, колеса',
  defaults: { view: 'xray' },
  controls: [
    { key: 'car', label: 'Авто', kind: 'choice', value: 'subaru-wrx-sti-va', rebuild: true, options: CARS },
    { key: 'body', label: 'Кузов', kind: 'toggle', value: true, rebuild: true },
    { key: 'low', label: 'Низька якість', kind: 'toggle', value: false, rebuild: true },
    { key: 'kmh', label: 'Швидкість, км/год', kind: 'range', min: 0, max: 30, step: 1, value: 3 },
    ...WHEELS.map((w) => ({ key: w, label: WHEEL_LABELS[w], kind: 'choice' as const, value: 'dry', options: DRIVELINE_GROUNDS.map((g) => ({ value: g, label: GROUND_LABELS[g] })) })),
    { key: 'spin', label: 'Колесо не на сухому крутиться швидше, разів', kind: 'range', min: 1, max: 5, step: 0.5, value: 1 },
    { key: 'glow', label: 'Момент, %', kind: 'range', min: 0, max: 100, step: 5, value: 60 },
    { key: 'motors', label: 'Електрична потужність моторів, % (мінус: рекуперація)', kind: 'range', min: -100, max: 100, step: 5, value: 60 },
    { key: 'lock', label: 'Блокування міжосьового', kind: 'toggle', value: false },
    { key: 'rangeLow', label: 'Знижена передача', kind: 'toggle', value: false },
    { key: 'turn', label: 'Поза: пройдений шлях, м', kind: 'range', min: 0, max: 4, step: 0.01, value: 0 },
  ],
  create(values) {
    const model = new DrivelineModel(inputsOf(String(values.car)), { quality: values.low ? 'low' : 'high', body: Boolean(values.body) });
    const frame = newDrivelineFrame();
    const { plan } = model;
    const angles = frame.angles;
    const wheels = [0, 0, 0, 0];
    const move = (metres: number, v: Values): void => {
      for (let k = 0; k < 4; k++) {
        const slips = !['dry', 'ramp'].includes(String(v[WHEELS[k]!]));
        const r = (k < 2 ? plan.front : plan.rear).tyre.radiusMm / 1000;
        wheels[k]! += ((slips ? Number(v.spin) : 1) * metres) / r;
        angles.wheels[k] = wheels[k]!;
        angles.roads[k]! += metres;
      }
      [plan.front, plan.rear].forEach((axle, a) => {
        const out = angles.axles[a]!;
        out.sides[0] = wheels[2 * a]!;
        out.sides[1] = wheels[2 * a + 1]!;
        out.diffCase = (out.sides[0] + out.sides[1]) / 2;
        if (axle.drive) out.pinion = out.prop = (out.diffCase * axle.drive.final.teeth[1]) / axle.drive.final.teeth[0];
      });
      const [front, rear] = angles.axles as [(typeof angles.axles)[0], (typeof angles.axles)[0]];
      if (plan.centre?.kind === 'coupling') rear.prop = front.pinion;
      angles.centreCase = (front.pinion + rear.pinion) / 2;
      angles.rangeHigh = angles.centreCase;
      angles.rangeLow = -angles.centreCase * 0.7;
      angles.engine = (plan.front.drive ? front : rear).pinion * 2;
    };
    const paint = (v: Values): void => {
      frame.grounds = WHEELS.map((w) => String(v[w]) as DrivelineGround);
      const glow = Number(v.glow) / 100;
      frame.glowWheels = [plan.front, plan.front, plan.rear, plan.rear].map((axle) => (axle.drive ? glow : 0));
      frame.glowFront = frame.glowRear = glow;
      frame.motors = [Number(v.motors) / 100, Number(v.motors) / 100];
      frame.locked = Boolean(v.lock);
      frame.range = v.rangeLow ? 'low' : 'high';
      frame.coupling = glow;
      if (plan.centre?.lock) frame.mode = v.lock ? 'locked' : 'open';
      model.update(frame);
    };
    let posed = Number(values.turn);
    move(posed, values);
    paint(values);
    return {
      group: model.group,
      groundY: -0.2,
      home: [1, 0.55, -1.25],
      frame: (_time, dt) => {
        if (dt === 0) return;
        move((Number(values.kmh) / 3.6) * dt, values);
        paint(values);
      },
      set: (key, v) => {
        if (key === 'turn') {
          move(Number(v.turn) - posed, v);
          posed = Number(v.turn);
        }
        paint(v);
      },
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => DRIVELINE_PARTS[key] ?? BODY_PARTS[key],
      dispose: () => model.dispose(),
    };
  },
});
