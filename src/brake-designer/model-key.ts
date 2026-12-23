// What of a design the pictures are built from: two designs with one key look alike, so the page keeps the model it has.
// The pads' compound, the pedal and the electronics change nothing that is drawn. No t().

import { axleOf, DISC_KEYS, DRUM_KEYS, ENDS, PARK_KEYS, type BrakeDesign } from './design.ts';

export function modelKey(d: BrakeDesign): string {
  const axles = ENDS.map((end) => {
    const a = axleOf(d, end);
    return a.brake === 'disc' ? ['disc', ...DISC_KEYS.filter((k) => k !== 'pad').map((k) => a[k])] : ['drum', ...DRUM_KEYS.filter((k) => k !== 'lining').map((k) => a[k])];
  });
  return JSON.stringify([d.car, ...axles, d.parking, ...(d.parking === 'drum-in-disc' ? [d[PARK_KEYS.drumMm]] : [])]);
}
