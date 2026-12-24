// The road under the car (the drive's straight and the circuit of the drive's lap and the car's lap): the circuit's
// asphalt follows the track's centre line at its width and is as long as the lap, the kerbs lie on the inside of the
// bends, every face looks up, and the car put at a lap distance stands on the centre line at that distance, facing
// along it. The straight repeats with its broken line, so moving it by the distance driven modulo the period is seamless.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RoadModel, ROAD_PERIOD_M } from '../src/scene/car/road-model.ts';
import { ROAD_COLOURS, ROAD_LAYER, ROAD_UNIT, roadFitsPhone } from '../src/scene/car/road-look.ts';
import { bendsOf, centreAt, KERB, TrackModel, type CentrePoint } from '../src/scene/car/track-model.ts';
import { Seconds } from '../src/shared/units.ts';
import { newLapSample, sampleLap, type LapTrace } from '../src/vehicle/lap.ts';
import { LAP_TRACK_WIDTH_M } from '../src/vehicle/track-path.ts';
import { buildTrack, TEST_CIRCUIT } from '../src/vehicle/track.ts';

const track = buildTrack(TEST_CIRCUIT, 1);
const model = new TrackModel(track);
const mesh = model.group.children[0] as THREE.Mesh;
const geometry = mesh.geometry;

/** A vertex of the road in the plan (x east, y north, m): scene x is the plan's y, scene z its x. */
const planOf = (i: number): { x: number; y: number } => {
  const p = geometry.getAttribute('position');
  return { x: p.getZ(i) / ROAD_UNIT, y: p.getX(i) / ROAD_UNIT };
};
/** The vertices of one layer, in the order they were laid. */
const layerVertices = (layer: number): number[] => {
  const a = geometry.getAttribute('roadLayer');
  const out: number[] = [];
  for (let i = 0; i < a.count; i++) if (a.getX(i) === layer) out.push(i);
  return out;
};
/** The asphalt: vertex pairs, left edge then right, one pair a sample and the first again at the end. */
const asphalt = layerVertices(ROAD_LAYER.asphalt);

describe('the circuit under the car', () => {
  it('is one mesh on one material: grass, asphalt and paint in its vertices', () => {
    expect(model.meshCount).toBe(1);
    expect(mesh.material).toBe(model.look.material);
    expect(mesh.castShadow).toBe(false);
    for (const layer of Object.values(ROAD_LAYER)) expect(layerVertices(layer).length, `layer ${layer}`).toBeGreaterThan(0);
  });

  it('lays the asphalt along the centre line at the track width', () => {
    expect(asphalt.length).toBe(2 * (track.n + 1));
    for (let i = 0; i < track.n; i += 7) {
      const a = planOf(asphalt[2 * i]!);
      const b = planOf(asphalt[2 * i + 1]!);
      expect(Math.hypot((a.x + b.x) / 2 - track.x[i]!, (a.y + b.y) / 2 - track.y[i]!), `sample ${i}`).toBeLessThan(1e-3);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(LAP_TRACK_WIDTH_M, 3);
      // The left edge is on the left of the direction of travel.
      const h = track.heading[i]!;
      expect((a.x - track.x[i]!) * -Math.sin(h) + (a.y - track.y[i]!) * Math.cos(h)).toBeCloseTo(LAP_TRACK_WIDTH_M / 2, 3);
    }
  });

  it('is as long as the lap and closes on itself', () => {
    let length = 0;
    let prev = { x: 0, y: 0 };
    for (let k = 0; k <= track.n; k++) {
      const a = planOf(asphalt[2 * k]!);
      const b = planOf(asphalt[2 * k + 1]!);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (k > 0) length += Math.hypot(mid.x - prev.x, mid.y - prev.y);
      prev = mid;
    }
    // A polyline through the samples is a hair shorter than the arcs it cuts across.
    expect(Math.abs(length - track.length) / track.length).toBeLessThan(1e-3);
    const first = planOf(asphalt[0]!);
    const last = planOf(asphalt[2 * track.n]!);
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeLessThan(1e-3);
  });

  it('turns every face up, so the light and the floor\'s shadow fall on it', () => {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    {
      const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
      const index = geometry.getIndex()!;
      for (let t = 0; t < index.count; t += 3) {
        a.fromBufferAttribute(pos, index.getX(t));
        b.fromBufferAttribute(pos, index.getX(t + 1));
        c.fromBufferAttribute(pos, index.getX(t + 2));
        const normal = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3());
        if (normal.lengthSq() > 0) expect(normal.y).toBeGreaterThan(0.99);
      }
    }
  });

  it('puts red and white kerbs on the inside of every bend', () => {
    const colour = geometry.getAttribute('color');
    const layer = geometry.getAttribute('roadLayer');
    const red = new THREE.Color(ROAD_COLOURS.kerbRed);
    const half = LAP_TRACK_WIDTH_M / 2;
    const bends = bendsOf(track);
    // The circuit's bends: a hairpin, the chicane's two, the slalom's six, the sweeper, the carousel, the right-hander.
    expect(bends.length).toBe(12);
    const p: CentrePoint = { x: 0, y: 0, heading: 0 };
    for (const bend of bends) {
      centreAt(track, (bend.s0 + bend.s1) / 2, p);
      const side = bend.left ? 1 : -1;
      // A red vertex beside the bend's middle, outside the edge on the inside of the bend.
      let found = false;
      for (let i = 0; i < colour.count && !found; i++) {
        if (layer.getX(i) !== ROAD_LAYER.paint || Math.abs(colour.getX(i) - red.r) > 1e-3 || Math.abs(colour.getY(i) - red.g) > 1e-3) continue;
        const v = planOf(i);
        const along = (v.x - p.x) * Math.cos(p.heading) + (v.y - p.y) * Math.sin(p.heading);
        const left = (v.x - p.x) * -Math.sin(p.heading) + (v.y - p.y) * Math.cos(p.heading);
        // Near the middle, where the bend's curve moves the kerb inward of the tangent by a few centimetres only.
        if (Math.abs(along) < 2 && side * left >= half - 1e-3 && side * left <= half + KERB.widthM + 0.3) found = true;
      }
      expect(found, `bend at ${bend.s0.toFixed(0)} m`).toBe(true);
    }
  });

  it('stands the car at a lap distance on the centre line there, facing along the track', () => {
    // The anchor is the car's centre of mass in the scene: on the road, a little behind the front axle.
    const anchor = new THREE.Vector3(0.4, 0, -12);
    const p: CentrePoint = { x: 0, y: 0, heading: 0 };
    for (const s of [0, 300, 560, 575, 1100, 1700, 1750, track.length - 0.5]) {
      model.setDistance(s, anchor.x, anchor.z);
      model.group.updateMatrixWorld(true);
      centreAt(track, s, p);
      const at = new THREE.Vector3(p.y * ROAD_UNIT, 0, p.x * ROAD_UNIT).applyMatrix4(model.group.matrixWorld);
      expect(at.distanceTo(anchor), `s ${s}`).toBeLessThan(1e-3);
      // A metre farther along the line is a metre straight ahead of the car (less on a bend's chord).
      centreAt(track, s + 1, p);
      const ahead = new THREE.Vector3(p.y * ROAD_UNIT, 0, p.x * ROAD_UNIT).applyMatrix4(model.group.matrixWorld).sub(anchor);
      expect(ahead.z / ROAD_UNIT).toBeCloseTo(1, 2);
      expect(Math.abs(ahead.x / ROAD_UNIT)).toBeLessThan(0.03);
    }
  });

  it('matches the car lap\'s place: the lap sample\'s pose stands its distance on the car', () => {
    // A lap at a speed that changes along the track, so a time falls between samples unevenly.
    const n = track.n;
    const t = new Float64Array(n);
    for (let i = 1; i < n; i++) t[i] = t[i - 1]! + track.ds / (20 + 15 * Math.sin(i / 50));
    const zeros = new Float32Array(n);
    const trace = { lapTime: t[n - 1]! + 0.05, track, t, v: zeros, ax: zeros, ay: zeros, av: zeros, axF: zeros, ayF: zeros, avF: zeros, rpm: zeros, gear: new Uint8Array(n), throttle: zeros, brake: zeros } as unknown as LapTrace;
    const smp = newLapSample();
    const p: CentrePoint = { x: 0, y: 0, heading: 0 };
    for (const time of [0, 3.3, 17.77, 31.2, trace.lapTime - 0.01]) {
      sampleLap(trace, Seconds(time), smp);
      model.setPose(smp.x, smp.y, smp.heading, 0.3, -11);
      model.group.updateMatrixWorld(true);
      centreAt(track, smp.s, p);
      const at = new THREE.Vector3(p.y * ROAD_UNIT, 0, p.x * ROAD_UNIT).applyMatrix4(model.group.matrixWorld);
      expect(Math.hypot(at.x - 0.3, at.z + 11), `t ${time}`).toBeLessThan(1e-2);
    }
  });

  it('dims in the X-ray toward the background and comes back in the whole car', () => {
    const m = model.look.material;
    const before = m.color.clone();
    model.setView('xray');
    expect(m.color.r).toBeLessThan(before.r);
    expect(m.emissive.r + m.emissive.g + m.emissive.b).toBeGreaterThan(0);
    model.setView('solid');
    expect(m.color.equals(before)).toBe(true);
    expect(m.emissive.getHex()).toBe(0);
  });

  it('pushes the lower layers deeper and fades with distance, in the shader of its one material', () => {
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    model.look.material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('attribute float roadLayer');
    expect(shader.vertexShader).toMatch(/gl_Position\.z \+= \( roadLayer \+ 1\.0 \)/);
    expect(shader.fragmentShader).toContain('roadCell');
    expect(model.look.material.defines).toHaveProperty('USE_FOG');
    for (const name of ['fogColor', 'fogNear', 'fogFar', 'roadCell']) expect(shader.uniforms).toHaveProperty(name);
  });

  it('lays its stripes, kerbs and squares without overlap on the paint layer, so no two colours fight', () => {
    // Paint quads that overlap would draw at one depth: the broken line keeps off the start line's squares.
    const p = geometry.getAttribute('position');
    const layer = geometry.getAttribute('roadLayer');
    let nearStart = 0;
    for (let i = 0; i < p.count; i++) {
      if (layer.getX(i) !== ROAD_LAYER.paint) continue;
      const v = planOf(i);
      // The start's squares end 2 × 0.7 m along; a centre stroke (|y| = 0.06) inside them would overlap.
      if (Math.abs(v.y - track.y[0]!) < 0.07 && v.x - track.x[0]! >= 0 && v.x - track.x[0]! < 1.3) nearStart++;
    }
    // Only the squares' own corners lie there.
    expect(nearStart).toBeLessThanOrEqual(8);
  });
});

describe('the road on a phone', () => {
  it('comes where the car leaves it a draw of the plan\'s 250, with the check\'s reserve kept', () => {
    expect(roadFitsPhone(242)).toBe(true);
    expect(roadFitsPhone(243)).toBe(false);
  });
});

describe('the drive\'s straight', () => {
  const road = new RoadModel();

  it('repeats with its broken line, so it moves back by the distance modulo the period', () => {
    road.setDistance(0, 0);
    const z0 = road.group.position.z;
    road.setDistance(ROAD_PERIOD_M * 7 + 2, 0);
    expect(road.group.position.z).toBeCloseTo(z0 - 2 * ROAD_UNIT, 6);
    road.setDistance(ROAD_PERIOD_M * 40, 0.5);
    expect(road.group.position.z).toBeCloseTo(z0, 6);
    // Half a metre to the left of the lane's middle: the road shifts half a metre to the car's right.
    road.setDistance(0, 0.5);
    expect(road.group.position.x).toBeCloseTo((3.5 / 2 - 0.5) * ROAD_UNIT, 6);
  });

  it('reaches behind the car by more than a period, so the move never uncovers its end', () => {
    const g = (road.group.children[0] as THREE.Mesh).geometry;
    const p = g.getAttribute('position');
    const layer = g.getAttribute('roadLayer');
    let behind = 0;
    for (let i = 0; i < p.count; i++) if (layer.getX(i) === ROAD_LAYER.asphalt) behind = Math.max(behind, -p.getZ(i) / ROAD_UNIT);
    expect(behind).toBeGreaterThan(ROAD_PERIOD_M + 40);
    expect(road.meshCount).toBe(1);
  });
});
