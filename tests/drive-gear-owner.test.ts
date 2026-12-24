// «Gears» of «The drive» (gear-owner.ts): which positions a car has, and that the visitor's gear takes the lever from the
// driver and from the box, but the first gear of a standing car only sets a D off. And when the drive's card folds.

import { describe, expect, it } from 'vitest';
import { onTheWay } from '../src/ui/car/card-fold.ts';
import { gearOwner, gearOwners } from '../src/ui/car/gear-owner.ts';
import type { VehicleFrame } from '../src/vehicle/vehicle-frame.ts';

const frame = (ownGears: boolean | null, auto: boolean | null): Pick<VehicleFrame, 'lap' | 'dct'> => ({
  ...(ownGears === null ? {} : { lap: { ownGears } as VehicleFrame['lap'] }),
  ...(auto === null ? {} : { dct: { auto } as VehicleFrame['dct'] }),
});

describe('who shifts', () => {
  it('offers the driver on the lap, the box where it shifts itself, and the visitor always', () => {
    expect(gearOwners(true, true)).toEqual(['driver', 'box', 'you']);
    expect(gearOwners(true, false)).toEqual(['driver', 'you']);
    expect(gearOwners(false, true)).toEqual(['box', 'you']);
    expect(gearOwners(false, false)).toEqual(['you']);
  });

  it('reads the position from the load: the driver over the box, the box over nobody', () => {
    expect(gearOwner(frame(true, true))).toBe('driver');
    expect(gearOwner(frame(false, true))).toBe('box');
    expect(gearOwner(frame(false, false))).toBe('you');
    expect(gearOwner(frame(null, true))).toBe('box');
    expect(gearOwner(frame(false, null))).toBe('you');
  });
});

describe('the card on the move', () => {
  it('folds once the car goes and opens once it stands, with nothing between to flicker at', () => {
    expect(onTheWay(false, 0.5)).toBe(false);
    expect(onTheWay(false, 1.2)).toBe(true);
    expect(onTheWay(true, 0.5)).toBe(true);
    expect(onTheWay(true, -0.1)).toBe(false);
  });
});
