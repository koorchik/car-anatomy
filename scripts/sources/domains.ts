// The domains of the knowledge base, a file each (domains/<id>.ts), and which of them a record or a file belongs to.

import type { Domain } from './domain.ts';
import { DOMAIN as BRAKES } from './domains/brakes.ts';
import { DOMAIN as COMBUSTION } from './domains/combustion.ts';
import { DOMAIN as DRIVETRAINS } from './domains/drivetrains.ts';
import { DOMAIN as ENGINES } from './domains/engines.ts';
import { DOMAIN as GEARBOXES } from './domains/gearboxes.ts';
import { DOMAIN as LUBRICATION } from './domains/lubrication.ts';
import { DOMAIN as SOUND } from './domains/sound.ts';
import { DOMAIN as SUSPENSION } from './domains/suspension.ts';
import { DOMAIN as TYRES } from './domains/tyres.ts';
import { DOMAIN as VEHICLE } from './domains/vehicle.ts';

export const DOMAINS: readonly Domain[] = [ENGINES, COMBUSTION, SOUND, GEARBOXES, DRIVETRAINS, SUSPENSION, BRAKES, VEHICLE, TYRES, LUBRICATION];
export const domainById = (id: string): Domain | undefined => DOMAINS.find((d) => d.id === id);

/** The kind a record is listed under in its domain: «brakes», or «articles/brake-articles» for a text. */
export const kindOf = (record: string): string => (record.startsWith('articles/') ? record.split('/').slice(0, 2).join('/') : record.split('/')[0]!);
export const domainOfRecord = (record: string): Domain | undefined => DOMAINS.find((d) => kindOf(record) in d.records);

const covers = (above: string, file: string): boolean => file === above || file.startsWith(`${above}/`);
/** Whose a file of the code is: the longest path that covers it decides. */
export function domainOfFile(file: string): Domain | undefined {
  let best: { domain: Domain; path: string } | undefined;
  for (const domain of DOMAINS) for (const path of domain.code) if (covers(path, file) && path.length > (best?.path.length ?? 0)) best = { domain, path };
  return best?.domain;
}
