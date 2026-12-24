// What a page shows of a car with an automatic: a VehicleFrame with the automatic's own figures (`auto`). No DOM and no text.

import { type Celsius, type Joules, type RadPerS, type Rpm, RPM_PER_RAD_S } from '../shared/units.ts';
import type { AutomaticLoad } from './automatic-load.ts';
import { blankFrame, carMotion } from './frame-motion.ts';
import type { VehicleFrame } from './vehicle-frame.ts';

/** As vehicleFrame: new, or into `into` when it is a frame of this car. */
export function automaticFrame(load: AutomaticLoad, into?: VehicleFrame): VehicleFrame {
  const c = load.control;
  const s = load.vehicle.solver;
  const { lockup, turbine, elements } = c.spec;
  const f = into && into.phi.length === s.phi.length && into.auto ? into : blankFrame(s);
  const a = (f.auto ??= { selector: 'N', phase: 'engaged', from: 'N', target: 'N', kickdown: false, turbineRpm: 0 as Rpm, cut: false, elements: new Float64Array(elements.length) });
  carMotion(load, f);
  f.gear = c.gearIn(s);
  f.selected = a.target = c.gearName(c.target);
  f.lever = a.selector = c.selector;
  // No synchroniser and no blip: the automatic's clutches never crunch, and those figures stay 0.
  f.shift = c.phase === 'engaged' ? 'engaged' : 'shifting';
  f.clutch = s.command[lockup]!;
  f.clutchSlip = s.slip[lockup]! as RadPerS;
  f.brake = c.brake;
  f.clutchC = s.temperature[lockup]! as Celsius;
  f.clutchJ = s.energy[lockup]! as Joules;
  a.phase = c.phase;
  a.from = c.gearName(c.phase === 'engaged' ? c.gear : c.from);
  a.kickdown = c.kickdown;
  a.turbineRpm = (s.memberSpeed(turbine) * RPM_PER_RAD_S) as Rpm;
  a.cut = Number.isFinite(c.maxNm);
  for (let k = 0; k < elements.length; k++) a.elements[k] = s.command[elements[k]!]!;
  return f;
}
