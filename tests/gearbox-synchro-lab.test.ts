// The synchroniser's lab (stage K4, demonstration 4): the engagement it plays is the page's box shifting 2→3 (and back
// at the same road speed), and the close-up shows every phase of it differently: where the sleeve stands, how far the
// ring has turned, the gear turning at the slip, the brass warm while the cone works and the teeth flashing while they
// crunch.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { DISC_HUB, DISC_RING } from '../src/drivetrain/elements.ts';
import { blockingMargin, syncTime, coneTorque } from '../src/drivetrain/synchro-math.ts';
import { inputSideInertia, LAB_SYNCHRO, labFrame, runSynchroLab, SYNCHRO_PHASES, type SynchroPhase } from '../src/drivetrain/synchro.ts';
import { buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { SynchroModel } from '../src/scene/gearbox/synchro-model.ts';
import { KilogramSquareMetres, NewtonMetres, RadPerS, Seconds } from '../src/shared/units.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { LAB_DEFAULTS, labCase } = await import('../src/ui/gearboxes/synchro-lab.ts');
const e30 = buildGearbox(gearboxSpec(gearboxById('manual-rwd')!));

describe('the lab\'s engagement', () => {
  it('is the E30\'s 2→3 at 6000 rpm, its input side\'s inertia and third gear\'s ratio, and back down at the same speed', () => {
    const up = labCase(e30, LAB_DEFAULTS)!;
    const down = labCase(e30, { ...LAB_DEFAULTS, direction: 'down' })!;
    const [i2, i3] = ['2', '3'].map((g) => stateByName(e30, g).ratio!);
    expect(up.ratio).toBeCloseTo(i3!, 9);
    expect(down.ratio).toBeCloseTo(i2!, 9);
    expect((up.inputOmega * 30) / Math.PI).toBeCloseTo(6000, 6);
    // The same road speed both ways: the hub turns as fast.
    expect(down.outputOmega).toBeCloseTo(up.outputOmega, 9);
    expect(up.inputOmega / i2!).toBeCloseTo(up.outputOmega, 9);
    expect(up.inputInertia).toBeGreaterThan(0.003);
    expect(up.inputInertia).toBeLessThan(0.05);
    // With the clutch open the whole disc hangs on the input shaft, facings and all: 0.003 kg·m² of hub, 0.003 of ring.
    expect(up.inputInertia - inputSideInertia(e30, KilogramSquareMetres(0))).toBeCloseTo(DISC_HUB + DISC_RING, 9);
    // The defaults block with a margin; a 100° roof does not.
    expect(blockingMargin(up.def)).toBeGreaterThan(1.3);
    expect(blockingMargin(labCase(e30, { ...LAB_DEFAULTS, roof: 100 })!.def)).toBeLessThan(1);
    expect(up.def).toEqual(LAB_SYNCHRO);
  });

  it('takes the analytic time for this box', () => {
    const c = labCase(e30, LAB_DEFAULTS)!;
    const r = runSynchroLab(c);
    const drag = c.spinLoss.a + c.spinLoss.b * c.outputOmega * c.ratio;
    const expected = syncTime({
      inputInertia: c.inputInertia, inputSpeedChange: RadPerS(Math.abs(r.slipAtBlock) * c.ratio), ratio: c.ratio, coneNm: coneTorque(c.def, c.forceN),
      dragNm: NewtonMetres(drag), direction: 'up',
    });
    expect(Math.abs((r.starts.unblock - r.starts.blocking) / expected - 1)).toBeLessThan(0.05);
  });
});

describe('the close-up', () => {
  const run = runSynchroLab(labCase(e30, LAB_DEFAULTS)!);
  const model = new SynchroModel(run.case.def);
  const sleeve = (): THREE.Object3D => {
    let found: THREE.Object3D | null = null;
    model.group.traverse((o) => {
      if (!found && o.userData.part === 'gbx-synchro-sleeve') found = o.parent;
    });
    return found!;
  };
  const ring = (): THREE.Object3D => {
    let found: THREE.Object3D | null = null;
    model.group.traverse((o) => {
      if (!found && o.userData.part === 'gbx-blocker-ring') found = o.parent;
    });
    return found!;
  };
  /** The model at the middle of a phase: sleeve z, ring turn, brass glow. */
  function at(phase: SynchroPhase) {
    const from = run.starts[phase];
    const k = SYNCHRO_PHASES.indexOf(phase);
    let to = run.length * run.dt;
    for (const p of SYNCHRO_PHASES) if (run.starts[p] > from && run.starts[p] < to) to = run.starts[p];
    const i = labFrame(run, Seconds((from + to) / 2));
    expect(run.phase[i]).toBe(k);
    model.update({ x: run.x[i]!, ring: run.ring[i]!, gear: 0, slip: run.slip[i]! / run.slip[0]!, cone: run.coneNm[i]! / run.coneFullNm, crunch: false, force: 0.3 });
    return { z: sleeve().position.z, turn: ring().rotation.z, slip: run.slip[i]! };
  }

  it('shows each of the six steps differently: the sleeve moves on, the ring turns and comes back', () => {
    const neutral = at('neutral');
    const presync = at('presync');
    const blocking = at('blocking');
    const unblock = at('unblock');
    const flight = at('flight');
    const engage = at('engage');
    const engaged = at('engaged');
    const zs = [neutral, presync, blocking, unblock, flight, engage, engaged].map((p) => p.z);
    for (let k = 1; k < zs.length; k++) expect(zs[k]!).toBeGreaterThan(zs[k - 1]!);
    // Blocking: the ring stands a quarter pitch over, the cone slips; home it is free again.
    const pitch = (2 * Math.PI) / run.case.def.dogTeeth;
    expect(Math.abs(blocking.turn)).toBeCloseTo(pitch / 4, 9);
    expect(Math.abs(blocking.slip)).toBeGreaterThan(1);
    expect(engaged.turn).toBe(0);
    expect(engaged.slip).toBe(0);
  });

  it('is a model the stage can hold: in a frame of its own, every part with a card key', () => {
    const box = new THREE.Box3().setFromObject(model.group);
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    const size = box.getSize(new THREE.Vector3());
    // About the size of a real one: some 12 cm across.
    expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.8);
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(2);
    let untagged = 0;
    model.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.part && !(o.parent && !o.parent.userData.part && (o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)) untagged++;
    });
    expect(untagged).toBe(0);
    model.dispose();
  });
});
