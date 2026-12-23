// The drum brake in 3D (stage B4c). It is checked on what is drawn: the vertices of the shoes against the drum they
// stand in, and the arrows' own instances against the torque the core gives.

import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { drumShoeCStar, shoeTerms } from '../src/brakes/friction.ts';
import { specProblems, type ShoeLayout } from '../src/brakes/spec.ts';
import { M, N } from '../src/brakes/units.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { DrumBrakeModel, PATCHES, type DrumFrame } from '../src/scene/brakes/drum-brake.ts';
import { DrumLayout, drumSetup, movedY, movedZ, newMotion, pressAt, TRAVEL_SCALE, type DrumSetup } from '../src/scene/brakes/drum-layout.ts';
import { drawCalls } from '../src/scene/car/detail.ts';

const LAYOUTS: ShoeLayout[] = ['simplex', 'duplex', 'duo-servo'];
const luaz = brakesOf('luaz-969m')!.spec;
const DRUMS: Array<[string, DrumSetup]> = [
  ['the LuAZ, front', drumSetup(luaz, 'front')!],
  ['the LuAZ, rear', drumSetup(luaz, 'rear')!],
  ['the E30’s parking brake', drumSetup(brakesOf('bmw-m3-e30')!.spec, 'rear')!],
  ['the GT4’s parking brake', drumSetup(brakesOf('porsche-718-cayman-gt4')!.spec, 'rear')!],
];
const withLayout = (setup: DrumSetup, layout: ShoeLayout): DrumSetup => ({ ...setup, shoes: { ...setup.shoes, layout } });
/** Every drum with every layout of shoes. */
const CASES = DRUMS.flatMap(([name, setup]) => LAYOUTS.map((layout) => [`${name}, ${layout}`, withLayout(setup, layout)] as const));

beforeAll(() => {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const pressed = (more: Partial<DrumFrame> = {}): DrumFrame => ({ angle: 0, forward: true, travel: 1, forceN: N(1200), by: 'cylinder', mu: 0.35, ...more });

const meshes = (model: DrumBrakeModel, part: string): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.userData.part === part) out.push(o as THREE.Mesh);
  });
  return out;
};

/** Every drawn vertex of the meshes of a part, in the model's frame. */
function vertices(model: DrumBrakeModel, part: string, each: (p: THREE.Vector3, mesh: THREE.Mesh) => void): void {
  model.group.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  for (const mesh of meshes(model, part)) {
    const position = mesh.geometry.getAttribute('position');
    const count = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    const own = new THREE.Matrix4();
    for (let n = 0; n < count; n++) {
      if (mesh instanceof THREE.InstancedMesh) mesh.getMatrixAt(n, own);
      for (let i = 0; i < position.count; i++) each(p.fromBufferAttribute(position, i).applyMatrix4(own).applyMatrix4(mesh.matrixWorld), mesh);
    }
  }
}
const radius = (p: THREE.Vector3): number => Math.hypot(p.y, p.z);

/** The arrows as drawn: tail and vector, scene units. The heads' far ends are their tips. */
function arrows(model: DrumBrakeModel): Array<{ tail: THREE.Vector3; along: THREE.Vector3; length: number; color: string }> {
  const found: THREE.InstancedMesh[] = [];
  model.group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.count > PATCHES) found.push(o);
  });
  const [shafts, heads] = found as [THREE.InstancedMesh, THREE.InstancedMesh];
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  return Array.from({ length: shafts.count }, (_, i) => {
    shafts.getMatrixAt(i, m);
    const tail = new THREE.Vector3().applyMatrix4(m);
    heads.getMatrixAt(i, m);
    const along = new THREE.Vector3(0, 1, 0).applyMatrix4(m).sub(tail);
    shafts.getColorAt(i, color);
    return { tail, along, length: along.length(), color: color.getHexString() };
  });
}

describe('where the shoes stand', () => {
  it.each(CASES)('%s: they never enter the drum, on the way out or against it', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    const r = setup.shoes.radiusM * 10;
    for (const forward of [true, false]) {
      for (const travel of [0, 0.2, 0.5, 0.8, 1]) {
        model.update(pressed({ forward, travel }));
        for (const part of ['brk.shoe', 'brk.lining']) {
          let most = 0;
          vertices(model, part, (p) => (most = Math.max(most, radius(p))));
          expect(most, `${part} at ${travel}`).toBeLessThan(r + 1e-5);
        }
      }
    }
    model.dispose();
  });

  it.each(CASES)('%s: at full travel the linings touch along their whole arc, and at rest nowhere', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    const r = setup.shoes.radiusM * 10;
    const layout = model.layout;
    /** Radii of the linings' faces: every vertex is on the face or on the back. */
    const face = (): number[] => {
      const out: number[] = [];
      for (const mesh of meshes(model, 'brk.lining')) {
        const position = mesh.geometry.getAttribute('position');
        const p = new THREE.Vector3();
        for (let i = 0; i < position.count; i++) {
          if (radius(p.fromBufferAttribute(position, i)) > (layout.backR * 10 + r) / 2) out.push(radius(p.applyMatrix4(mesh.matrixWorld)));
        }
      }
      return out;
    };
    /** Where each drawn lining starts and ends round the wheel from its own pivot, whole degrees. */
    const arcs = (): number[][] =>
      meshes(model, 'brk.lining').map((mesh, shoe) => {
        const position = mesh.geometry.getAttribute('position');
        const angles = Array.from({ length: position.count }, (_, i) => {
          const z = position.getZ(i) * (shoe === 0 ? 1 : -1);
          const y = position.getY(i) * (shoe === 1 && setup.shoes.layout === 'duplex' ? -1 : 1);
          return (Math.atan2(z, -y) * 180) / Math.PI;
        });
        return [Math.round(Math.min(...angles)), Math.round(Math.max(...angles))];
      });
    for (const forward of [true, false]) {
      model.update(pressed({ forward }));
      model.group.updateMatrixWorld(true);
      const touching = face();
      expect(touching.length).toBeGreaterThan(300);
      for (const at of touching) expect(at).toBeCloseTo(r, 5);
      expect(arcs()).toEqual([setup.shoes.arcDeg, setup.shoes.arcDeg]);
      model.update(pressed({ forward, travel: 0 }));
      model.group.updateMatrixWorld(true);
      // The gap is what the shoe's swing leaves at the angle: a·sin θ·δ, least where the lining starts.
      const least = setup.shoes.pivotM * Math.sin(layout.terms.pivot.from) * layout.swing * 10;
      expect(r - Math.max(...face())).toBeGreaterThan(0.9 * least);
    }
    model.dispose();
  });

  it.each(DRUMS)('%s: the drum itself, flat between its corners, leaves the linings their radius', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    const r = setup.shoes.radiusM * 10;
    const [rim] = meshes(model, setup.disc ? 'brk.disc-hat' : 'brk.drum');
    const geometry = rim!.geometry.toNonIndexed();
    const position = geometry.getAttribute('position');
    let least = Infinity;
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    for (let i = 0; i < position.count; i += 3) {
      p.forEach((v, n) => v.fromBufferAttribute(position, i + n));
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) least = Math.min(least, radius(p[a].clone().add(p[b]).multiplyScalar(0.5)));
    }
    expect(least).toBeGreaterThan(r - 1e-5);
    expect(least).toBeLessThan(r + 0.001);
    model.dispose();
  });

  it('draws the travel a stated number of times larger than the core’s', () => {
    const layout = new DrumLayout(DRUMS[1]![1]);
    expect(layout.travelM).toBeCloseTo(0.0008 * TRAVEL_SCALE, 12);
    const at = (travel: number): number => movedZ(layout.shoeMotion(0, travel, true, newMotion()), layout.toeZ, layout.pushY);
    expect(at(1) - at(0)).toBeCloseTo(layout.travelM, 4);
  });

  it('stands the second floating shoe on the pin at any travel, and takes the first one off it', () => {
    const layout = new DrumLayout(withLayout(DRUMS[1]![1], 'duo-servo'));
    const tip = layout.pinR + layout.travelM;
    for (const forward of [true, false]) {
      const second = forward ? 1 : 0;
      for (const travel of [0, 0.5, 1]) {
        const gap = (shoe: 0 | 1): number => {
          const [z, y] = layout.of(shoe, tip, layout.pinY);
          const m = layout.shoeMotion(shoe, travel, forward, newMotion());
          expect(Math.abs(movedY(m, z, y) - y)).toBeLessThan(0.0015);
          return Math.abs(movedZ(m, z, y)) - layout.pinR;
        };
        expect(Math.abs(gap(second))).toBeLessThan(0.0004);
        expect(gap(second === 0 ? 1 : 0)).toBeCloseTo(2 * travel * layout.travelM, 3);
      }
    }
  });

  it('keeps what stands between the shoes off the turning hub, and the lever off the front shoe', () => {
    for (const layout of LAYOUTS) {
      const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], layout));
      const bore = 0.2 * model.layout.shoes.radiusM * 10;
      for (const by of ['cylinder', 'cable'] as const) {
        for (const travel of [0, 0.5, 1]) {
          model.update(pressed({ by, travel }));
          for (const part of ['brk.parking-lever', 'brk.drum-adjuster', 'brk.return-spring']) {
            let least = Infinity;
            vertices(model, part, (p) => (least = Math.min(least, radius(p))));
            expect(least, `${layout}, ${part}`).toBeGreaterThan(bore);
          }
          // The cable is a straight rod, seen best along it.
          let top = -Infinity;
          vertices(model, 'brk.parking-cable', (p) => (top = Math.max(top, p.y)));
          expect(top).toBeLessThan(-bore);
        }
      }
      model.dispose();
    }
  });

  it.each(CASES)('%s: everything inside stays between the back plate and the drum’s wall', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    const across = (part: string): [number, number] => {
      let [least, most] = [Infinity, -Infinity];
      vertices(model, part, (p) => {
        least = Math.min(least, p.x);
        most = Math.max(most, p.x);
      });
      return [least, most];
    };
    model.setCut(false);
    const wall = setup.disc ? 'brk.disc-hat' : 'brk.drum';
    const plate = across('brk.back-plate')[0];
    // The wall's outer side is the drum's end; it is 5 mm thick on a drum of 115 mm.
    const inside = across(wall)[1] - 0.05 * model.layout.k;
    for (const by of ['cylinder', 'cable'] as const) {
      model.update(pressed({ by }));
      for (const part of ['brk.shoe', 'brk.lining', 'brk.drum-adjuster', 'brk.return-spring', 'brk.hold-down', 'brk.parking-lever']) {
        if (meshes(model, part).length === 0) continue;
        const [least, most] = across(part);
        expect(least, part).toBeGreaterThan(plate);
        expect(most, part).toBeLessThan(inside);
      }
      for (const part of ['brk.wheel-cylinder', 'brk.expander', 'brk.shoe-anchor', 'brk.parking-cable']) {
        if (meshes(model, part).length > 0) expect(across(part)[1], part).toBeLessThan(inside);
      }
    }
    model.dispose();
  });

  it('holds at the edges of what a designer may ask for', () => {
    for (const radiusM of [0.08, 0.115, 0.2]) {
      for (const pivot of [0.6, 0.8, 0.97]) {
        for (const arm of [0.6, 0.9, 0.99]) {
          for (const layout of LAYOUTS) {
            const pivotM = pivot * radiusM;
            const shoes = { ...luaz.rear, kind: 'drum', cylinderM: M(0.022), layout, radiusM: M(radiusM), pivotM: M(pivotM), armM: M(pivotM + arm * radiusM) } as typeof luaz.rear & { kind: 'drum' };
            expect(specProblems({ ...luaz, rear: shoes })).toEqual([]);
            const drawn = new DrumLayout(drumSetup({ ...luaz, rear: shoes }, 'rear')!);
            for (const shoe of [0, 1] as const) for (const [z, y] of drawn.webOutline(shoe)) expect(Math.hypot(z, y)).toBeLessThan(radiusM);
            expect(drawn.pushY + drawn.bodyR).toBeLessThan(radiusM);
          }
        }
      }
    }
  });
});

describe('the arrows', () => {
  it.each(CASES)('%s: the drawn pressures sum to the solved force', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    const r = setup.shoes.radiusM;
    const terms = shoeTerms(setup.shoes);
    for (const forward of [true, false]) {
      for (const mu of [0.25, 0.35, 0.42]) {
        // Weak enough that no arrow is cut short even for the second shoe of a duo-servo.
        const forceN = N(0.4 * setup.fullForceN);
        model.update(pressed({ forward, mu, forceN }));
        const drawn = arrows(model);
        for (const shoe of [0, 1] as const) {
          const patches = drawn.slice(shoe * PATCHES, (shoe + 1) * PATCHES);
          const normal = patches.reduce((sum, a) => sum + a.length, 0) / model.pressureScale;
          const friction = drumShoeCStar(terms, mu, forward, shoe) * forceN;
          expect(model.pressures.slice(shoe * PATCHES, (shoe + 1) * PATCHES).some((p) => p.capped)).toBe(false);
          expect(Math.abs((mu * normal) / friction - 1)).toBeLessThan(0.01);
          for (const a of patches) {
            // Heads on the drum's surface, pointing at the axis.
            const tip = a.tail.clone().add(a.along);
            expect(radius(tip)).toBeCloseTo(r * 10, 4);
            expect(a.along.y * tip.y + a.along.z * tip.z).toBeLessThan(0);
          }
          const drag = drawn.slice(2 * PATCHES + 2 * shoe, 2 * PATCHES + 2 * shoe + 2).reduce((sum, a) => sum + a.length, 0);
          expect(Math.abs(drag / model.forceScale / friction - 1)).toBeLessThan(0.01);
        }
      }
    }
    model.dispose();
  });

  it('keep the run of the pressure along a lining when a strong shoe has them cut short', () => {
    const setup = withLayout(DRUMS[1]![1], 'duo-servo');
    const model = new DrumBrakeModel(setup);
    model.update(pressed({ mu: 0.45, forceN: setup.fullForceN }));
    const second = model.pressures.slice(PATCHES);
    expect(second.every((p) => p.capped)).toBe(true);
    expect(model.pressures.slice(0, PATCHES).some((p) => p.capped)).toBe(false);
    const lengths = arrows(model).slice(PATCHES, 2 * PATCHES).map((a) => a.length);
    const share = lengths[0]! / second[0]!.forceN;
    lengths.forEach((length, i) => expect(length / (share * second[i]!.forceN)).toBeCloseTo(1, 6));
    model.dispose();
  });

  it('hold a pivoted shoe: their moments about the pivot balance the cylinder’s', () => {
    const setup = withLayout(DRUMS[1]![1], 'simplex');
    const model = new DrumBrakeModel(setup);
    const { pivotM, armM } = setup.shoes;
    const mu = 0.35;
    model.update(pressed({ mu }));
    const patches = arrows(model).slice(0, PATCHES);
    let about = 0;
    for (const a of patches) {
      const tip = a.tail.clone().add(a.along).divideScalar(10);
      const f = a.along.clone().divideScalar(model.pressureScale);
      // The drag on the patch, down the front of a wheel that turns forwards.
      const dy = f.y + mu * f.z;
      const dz = f.z - mu * f.y;
      about += tip.z * dy - (tip.y + pivotM) * dz;
    }
    expect(about / (1200 * armM)).toBeCloseTo(1, 2);
    model.dispose();
  });

  it('point the way the drum drags each shoe, and say by the colour what that does to it', () => {
    for (const layout of LAYOUTS) {
      const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], layout));
      for (const forward of [true, false]) {
        model.update(pressed({ forward }));
        const drawn = arrows(model);
        for (const shoe of [0, 1] as const) {
          const [on, off] = drawn.slice(2 * PATCHES + 2 * shoe, 2 * PATCHES + 2 * shoe + 2) as [(typeof drawn)[0], (typeof drawn)[0]];
          const pulled = model.layout.drawnIn(shoe, forward);
          const arrow = pulled ? on : off;
          expect((pulled ? off : on).length).toBeCloseTo(0, 9);
          // Forwards the front of the wheel goes down and its back up.
          expect(Math.sign(arrow.along.y)).toBe((shoe === 0) === forward ? -1 : 1);
          // A shoe the drum pulls on gives more friction than the disc's one pad would, a shoe thrown off less than that shoe.
          const c = model.layout.cStar(shoe, 0.35, forward);
          if (pulled) expect(c).toBeGreaterThan(1);
          else expect(c).toBeLessThan(0.7);
        }
        expect(drawn[2 * PATCHES]!.color).not.toBe(drawn[2 * PATCHES + 1]!.color);
      }
      model.dispose();
    }
  });

  it('show the link pressing the second floating shoe, and no link elsewhere', () => {
    for (const layout of LAYOUTS) {
      const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], layout));
      for (const forward of [true, false]) {
        model.update(pressed({ forward, forceN: N(500) }));
        const link = arrows(model).at(-1)!;
        if (layout !== 'duo-servo') expect(link.length).toBeCloseTo(0, 9);
        else {
          expect(Math.sign(link.along.z)).toBe(forward ? -1 : 1);
          expect(link.length / model.forceScale).toBeGreaterThan(2 * 500);
        }
      }
      model.dispose();
    }
  });

  it('are absent until the shoes touch, with no force, when turned off and when it is taken apart', () => {
    const model = new DrumBrakeModel(DRUMS[1]![1]);
    const shown = (): boolean => {
      let on = false;
      model.group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh && o.count > PATCHES) on ||= o.visible;
      });
      return on;
    };
    expect(shown()).toBe(false);
    model.update(pressed({ travel: 0.9 }));
    expect(shown()).toBe(false);
    model.update(pressed());
    expect(shown()).toBe(true);
    model.setExplode(0.5);
    expect(shown()).toBe(false);
    model.setExplode(0);
    model.setArrows(false);
    expect(shown()).toBe(false);
    model.dispose();
  });

  it('never leave the stage, not even with a shoe that locks itself', () => {
    const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], 'duo-servo'));
    model.update(pressed({ mu: 0.9 }));
    for (const a of arrows(model)) expect(a.length).toBeLessThanOrEqual(2 * model.layout.shoes.radiusM * 10 + 1e-6);
    expect(model.pressures.some((p) => p.capped)).toBe(true);
    model.dispose();
  });
});

describe('the parking brake', () => {
  it('moves the lever and its cable, and leaves the cylinder at rest', () => {
    const model = new DrumBrakeModel(DRUMS[1]![1]);
    const pistons = (): number => {
      let most = 0;
      vertices(model, 'brk.wheel-cylinder', (p, mesh) => {
        if (mesh instanceof THREE.InstancedMesh) most = Math.max(most, p.z);
      });
      return most;
    };
    const cable = (): number => meshes(model, 'brk.parking-cable').find((m) => m.scale.z !== 1)!.scale.z;
    model.update(pressed({ travel: 0 }));
    const rest = [pistons(), cable()] as const;
    model.update(pressed({ by: 'cable' }));
    expect(pistons()).toBeCloseTo(rest[0], 3);
    expect(rest[1] - cable()).toBeGreaterThan(0.2);
    model.update(pressed());
    expect(pistons()).toBeGreaterThan(rest[0] + 0.05);
    model.dispose();
  });

  it.each(LAYOUTS)('of a %s pushes the front shoe through the strut, which its lever keeps up with', (layout) => {
    const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], layout));
    const { strutY, strutZ, leverY } = model.layout;
    for (const forward of [true, false]) {
      for (const travel of [0, 0.5, 1]) {
        model.update(pressed({ by: 'cable', travel, forward }));
        const ends = [Infinity, -Infinity];
        vertices(model, 'brk.drum-adjuster', (p) => {
          if (Math.abs(p.y - strutY * 10) > 0.05) return;
          ends[0] = Math.min(ends[0]!, p.z);
          ends[1] = Math.max(ends[1]!, p.z);
        });
        const web = movedZ(model.layout.shoeMotion(0, travel, forward, newMotion()), strutZ, strutY) * 10;
        expect(ends[1]).toBeCloseTo(web, 3);
        // The lever's edge at the strut's height, from where its pin is and how far it has turned.
        const lever = meshes(model, 'brk.parking-lever')[0]!;
        // Its pin is on the rear shoe, over the strut, whichever end that shoe pivots at.
        expect(lever.position.y).toBeGreaterThan(strutY * 10 + 0.2);
        expect(lever.position.z).toBeLessThan(-0.3);
        const at = lever.position.z + Math.sin(lever.rotation.x) * (strutY - leverY) * 10 - (strutZ - Math.sqrt(model.layout.midR ** 2 - leverY ** 2)) * 10;
        expect(Math.abs(ends[0]! - at)).toBeLessThan(0.06);
      }
    }
    model.dispose();
  });

  it('pushes the shoes at the strut and at the lever’s pin, with the moment the core gives the shoes’ ends', () => {
    for (const layout of ['simplex', 'duo-servo'] as const) {
      const model = new DrumBrakeModel(withLayout(DRUMS[1]![1], layout));
      const { pivotM, armM } = model.layout.shoes;
      const pushes = (by: DrumFrame['by']): ReturnType<typeof arrows> => {
        model.update(pressed({ by, forward: false }));
        return arrows(model).slice(-3, -1);
      };
      const ends = pushes('cylinder').map((a) => a.tail.y);
      // The strut lies under the cylinder, as a lever's always does; its push is the larger for that.
      expect(pushes('cable')[0]!.tail.y).toBeLessThan(ends[0]! - 0.2);
      pushes('cable').forEach((arrow, shoe) => {
        expect(Math.sign(arrow.along.z)).toBe(shoe === 0 ? 1 : -1);
        // The height is the one against the drum, which floating shoes leave by a degree or two as they are dragged round.
        const moment = (arrow.length / model.forceScale) * (arrow.tail.y / 10 + pivotM);
        expect(Math.abs(moment / (1200 * armM) - 1)).toBeLessThan(layout === 'simplex' ? 1e-3 : 0.03);
      });
      model.dispose();
    }
  });

  it('is found inside the rear disc or on the rear drum, and nowhere else', () => {
    expect(drumSetup(luaz, 'front')).toMatchObject({ lever: false, disc: null });
    expect(drumSetup(luaz, 'rear')).toMatchObject({ lever: true, disc: null });
    const e30 = brakesOf('bmw-m3-e30')!.spec;
    expect(drumSetup(e30, 'front')).toBeNull();
    expect(drumSetup(e30, 'rear')).toMatchObject({ lever: false, cylinderM: null, disc: e30.rear, fullForceN: 2400 });
    expect(drumSetup(brakesOf('tesla-model-3-lr-awd')!.spec, 'rear')).toBeNull();
  });
});

describe('the model', () => {
  it.each(CASES)('%s stays within the plan’s 35 draw calls, shadows counted', (_name, setup) => {
    const model = new DrumBrakeModel(setup);
    model.update(pressed());
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setView(view);
      let shadows = 0;
      model.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible && o.castShadow) shadows++;
      });
      expect(drawCalls(model.group) + shadows, view).toBeLessThanOrEqual(35);
    }
    model.dispose();
  });

  it('has a card for every part it draws, and tells the shoes by their layout', () => {
    const texts = new Set<string>();
    for (const [, setup] of CASES) {
      const model = new DrumBrakeModel(setup);
      model.group.traverse((o) => {
        if (o.userData.part) expect(model.parts[o.userData.part as string], o.userData.part as string).toBeDefined();
      });
      texts.add(model.parts['brk.shoe']!.text);
      model.dispose();
    }
    expect(texts.size).toBe(3);
  });

  it('knows a layout by its data only', () => {
    for (const file of ['drum-brake.ts', 'drum-geometry.ts']) {
      const code = readFileSync(new URL(`../src/scene/brakes/${file}`, import.meta.url), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
      for (const layout of LAYOUTS) expect(code.includes(layout), `${file}: ${layout}`).toBe(false);
    }
  });

  it('lights up a failed part and nothing else', () => {
    for (const setup of [DRUMS[1]![1], withLayout(DRUMS[1]![1], 'duo-servo'), DRUMS[2]![1]]) {
      const model = new DrumBrakeModel(setup);
      const lit = (): Set<string> => {
        const out = new Set<string>();
        model.group.traverse((o) => {
          const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (o.userData.part && material?.emissive.getHex()) out.add(o.userData.part as string);
        });
        return out;
      };
      const parts = new Set<string>();
      model.group.traverse((o) => void (o.userData.part && parts.add(o.userData.part as string)));
      for (const part of parts) {
        model.setFailure(part);
        expect([...lit()]).toEqual([part]);
      }
      model.setFailure(null);
      expect(lit().size).toBe(0);
      model.dispose();
    }
  });

  it('turns its drum with the wheel, and gives back every look it was given', () => {
    const model = new DrumBrakeModel(DRUMS[0]![1]);
    model.update(pressed({ angle: 0.7 }));
    const drum = meshes(model, 'brk.drum')[0]!;
    expect(drum.parent!.rotation.x).toBe(0.7);
    const material = drum.material as THREE.MeshStandardMaterial;
    const before = [material.emissive.getHex(), material.opacity, material.transparent];
    model.setHighlight(true);
    model.setFailure('brk.drum');
    model.setGhost(0.2);
    expect(material.opacity).toBeCloseTo(0.2, 9);
    model.setGhost(1);
    model.setFailure(null);
    model.setHighlight(false);
    expect([material.emissive.getHex(), material.opacity, material.transparent]).toEqual(before);
    model.setRenderBand(40);
    expect(drum.renderOrder).toBe(40);
    model.dispose();
  });

  it('presses in two steps: the travel first, the force after it', () => {
    const full = N(1000);
    expect(pressAt(0, full)).toEqual({ travel: 0, forceN: 0 });
    expect(pressAt(0.2, full).forceN).toBe(0);
    expect(pressAt(0.3, full).travel).toBe(1);
    expect(pressAt(1, full)).toEqual({ travel: 1, forceN: 1000 });
  });
});
