// English for the gearboxes of the four-wheel-drive cars (src/data/gearboxes/awd.ts), by record id. They have no page of their own.

import type { GearboxTextEn } from './apply-gearbox.ts';
import type { GearboxId } from '../../data/ids.ts';

export const GEARBOX_AWD_EN: Readonly<Partial<Record<GearboxId, GearboxTextEn>>> = {
  'audi-0b5': {
    verifyNote:
      'The tooth counts of all seven gears (48:13, 47:21, 53:34, 47:40, 43:47, 38:51, 37:60) and of reverse (53:18) come from Audi’s workshop manual for the first Q5, for the 155 kW 2.0 TFSI engine. ' +
      'There the front final drive is made of two pairs, a spur pair 35:31 and a bevel pair 33:8, 4.657 together. In the model the bevel pair sits in the transmission, and the spur pair at the center differential, where the side shaft begins. ' +
      'That the odd gears sit on the solid shaft and the even ones and reverse on the hollow one, the order of the gears, 4, 6, 2, R, 1, 3, 7, 5, and the triple-cone synchronizers on 1–3 and reverse come from an Audi text of 2008, which we read in a copy. ' +
      'The modules, helix angles, the 90 mm center distance, the single output shaft, the gear on the reverse shaft that meshes with second gear, the sleeves and the clutch plates are our reconstruction.',
  },
  'audi-0cj': {
    verifyNote:
      'The ratios 3.188 / 2.190 / 1.517 / 1.057 / 0.738 / 0.557 / 0.433, reverse 2.750 and the final drive 5.302 come from Audi’s data sheet of the Q5 45 TFSI quattro S tronic (April 2024). ' +
      'The gearbox code 0CJ is named in an Audi service bulletin on quattro ultra. ' +
      'Audi does not publish the tooth counts, the shafts or the order of the gears. All of that is our reconstruction, modeled on the earlier 0B5: a single output shaft and a 90 mm center distance. It gives five of the gears and reverse to within 0.1%, sixth to 0.2% and seventh (19/44) to 0.3%, and a 53/10 final drive gives 5.300.',
  },
  'porsche-macan-pdk': {
    verifyNote:
      'The ratios 3.69 / 2.15 / 1.41 / 1.03 / 0.79 / 0.63 / 0.52, reverse 2.94 and the rear axle’s final drive 4.67 come from Porsche’s technical data for the Macan (August 2021). ' +
      'Porsche does not publish the front final drive, the tooth counts, the shafts or the order of the gears. The reconstruction is ours: a single output shaft, a 90 mm center distance and the gears in the order of Audi’s 0B5. It gives every ratio to the last published digit. We chose the front pair, 61/13 (4.69), so that both axles turn almost alike on their tires.',
  },
};
