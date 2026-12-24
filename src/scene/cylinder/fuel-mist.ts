// The fuel of a petrol cylinder until it is vapour: a mist in the intake port, from an injector there or with a carburettor's
// air, or a spray out of an injector in the cylinder's side. A picture: the core knows only when a spray in the cylinder has
// turned to vapour (evaporation.ts), and the last drop drawn is gone with it. One set of points, placed by the crank's angle
// alone, so a cycle looks the same each time; a frame makes nothing.
//
// Frame of the deck, scene units, as in valve-places.ts.

import * as THREE from 'three';
import { EVAPORATES, evaporationCloses, evaporationOpens } from '../../combustion/evaporation.ts';
import type { ValveSet } from '../../combustion/cylinder.ts';
import { FLUID } from '../palette.ts';
import { smooth } from './scale.ts';
import { bezier, HEAD, portOf, type Port, type ValvePlace } from './valve-places.ts';

const DROPS = 640;
/** Of the bore's radius: a soft puff, so that many of them are a mist. */
const SIZE = 0.1;

const VERTEX = /* glsl */ `
  attribute vec2 look;
  uniform float size;
  uniform float pixels;
  varying float vShown;
  void main() {
    vShown = look.x;
    vec4 at = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.5, size * look.y * pixels * projectionMatrix[1][1] / -at.z);
    gl_Position = projectionMatrix * (look.x > 0.0 ? at : vec4(0.0, 0.0, 1e4, 1.0));
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 puff;
  uniform vec3 heart;
  varying float vShown;
  void main() {
    float off = 2.0 * length(gl_PointCoord - 0.5);
    float thick = 1.0 - smoothstep(0.1, 1.0, off);
    gl_FragColor = vec4(mix(puff, heart, 0.6 * thick * thick), vShown * thick);
    #include <colorspace_fragment>
  }
`;

/** How the fuel comes: out of an injector in the port, with the air of a carburettor, out of an injector in the cylinder. */
export type FuelWay = 'port' | 'air' | 'direct';

/** A nozzle: where its tip is, and which way it looks. */
export interface Nozzle {
  tip: THREE.Vector3;
  way: THREE.Vector3;
}

/** Degrees a drop out of the cylinder's injector lives at most, and how fast the air slows it. */
const LIVES = 62;
const SLOWS = 20;
/** Half the angle of its cone, radians. */
const CONE = 0.36;
/** A port's injector sprays on the closed valve: how long before the valve opens it starts and ends, degrees, and the way of a drop. */
const BEFORE = [95, 20] as const;
const FLIES = 26;
/** Out past the valve into the cylinder, where the last of a drop turns to vapour. */
const LEAVES = 34;
/** The first goes in so long after the valve opens and the last so long before it shuts, degrees; less with a short opening. */
const FIRST = 22;
const LAST = 78;

/** The intake valve whose port the cut goes through: the only one that is seen. */
const seenValve = (valves: readonly ValvePlace[]): ValvePlace => valves.filter((v) => v.intake).reduce((a, b) => (b.z < a.z ? b : a));

/** In the upper wall of that port, looking at the valve's back. */
export function portNozzle(valves: readonly ValvePlace[], bore: number): Nozzle {
  const v = seenValve(valves);
  const { inner } = portOf(v, bore / 2 + bore * HEAD.side, bore * HEAD.height);
  const tip = new THREE.Vector3(bezier(inner, 0, 0.66), bezier(inner, 1, 0.66), v.z);
  // At the middle of the valve's back, a little up its stem.
  const up = v.radius * 0.35;
  const way = new THREE.Vector3(v.x - Math.sin(v.lean) * up, v.y + Math.cos(v.lean) * up, v.z).sub(tip).normalize();
  return { tip, way };
}

/** In the bore's side under the intake valves, between two of them, or beside a single one. */
export function sideNozzle(valves: readonly ValvePlace[], radius: number): Nozzle {
  const [a, b] = valves.filter((v) => v.intake).sort((p, q) => Math.abs(p.z) - Math.abs(q.z));
  const z = b ? (a!.z + b.z) / 2 : Math.min(0.6 * radius, a!.z + a!.radius + 0.06);
  const tip = new THREE.Vector3(-Math.sqrt(radius * radius - z * z) + 0.012, -0.012, z);
  return { tip, way: new THREE.Vector3(0.82, -0.57, -0.35 * (z / radius)).normalize() };
}

/** Evenly scattered numbers 0 to 1, always the same: sums of a drop's number and one of these. */
const GOLDEN = [0.6180339, 0.7548776, 0.5698402, 0.8191725] as const;
const scatter = (i: number, k: 0 | 1 | 2 | 3): number => (i * GOLDEN[k] + 0.37 * k) % 1;

export class FuelMist {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  way: FuelWay = 'port';
  private readonly valve: ValvePlace;
  private readonly port: Port;
  private readonly nozzle: Nozzle;
  private readonly side: Nozzle;
  /** Two directions across the side injector's look. */
  private readonly across = new THREE.Vector3();
  private readonly over = new THREE.Vector3();
  private readonly radius: number;
  /** Of the cycle on show: a visitor moves the valves' events, and the model stays. */
  intake: ValveSet;
  private readonly at: Float32Array;
  /** How much is seen of each drop, and its size. */
  private readonly look: Float32Array;

  constructor(valves: readonly ValvePlace[], intake: ValveSet, radius: number) {
    this.radius = radius;
    this.intake = intake;
    this.valve = seenValve(valves);
    this.port = portOf(this.valve, radius + 2 * radius * HEAD.side, 2 * radius * HEAD.height);
    this.nozzle = portNozzle(valves, 2 * radius);
    this.side = sideNozzle(valves, radius);
    this.across.set(0, 0, 1).addScaledVector(this.side.way, -this.side.way.z).normalize();
    this.over.crossVectors(this.side.way, this.across);
    this.at = new Float32Array(DROPS * 3);
    this.look = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) this.look[i * 2 + 1] = 0.55 + 0.75 * scatter(i, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('look', new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { size: { value: radius * SIZE }, pixels: { value: 1 }, puff: { value: new THREE.Color(FLUID.fuel) }, heart: { value: new THREE.Color(FLUID.fuelHot) } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(geometry, material);
    const screen = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      material.uniforms.pixels!.value = renderer.getDrawingBufferSize(screen).y / 2;
    };
    this.points.renderOrder = 5;
    this.points.frustumCulled = false;
    this.points.userData.noFit = true;
    this.points.raycast = () => {};
    this.points.visible = false;
  }

  /** How many drops are seen now, for the tests. */
  get seen(): number {
    let n = 0;
    if (this.points.visible) for (let i = 0; i < DROPS; i++) if (this.look[i * 2]! > 0) n++;
    return n;
  }

  /** The angle is from firing TDC, 0 to 720; the crown's height over the deck, and the valve's lift. */
  update(angle: number, crownY: number, lift: number): void {
    const { points, way } = this;
    let any = false;
    for (let i = 0; i < DROPS; i++) {
      const alpha = way === 'direct' ? this.sprayed(i, angle, crownY) : this.drawnIn(i, angle, crownY, lift);
      this.look[i * 2] = alpha;
      if (alpha > 0) any = true;
    }
    points.visible = any;
    if (!any) return;
    points.geometry.getAttribute('position').needsUpdate = true;
    points.geometry.getAttribute('look').needsUpdate = true;
  }

  /** Inside the bore and over the crown. */
  private put(i: number, x: number, y: number, z: number, crownY: number): void {
    const most = this.radius - 0.02;
    const r = Math.sqrt(x * x + z * z);
    const k = r > most ? most / r : 1;
    this.at[i * 3] = x * k;
    this.at[i * 3 + 1] = Math.max(crownY + 0.015, y);
    this.at[i * 3 + 2] = z * k;
  }

  /** Out of the cylinder's own injector: a cone that the air slows and dries. Gives back how much is seen of the drop. */
  private sprayed(i: number, angle: number, crownY: number): number {
    // The first is on its way before any vapour is there, and the last is dry when the vapour is all there.
    const from = evaporationOpens(EVAPORATES, this.intake.closes) - 15;
    const closes = evaporationCloses(EVAPORATES, this.intake.closes);
    const lives = Math.min(LIVES, 0.4 * (closes - from));
    const age = angle - (from + (i / DROPS) * (closes - lives - from));
    if (age <= 0 || age >= lives) return 0;
    const { tip, way } = this.side;
    const far = this.radius * (0.75 + 0.75 * scatter(i, 0)) * -Math.expm1(-age / SLOWS);
    const off = far * Math.tan(CONE * Math.sqrt(scatter(i, 1)));
    const turn = 2 * Math.PI * scatter(i, 2);
    const a = off * Math.cos(turn);
    const b = off * Math.sin(turn);
    const { across: p, over: q } = this;
    this.put(i, tip.x + way.x * far + p.x * a + q.x * b, tip.y + way.y * far + p.y * a + q.y * b, tip.z + way.z * far + p.z * a + q.z * b, crownY);
    return 0.8 * (1 - smooth(0.3, 1, age / lives));
  }

  /** In the port, and past the open valve with the air. */
  private drawnIn(i: number, angle: number, crownY: number, lift: number): number {
    const { valve: v, port, nozzle, way, at } = this;
    const { opens, closes } = this.intake;
    // Each goes in at its own moment, most of them while the piston runs fast.
    const open = closes - opens;
    const first = Math.min(FIRST, 0.09 * open);
    const leaves = Math.min(LEAVES, 0.14 * open);
    const out = opens + first + (open - first - Math.min(LAST, 0.32 * open)) * scatter(i, 0);
    if (angle >= out + leaves) return 0;
    const aside = 0.8 * (2 * scatter(i, 1) - 1);
    // Behind the plane of the cut, where the port is open.
    const z = v.z - v.radius * 0.7 * scatter(i, 2);
    const cos = Math.cos(v.lean);
    const sin = Math.sin(v.lean);
    // On the valve's back: across its head, and up its stem, more in the middle than at the rim.
    const up = v.radius * (0.12 + 0.75 * scatter(i, 3) * (1 - Math.abs(aside)));
    const x0 = v.x + cos * aside * v.radius - sin * up;
    const y0 = v.y + sin * aside * v.radius + cos * up;
    if (angle < out) {
      let done: number;
      if (way === 'port') {
        const from = opens - BEFORE[0] + (BEFORE[0] - BEFORE[1]) * (i / DROPS);
        const age = angle - from;
        if (age <= 0) return 0;
        done = smooth(0, 1, 0.5 + 0.5 * Math.min(1, age / FLIES)) * 2 - 1;
        at[i * 3] = nozzle.tip.x + (x0 - nozzle.tip.x) * done;
        at[i * 3 + 1] = nozzle.tip.y + (y0 - nozzle.tip.y) * done;
        at[i * 3 + 2] = nozzle.tip.z + (z - nozzle.tip.z) * done;
        return 0.6 - 0.3 * done;
      }
      // With the air, down the length of the port.
      const age = angle - (out - 2 * FLIES);
      if (age <= 0 || angle < opens) return 0;
      done = age / (2 * FLIES);
      const t = 1 - done;
      const share = 0.5 + 0.45 * aside;
      const x = bezier(port.outer, 0, t) + (bezier(port.inner, 0, t) - bezier(port.outer, 0, t)) * share;
      const y = bezier(port.outer, 1, t) + (bezier(port.inner, 1, t) - bezier(port.outer, 1, t)) * share;
      const end = done * done;
      at[i * 3] = x + (x0 - x) * end;
      at[i * 3 + 1] = y + (y0 - y) * end;
      at[i * 3 + 2] = z;
      return 0.4 * smooth(0, 0.25, done);
    }
    // Over the rim, down through the gap and away along the roof; the last of it dries.
    const f = (angle - out) / leaves;
    const rim = Math.min(1, f / 0.35);
    const on = Math.max(0, f - 0.35) / 0.65;
    const side = aside < 0 ? -1 : 1;
    const along = v.radius * (Math.abs(aside) + (1.12 - Math.abs(aside)) * rim) + this.radius * 0.4 * on;
    const down = up * (1 - rim) - lift * 0.6 * rim - this.radius * 0.35 * on;
    this.put(i, v.x + cos * side * along - sin * down, v.y + sin * side * along + cos * down, z, crownY);
    return 0.6 * (1 - f);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
