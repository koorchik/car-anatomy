// Engine-order spectrum at a fixed speed: `node scripts/orders.ts <id> [rpm] [pedal] [--free | --dyno | --lap]`.
// Gear orders (stage K5): `node scripts/orders.ts --gears <car> [gear] [rpm] [--spur]` measures the whine of every mesh
// on the scripted drive's full-throttle pull in that gear (second by default) as the engine passes the speed, by order
// tracking (scripts/gear-sound.ts): each mesh's tooth order z·n_shaft/n_crank with its harmonics and the sidebands of
// its shaft, the gears heard alone. A star marks the meshes that carry the gear's torque. --spur: the teeth cut straight.
// Prints the level of every half order relative to the strongest one, and its absolute level to compare modes; for a
// turbo engine also the turbine's whistle.
//   --free: the free-revving engine held at that speed by the pedal, as when blipping in neutral.
//   --dyno: the engine on the dyno at that speed, the pedal as given (full load by default).
//   --lap: the engine on the lap-trace load at that speed, as the oil page's lap drives it (full throttle by default).
//   The default holds the speed through lockedRpm, which has no boost: compare a turbo engine's whistle with --lap.

import { engineOrdersMeasured, type OrderMode } from './analysis.ts';
import { gearOrderLines } from './gear-sound.ts';
import { askedCar } from './asked-car.ts';

const args = process.argv.slice(2);
if (args.includes('--gears')) {
  const [car = 'bmw-m3-e30', gearArg, rpmArg] = args.filter((a) => !a.startsWith('--'));
  const gear = gearArg ? Number(gearArg) : 2;
  const rpm = rpmArg ? Number(rpmArg) : 5000;
  const rows = gearOrderLines(askedCar(car), gear, rpm, args.includes('--spur'));
  console.log(`order      Hz   rel  line   (${car}, gear ${gear}, ${rpm} rpm, full throttle)`);
  console.log(rows.map((r) => `${r.order.toFixed(2).padStart(6)} ${r.hz.toFixed(0).padStart(6)} ${r.db.toFixed(0).padStart(4)}  ${r.label}`).join('\n'));
  process.exit(0);
}
const mode: OrderMode = args.includes('--free') ? 'free' : args.includes('--dyno') ? 'dyno' : args.includes('--lap') ? 'lap' : 'locked';
const [id = 'v8-cross', rpmArg, pedalArg] = args.filter((a) => !a.startsWith('--'));
const { rows, whistle } = engineOrdersMeasured(id, rpmArg ? Number(rpmArg) : undefined, pedalArg ? Number(pedalArg) : mode === 'dyno' || mode === 'lap' ? 1 : 0.8, 'l', 16, mode);
const bar = (db: number): string => '#'.repeat(Math.max(0, Math.round((db + 50) / 2)));
console.log(`order  rel  abs   (${mode})`);
console.log(rows.map((r) => `${r.order.toFixed(1).padStart(5)} ${r.db.toFixed(0).padStart(4)} ${r.level.toFixed(1).padStart(6)} ${bar(r.db)}`).join('\n'));
if (whistle) console.log(`turbine whistle ${whistle.hz.toFixed(0)} Hz (shaft ${whistle.shaft.toFixed(2)}): ${whistle.db.toFixed(0)} dB rel, ${whistle.level.toFixed(1)} abs ${bar(whistle.db)}`);
