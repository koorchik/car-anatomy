import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_GEARBOXES, gearboxById } from '../src/data/gearboxes.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { hybridCarById } from '../src/data/hybrid-cars.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { centreDistance, shiftSumForCentre } from '../src/drivetrain/gear-geometry.ts';
import { layshaftSpec, type LayshaftDesc } from '../src/drivetrain/layouts/layshaft.ts';
import { finalRatio, speedRatio, transaxleSpec, type TransaxleDesc } from '../src/drivetrain/layouts/transaxle.ts';
import { analyseState, buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import type { GearboxSpec } from '../src/drivetrain/spec.ts';
import { assemblableCounts, chosenPlanetCount, planetarySpec, type PlanetaryDesc } from '../src/drivetrain/layouts/planetary.ts';
import { exactEfficiency } from '../src/drivetrain/mesh-losses.ts';
import { ZF8HP_GEARS } from '../src/data/gearboxes/zf-8hp.ts';
import {
  DIFF, ENGINE_CARRIER, MG1, MG1_ROTOR, MG2, MG2_ROTOR, mg1StillOutput, powerSplitSpec, REDUCTION_CARRIER, RING, splitKinematics, type PowerSplitDesc,
} from '../src/drivetrain/layouts/power-split.ts';
import type { BodyCarId, CarId } from '../src/data/ids.ts';
import { Degrees, Millimetres, RadPerS } from '../src/shared/units.ts';

const e30Record = gearboxById('manual-rwd')!;
const e30 = buildGearbox(gearboxSpec(e30Record));
const mz6 = buildGearbox(gearboxSpec(gearboxById('tr6060-mz6')!));
const civicRecord = gearboxById('manual-transaxle')!;
const civic = buildGearbox(gearboxSpec(civicRecord));
const p992Record = gearboxById('manual-transaxle/porsche-911-carrera-t-992')!;
const p992 = buildGearbox(gearboxSpec(p992Record));
/** The gearbox a car's own Driveline names (src/data/drivelines.ts). */
const drivelineGearbox = (id: BodyCarId): string | undefined => {
  const power = drivelineById(id)?.power;
  return power && 'gearbox' in power ? power.gearbox : undefined;
};
const meshName = (box: typeof e30, j: number) => `${box.meshes[j]!.a}/${box.meshes[j]!.b}`;
const forward = ['1', '2', '3', '4', '5'];

describe('catalogue', () => {
  it.each(ALL_GEARBOXES.map((g) => [g.id, g] as const))('%s builds', (_id, record) => {
    expect(() => buildGearbox(gearboxSpec(record))).not.toThrow();
  });

  it('every drive car names a gearbox that exists and names the car back', () => {
    for (const [id, car] of Object.entries(DRIVE_CARS)) {
      expect(car.car, id).toBe(id);
      expect(gearboxById(car.gearbox)?.car, car.car).toBe(car.car);
    }
    // A power-split car has no clutch and so no DriveCar: its hybrid record names the box instead (stage K15b); a
    // four-wheel-drive car's AWD record does (stage K16a), or its Driveline where an AWD record cannot describe it (V4b, V4d).
    for (const record of ALL_GEARBOXES.filter((g) => g.car !== null)) {
      expect(DRIVE_CARS[record.car! as CarId]?.gearbox ?? hybridCarById(record.car!)?.gearbox ?? awdCarById(record.car!)?.gearbox ?? drivelineGearbox(record.car!), record.id).toBe(record.id);
    }
  });

  it('a spur gear has a plain zero helix, not −0', () => {
    for (const record of ALL_GEARBOXES) {
      for (const g of gearboxSpec(record).gears) if (g.helix === 0) expect(Object.is(g.helix, 0), `${record.id} ${g.id}`).toBe(true);
    }
  });
});

describe('inertia', () => {
  it('a gear turns as the steel ring from its bore to its reference circle: ½·m·(r² + r_b²)', () => {
    const spec = gearboxSpec(e30Record);
    const g = spec.gears[0]!;
    const withFace = (faceWidth: number): GearboxSpec => ({ ...spec, gears: [{ ...g, bore: Millimetres(20), faceWidth: Millimetres(faceWidth) }, ...spec.gears.slice(1)] });
    const [narrow, wide] = [buildGearbox(withFace(g.faceWidth)), buildGearbox(withFace(2 * g.faceWidth))];
    const at = narrow.members.indexOf(g.member);
    const r = (g.module * g.teeth) / Math.cos((g.helix * Math.PI) / 180) / 2000;
    const bore = 0.01;
    const mass = 7850 * Math.PI * (r * r - bore * bore) * (g.faceWidth / 1000);
    expect(wide.inertia[at]! - narrow.inertia[at]!).toBeCloseTo((mass * (r * r + bore * bore)) / 2, 12);
  });
});

describe('descriptions that cannot be built are refused', () => {
  const desc = e30Record.layout.desc as LayshaftDesc;
  it('a sleeve engaging a speed the box does not have', () => {
    expect(() => layshaftSpec({ ...desc, sleeves: [...desc.sleeves, { id: '6', front: 6, back: null }] })).toThrow(/speeds 1–5/);
  });

  it('two direct speeds', () => {
    expect(() => layshaftSpec({ ...desc, speeds: [...desc.speeds.slice(0, 3), 'direct', 'direct'] })).toThrow(/only one speed/);
  });

  it('a gear with no teeth or a fraction of a tooth', () => {
    for (const teeth of [0, 20.5, -20]) {
      const spec = layshaftSpec(desc);
      const broken: GearboxSpec = { ...spec, gears: spec.gears.map((g) => (g.id === 'counter-1' ? { ...g, teeth } : g)) };
      expect(() => buildGearbox(broken), `${teeth}`).toThrow(/teeth/);
    }
  });
});

describe('ratios from teeth', () => {
  it('BMW M3 E30: the published ratios to the last published digit', () => {
    // The homologation forms print every ratio, reverse too, to three places.
    e30Record.published.ratios.forEach((published, k) => {
      expect(Math.abs(stateByName(e30, String(k + 1)).ratio! - published), `gear ${k + 1}`).toBeLessThanOrEqual(0.0005);
    });
    expect(stateByName(e30, '5').ratio).toBeCloseTo(1, 12);
    expect(Math.abs(Math.abs(stateByName(e30, 'R').ratio!) - e30Record.published.reverse!)).toBeLessThanOrEqual(0.0005);
  });

  it("Honda Civic Type R FK8: every figure Honda publishes, cut after three places as we read Honda's figures", () => {
    // Honda Europe: 3.625 / 2.115 / 1.529 / 1.125 / 0.911 / 0.734, reverse 3.757, final drive 4.111. Sixth, 36/49 =
    // 0.73469, is 0.734 in Europe and 0.735 on Honda's US sheet, so the European one cuts rather than rounds.
    const cut = (r: number) => Math.floor(Math.abs(r) * 1000 + 1e-9);
    const published = civicRecord.published;
    published.ratios.forEach((p, k) => expect(cut(speedRatio(civic, stateByName(civic, String(k + 1)))!), `gear ${k + 1}`).toBe(Math.round(p * 1000)));
    expect(cut(speedRatio(civic, stateByName(civic, 'R'))!)).toBe(Math.round(published.reverse! * 1000));
    expect(cut(finalRatio(civic.spec)!)).toBe(Math.round(published.finalDrive! * 1000));
    expect(finalRatio(civic.spec)).toBeCloseTo(74 / 18, 12);
  });

  it('Porsche 911 Carrera T (992): every figure Porsche publishes, to its two places', () => {
    const published = p992Record.published;
    expect(p992.states.filter((s) => s.kind === 'gear' && s.ratio! > 0)).toHaveLength(7);
    published.ratios.forEach((p, k) => expect(Math.abs(Math.abs(speedRatio(p992, stateByName(p992, String(k + 1)))!) - p), `gear ${k + 1}`).toBeLessThanOrEqual(0.005));
    expect(Math.abs(Math.abs(speedRatio(p992, stateByName(p992, 'R'))!) - published.reverse!)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(finalRatio(p992.spec)! - published.finalDrive!)).toBeLessThanOrEqual(0.005);
  });

  it("a transaxle's overall ratio is its speed times its final drive, and the drive car states the same final drive", () => {
    for (const box of [civic, p992]) {
      const final = finalRatio(box.spec)!;
      for (const s of box.states.filter((x) => x.kind === 'gear')) {
        // A two-shaft box turns its output shaft against the input in every forward speed; the final drive turns it back.
        expect(s.ratio!, `${box.spec.id} ${s.name}`).toBeCloseTo(-speedRatio(box, s)! * final, 9);
      }
      const car = Object.values(DRIVE_CARS).find((c) => c.gearbox === box.spec.id)!;
      expect(Math.abs(car.finalDrive.ratio - final), box.spec.id).toBeLessThanOrEqual(0.005);
    }
  });

  // Stage K16b: the boxes of the four-wheel-drive page, and the Focus RS's, whose second pinion is on the same ring
  // gear. The STI's third and fourth and the GR Yaris's third are the nearest pairs a 15–35° helix allows (the records'
  // notes), so every figure holds to 0.001, reverse to the pair found.
  it.each([
    ['subaru-ty856', 0.001],
    ['toyota-h151f', 0.001],
    ['toyota-gr-yaris-6mt', 0.001],
    ['manual-transaxle/ford-focus-rs-mk3', 0.001],
  ] as const)('%s: the overall ratios from the teeth match the published ones', (id, tol) => {
    const record = gearboxById(id)!;
    const box = buildGearbox(gearboxSpec(record));
    const p = record.published;
    const final = finalRatio(box.spec) ?? 1;
    if (p.finalDrive !== undefined) expect(Math.abs(final - p.finalDrive)).toBeLessThan(tol);
    // A speed on the second output shaft is toothed for its overall ratio over the first final drive.
    const own = (speed: number | 'R'): number => (p.secondFinalDrive?.speeds.includes(speed) ? p.secondFinalDrive.ratio / p.finalDrive! : 1);
    p.ratios.forEach((r, i) => {
      const s = stateByName(box, String(i + 1));
      const ratio = Math.abs(finalRatio(box.spec) ? speedRatio(box, s)! : s.ratio!);
      expect(Math.abs(ratio - r * own(i + 1)), `${id} ${i + 1}`).toBeLessThan(tol);
    });
    const rev = stateByName(box, 'R');
    const revRatio = Math.abs(finalRatio(box.spec) ? speedRatio(box, rev)! : rev.ratio!);
    expect(Math.abs(revRatio - p.reverse! * own('R')), `${id} R`).toBeLessThan(0.0015);
  });

  it('TR-6060 MZ6: first gear 2.9655 from the real teeth 29/38 and 19/43', () => {
    const first = stateByName(mz6, '1').ratio!;
    expect(first).toBeCloseTo((38 * 43) / (29 * 19), 12);
    expect(Math.abs(first - 2.9655)).toBeLessThan(5e-5);
    expect(Math.abs(first - 2.966)).toBeLessThanOrEqual(0.0005);
  });
});

describe('state kinds', () => {
  it('neutral leaves the output free, each gear leaves one motion', () => {
    const n = stateByName(e30, 'N');
    expect(n.kind).toBe('neutral');
    expect(n.dof).toBeGreaterThan(1);
    for (const name of [...forward, 'R']) {
      const s = stateByName(e30, name);
      expect(s.kind, name).toBe('gear');
      expect(s.dof, name).toBe(1);
    }
  });

  it('two gears of a manual at once jam it', () => {
    const elements = e30.spec.elements.map((e) => e.id);
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        expect(analyseState(e30, [elements[i]!, elements[j]!]).kind, `${elements[i]}+${elements[j]}`).toBe('locked');
      }
    }
  });

  it('a brake tells which shaft is held', () => {
    const base = gearboxSpec(e30Record);
    const spec: GearboxSpec = {
      ...base,
      elements: [
        ...base.elements,
        { id: 'hold-output', kind: 'brake', a: 'output', b: null },
        { id: 'hold-input', kind: 'brake', a: 'input', b: null },
      ],
    };
    const box = buildGearbox(spec);
    expect(analyseState(box, ['hold-output']).kind).toBe('output-locked');
    expect(analyseState(box, ['hold-input']).kind).toBe('input-locked');
    expect(analyseState(box, ['hold-input', 'sync-1']).kind).toBe('locked');
    expect(analyseState(box, ['hold-output', 'hold-input']).kind).toBe('locked');
  });
});

describe('sign', () => {
  it('in every box forward gears turn the output with the crank, reverse against it', () => {
    for (const record of ALL_GEARBOXES) {
      const box = buildGearbox(gearboxSpec(record));
      // A motorcycle's primary drive is an external mesh ahead of the clutch, outside the box's spec: the mainshaft
      // turns against the crank, so the box itself reverses and the countershaft turns with the crank again.
      const primary = record.layout.kind === 'sequential' ? -1 : 1;
      for (const s of box.states.filter((x) => x.kind === 'gear')) {
        if (s.name === 'R') expect(primary * s.ratio!, `${record.id} R`).toBeLessThan(0);
        else expect(primary * s.ratio!, `${record.id} ${s.name}`).toBeGreaterThan(0);
      }
    }
    expect(stateByName(e30, 'R').kind).toBe('gear');
  });

  it('the countershaft turns against the input, a loose gear and the reverse idler with it', () => {
    const speeds = stateByName(e30, '1').speeds!;
    const at = (m: string) => speeds[e30.members.indexOf(m)]!;
    expect(at('counter')).toBeCloseTo(-23 / 38, 12);
    expect(at('gear-2')).toBeCloseTo((23 / 38) * (22 / 32), 12);
    expect(at('idler')).toBeCloseTo((23 / 38) * (16 / 19), 12);
  });
});

describe('power path', () => {
  it('direct drive loads no mesh', () => {
    const s = stateByName(e30, '5');
    expect(s.loaded).toEqual([]);
    for (const [j, load] of s.meshLoads!.entries()) {
      const teeth = e30.spec.gears.find((g) => g.id === e30.meshes[j]!.a)!.teeth;
      expect(Math.abs(load.lambda * teeth)).toBeLessThan(1e-9);
    }
  });

  it('first loads exactly the main pair and the first pair, reverse three meshes', () => {
    expect(stateByName(e30, '1').loaded.map((j) => meshName(e30, j))).toEqual(['input-main/counter-main', 'counter-1/main-1']);
    expect(stateByName(e30, 'R').loaded.map((j) => meshName(e30, j))).toEqual(['input-main/counter-main', 'counter-R/idler-R', 'idler-R/main-R']);
    for (const name of ['2', '3', '4']) expect(stateByName(e30, name).loaded.map((j) => meshName(e30, j))).toEqual(['input-main/counter-main', `counter-${name}/main-${name}`]);
  });

  it('the output gives i times the input torque, and the engaged sleeve carries it', () => {
    for (const box of [e30, mz6]) {
      for (const s of box.states.filter((x) => x.kind === 'gear')) {
        expect(s.outputTorque!, `${box.spec.id} ${s.name}`).toBeCloseTo(s.ratio!, 9);
        expect(Math.abs(Object.values(s.elementTorques)[0]!)).toBeCloseTo(Math.abs(s.ratio!), 9);
      }
    }
  });

  it('the tangential force from λ equals T·i_main·(1 + u)/a', () => {
    // Two independent roads to one number: the equilibrium's multiplier, and the countershaft torque over the
    // driving gear's radius a/(1 + u) at the shared centre distance.
    for (const [box, a] of [[e30, 76], [mz6, 85]] as const) {
      const main = box.spec.gears.find((g) => g.id === 'input-main')!;
      const counter = box.spec.gears.find((g) => g.id === 'counter-main')!;
      const iMain = counter.teeth / main.teeth;
      const s = stateByName(box, '1');
      const j1 = box.meshes.findIndex((m) => m.a === 'counter-1');
      const driving = box.spec.gears.find((g) => g.id === 'counter-1')!;
      const driven = box.spec.gears.find((g) => g.id === 'main-1')!;
      const u = driven.teeth / driving.teeth;
      const expected = (iMain * (1 + u)) / (a / 1000);
      expect(Math.abs(s.meshLoads![j1]!.force) / expected - 1).toBeLessThan(1e-9);
      const jMain = box.meshes.findIndex((m) => m.a === 'input-main');
      expect(Math.abs(s.meshLoads![jMain]!.force) / ((1 + iMain) / (a / 1000)) - 1).toBeLessThan(1e-9);
    }
  });

  it("a transaxle loads its speed's pair and the final drive in every gear, reverse its idler too", () => {
    for (const box of [civic, p992]) {
      for (const k of box.states.filter((s) => s.kind === 'gear' && s.name !== 'R').map((s) => s.name)) {
        expect(stateByName(box, k).loaded.map((j) => meshName(box, j)), `${box.spec.id} ${k}`).toEqual(['final-pinion/final-ring', `in-${k}/out-${k}`]);
        expect(stateByName(box, k).efficiency!).toBeCloseTo(1 - 2 * (1 - box.spec.meshEfficiency), 9);
      }
    }
    expect(stateByName(civic, 'R').loaded.map((j) => meshName(civic, j))).toEqual(['final-pinion/final-ring', 'in-R/idler-R', 'idler-R2/out-R']);
    expect(stateByName(p992, 'R').loaded.map((j) => meshName(p992, j))).toEqual(['final-pinion/final-ring', 'in-R/idler-R', 'idler-R2/out-R']);
    // The final drive carries the output shaft's torque: the speed's ratio times the input torque.
    for (const box of [civic, p992]) {
      const s = stateByName(box, '1');
      const j = box.meshes.findIndex((m) => m.a === 'final-pinion');
      const pinion = box.spec.gears.find((g) => g.id === 'final-pinion')!;
      expect(Math.abs(s.meshLoads![j]!.lambda * pinion.teeth)).toBeCloseTo(Math.abs(speedRatio(box, s)!), 9);
    }
  });

  it('every loaded mesh rolls the whole input power, so an indirect gear keeps η_mesh²', () => {
    const eta = e30.spec.meshEfficiency;
    expect(stateByName(e30, '5').efficiency).toBeCloseTo(1, 12);
    for (const name of ['1', '2', '3', '4']) expect(stateByName(e30, name).efficiency!).toBeCloseTo(1 - 2 * (1 - eta), 9);
    expect(stateByName(e30, 'R').efficiency!).toBeCloseTo(1 - 3 * (1 - eta), 9);
  });
});

describe('axial forces', () => {
  it.each(ALL_GEARBOXES.map((r) => [r.id, buildGearbox(gearboxSpec(r))] as const))(
    '%s: helical gears turning together on one axis, one driven and one driving, have one hand so their thrusts oppose',
    (_id, box) => {
      for (const s of box.states.filter((x) => x.kind === 'gear')) {
        const groups = new Map<string, number[]>();
        for (const id of s.loaded.flatMap((j) => [box.meshes[j]!.a, box.meshes[j]!.b])) {
          const g = box.spec.gears.find((x) => x.id === id)!;
          if (g.helix === 0) continue;
          const key = `${box.spec.members.find((m) => m.id === g.member)!.axis} ${s.speeds![box.members.indexOf(g.member)]!.toFixed(9)}`;
          groups.set(key, [...(groups.get(key) ?? []), Math.sign(g.helix)]);
        }
        for (const [key, hands] of groups) if (hands.length > 1) expect(new Set(hands).size, `${s.name}: ${key}`).toBe(1);
      }
    },
  );
});

describe('transaxle descriptions that cannot be built are refused', () => {
  const desc = civicRecord.layout.desc as TransaxleDesc;
  it('a reverse idler too short to reach both gears', () => {
    // 17 teeth at 2 mm: 34 mm to the idler from either shaft, 68 mm in all for shafts 80 mm apart.
    expect(() => transaxleSpec({ ...desc, reverse: { ...desc.reverse, teeth: [17, 17, 17], module: Millimetres(2) } })).toThrow(/idler/);
  });

  it('a crown wheel and pinion with a face wider than a third of their cone distance', () => {
    const d992 = p992Record.layout.desc as TransaxleDesc;
    if (d992.final.kind !== 'bevel') throw new Error('the 911 has a crown wheel and pinion');
    // 9/32 at 6.5 mm: cone distance hypot(29.25, 104) = 108.0 mm, so 36 mm is past a third.
    expect(() => transaxleSpec({ ...d992, final: { ...d992.final, faceWidth: Millimetres(37) } })).toThrow(/third/);
    expect(() => transaxleSpec({ ...d992, final: { ...d992.final, faceWidth: Millimetres(36) } })).not.toThrow();
  });

  it('a bevel gear on parallel axes', () => {
    const spec = gearboxSpec(civicRecord);
    const broken: GearboxSpec = { ...spec, gears: spec.gears.map((g) => (g.id === 'final-ring' ? { ...g, cone: Degrees(70) } : g)) };
    expect(() => buildGearbox(broken)).toThrow(/bevel/);
  });
});

describe('shared gear', () => {
  it('the reverse idler has one module and one helix for both meshes, and both centres match the axes', () => {
    const idler = e30.spec.gears.find((g) => g.id === 'idler-R')!;
    const meshes = e30.meshes.filter((m) => m.a === idler.id || m.b === idler.id);
    expect(meshes).toHaveLength(2);
    for (const mesh of meshes) {
      const other = e30.spec.gears.find((g) => g.id === (mesh.a === idler.id ? mesh.b : mesh.a))!;
      expect(other.module).toBe(idler.module);
      expect(Math.abs(other.helix)).toBe(Math.abs(idler.helix));
      expect(Math.abs(idler.shift)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(other.shift)).toBeLessThanOrEqual(0.5);
      const shiftSum = idler.shift + other.shift;
      expect(centreDistance(idler.module, idler.teeth, other.teeth, Degrees(Math.abs(idler.helix)), idler.pressureAngle, shiftSum)).toBeCloseTo(mesh.axisDistance, 9);
      expect(shiftSumForCentre(mesh.axisDistance, idler.module, idler.teeth, other.teeth, Degrees(Math.abs(idler.helix)), idler.pressureAngle)).toBeCloseTo(shiftSum, 9);
    }
  });

  it('data whose axes do not fit the teeth is refused', () => {
    const base = gearboxSpec(e30Record);
    const spec: GearboxSpec = { ...base, axes: base.axes.map((a) => (a.id === 'idler' ? { ...a, x: Millimetres(a.x + 0.5) } : a)) };
    expect(() => buildGearbox(spec)).toThrow(/axes are/);
  });
});

/** Files a module loads at run time, following value imports and re-exports; `import type` is erased and skipped. */
function runtimeGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    for (const m of source.matchAll(/^\s*(?:import|export)\s+(type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
      if (m[1] || !m[2]!.startsWith('.')) continue;
      visit(resolve(dirname(file), m[2]!));
    }
  };
  visit(resolve(entry));
  return seen;
}

describe('10. the audio thread never derives', () => {
  // What the worklet runs: the solver and the core it steps, the car as a load on the crank (stage K2c) with its
  // controls, the load factory and the worklet itself. None of it may pull in the derivation or the gear geometry: a
  // few milliseconds there is an audible gap.
  const entries = [
    'src/drivetrain/solver.ts', 'src/drivetrain/core.ts', 'src/drivetrain/driveline-load.ts', 'src/vehicle/vehicle-load.ts', 'src/vehicle/vehicle-step.ts', 'src/vehicle/longitudinal.ts',
    'src/drivetrain/control/manual.ts', 'src/engine/loads.ts', 'src/audio/worklet.ts',
  ].filter((f) => existsSync(f));

  it('checks at least the solver, the core it steps and the car\'s load (paths from the repository root)', () => {
    expect(entries).toEqual(expect.arrayContaining(['src/drivetrain/solver.ts', 'src/drivetrain/core.ts', 'src/vehicle/vehicle-load.ts', 'src/audio/worklet.ts']));
  });

  it.each(entries)('%s does not load topology.ts or gear-geometry.ts', (entry) => {
    const files = [...runtimeGraph(entry)].map((f) => f.replace(/\\/g, '/'));
    expect(files.some((f) => f.endsWith('/drivetrain/topology.ts'))).toBe(false);
    expect(files.some((f) => f.endsWith('/drivetrain/gear-geometry.ts'))).toBe(false);
  });

  it('nothing the worklet loads carries text: no t(), no dictionary and no data records on the audio thread', () => {
    // The whole-car plan's rule: the load arrives as plain data, so the worklet never needs src/data (names, records).
    const files = [...runtimeGraph('src/audio/worklet.ts')].map((f) => f.replace(/\\/g, '/'));
    expect(files.filter((f) => f.includes('/src/i18n/') || f.includes('/src/data/'))).toEqual([]);
  });

  it('the graph walker does see them where they are loaded', () => {
    const files = [...runtimeGraph('src/drivetrain/catalogue.ts')];
    expect(files.some((f) => f.endsWith('/drivetrain/gear-geometry.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith('/drivetrain/topology.ts'))).toBe(false);
  });
});

describe('ZF 8HP: four planetary sets, five elements', () => {
  const zf = (id: string) => {
    const record = gearboxById(id)!;
    return { record, box: buildGearbox(gearboxSpec(record)), desc: record.layout.desc as PlanetaryDesc };
  };
  const all = (['automatic', 'zf-8hp45', 'zf-8hp70', 'zf-8hp50'] as const).map(zf);
  const hp51 = all[0]!.box;
  const elements = ['A', 'B', 'C', 'D', 'E'];
  const combos = (k: number, from = 0): string[][] =>
    k === 0 ? [[]] : elements.slice(from).flatMap((e, i) => combos(k - 1, from + i + 1).map((rest) => [e, ...rest]));

  it.each(all.map((z) => [z.record.id, z] as const))('1. %s: every ratio from the teeth matches the published one to 0.001', (_id, { record, box }) => {
    const p = record.published;
    p.ratios.forEach((r, i) => expect(Math.abs(stateByName(box, String(i + 1)).ratio! - r), `${record.id} ${i + 1}`).toBeLessThan(0.001));
    expect(Math.abs(stateByName(box, 'R').ratio! + p.reverse!)).toBeLessThan(0.001);
  });

  it('1. the 8HP51 gives the Supra\'s figures as exact fractions of its teeth', () => {
    const exact: Array<[string, number]> = [['R', -464 / 125], ['1', 21 / 4], ['2', 84 / 25], ['3', 63 / 29], ['4', 43 / 25], ['5', 6371 / 4841], ['6', 1], ['7', 208 / 253], ['8', 16 / 25]];
    for (const [name, value] of exact) expect(stateByName(hp51, name).ratio!, name).toBeCloseTo(value, 10);
  });

  it('2. exactly the nine triples of the matrix give gears, A+C+E holds the input while the output turns', () => {
    const gears = combos(3).filter((c) => analyseState(hp51, c).kind === 'gear').map((c) => c.join(''));
    expect(gears.sort()).toEqual(ZF8HP_GEARS.map((g) => g.closed.join('')).sort());
    const ace = analyseState(hp51, ['A', 'C', 'E']);
    expect(ace.kind).toBe('input-locked');
    expect(ace.dof).toBe(1);
  });

  it('2. every pair of elements is a neutral with two degrees of freedom, every four jam the box', () => {
    const pairs = combos(2);
    expect(pairs).toHaveLength(10);
    for (const c of pairs) expect(analyseState(hp51, c), c.join('')).toMatchObject({ kind: 'neutral', dof: 2 });
    const fours = combos(4);
    expect(fours).toHaveLength(5);
    for (const c of fours) expect(analyseState(hp51, c), c.join('')).toMatchObject({ kind: 'locked', dof: 0 });
    expect(analyseState(hp51, []).dof).toBe(4);
  });

  it('5. every shift to the next gear changes exactly one element, and so does 8 → 2 (D off, B on)', () => {
    const closed = (name: string) => new Set(stateByName(hp51, name).closed);
    const changed = (a: string, b: string) => {
      const x = closed(a);
      const y = closed(b);
      return [...x].filter((e) => !y.has(e)).length + [...y].filter((e) => !x.has(e)).length;
    };
    for (let g = 1; g < 8; g++) expect(changed(String(g), String(g + 1)), `${g} → ${g + 1}`).toBe(2);
    expect(changed('8', '2')).toBe(2);
    expect([...closed('8')].filter((e) => !closed('2').has(e))).toEqual(['D']);
    expect([...closed('2')].filter((e) => !closed('8').has(e))).toEqual(['B']);
  });

  it('6. the planet counts are the ones the assembly condition allows and we choose; a wrong count is refused', () => {
    for (const { record, desc } of all) {
      for (const [i, set] of desc.sets.entries()) {
        expect(assemblableCounts(set.sun, set.ring), `${record.id} ${set.sun}/${set.ring}`).toContain(set.planets);
        // ZF's functional description, p. 17: sets 3 and 4 have three or four planets in every 8HP.
        expect(chosenPlanetCount(set.sun, set.ring, set.module, 20, i < 2 ? undefined : 4), `${record.id} ${set.sun}/${set.ring}`).toBe(set.planets);
      }
    }
    // Research §10.2: 24/102 allows 3 and 6 only; 48/96 allows 4.
    expect(assemblableCounts(24, 102).filter((n) => n >= 3 && n <= 6)).toEqual([3, 6]);
    const desc = all[0]!.desc;
    const wrong = { ...desc, sets: desc.sets.map((s, i) => (i === 3 ? { ...s, planets: 4 } : s)) };
    expect(() => buildGearbox(planetarySpec(wrong))).toThrow(/assembly condition/);
    const crowded = { ...desc, sets: desc.sets.map((s, i) => (i === 3 ? { ...s, planets: 6 } : s)) };
    expect(() => buildGearbox(planetarySpec(crowded))).toThrow(/tip to tip/);
  });

  it('7. with the stationary efficiency the Wikipedia table assumes, the 8HP51 repeats its efficiency table', () => {
    // η₀ = 0.98 and 0.97 for a set's stationary ratio (two meshes): the article's upper and lower rows for the 8HP51.
    const table: Record<string, [number, number]> = {
      R: [0.9466, 0.9205], 1: [0.9838, 0.9757], 2: [0.9766, 0.965], 3: [0.9897, 0.9846], 4: [0.9863, 0.9796],
      5: [0.9902, 0.9852], 6: [1, 1], 7: [0.9941, 0.9911], 8: [0.9927, 0.989],
    };
    for (const [name, [upper, lower]] of Object.entries(table)) {
      const state = stateByName(hp51, name);
      const exact98 = exactEfficiency(hp51, state, Math.sqrt(0.98))!;
      const exact97 = exactEfficiency(hp51, state, Math.sqrt(0.97))!;
      // Third and fifth come out lower than the article's, by up to 0.003 and 0.001: in third, set 1 rolls 0.39 and
      // set 4 0.22 of the input power (checked by hand below), so a loss of 2 % on each leaves 0.9877; the article's
      // 0.9897 leaves out part of it.
      const tolerance = name === '3' ? 0.0031 : name === '5' ? 0.0011 : 6e-5;
      expect(Math.abs(exact98 - upper), `${name} at 0.98`).toBeLessThan(tolerance);
      expect(Math.abs(exact97 - lower), `${name} at 0.97`).toBeLessThan(tolerance);
      // The first-order sum of topology.ts agrees with the exact one to the square of the loss.
      expect(Math.abs(state.efficiency! - exact98), name).toBeLessThan(0.0015);
    }
    // Third by hand: sets 2 and 3 turn as blocks with the input, set 1 drives ring 4 from its sun at a third of the
    // input speed, set 4 adds its sun at the input speed. Rolling power = the sun's torque times its speed relative
    // to the carrier, the same through both meshes of a set: 48/144 · (63/29 · 102/126) · 2/3 and 24/126 · 63/29 · (1 − 29/63).
    const rolling = (48 / 144) * ((63 / 29) * (102 / 126)) * (2 / 3) + (24 / 126) * (63 / 29) * (1 - 29 / 63);
    expect(stateByName(hp51, '3').efficiency!).toBeCloseTo(1 - 2 * (1 - Math.sqrt(0.98)) * rolling, 9);
    // A layshaft gear through two meshes keeps η_m² exactly.
    expect(exactEfficiency(e30, stateByName(e30, '1'), 0.99)!).toBeCloseTo(0.99 ** 2, 12);
  });

  it('8. every set carries torques in the Willis proportion T_s : T_r : T_c = z_s : z_r : −(z_s + z_r)', () => {
    const { desc } = all[0]!;
    for (const state of hp51.states.filter((s) => s.kind === 'gear')) {
      desc.sets.forEach((set, i) => {
        const k = i + 1;
        const sunMesh = hp51.meshes.findIndex((m) => m.a === `s${k}`);
        const ringMesh = hp51.meshes.findIndex((m) => m.b === `r${k}`);
        const zp = (set.ring - set.sun) / 2;
        // Torque on each member from the set's meshes: sun z_s·λ₁, ring −z_r·λ₂, carrier −(z_s + z_p)λ₁ − (z_p − z_r)λ₂.
        const l1 = state.meshLoads![sunMesh]!.lambda;
        const l2 = state.meshLoads![ringMesh]!.lambda;
        const ts = set.sun * l1;
        const tr = -set.ring * l2;
        const tc = -(set.sun + zp) * l1 - (zp - set.ring) * l2;
        // The planet is free on its pin: its two meshes balance, z_p·λ₁ + z_p·λ₂ = 0.
        expect(l1, `${state.name} set ${k}`).toBeCloseTo(-l2, 9);
        expect(ts * set.ring, `${state.name} set ${k}`).toBeCloseTo(tr * set.sun, 9);
        expect(tc, `${state.name} set ${k}`).toBeCloseTo(-(ts + tr), 9);
        expect(ts + tr + tc).toBeCloseTo(0, 9);
      });
      expect(state.outputTorque!).toBeCloseTo(state.ratio!, 9);
    }
  });

  it('3. a set with its carrier held turns the ring against the sun', () => {
    const set = all[0]!.desc.sets[0]!;
    const box = buildGearbox(planetarySpec({
      ...all[0]!.desc, sets: [set], couplings: [], input: 'S1', output: 'R1',
      elements: [{ id: 'X', kind: 'brake', a: 'C1', b: null, pack: { z: Millimetres(0), rIn: Millimetres(1), rOut: Millimetres(2), plates: 1 } }],
      gears: [{ name: 'R', closed: ['X'] }],
    }));
    expect(stateByName(box, 'R').ratio!).toBeCloseTo(-set.ring / set.sun, 12);
  });
});

describe('Toyota P410: the Prius power-split box', () => {
  const record = gearboxById('power-split')!;
  const desc = record.layout.desc as PowerSplitDesc;
  const box = buildGearbox(gearboxSpec(record));
  const speed = (id: string, engine: number, out: number) => {
    const row = box.P[box.members.indexOf(id)]!;
    return row[0]! * engine + row[1]! * out;
  };

  it('1. the teeth give 30·ω_MG1 + 78·ω_ring = 108·ω_engine, the MG2 reduction 2.636 and 3.268 from the ring to the differential', () => {
    for (const [engine, out] of [[0, 1], [1, 0], [209.4, 91.7], [-3, 40]] as const) {
      const lhs = 30 * speed(MG1_ROTOR, engine, out) + 78 * speed(RING, engine, out);
      expect(lhs).toBeCloseTo(108 * speed(ENGINE_CARRIER, engine, out), 9);
      // MG2's carrier stands, so its sun turns against the ring by z_r/z_s.
      expect(speed(MG2_ROTOR, engine, out)).toBeCloseTo((-58 / 22) * speed(RING, engine, out), 9);
      expect(Math.abs(speed(REDUCTION_CARRIER, engine, out))).toBe(0);
    }
    const k = splitKinematics(box);
    expect(Math.abs(k.mg2 / k.ring)).toBeCloseTo(2.636, 3);
    expect(k.ring).toBeCloseTo((77 / 24) * (55 / 54), 12);
    expect(k.ring).toBeCloseTo(3.268, 3);
    // Toyota's differential ratio, 3.267, is the same figure cut after three places.
    expect(Math.abs(k.ring - record.published.finalDrive!)).toBeLessThan(0.001);
    // MG1 stands where the ring turns (30 + 78)/78 times the engine: research §12's example of 2000 and 3000 rpm.
    expect(mg1StillOutput(k, RadPerS(1)) * k.ring).toBeCloseTo(108 / 78, 12);
    expect(speed(MG1_ROTOR, 2000, 3000 / k.ring)).toBeCloseTo((108 * 2000 - 78 * 3000) / 30, 9);
    expect((108 * 2000 - 78 * 3000) / 30).toBe(-600);
  });

  it('2. with nothing to close it keeps two motions, the engine and the wheels, and the motors sit on the suns', () => {
    expect(box.states.map((s) => [s.name, s.kind, s.dof])).toEqual([['D', 'neutral', 2]]);
    expect(box.basis).toEqual([ENGINE_CARRIER, DIFF]);
    expect(box.spec.motors!.map((m) => [m.id, m.member])).toEqual([[MG1, MG1_ROTOR], [MG2, MG2_ROTOR]]);
    // The output turns with the crank: forward is positive, as in every box.
    expect(speed(DIFF, 0, 1)).toBe(1);
    expect(speed(RING, 0, 1)).toBeGreaterThan(0);
  });

  it('6. ORNL\'s four and five planets satisfy the assembly condition; other counts are refused', () => {
    expect((30 + 78) / 4).toBe(27);
    expect((22 + 58) / 5).toBe(16);
    expect(assemblableCounts(desc.split.sun, desc.split.ring)).toContain(desc.split.planets);
    expect(assemblableCounts(desc.reduction.sun, desc.reduction.ring)).toContain(desc.reduction.planets);
    expect(box.planets['P1']!.angles).toHaveLength(4);
    expect(box.planets['P2']!.angles).toHaveLength(5);
    // Research §2.2: S30/R78 with five planets cannot be assembled.
    expect(() => buildGearbox(powerSplitSpec({ ...desc, split: { ...desc.split, planets: 5 } }))).toThrow(/assembly condition/);
    expect(() => buildGearbox(powerSplitSpec({ ...desc, reduction: { ...desc.reduction, planets: 3 } }))).toThrow(/assembly condition/);
  });

  it('6. the sun is shifted so that 30, 23 and 78 run on one carrier; the reduction set needs no shift', () => {
    const sun1 = box.spec.gears.find((g) => g.id === 'sun-1')!;
    const sun2 = box.spec.gears.find((g) => g.id === 'sun-2')!;
    expect(30 + 2 * 23).toBe(76);
    expect(sun1.shift).toBeGreaterThan(1);
    expect(sun1.shift).toBeLessThan(1.25);
    expect(sun2.shift).toBe(0);
    // Unshifted, the sun would reach a planet circle one module short of the ring's, and the data would not build.
    expect(() => buildGearbox({ ...box.spec, gears: box.spec.gears.map((g) => (g.id === 'sun-1' ? { ...g, shift: 0 } : g)) })).toThrow(/runs at/);
  });
});
