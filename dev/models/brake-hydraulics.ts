// The brake hydraulics (stage B4b): the systems of the brake records, and beside them a by-wire one and one
// without a servo, which no record has yet, so their numbers are only the stand's. The pedal is solved by the core; the
// ABS cycle here is a plain one of the stand, the real control is the section's core.

import { Hydraulics, newHydraulicState, noFaults } from '../../src/brakes/hydraulics.ts';
import type { Booster, BrakeSpec } from '../../src/brakes/spec.ts';
import { M3, N, Pa, Rad, S } from '../../src/brakes/units.ts';
import { brakesOf } from '../../src/data/brake-records.ts';
import { carById } from '../../src/data/cars.ts';
import { electricCarById } from '../../src/data/electric-cars.ts';
import { WHEELS } from '../../src/vehicle/wheel-bus.ts';
import { CornerBrakeModel, discCorner } from '../../src/scene/brakes/corner-brake.ts';
import { CORNER_BRAKE_PARTS } from '../../src/scene/brakes/corner-parts.ts';
import { DrumBrakeModel } from '../../src/scene/brakes/drum-brake.ts';
import { drumSetup, pressAt } from '../../src/scene/brakes/drum-layout.ts';
import { DRUM_BRAKE_PARTS } from '../../src/scene/brakes/drum-parts.ts';
import { HydraulicsModel, type HydraulicsFrame } from '../../src/scene/brakes/hydraulics.ts';
import { carPlacement, pressPlacement } from '../../src/scene/brakes/hydraulics-layout.ts';
import { defineModel, type Values } from '../model-api.ts';
import type { BodyCarId } from '../../src/data/ids.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const BY_WIRE: Booster = { kind: 'by-wire', paPerN: 3e4 as Pa, maxPa: Pa(1.6e7), simulatorNPerM: 2500 };
const SYSTEMS: Record<string, { title: string; car: BodyCarId; booster?: Booster }> = {
  gt4: { title: '718 GT4, вакуумний', car: 'porsche-718-cayman-gt4' },
  e30: { title: 'BMW M3 E30, вакуумний', car: 'bmw-m3-e30' },
  luaz: { title: 'ЛуАЗ-969М, лише в передньому контурі', car: 'luaz-969m' },
  tesla: { title: 'Tesla Model 3, електромеханічний', car: 'tesla-model-3-lr-awd' },
  wire: { title: 'За проводом (на гальмах Tesla)', car: 'tesla-model-3-lr-awd', booster: BY_WIRE },
  plain: { title: 'Без підсилювача (на гальмах E30)', car: 'bmw-m3-e30', booster: { kind: 'none' } },
};

const specOf = (v: Values): BrakeSpec => {
  const { car, booster } = SYSTEMS[v.system as string]!;
  const { spec } = brakesOf(car)!;
  return { ...spec, booster: booster ?? spec.booster, circuits: v.circuits === 'own' ? spec.circuits : (v.circuits as BrakeSpec['circuits']) };
};

/** What each wheel's valves do over a cycle of an eighth of a second: shut the inlet, let some out, add it back. */
const CYCLE_S = 0.125;

export default defineModel({
  title: 'Гідравліка гальм',
  controls: [
    { key: 'system', label: 'Система', kind: 'choice', value: 'gt4', rebuild: true, options: Object.entries(SYSTEMS).map(([value, s]) => ({ value, label: s.title })) },
    { key: 'circuits', label: 'Контури', kind: 'choice', buttons: true, value: 'own', rebuild: true, options: [{ value: 'own', label: 'Свої' }, { value: 'front-rear', label: 'Перед/зад' }, { value: 'diagonal', label: 'Навхрест' }] },
    { key: 'place', label: 'Розкладка', kind: 'choice', buttons: true, value: 'press', rebuild: true, options: [{ value: 'press', label: 'Для сцени' }, { value: 'car', label: 'В авто' }] },
    { key: 'brakes', label: 'Гальма на кінцях', kind: 'toggle', value: true, rebuild: true },
    { key: 'foot', label: 'Нога, Н', kind: 'range', min: 0, max: 500, step: 5, value: 200 },
    { key: 'cut', label: 'Розріз', kind: 'toggle', value: true },
    { key: 'dead', label: 'Підсилювач відмовив', kind: 'toggle', value: false },
    { key: 'broken', label: 'Обрив', kind: 'choice', buttons: true, value: 'none', options: [{ value: 'none', label: 'Немає' }, { value: 'first', label: 'Контур 1' }, { value: 'second', label: 'Контур 2' }] },
    { key: 'air', label: 'Повітря в контурі 1, см³', kind: 'range', min: 0, max: 20, step: 0.5, value: 0 },
    { key: 'vapour', label: 'Пара в передніх гальмах, см³', kind: 'range', min: 0, max: 20, step: 0.5, value: 0 },
    { key: 'abs', label: 'ABS працює', kind: 'toggle', value: false },
    { key: 'slow', label: 'Уповільнення ABS, ×', kind: 'range', min: 1, max: 50, step: 1, value: 10 },
  ],
  create(values) {
    const spec = specOf(values);
    const { car } = SYSTEMS[values.system as string]!;
    const place = values.place === 'car' ? carPlacement(spec, (carById(car) ?? electricCarById(car))!) : pressPlacement(spec);
    const model = new HydraulicsModel({ spec, placement: place });
    const brakes: Array<{ wheel: number; draw(pressure: number): void; model: CornerBrakeModel | DrumBrakeModel }> = [];
    if (values.brakes) {
      for (let wheel = 0; wheel < WHEELS; wheel++) {
        const axle = wheel < 2 ? 'front' : 'rear';
        const disc = discCorner(spec, axle);
        if (disc) {
          const brake = new CornerBrakeModel({ ...disc, tyre: null, detail: 'low' });
          brakes.push({ wheel, model: brake, draw: (p) => brake.setPressures(Pa(p)) });
        } else {
          const brake = new DrumBrakeModel(drumSetup(spec, axle)!);
          brake.setArrows(false);
          brakes.push({ wheel, model: brake, draw: (p) => brake.update({ angle: 0, forward: true, by: 'cylinder', mu: 0.35, ...pressAt(Math.min(1, p / 3e5) * 0.25, brake.layout.setup.fullForceN) }) });
        }
        const last = brakes.at(-1)!.model;
        model.seat(last.group, wheel);
        model.group.add(last.group);
      }
    }

    const hydraulics = new Hydraulics(spec);
    const faults = noFaults();
    const frame: HydraulicsFrame & { wheelPa: Float64Array | null } = { state: newHydraulicState(), faults, wheelPa: null, valves: null, vapourM3: new Float64Array(WHEELS), time: S(0) };
    const valves = { inlets: new Float64Array(WHEELS), outlets: new Float64Array(WHEELS), pump: Rad(0) };
    const held = new Float64Array(WHEELS);
    const draw = (v: Values, time: number): void => {
      faults.boosterFailed = v.dead as boolean;
      faults.broken[0] = v.broken === 'first';
      faults.broken[1] = v.broken === 'second';
      const vapour = frame.vapourM3 as Float64Array;
      vapour.fill(0).fill((v.vapour as number) * 1e-6, 0, 2);
      faults.airM3[0] = M3((v.air as number) * 1e-6);
      faults.airM3[1] = M3(0);
      for (let w = 0; w < WHEELS; w++) {
        const c = spec.circuits === 'front-rear' ? (w < 2 ? 0 : 1) : w === 0 || w === 3 ? 0 : 1;
        faults.airM3[c] = M3(faults.airM3[c] + vapour[w]!);
      }
      hydraulics.solve(N(v.foot as number), frame.state as ReturnType<typeof newHydraulicState>, faults);
      const working = (v.abs as boolean) && (spec.abs || spec.booster.kind === 'by-wire') && (v.foot as number) > 0;
      if (working) {
        for (let w = 0; w < WHEELS; w++) {
          const phase = (time / (v.slow as number) / CYCLE_S + w * 0.27) % 1;
          valves.outlets[w] = phase > 0.2 && phase < 0.45 ? 1 : 0;
          valves.inlets[w] = phase >= 0.55 ? 1 : 0;
          const share = phase <= 0.2 ? 1 : phase < 0.45 ? 1 - 1.8 * (phase - 0.2) : phase < 0.55 ? 0.55 : 0.55 + phase - 0.55;
          held[w] = frame.state.pressure[w]! * share;
        }
        valves.pump = Rad((time / (v.slow as number)) * 2 * Math.PI * 40);
      }
      frame.valves = working ? valves : null;
      frame.wheelPa = working ? held : null;
      frame.time = S(time);
      model.update(frame);
      for (const b of brakes) b.draw((working ? held : frame.state.pressure)[b.wheel]!);
    };
    model.setCut(values.cut as boolean);
    draw(values, 0);
    let now = 0;
    return {
      group: model.group,
      home: place.kind === 'press' ? [-1, 0.32, 0.12] : [-0.8, 0.75, 0.55],
      groundY: 0,
      frame(time) {
        now = time;
        draw(values, time);
      },
      set(key, next) {
        if (key === 'cut') model.setCut(next.cut as boolean);
        draw(next, now);
      },
      setView: (view) => {
        model.setView(view);
        for (const b of brakes) b.model.setView(view);
      },
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => {
        model.setGhost(alpha);
        for (const b of brakes) b.model.setGhost(alpha);
      },
      part: (key) => model.parts[key] ?? partIn(CORNER_BRAKE_PARTS, key) ?? partIn(DRUM_BRAKE_PARTS, key),
      dispose() {
        for (const b of brakes) {
          model.group.remove(b.model.group);
          b.model.dispose();
        }
        model.dispose();
      },
    };
  },
});
