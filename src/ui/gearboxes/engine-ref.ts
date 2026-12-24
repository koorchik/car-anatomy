// The engine a gearbox page names: its page, its short name and its power, from the records alone.

import { engineHref } from '../../data/design-engines.ts';
import { engineById, engineFacts } from '../../data/engines.ts';

export interface EngineRef {
  href: string;
  name: string;
  powerHp: number | null;
  /** A design of the engine designer stands for it. */
  own: boolean;
}

export function engineRef(id: string): EngineRef {
  const facts = engineFacts(id);
  const spec = engineById(id);
  return { href: engineHref(id), name: facts?.engineCode || spec?.example || facts?.name || id, powerHp: facts?.powerHp ?? null, own: !spec };
}
