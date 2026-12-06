// What the engine pages say of themselves in the shell's TitleBlock (src/ui/engines/title.ts): the modes 'Overview /
// On the dyno', whose addresses keep the layers and the way back to the car, and whose 'Overview' asks for the dyno off
// only while it is on (an address without m= leaves the dyno as it is, from one engine to the next).

import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/shell/routes.ts';
import { engineModes, OVERVIEW_MODE } from '../src/ui/engines/title.ts';

describe('the engine pages’ modes', () => {
  it('marks the overview and leads to the dyno, the layers and the car kept', () => {
    const modes = engineModes(parseRoute('#/engines/v8-cross?l=oil,coolant&car=bmw-m3-e30'), false);
    expect(modes.map((m) => [m.key, m.current])).toEqual([
      ['overview', true],
      ['dyno', false],
    ]);
    expect(modes[0]!.href).toBe('#/engines/v8-cross?l=oil,coolant&car=bmw-m3-e30');
    expect(modes[1]!.href).toBe('#/engines/v8-cross?l=oil,coolant&car=bmw-m3-e30&m=dyno');
  });

  it('asks for the dyno off from the dyno, on the same engine', () => {
    const modes = engineModes(parseRoute('#/engines/b6/porsche-cayman-981-3-4?m=dyno'), true);
    expect(modes.find((m) => m.current)?.key).toBe('dyno');
    expect(parseRoute(modes[0]!.href)).toMatchObject({ page: 'catalogue', path: ['b6', 'porsche-cayman-981-3-4'], query: { m: OVERVIEW_MODE } });
    expect(parseRoute(modes[1]!.href).query.m).toBe('dyno');
  });

  // Back from the dyno would land on an address without m=, which leaves the dyno on: the modes make no entry.
  it('changes the mode in place, without a history entry', () => {
    for (const dyno of [false, true]) expect(engineModes(parseRoute('#/engines/v8-cross'), dyno).every((m) => m.replace)).toBe(true);
  });
});
