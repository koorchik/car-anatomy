// A page's markup gives each id once. Pages find their elements by id (`this.$('…')`, getElementById), which returns the
// first one, so a second element with the same id is never reached: the lap scene's link to the car lap once shared its
// id with the scene's car list, and the link stayed hidden while the list was shown and hidden in its place. The test
// reads every module's literal `id="…"` and wants each once per module; two pages that are never shown together may
// reuse ids across modules.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });

describe('markup ids', () => {
  it('no module gives one id to two elements', () => {
    const repeated: string[] = [];
    for (const file of files('src')) {
      const seen = new Set<string>();
      for (const m of readFileSync(file, 'utf8').matchAll(/\bid="([A-Za-z][\w-]*)"/g)) {
        if (seen.has(m[1]!)) repeated.push(`${file}: ${m[1]}`);
        seen.add(m[1]!);
      }
    }
    expect(repeated).toEqual([]);
  });
});
