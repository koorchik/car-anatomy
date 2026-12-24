// The drivetrain section's driveline in its car (stage V6a) for every car the core drives: the BMW, the Civic, the two
// Porsches, the three four-wheel-drive ones, the Tesla and a car without dimensions like it (../electric-demo.ts), and for the units
// none of them has (stages V6c and W4) the samples of driveline-samples.ts. Another body between the axles, or hub reductions,
// can go on any car with a gearbox they fit. The wheels roll at the given speed; each wheel's ground and slip are set by
// hand, so a wheel on ice can spin while the others roll, and the shafts follow from the wheels by the gears. A viewer's
// kinematics, not the core's: the drivetrain section drives the same model from its rig.

import { CENTRE_BODIES, DRIVELINE_GROUNDS, newDrivelineFrame, type CentreBody, type DrivelineGround } from '../../src/drive-layout/driveline-frame.ts';
import { drivelineById } from '../../src/data/drivelines.ts';
import { electricCarById } from '../../src/data/electric-cars.ts';
import type { ElectricInputs } from '../../src/scene/driveline/electric-plan.ts';
import { DrivelineModel } from '../../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../../src/scene/driveline/parts.ts';
import type { DrivelineInputs } from '../../src/scene/driveline/plan.ts';
import { BODY_PARTS } from '../../src/scene/car/parts.ts';
import { ELECTRIC_DEMO } from '../electric-demo.ts';
import { LUAZ_HUB_RATIO, sampleInputs, withHubs } from '../driveline-samples.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';
import { Metres, Radians } from '../../src/shared/units.ts';

const CARS = [
  { value: 'civic-type-r-fk8', label: 'Honda Civic Type R FK8 (передній)' },
  { value: 'bmw-m3-e30', label: 'BMW M3 E30 (задній)' },
  { value: 'porsche-718-cayman-gt4', label: 'Porsche 718 Cayman GT4 (двигун у базі)' },
  { value: 'porsche-911-carrera-t-992', label: 'Porsche 911 Carrera T (двигун позаду)' },
  { value: 'subaru-wrx-sti-va', label: 'Subaru WRX STI (повний, самоблок)' },
  { value: 'toyota-gr-yaris', label: 'Toyota GR Yaris (муфта)' },
  { value: 'toyota-land-cruiser-100', label: 'Toyota Land Cruiser 100 (роздавальна)' },
  { value: 'part-time', label: 'Проба: кулачок до задньої осі, колісні редуктори' },
  { value: 'part-time-transfer', label: 'Проба: роздавальна з кулачком, обгінні маточини' },
  { value: 'front-coupling', label: 'Проба: двигун позаду, муфта до передньої осі' },
  { value: 'front-viscous', label: 'Проба: двигун позаду, в\'язкісна муфта' },
  { value: 'q5-self-locking', label: 'Проба: самоблок за коробкою, вал збоку' },
  { value: 'q5-ultra', label: 'Проба: муфта за коробкою, вал крізь неї, кулачок піввісі' },
  { value: 'macan-like', label: 'Проба: муфта за коробкою до передньої осі' },
  { value: 'tesla-model-3-lr-awd', label: 'Tesla Model 3 Long Range AWD (мотор на кожній осі)' },
  { value: 'electric-demo', label: 'Мотор на кожній осі (авто без розмірів)' },
];
/** The inputs of a car with motors; null for one with a gearbox. */
const electricInputs = (id: string): ElectricInputs | null => {
  const car = electricCarById(id);
  return id === 'electric-demo' ? ELECTRIC_DEMO : car ? { car, driveline: drivelineById(id)! } : null;
};
const BODY_LABELS: Record<CentreBody, string> = { dog: 'кулачок', viscous: 'в\'язкісна', 'crown-gear': 'коронний', 'self-locking': 'планетарний самоблок' };
const GROUND_LABELS: Record<DrivelineGround, string> = { dry: 'сухо', wet: 'мокро', gravel: 'гравій', snow: 'сніг', ice: 'лід', air: 'повітря', ramp: 'рампа' };
const WHEELS = ['fl', 'fr', 'rl', 'rr'] as const;
const WHEEL_LABELS = { fl: 'Переднє ліве', fr: 'Переднє праве', rl: 'Заднє ліве', rr: 'Заднє праве' };

export default defineModel({
  title: 'Привід у авто: двигун, коробка, вали, мости, колеса',
  defaults: { view: 'xray' },
  controls: [
    { key: 'car', label: 'Авто', kind: 'choice', value: 'subaru-wrx-sti-va', rebuild: true, options: CARS },
    { key: 'centre', label: 'Між осями', kind: 'choice', value: 'own', rebuild: true, options: [{ value: 'own', label: 'своє' }, ...CENTRE_BODIES.map((b) => ({ value: b, label: BODY_LABELS[b] }))] },
    { key: 'hubs', label: 'Колісні редуктори 1,294', kind: 'toggle', value: false, rebuild: true },
    { key: 'frontSpin', label: 'Передня вісь швидше, %', kind: 'range', min: 0, max: 100, step: 5, value: 0 },
    { key: 'body', label: 'Кузов', kind: 'toggle', value: true, rebuild: true },
    { key: 'low', label: 'Низька якість', kind: 'toggle', value: false, rebuild: true },
    { key: 'kmh', label: 'Швидкість, км/год', kind: 'range', min: 0, max: 30, step: 1, value: 3 },
    ...WHEELS.map((w) => ({ key: w, label: WHEEL_LABELS[w], kind: 'choice' as const, value: 'dry', options: DRIVELINE_GROUNDS.map((g) => ({ value: g, label: GROUND_LABELS[g] })) })),
    { key: 'spin', label: 'Колесо не на сухому крутиться швидше, разів', kind: 'range', min: 1, max: 5, step: 0.5, value: 1 },
    { key: 'glow', label: 'Момент, %', kind: 'range', min: 0, max: 100, step: 5, value: 60 },
    { key: 'motors', label: 'Електрична потужність моторів, % (мінус: рекуперація)', kind: 'range', min: -100, max: 100, step: 5, value: 60 },
    { key: 'lock', label: 'Блокування або кулачок', kind: 'toggle', value: false },
    { key: 'cut', label: 'Кулачок піввісі розімкнено (момент 0)', kind: 'toggle', value: false },
    { key: 'rangeLow', label: 'Знижена передача', kind: 'toggle', value: false },
    { key: 'turn', label: 'Поза: пройдений шлях, м', kind: 'range', min: 0, max: 4, step: 0.01, value: 0 },
  ],
  create(values) {
    const id = String(values.car);
    const withGearbox = (): DrivelineInputs => (values.hubs ? withHubs(sampleInputs(id), LUAZ_HUB_RATIO) : sampleInputs(id));
    const centre = values.centre === 'own' ? undefined : (String(values.centre) as CentreBody);
    const model = new DrivelineModel(electricInputs(id) ?? withGearbox(), { quality: values.low ? 'low' : 'high', body: Boolean(values.body), centres: centre ? [centre] : [] });
    const frame = newDrivelineFrame();
    if (centre) frame.centre = centre;
    const { plan } = model;
    const angles = frame.angles;
    const wheels = [0, 0, 0, 0];
    const move = (metres: number, v: Values): void => {
      for (let k = 0; k < 4; k++) {
        const slips = !['dry', 'ramp'].includes(String(v[WHEELS[k]!]));
        const r = (k < 2 ? plan.front : plan.rear).tyre.radiusMm / 1000;
        wheels[k]! += ((slips ? Number(v.spin) : 1) * (k < 2 ? 1 + Number(v.frontSpin) / 100 : 1) * metres) / r;
        angles.wheels[k] = Radians(wheels[k]!);
        angles.roads[k] = Metres(angles.roads[k]! + metres);
      }
      [plan.front, plan.rear].forEach((axle, a) => {
        const out = angles.axles[a]!;
        const [p, g] = axle.drive?.hub?.teeth ?? [1, 1];
        // With freewheeling hubs open the whole axle stands.
        if (axle.drive?.freewheel && !v.lock) return;
        out.sides[0] = Radians((wheels[2 * a]! * g) / p);
        out.sides[1] = Radians((wheels[2 * a + 1]! * g) / p);
        // Its dog out, the case and the shaft to it stand: the side gear of the cut shaft turns back.
        if (axle.drive?.cut && v.cut) out.sides[axle.drive.cut === 'left' ? 0 : 1] = Radians(-out.sides[axle.drive.cut === 'left' ? 1 : 0]);
        out.diffCase = Radians((out.sides[0] + out.sides[1]) / 2);
        if (axle.drive) out.pinion = out.prop = Radians((out.diffCase * axle.drive.final.teeth[1]) / axle.drive.final.teeth[0]);
      });
      const [front, rear] = angles.axles as [(typeof angles.axles)[0], (typeof angles.axles)[0]];
      const hung = plan.centre?.atGearbox ? null : plan.centre?.hung;
      if (hung === 'rear') rear.prop = front.pinion;
      if (hung === 'front') front.prop = rear.pinion;
      angles.centreCase = Radians((front.pinion + rear.pinion) / 2);
      angles.rangeHigh = angles.centreCase;
      angles.rangeLow = Radians(-angles.centreCase * 0.7);
      angles.engine = Radians((plan.front.drive ? front : rear).pinion * 2);
    };
    const paint = (v: Values): void => {
      frame.grounds = WHEELS.map((w) => String(v[w]) as DrivelineGround);
      const glow = Number(v.glow) / 100;
      frame.glowWheels = [plan.front, plan.front, plan.rear, plan.rear].map((axle) => (axle.drive ? glow : 0));
      frame.glowFront = frame.glowRear = glow;
      frame.motors = [Number(v.motors) / 100, Number(v.motors) / 100];
      frame.locked = Boolean(v.lock);
      frame.range = v.rangeLow ? 'low' : 'high';
      frame.coupling = v.cut ? 0 : glow;
      frame.decoupled = Boolean(v.cut);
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
      part: (key) => partIn(DRIVELINE_PARTS, key) ?? partIn(BODY_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
