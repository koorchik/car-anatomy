// Engine-order spectrum at a fixed speed: `node scripts/orders.ts <id> [rpm] [pedal] [--free | --dyno | --lap]`.
// Prints the level of every half order relative to the strongest one, and its absolute level to compare modes; for a
// turbo engine also the turbine's whistle.
//   --free: the free-revving engine held at that speed by the pedal, as when blipping in neutral.
//   --dyno: the engine on the dyno at that speed, the pedal as given (full load by default).
//   --lap: the engine on the lap-trace load at that speed, as the oil page's lap drives it (full throttle by default).
//   The default holds the speed through lockedRpm, which has no boost: compare a turbo engine's whistle with --lap.

import { engineOrdersMeasured, type OrderMode } from './analysis.ts';

const args = process.argv.slice(2);
const mode: OrderMode = args.includes('--free') ? 'free' : args.includes('--dyno') ? 'dyno' : args.includes('--lap') ? 'lap' : 'locked';
const [id = 'v8-cross', rpmArg, pedalArg] = args.filter((a) => !a.startsWith('--'));
const { rows, whistle } = engineOrdersMeasured(id, rpmArg ? Number(rpmArg) : undefined, pedalArg ? Number(pedalArg) : mode === 'dyno' || mode === 'lap' ? 1 : 0.8, 'l', 16, mode);
const bar = (db: number): string => '#'.repeat(Math.max(0, Math.round((db + 50) / 2)));
console.log(`order  rel  abs   (${mode})`);
console.log(rows.map((r) => `${r.order.toFixed(1).padStart(5)} ${r.db.toFixed(0).padStart(4)} ${r.level.toFixed(1).padStart(6)} ${bar(r.db)}`).join('\n'));
if (whistle) console.log(`turbine whistle ${whistle.hz.toFixed(0)} Hz (shaft ${whistle.shaft.toFixed(2)}): ${whistle.db.toFixed(0)} dB rel, ${whistle.level.toFixed(1)} abs ${bar(whistle.db)}`);
