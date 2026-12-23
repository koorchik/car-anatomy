// The lap against the clock (stage T4a): the car on the test circuit with its tyres coloured by temperature, up to
// three ghosts and the marks of its slides. The controls set the frame by hand; no run of the core is behind them.

import { CAR_LIST, carById } from '../../src/data/cars.ts';
import { AttackModel, bendSteer, newAttackFrame, type GhostState } from '../../src/scene/tyres/attack-model.ts';
import { Celsius, Metres, MetresPerS2, PerMetre } from '../../src/shared/units.ts';
import { treadMarks } from '../../src/tyres/warmth.ts';
import { buildTrack, TEST_CIRCUIT } from '../../src/vehicle/track.ts';
import { TYRE_IDS, type TyreId } from '../../src/vehicle/vehicle.ts';
import { defineModel, type Values } from '../model-api.ts';

const GHOST_COLOURS = ['#f2c14e', '#e6e9ea', '#c98bff'];
/** The circuit's bends are arcs that begin at once: the wheels turn in over this much of the lap. */
const TURN_IN_M = 8;

export default defineModel({
  title: 'На час: шини за температурою і привиди',
  controls: [
    { key: 'car', label: 'Авто', kind: 'choice', value: 'porsche-718-cayman-gt4', rebuild: true, options: CAR_LIST.map((c) => ({ value: c.id, label: c.name })) },
    { key: 'tyre', label: 'Тип шини', kind: 'choice', value: 'semi', rebuild: true, options: TYRE_IDS.map((id) => ({ value: id, label: id })) },
    { key: 'front', label: 'Передні, °C', kind: 'range', min: -20, max: 160, step: 1, value: 85 },
    { key: 'rear', label: 'Задні, °C', kind: 'range', min: -20, max: 160, step: 1, value: 85 },
    { key: 'left', label: 'Ліві гарячіші на, К', kind: 'range', min: -40, max: 40, step: 1, value: 0 },
    { key: 's', label: 'Місце на колі, м', kind: 'range', min: 0, max: 2300, step: 1, value: 40 },
    { key: 'kmh', label: 'Швидкість, км/год', kind: 'range', min: 0, max: 250, step: 5, value: 0 },
    { key: 'slide', label: 'Ковзає, %', kind: 'range', min: 0, max: 100, step: 5, value: 0 },
    { key: 'ax', label: 'Розгін, g', kind: 'range', min: -1.5, max: 1, step: 0.05, value: 0 },
    { key: 'ghosts', label: 'Привидів', kind: 'range', min: 0, max: 3, step: 1, value: 0, rebuild: true },
    ...[8, -7, 16].map((value, k) => ({ key: `gap${k + 1}`, label: `Привид ${k + 1} попереду, м`, kind: 'range' as const, min: -60, max: 60, step: 0.5, value })),
  ],
  create(values) {
    const car = carById(String(values.car))!;
    const ghosts = Number(values.ghosts);
    const id = values.tyre as TyreId;
    const track = buildTrack(TEST_CIRCUIT, 1);
    const model = new AttackModel({ car, tyre: id, track, ghosts: GHOST_COLOURS.slice(0, ghosts) });
    const frame = newAttackFrame(ghosts);
    const marks = treadMarks(id);
    console.info(`${id}: ${marks.cold.toFixed(0)} … ${marks.from.toFixed(0)}–${marks.to.toFixed(0)} … ${marks.overheated.toFixed(0)} °C`);
    let distance = 0;
    const draw = (v: Values): void => {
      const half = TURN_IN_M / 2;
      const n = Math.ceil(half / track.ds);
      let kappa = 0;
      for (let k = -n; k <= n; k++) kappa += track.kappa[(Math.round(distance / track.ds) + k + track.n) % track.n]! / (2 * n + 1);
      const speed = Math.max(Number(v.kmh), 60) / 3.6;
      frame.distance = Metres(distance);
      frame.steer = bendSteer(Metres(car.body.wheelbaseM), PerMetre(kappa));
      // The slider's speed is for watching: past the tyres' grip the lean says a bend at 1.3 g.
      frame.ay = MetresPerS2(Math.max(-13, Math.min(13, speed * speed * kappa)));
      frame.ax = MetresPerS2(Number(v.ax) * 9.81);
      for (let k = 0; k < 4; k++) {
        frame.temperature[k] = Celsius(Number(k < 2 ? v.front : v.rear) + (k % 2 === 0 ? Number(v.left) : 0));
        frame.slide[k] = Number(v.slide) / 100;
      }
      frame.ghosts.forEach((g: GhostState, k) => (g.ahead = Metres(Number(v[`gap${k + 1}`]))));
      model.update(frame);
    };
    // Drives up to the place asked for from 25 m before it, so that a slide has left its mark in a still picture.
    const goTo = (v: Values): void => {
      for (let back = 25; back >= 0; back -= 1) {
        distance = Math.max(0, Number(v.s) - back);
        draw(v);
      }
    };
    goTo(values);
    return {
      group: model.group,
      groundY: 0,
      home: [0.75, 0.42, -0.95],
      frame: (_time, dt) => {
        if (dt === 0 || Number(values.kmh) === 0) return;
        distance += (Number(values.kmh) / 3.6) * dt;
        draw(values);
      },
      set: (key, next) => (key === 's' || key === 'slide' ? goTo(next) : draw(next)),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      part: (key) => model.parts[key],
      dispose: () => model.dispose(),
    };
  },
});
