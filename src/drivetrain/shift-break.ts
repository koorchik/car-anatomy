// How long an upshift breaks the drive in the quasi-static runs (runs.ts, drive-layout/designer/quasi-launch.ts, as the
// gearbox designer's evaluate.ts has it): the driver keeps the clutch open for RUN.shiftS, or longer where the
// synchroniser of the next gear needs it to slow the input side, the whole clutch disc with it (elements.ts
// discInertia). A dual-clutch box does not break the drive and does not ask. No DOM, no text.

import { Millimetres, NewtonMetres, type Newtons, RadPerS, type Seconds } from '../shared/units.ts';
import type { CarDrive } from './car-model.ts';
import { discInertia, estimatedSynchro } from './elements.ts';
import { coneTorque, syncTime } from './synchro-math.ts';
import { inputSideInertia, looseGearRatio } from './synchro.ts';

/** What of a car's drive the synchronisers see: a four-wheel drive has the same. */
export type ShiftedDrive = Pick<CarDrive, 'box' | 'gears' | 'spinLoss' | 'launch'>;

/**
 * The break of every upshift k → k+1 from the input speed `omega`, s: at least `openS`, the sleeve pushed with `forceN`.
 */
export function shiftBreaks(cd: ShiftedDrive, omega: RadPerS, openS: Seconds, forceN: Newtons): Seconds[] {
  const { clutch } = cd.launch;
  if (!clutch) return cd.gears.slice(1).map(() => openS);
  const inputInertia = inputSideInertia(cd.box, discInertia(Millimetres(2 * clutch.rOut), clutch.faces / 2));
  // The rings follow the gear pairs' centre distance, which any mesh of the input shaft has.
  const { input } = cd.box.spec;
  const estimated = estimatedSynchro(cd.box.meshes.find((m) => m.memberA === input || m.memberB === input)!.axisDistance);
  return cd.gears.slice(1).map((to, k) => {
    const loose = looseGearRatio(cd.box, to.name);
    if (!loose) return openS;
    const share = to.ratio / cd.gears[k]!.ratio;
    const mean = (omega * (1 + share)) / 2;
    const t = syncTime({
      inputInertia,
      inputSpeedChange: RadPerS(omega * (1 - share)),
      ratio: loose.ratio,
      coneNm: coneTorque(loose.def ?? estimated, forceN),
      dragNm: NewtonMetres(cd.spinLoss.a + cd.spinLoss.b * mean),
      direction: 'up',
    });
    return Math.max(openS, t);
  }) as Seconds[];
}
