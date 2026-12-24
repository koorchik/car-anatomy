// The main thread's loads come with the chunks that use them (src/engine/load-registry.ts): every module that puts a load
// on the crank registers its kind, as the class the audio thread builds for it, and the main chunk brings none of them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENGINES } from '../src/data/engines.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { sizeAbsorber } from '../src/engine/dyno-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { LoadSpec } from '../src/engine/load.ts';
import { Seconds } from '../src/shared/units.ts';
import { chain, filesUnder, reachable, ROOT } from './import-graph.ts';

/** Which kind each module puts on the crank. A new one is listed here, and registers its kind itself. */
const PLACES: Record<string, LoadSpec['kind']> = {
  'src/ui/car/drive-mode.ts': 'vehicle',
  'src/ui/car/lap-mode.ts': 'lap-trace',
  'src/ui/car/lift-drive.ts': 'vehicle',
  'src/ui/dyno/dyno-panel.ts': 'dyno',
  'src/ui/engines/sump-host.ts': 'lap-trace',
  'src/ui/gearboxes/automatic/car-mode.ts': 'automatic',
  'src/ui/gearboxes/car-mode.ts': 'vehicle',
  'src/ui/gearboxes/power-split/section.ts': 'hybrid',
  'src/ui/how/road-sound.ts': 'lap-trace',
  'src/ui/tyres/attack-sound.ts': 'lap-trace',
};

interface Node {
  type: string;
  [key: string]: unknown;
}
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/** Every node of a file's syntax tree. */
function* nodes(at: unknown): Generator<Node> {
  if (Array.isArray(at)) for (const item of at) yield* nodes(item);
  if (!isNode(at)) return;
  yield at;
  for (const value of Object.values(at)) if (typeof value === 'object') yield* nodes(value);
}

interface Loads {
  /** Puts a load on the crank: Drive.setLoad with anything but null. The brakes' car takes three weights. */
  puts: boolean;
  /** registerLoad('kind', Class) at the module's top level, so that it has run before anything in the module can. */
  registers: Map<string, string>;
  /** The kinds of the commands written out: loadCommand({ kind: '…' }). */
  commands: Set<string>;
}

function loadsOf(file: string): Loads {
  const out: Loads = { puts: false, registers: new Map(), commands: new Set() };
  const text = readFileSync(join(ROOT, file), 'utf8');
  if (!/setLoad|loadCommand|registerLoad/.test(text)) return out;
  const { program } = parseSync(file, text);
  for (const node of nodes(program)) {
    if (node.type !== 'CallExpression') continue;
    const args = node.arguments as Node[];
    const callee = node.callee as Node;
    const method = callee.type === 'MemberExpression' ? (callee.property as Node).name : null;
    if (method === 'setLoad' && args.length === 1 && !(args[0]!.type === 'Literal' && args[0]!.value === null)) out.puts = true;
    if (method === 'loadCommand' && args[0]?.type === 'ObjectExpression') {
      for (const p of args[0].properties as Node[]) if ((p.key as Node | undefined)?.name === 'kind') out.commands.add(String((p.value as Node).value));
    }
  }
  for (const statement of program.body as unknown as Node[]) {
    const call = statement.type === 'ExpressionStatement' ? (statement.expression as Node) : null;
    if (call?.type !== 'CallExpression' || (call.callee as Node).name !== 'registerLoad') continue;
    const [kind, load] = call.arguments as Node[];
    out.registers.set(String(kind!.value), String(load!.name));
  }
  return out;
}

const FILES = new Map(filesUnder('src').filter((f) => f !== 'src/audio/drive.ts').map((f) => [f, loadsOf(f)] as const));

describe('the places that put a load on the crank', () => {
  it('are the ones listed', () => {
    expect([...FILES].filter(([, l]) => l.puts).map(([f]) => f).sort()).toEqual(Object.keys(PLACES).sort());
  });

  // What the audio thread builds for each kind: `case 'dyno': return new DynoLoad(spec)`.
  const built = new Map([...readFileSync(join(ROOT, 'src/engine/loads.ts'), 'utf8').matchAll(/case '([\w-]+)':\s*return new (\w+)\(/g)].map((m) => [m[1]!, m[2]!]));

  it.each(Object.entries(PLACES))('%s registers %s, as the audio thread builds it', (file, kind) => {
    const { registers, commands } = FILES.get(file)!;
    expect(built.get(kind)).toBeDefined();
    expect([...registers]).toEqual([[kind, built.get(kind)]]);
    // Its own commands are for that kind: the list above says what the module does.
    for (const command of commands) expect(command).toBe(kind);
  });

  it('are the only ones to register', () => {
    expect([...FILES].filter(([f, l]) => l.registers.size && !(f in PLACES)).map(([f]) => f)).toEqual([]);
  });
});

describe('the main chunk', () => {
  // The home page's too, which comes without the shell.
  it.each(['src/shell/app.ts', 'src/home/home.ts'])('%s brings no load, no drivetrain core, no car on its suspension, no synthesizer and no car records', (start) => {
    const from = reachable(start);
    const HEAVY = /^src\/(engine\/(loads|dyno-load)|vehicle\/[\w-]+-load|drivetrain\/|suspension\/|audio\/synth\.ts|data\/(cars|drivelines|drive-cars|awd-cars)\b)/;
    expect([...from.keys()].filter((f) => HEAVY.test(f)).map((f) => chain(from, f))).toEqual([]);
  });
});

describe('a kind nobody has registered', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('is refused by name, and what is on the crank stays', async () => {
    vi.resetModules();
    vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined });
    const { Drive } = await import('../src/audio/drive.ts');
    const { registerLoad } = await import('../src/engine/load-registry.ts');
    const { DynoLoad } = await import('../src/engine/dyno-load.ts');
    const engine = buildEngine(ENGINES[0]!);
    const map = catalogueTorqueMap(engine.spec);
    const spec = sizeAbsorber(map, 'eddy');
    const drive = new Drive(engine);
    drive.setTorqueMap(map);
    expect(() => drive.setLoad(spec)).toThrow(/kind 'dyno'.*registerLoad/);
    expect(drive.takeReadings()).toEqual([]);
    drive.tick(Seconds(0.01));
    expect(drive.takeReadings()).toEqual([]);

    registerLoad('dyno', DynoLoad);
    drive.setLoad(spec);
    drive.tick(Seconds(0.01));
    expect(drive.takeReadings()).toHaveLength(1);
    expect(() => drive.setLoad({ kind: 'cvt' } as LoadSpec)).toThrow(/kind 'cvt'/);
    drive.tick(Seconds(0.01));
    expect(drive.takeReadings()).toHaveLength(1);
  });
});
