// A page's markup gives each id once. Pages find their elements by id (`this.$('…')`, getElementById, querySelector),
// which returns the first one, so a second element with the same id is never reached: the lap scene's link to the car
// lap once shared its id with the scene's car list, and the link stayed hidden while the list was shown and hidden in
// its place; the gearbox drive panel's SMG block once shared its id with the dash's ignition column, and only the order
// of the two in the page kept the ignition from being hidden. The test reads every module's literal `id="…"` and wants
// each once per folder, since a folder's modules build one page together; pages in different folders are never shown
// together and may reuse ids.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });

describe('markup ids', () => {
  it('no folder gives one id to two elements', () => {
    const seen = new Map<string, string>();
    const repeated: string[] = [];
    for (const file of files('src')) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\bid="([A-Za-z][\w-]*)"/g)) {
        const key = `${dirname(file)} #${m[1]!}`;
        const first = seen.get(key);
        if (first) repeated.push(`${m[1]}: ${first} and ${file}`);
        else seen.set(key, file);
      }
    }
    expect(repeated).toEqual([]);
  });
});
