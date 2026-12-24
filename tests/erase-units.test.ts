import { describe, expect, it } from 'vitest';
import { eraseUnits } from '../scripts/erase-units.ts';

const PAGE = '/site/src/ui/page.ts';
const imports = "import { Metres, mmToM, Seconds as S } from '../shared/units.ts';\n";
const erased = (code: string): string => eraseUnits(imports + code, PAGE)!.slice(imports.length);

describe('the build takes the names of the units out of the code', () => {
  it('leaves the number of a call as one operand, wherever the call stands', () => {
    expect(erased('export const LAG = S(0.05);')).toBe('export const LAG =  (0.05);');
    expect(erased('const f = (a, b) => { return 2 * Metres(a + b); };')).toBe('const f = (a, b) => { return 2 *  (a + b); };');
    expect(erased('const g = Metres(x - Metres(1));')).toBe('const g =  (x -  (1));');
  });

  it('keeps the places in a file with Cyrillic text', () => {
    expect(erased("const t = ['Коробка', Metres(1), 'передач'];")).toBe("const t = ['Коробка',  (1), 'передач'];");
  });

  it('keeps a conversion, a unit handed over as a function and a method of the same name', () => {
    const code = 'const x = mmToM(5) + quantityIn(Metres, raw) + car.Metres(3);';
    expect(eraseUnits(imports + code, PAGE)).toBeNull();
  });

  it('knows the brakes\' short names, and touches no namesake from elsewhere', () => {
    expect(eraseUnits("import { N } from '../units.ts';\nN(4634);", '/site/src/brakes/runs/stop.ts')).toBe("import { N } from '../units.ts';\n (4634);");
    expect(eraseUnits("import { N } from './units.ts';\nN(4634);", PAGE)).toBeNull();
  });
});
