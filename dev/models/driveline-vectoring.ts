// Axles with a clutch for each wheel in their car (stage V6c): two clutches in place of the rear differential on the
// Toyota GR Yaris, whose transverse box sends one shaft back as the Focus RS's does, and Audi-like superposition stages on
// the Subaru WRX STI. Neither car has such a unit; the Focus RS brings its own record. The car goes round a left turn with
// its front axle on a circle of its own, so the drum's lead, the open clutches' slip and the sides' speeds are those of
// the turn, and the clutches' heat is drawn by the section's own overlays from T·Δω. A viewer's kinematics, not the core's.

import { newDrivelineFrame } from '../../src/drive-layout/driveline-frame.ts';
import { newOverlayFrame, overlayCarOf } from '../../src/drive-layout/overlay-frame.ts';
import { THROUGH_SHAFT, type AxleDevice } from '../../src/drivetrain/driveline-record.ts';
import { sideClutchMaxNm, type VectoringUnit } from '../../src/drivetrain/vectoring-axle.ts';
import { BODY_PARTS } from '../../src/scene/car/parts.ts';
import { DrivelineModel } from '../../src/scene/driveline/model.ts';
import { DrivelineOverlays, OVERLAY_LAYERS } from '../../src/scene/driveline/overlays.ts';
import { DRIVELINE_PARTS } from '../../src/scene/driveline/parts.ts';
import { planDriveline, type DrivelineInputs } from '../../src/scene/driveline/plan.ts';
import { stageLead, vectoringClutches } from '../../src/scene/driveline/vectoring-plan.ts';
import { inputsOf } from '../driveline-samples.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';
import { Metres, NewtonMetres, Radians, Seconds } from '../../src/shared/units.ts';

/** The Focus RS's overspeed [secondary] and Audi's 10 % and 1800 N·m [primary]; the twin clutch's capacity is an estimate. */
const UNITS: Record<string, VectoringUnit> = {
  twin: { kind: 'twin-clutch', overspeed: 0.018, maxNm: NewtonMetres(1500), lagS: Seconds(0.06) },
  sport: { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) },
};

/** The records of a car with another device on its rear axle; two clutches take one shaft from the front axle. */
export function withRearDevice(own: DrivelineInputs, device: AxleDevice): DrivelineInputs {
  const { driveline: d } = own;
  const link = device.kind === 'twin-clutch' ? THROUGH_SHAFT : d.link;
  return { ...own, driveline: { ...d, link, rear: { ...d.rear!, device } } };
}

export default defineModel({
  title: 'Муфта на кожне заднє колесо: дві муфти або прискорювальні ступені',
  defaults: { view: 'xray' },
  controls: [
    { key: 'unit', label: 'Вузол', kind: 'choice', value: 'twin', rebuild: true, buttons: true, options: [{ value: 'twin', label: 'Дві муфти' }, { value: 'sport', label: 'Прискорювальні ступені' }] },
    { key: 'car', label: 'Авто', kind: 'choice', value: 'toyota-gr-yaris', rebuild: true, options: [{ value: 'toyota-gr-yaris', label: 'Toyota GR Yaris' }, { value: 'subaru-wrx-sti-va', label: 'Subaru WRX STI' }, { value: 'toyota-land-cruiser-100', label: 'Toyota Land Cruiser 100' }] },
    { key: 'body', label: 'Кузов', kind: 'toggle', value: true, rebuild: true },
    { key: 'low', label: 'Низька якість', kind: 'toggle', value: false, rebuild: true },
    { key: 'left', label: 'Ліва муфта (внутрішня), %', kind: 'range', min: 0, max: 100, step: 5, value: 10 },
    { key: 'right', label: 'Права муфта (зовнішня), %', kind: 'range', min: 0, max: 100, step: 5, value: 90 },
    { key: 'radius', label: 'Радіус лівого повороту, м', kind: 'range', min: 4, max: 200, step: 1, value: 50 },
    { key: 'kmh', label: 'Швидкість, км/год', kind: 'range', min: 0, max: 30, step: 1, value: 3 },
    { key: 'heatKmh', label: 'Тепло як на швидкості, км/год', kind: 'range', min: 0, max: 200, step: 10, value: 100 },
    { key: 'turn', label: 'Поза: пройдений шлях, м', kind: 'range', min: 0, max: 4, step: 0.01, value: 0 },
  ],
  create(values) {
    const device = UNITS[String(values.unit)]!;
    const inputs = withRearDevice(inputsOf(String(values.car)), device);
    const model = new DrivelineModel(inputs, { quality: values.low ? 'low' : 'high', body: Boolean(values.body) });
    const { plan } = model;
    const clutches = vectoringClutches(plan, inputs.driveline);
    const overlays = new DrivelineOverlays(overlayCarOf(planDriveline(inputs).placed, [], clutches));
    overlays.seat('gearbox', plan.midX);
    for (const layer of OVERLAY_LAYERS) overlays.setLayer(layer, layer === 'heat');
    model.group.add(overlays.group);
    const heat = newOverlayFrame({ shafts: [], clutches });
    const frame = newDrivelineFrame();
    const { axles, wheels, roads } = frame.angles;
    const [front, rear] = axles as [(typeof axles)[0], (typeof axles)[0]];
    /** What every wheel and what drives each rear clutch turn by per metre of the rear axle's middle, rad/m. */
    const rates = (v: Values): { wheel: number[]; road: number[]; shaft: number; drive: [number, number]; rearCase: number } => {
      const R = Number(v.radius);
      const road = [plan.front, plan.rear].flatMap((axle, a) => {
        const middle = a === 0 ? Math.hypot(R, 2 * plan.midX) : R;
        return axle.wheels.map(([, y]) => (middle - (y * R) / middle) / R);
      });
      const wheel = road.map((d, k) => (d * 1000) / (k < 2 ? plan.front : plan.rear).tyre.radiusMm);
      const teeth = (axle: typeof plan.front): number => axle.drive!.final.teeth[1] / axle.drive!.final.teeth[0];
      const shaft = ((wheel[0]! + wheel[1]!) / 2) * teeth(plan.front);
      const vectoring = plan.rear.drive!.vectoring!;
      const twin = vectoring.kind === 'twin-clutch';
      // One shaft to both axles gives the drum its lead by the drawn teeth; an open differential's case goes with its wheels.
      const rearCase = twin ? shaft / teeth(plan.rear) : (wheel[2]! + wheel[3]!) / 2;
      const drum = vectoring.kind === 'superposition' ? rearCase * (1 + stageLead(vectoring.stage)) : rearCase;
      return { wheel, road, shaft, drive: [drum, drum], rearCase };
    };
    const move = (metres: number, v: Values): void => {
      const r = rates(v);
      r.wheel.forEach((w, k) => (wheels[k] = Radians(wheels[k]! + w * metres)));
      r.road.forEach((d, k) => (roads[k] = Metres(roads[k]! + d * metres)));
      [front, rear].forEach((axle, a) => r.wheel.slice(2 * a, 2 * a + 2).forEach((w, s) => (axle.sides[s] = Radians(axle.sides[s]! + w * metres))));
      front.diffCase = Radians((front.sides[0] + front.sides[1]) / 2);
      rear.diffCase = Radians(rear.diffCase + r.rearCase * metres);
      front.prop = front.pinion = Radians(front.pinion + r.shaft * metres);
      rear.prop = rear.pinion = Radians(rear.pinion + r.shaft * metres);
      frame.angles.centreCase = frame.angles.rangeHigh = front.pinion;
      frame.angles.rangeLow = Radians(-front.pinion * 0.7);
      frame.angles.engine = Radians(front.pinion * 2);
    };
    const paint = (v: Values): void => {
      const shares = [Number(v.left) / 100, Number(v.right) / 100];
      frame.sideClutches = [0, 0, ...shares];
      frame.glowWheels = [0.4, 0.4, ...shares];
      frame.glowFront = 0.4;
      frame.glowRear = (shares[0]! + shares[1]!) / 2;
      const r = rates(v);
      const speed = Number(v.heatKmh) / 3.6;
      shares.forEach((share, s) => (heat.clutchW[s] = share * sideClutchMaxNm(device) * Math.abs(r.drive[s]! - r.wheel[2 + s]!) * speed));
      model.update(frame);
      overlays.update(heat);
    };
    let posed = Number(values.turn);
    move(posed, values);
    paint(values);
    return {
      group: model.group,
      groundY: -0.2,
      home: [0.8, 0.7, 1.25],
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
      setExplode: (amount) => {
        model.setExplode(amount);
        // The overlays stand where the car's parts are, not where they are pulled to.
        overlays.setLayer('heat', amount === 0);
        overlays.update(heat);
      },
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(DRIVELINE_PARTS, key) ?? partIn(BODY_PARTS, key),
      dispose: () => {
        overlays.dispose();
        model.dispose();
      },
    };
  },
});
