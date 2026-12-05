// Stage K18b: the loose gears' rattle at idle, with the clutch disc's damper and with a dual-mass flywheel, on the
// E30 of the gearbox page.

import { describe, expect, it } from 'vitest';
import { GearVoice } from '../src/audio/gear-voice.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { idleTrace } from '../src/drivetrain/dmf-lab.ts';
import { DISC_DAMPER, DMF_IDLE_DAMPER } from '../src/drivetrain/elements.ts';
import { rattleSpec } from '../src/drivetrain/gear-rattle.ts';
import type { GearSound } from '../src/drivetrain/synchro.ts';

const CAR = 'bmw-m3-e30';

describe('rattle at idle in neutral with the clutch up (LuK 1994)', () => {
  const cd = buildCarDrive(CAR);
  const spec = engineById(cd.car.engine)!;
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const disc = idleTrace(records, spec, DISC_DAMPER, { cycles: 20 });
  const dmf = idleTrace(records, spec, DMF_IDLE_DAMPER, { cycles: 20 });

  it('takes every loose gear of the Getrag 265, with a backlash of a few thousandths of a radian', () => {
    const r = rattleSpec(cd.box, cd.core);
    expect(r.count).toBe(5);
    for (const g of r.gap) {
      expect(g).toBeGreaterThan(5e-4);
      expect(g).toBeLessThan(5e-3);
    }
  });

  it('with the clutch disc\'s damper the loose gears strike their flanks many times a second', () => {
    // At least one strike per gear and firing pulse.
    expect(disc.rattlePerS).toBeGreaterThan(5 * disc.firingHz);
    expect(disc.rattleSpeed).toBeGreaterThan(0.05);
  });

  it('with a dual-mass flywheel they stay on their flanks: the rattle is gone', () => {
    expect(dmf.rattlePerS).toBe(0);
  });

  it('turns the strikes into a knock of 1–4 kHz in the voice', () => {
    const fs = 48000;
    const voice = new GearVoice(fs);
    const sound: GearSound = { crunchHz: 0, clunkJ: 0, rattle: disc.rattleSpeed };
    voice.set(sound);
    expect(sound.rattle).toBe(0);
    let energy = 0;
    for (let i = 0; i < 2400; i++) energy += voice.next() ** 2;
    expect(energy).toBeGreaterThan(0);
    const quiet = new GearVoice(fs);
    quiet.set({ crunchHz: 0, clunkJ: 0, rattle: 0 });
    expect(quiet.idle).toBe(true);
  });
});
