// The brake lines of one circuit as a single mesh. Every vertex knows which stretch it belongs to and how far along it
// stands, and the material gives it that stretch's pressure: the higher, the brighter and the thicker the line is
// drawn. On the same vertices it draws what can be wrong with the line: a gap with torn ends and an empty pipe past
// it, a slug of air, the bubbles of boiled fluid at the wheel's end. So a circuit is one draw call in any state, and a
// frame only writes a few numbers into uniforms.

import * as THREE from 'three';
import { BRAKE_CIRCUIT, BRAKE_GAS, DAMAGE } from '../palette.ts';
import type { LinePiece } from './hydraulics-layout.ts';

/** Stretches a circuit has at most: ahead of a servo, behind it, two wheels and the way back to the pump. */
export const LINE_CHANNELS = 5;
/** Half the gap of a broken line, scene units. */
export const GAP_HALF = 0.13;
/** How much thicker a line is drawn at full pressure, as a share of its radius. */
export const SWELL = 0.4;

/** Around each centreline point, sides of the tube. */
const SIDES = 10;

export interface SweptPiece {
  piece: LinePiece;
  channel: number;
  /** Index into the mesh's table of part keys. */
  part: number;
}

/** Tubes along the pieces: (along, round) of each vertex, its channel, its radius and whether it is a hose. */
export function sweep(pieces: readonly SweptPiece[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const line: number[] = [];
  const kind: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const [t, n, b, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
  const [out, last] = [new THREE.Vector3(), new THREE.Vector3()];
  for (const { piece, channel, part: key } of pieces) {
    const { points, radii } = piece;
    // A wheel's drilling in the block runs up from where its line is measured, so nothing in the line shows there too.
    let along = piece.drilled ? -piece.length : 0;
    for (let i = 0; i < points.length; i++) {
      const here = points[i]!;
      const [before, after] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!];
      t.subVectors(after, before).normalize();
      if (i === 0) {
        n.set(Math.abs(t.x) < 0.9 ? 1 : 0, Math.abs(t.x) < 0.9 ? 0 : 1, 0).addScaledVector(t, -n.dot(t)).normalize();
      } else {
        // Carried along without a twist.
        n.applyQuaternion(turn.setFromUnitVectors(last, t)).normalize();
        along += here.distanceTo(before);
      }
      last.copy(t);
      b.crossVectors(t, n);
      const first = position.length / 3;
      const hose = along > piece.pipeLength - 1e-6 && piece.pipeLength < piece.length;
      for (let k = 0; k <= SIDES; k++) {
        const a = (k / SIDES) * 2 * Math.PI;
        out.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
        position.push(here.x + out.x * radii[i]!, here.y + out.y * radii[i]!, here.z + out.z * radii[i]!);
        normal.push(out.x, out.y, out.z);
        line.push(along, k / SIDES, channel, radii[i]!);
        kind.push(hose ? 1 : 0);
        part.push(key);
        if (i > 0 && k < SIDES) index.push(first - SIDES - 1 + k, first - SIDES + k, first + k, first + k, first - SIDES + k, first + k + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 4));
  g.setAttribute('aHose', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

export interface LineMaterial {
  material: THREE.MeshStandardMaterial;
  /** Per channel: pressure 0–1; the gap's middle along it, −1 for a sound line; how far from there on it is empty (1) or not (0); spare. */
  state: Float32Array;
  /** Per channel: middle and half length of the air in it, length of the vapour at its end, its own length. */
  gas: Float32Array;
}

export function lineMaterial(circuit: 0 | 1): LineMaterial {
  const state = new Float32Array(LINE_CHANNELS * 4);
  const gas = new Float32Array(LINE_CHANNELS * 4);
  for (let k = 0; k < LINE_CHANNELS; k++) state[4 * k + 1] = -1;
  const { still, pressed } = BRAKE_CIRCUIT[circuit];
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.15, roughness: 0.4 });
  const uniforms = {
    uState: { value: state },
    uGas: { value: gas },
    uStill: { value: new THREE.Color(still) },
    uPressed: { value: new THREE.Color(pressed) },
    uGasColor: { value: new THREE.Color(BRAKE_GAS.gas) },
    uDrained: { value: new THREE.Color(BRAKE_GAS.drained) },
    uTorn: { value: new THREE.Color(DAMAGE) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec4 aLine;
         attribute float aHose;
         uniform vec4 uState[${LINE_CHANNELS}];
         uniform vec4 uGas[${LINE_CHANNELS}];
         varying vec4 vLine;
         varying vec4 vState;
         varying vec4 vGas;
         varying float vHose;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         int lineChannel = int(aLine.z + 0.5);
         vLine = aLine;
         vHose = aHose;
         vState = uState[lineChannel];
         vGas = uGas[lineChannel];
         transformed += objectNormal * aLine.w * ${SWELL.toFixed(2)} * vState.x;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uStill;
         uniform vec3 uPressed;
         uniform vec3 uGasColor;
         uniform vec3 uDrained;
         uniform vec3 uTorn;
         varying vec4 vLine;
         varying vec4 vState;
         varying vec4 vGas;
         varying float vHose;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float fromGap = vState.y < 0.0 ? 1e3 : vLine.x - vState.y;
         if (abs(fromGap) < ${GAP_HALF.toFixed(3)}) discard;
         float torn = 1.0 - smoothstep(${GAP_HALF.toFixed(3)}, ${(GAP_HALF + 0.09).toFixed(3)}, abs(fromGap));
         float drained = vState.y < 0.0 ? 0.0 : step(0.0, fromGap) * vState.z;
         // Half a pixel of the line's own length keeps the ends of a slug sharp and still.
         float px = max(fwidth(vLine.x), 1e-4);
         float slug = vGas.y > 0.0 ? 1.0 - smoothstep(vGas.y - px, vGas.y + px, abs(vLine.x - vGas.x)) : 0.0;
         float rim = slug * smoothstep(vGas.y - 0.05 - px, vGas.y - 0.05, abs(vLine.x - vGas.x));
         // Bubbles of vapour: rows of dots round the hose, every other row shifted by half a step.
         float fromEnd = vGas.w - vLine.x;
         float row = fromEnd / 0.085;
         vec2 cell = vec2(fract(row) - 0.5, fract(vLine.y * 4.0 + 0.5 * mod(floor(row), 2.0)) - 0.5);
         float dot4 = 1.0 - smoothstep(0.30, 0.42, length(cell));
         float bubbles = vGas.z > 0.0 ? dot4 * step(fromEnd, vGas.z) : 0.0;
         float empty = max(slug, bubbles);
         vec3 lineColor = mix(uStill, uPressed, vState.x);
         lineColor = mix(lineColor, lineColor * 0.55, vHose);
         lineColor = mix(lineColor, uDrained, drained);
         lineColor = mix(lineColor, uGasColor * (1.0 - 0.65 * rim), empty);
         diffuseColor.rgb *= lineColor * mix(1.0, 0.6, vState.x);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += uPressed * vState.x * mix(0.6, 0.4, vHose) * (1.0 - empty) * (1.0 - drained);
         totalEmissiveRadiance += uGasColor * 0.35 * empty * (1.0 - rim) + uTorn * 1.2 * torn;`,
      );
  };
  material.customProgramCacheKey = () => 'brake-line';
  return { material, state, gas };
}
