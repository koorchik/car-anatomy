// A car named on a script's command line, as the id the models take: a misspelt one stops the script with the list.

import { CAR_IDS, ELECTRIC_CAR_IDS, isBodyCarId, isCarId, type BodyCarId, type CarId } from '../src/data/ids.ts';

/** A car of the site, the electric ones too. */
export function askedCar(text: string): BodyCarId {
  if (!isBodyCarId(text)) throw new Error(`no car ${text}; cars: ${[...CAR_IDS, ...ELECTRIC_CAR_IDS].join(', ')}`);
  return text;
}

/** A car with an engine and a gearbox of the site. */
export function askedRecordCar(text: string): CarId {
  if (!isCarId(text)) throw new Error(`no car ${text}; cars: ${CAR_IDS.join(', ')}`);
  return text;
}
