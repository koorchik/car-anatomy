// What moves round a hot brake, drawn over its model (corner-brake.ts, drum-brake.ts): an arrow for each way the heat
// takes, the air that the vanes pump, and the bubbles of a fluid that boils. It draws a record of the heat runs
// (src/brakes/runs/heat-record.ts) and works nothing out.
//
// An arrow is as thick as its share: the area of its shaft grows with the watts, one scale for every brake and every
// moment, so that two discs side by side compare by eye. The arrows' lengths say nothing. The streaks are as many as the
// vanes' watts, and run faster with the wheel [illustration: the true speed of the air is not the model's].
//
// Scene units in the hub's frame of the brake models. Four draw calls, nothing allocated in a frame.

import * as THREE from 'three';
import { VAPOUR_MAX } from '../../brakes/fluid.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, inert, outOfFrame, overlayMaterial } from '../arrows.ts';
import { BRAKE_GAS, FLUID, HEAT_WAY, OVERLAY_WHITE } from '../palette.ts';
import type { CornerLayout } from './layout.ts';
import { sidePlanes } from './calliper.ts';
import type { DrumBrakeModel } from './drum-brake.ts';
import { HEAT_WAYS, type HeatWay, type HeatWays } from './heat-legend.ts';

/** Radius of a shaft that carries a watt, scene units: 10 kW in one arrow are drawn 38 mm thick. */
export const SHAFT_PER_ROOT_WATT = 0.0019;
/** A way of less than this is not drawn, W. */
const LEAST_W = 4;
/** The vanes' watts at which every streak is in the air. */
const FULL_AIR_W = 9000;

/** Where the ways leave a brake: from a point along a direction, the ways' arrows sharing their watts. */
interface Mouth {
  way: HeatWay;
  at: readonly [x: number, y: number, z: number];
  /** Of the arrow's length. */
  to: readonly [x: number, y: number, z: number];
}

/** The channel the air goes through: from the inboard side in at `in`, through the ring, out past `out`. */
interface Channel {
  x: number;
  from: number;
  in: number;
  out: number;
}

/** Where the bubbles are: pots of fluid, flat along the axis or, in a drum's cylinder, across it. */
interface Pot {
  at: readonly [x: number, y: number, z: number];
  half: readonly [x: number, y: number, z: number];
}

export interface FlowPlaces {
  mouths: readonly Mouth[];
  channel: Channel | null;
  pots: readonly Pot[];
}

/** A point at a radius and an angle of the brakes' frame: 0 forwards, a quarter turn up. */
const round = (x: number, r: number, a: number): [number, number, number] => [x, r * Math.sin(a), r * Math.cos(a)];

/** The places of a disc brake. The calliper stands behind, so what leaves the disc does it in front of it and above. */
export function discPlaces(l: CornerLayout, vented: boolean, floating: boolean): FlowPlaces {
  const { outerR, innerR, ringIn, ringOut } = l;
  const middle = (ringIn + ringOut) / 2;
  const mean = (outerR + innerR) / 2;
  const mouths: Mouth[] = [];
  if (vented) for (const a of [62, 20, -24]) mouths.push({ way: 'vanes', at: round(middle, outerR + 0.06, a * RAD_PER_DEG), to: round(0, 0.75, a * RAD_PER_DEG) });
  for (const a of [44, -4]) mouths.push({ way: 'air', at: round(ringOut + 0.05, mean, a * RAD_PER_DEG), to: [0.75, 0, 0] });
  for (const a of [18, -40]) {
    const [, y, z] = round(0, 0.5, a * RAD_PER_DEG);
    mouths.push({ way: 'light', at: round(ringOut + 0.05, mean, a * RAD_PER_DEG), to: [0.5, y, z] });
  }
  // Down the hat in the open quarter, where the cut shows it.
  mouths.push({ way: 'hub', at: round(l.hubFace + 0.02, l.hatOuterR, 118 * RAD_PER_DEG), to: round(0, -(l.hatOuterR - 0.32), 118 * RAD_PER_DEG) });
  // From the pad through its piston, and on into the fluid behind that. Outwards on a fixed calliper, where the camera is.
  const s = sidePlanes(l, floating ? -1 : 1);
  const [, py, pz] = round(0, l.pistonAt, l.cutAt);
  mouths.push({ way: 'pads', at: [s.plate, py, pz], to: [s.bottom - s.out * l.chamber - s.plate, 0, 0] });
  mouths.push({ way: 'fluid', at: [s.bottom - s.out * 0.1, py, pz], to: [s.out * 0.62, 0, 0] });
  const pots = (floating ? [-1] : [1, -1]).flatMap((out) => {
    const side = sidePlanes(l, out as 1 | -1);
    return l.pistons.map((p): Pot => ({ at: round(side.bottom - (out * l.chamber) / 2, l.pistonAt, p.a), half: [l.chamber / 2, p.radius * 0.72, p.radius * 0.72] }));
  });
  return { mouths, channel: vented ? { x: middle, from: ringIn - 0.75, in: innerR, out: outerR } : null, pots };
}

/** The places of a drum: only its back meets the air, and the cylinder stands between the shoes' ends. */
export function drumPlaces(model: DrumBrakeModel): FlowPlaces {
  const { shoes, k, pushY, bodyHalf } = model.layout;
  const wall = shoes.radiusM * 10 + 0.12 * k;
  const y = pushY * 10;
  const half = bodyHalf * 10;
  const bore = ((model.layout.setup.cylinderM ?? 0.018) * 10) / 2;
  const mouths: Mouth[] = [];
  for (const a of [58, 20, -20]) mouths.push({ way: 'air', at: round(0, wall, a * RAD_PER_DEG), to: round(0, 0.75, a * RAD_PER_DEG) });
  for (const a of [40, 0]) mouths.push({ way: 'light', at: round(0, wall, a * RAD_PER_DEG), to: round(0, 0.75, a * RAD_PER_DEG) });
  mouths.push({ way: 'hub', at: round(0.42 * k, shoes.radiusM * 10, 150 * RAD_PER_DEG), to: round(0, -(shoes.radiusM * 10 - 0.42 * k), 150 * RAD_PER_DEG) });
  mouths.push({ way: 'pads', at: round(0.2, shoes.radiusM * 10, 12 * RAD_PER_DEG), to: round(0, -0.55 * k, 12 * RAD_PER_DEG) });
  mouths.push({ way: 'fluid', at: [0.35, y - 0.6 * k, half * 0.4], to: [0, 0.6 * k - bore, 0] });
  return { mouths, channel: null, pots: [{ at: [0, y, 0], half: [bore * 0.7, bore * 0.7, half * 0.8] }] };
}

/** A fixed place in 0 … 1 for the k-th of a row, spread evenly and without a pattern. */
const spread = (k: number, by: number): number => (k * by) % 1;

const STREAKS = { high: 84, low: 40 } as const;
const BUBBLES = { high: 48, low: 24 } as const;
/** What part of its way a streak has done when it enters the disc, and when it leaves it. */
const ENTERS = 0.34;
const LEAVES = 0.68;

export class HeatFlows {
  readonly group = new THREE.Group();
  /** What each arrow of the last frame stands for, W, in the order of the places' mouths. */
  readonly drawnW: Float64Array;
  private readonly places: FlowPlaces;
  /** How many arrows share a way. */
  private readonly sharers: Readonly<Record<HeatWay, number>>;
  private readonly widths: number[];
  private readonly arrows: Arrows;
  private readonly arrowMaterial = overlayMaterial(OVERLAY_WHITE);
  private readonly streaks: THREE.InstancedMesh | null = null;
  private readonly bubbles: THREE.InstancedMesh;
  private flowed = 0;
  private risen = 0;
  /** Streaks and bubbles shown by the last frame. */
  shown = { streaks: 0, bubbles: 0 };
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly cool = new THREE.Color(FLUID.air);
  private readonly hot = new THREE.Color(FLUID.airHot);
  private arrowsOn = true;
  private readonly cutsAt: (y: number, z: number) => boolean;

  /** `cutsAt` says where the section cut has taken the brake away: no fluid boils in the air there. */
  constructor(places: FlowPlaces, detail: 'high' | 'low', cutsAt: (y: number, z: number) => boolean = () => false) {
    this.places = places;
    this.cutsAt = cutsAt;
    const { mouths, channel } = places;
    this.sharers = Object.fromEntries(HEAT_WAYS.map((way) => [way, mouths.filter((m) => m.way === way).length])) as Record<HeatWay, number>;
    this.drawnW = new Float64Array(mouths.length);
    // Arrows keeps this very array: the widths follow the watts.
    this.widths = mouths.map(() => 0.01);
    this.arrows = new Arrows(arrowShaftGeometry(), arrowHeadGeometry(), this.arrowMaterial, mouths.map((m) => HEAT_WAY[m.way]), this.widths);
    this.group.add(this.arrows.shafts, this.arrows.heads);

    if (channel) {
      const geometry = outOfFrame(new THREE.CapsuleGeometry(0.013, 1, 2, 5));
      const material = new THREE.MeshBasicMaterial({ color: OVERLAY_WHITE, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
      this.streaks = this.swarm(geometry, material, STREAKS[detail], 5);
      this.streaks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * STREAKS[detail]), 3).setUsage(THREE.DynamicDrawUsage);
    }
    // Seen through the calliper: the pots are inside it.
    const gas = new THREE.MeshBasicMaterial({ color: BRAKE_GAS.gas, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false });
    this.bubbles = this.swarm(outOfFrame(new THREE.IcosahedronGeometry(1, 1)), gas, BUBBLES[detail], 31);
  }

  private swarm(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, order: number): THREE.InstancedMesh {
    const mesh = inert(new THREE.InstancedMesh(geometry, material, count), order);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingBox = new THREE.Box3();
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }

  /**
   * `turned` is how far the wheel turned on the screen since the last frame, rad, `dt` the screen's own time, s; the heat
   * of the air is told by `ring`, °C.
   */
  update(ways: Readonly<HeatWays>, ring: number, vapourM3: number, turned: number, dt: number): void {
    const { mouths } = this.places;
    for (let i = 0; i < mouths.length; i++) {
      const { way, at, to } = mouths[i]!;
      const watts = Math.max(0, ways[way]) / this.sharers[way];
      this.drawnW[i] = watts;
      if (watts < LEAST_W) {
        this.arrows.hide(i);
        continue;
      }
      this.widths[i] = SHAFT_PER_ROOT_WATT * Math.sqrt(watts);
      this.arrows.set(i, at[0], at[1], at[2], to[0], to[1], to[2]);
    }
    this.arrows.commit();
    // Slow enough to follow at any speed of the wheel.
    this.flowed += Math.min(0.9 * dt, 0.12 * Math.abs(turned) + 0.05 * dt);
    this.risen += 0.5 * dt;
    this.drawAir(ways.vanes, ring);
    this.drawVapour(vapourM3);
  }

  private drawAir(watts: number, ring: number): void {
    const { streaks } = this;
    const { channel } = this.places;
    if (!streaks || !channel) return;
    const most = streaks.instanceMatrix.count;
    const shown = Math.round(most * Math.min(1, Math.max(0, watts) / FULL_AIR_W));
    this.shown.streaks = streaks.count = shown;
    const warm = Math.min(1, Math.max(0, (ring - 60) / 340));
    for (let i = 0; i < shown; i++) {
      const way = (spread(i + 1, 0.618034) + this.flowed) % 1;
      const angle = 2 * Math.PI * spread(i + 1, 0.754878);
      this.wayPoint(way, angle, this.at);
      this.wayPoint(Math.min(1, way + 0.03), angle, this.along).sub(this.at);
      const length = this.along.length();
      if (length > 1e-6) this.turn.setFromUnitVectors(UP, this.along.divideScalar(length));
      // Longer where it runs, and it fades by growing thin at both ends of its way.
      const thin = Math.min(1, way / 0.12, (1 - way) / 0.2);
      streaks.setMatrixAt(i, this.matrix.compose(this.at, this.turn, this.size.set(thin, 0.2 * thin + 0.02, thin)));
      const heated = warm * Math.min(1, Math.max(0, (way - ENTERS) / (LEAVES - ENTERS)));
      streaks.setColorAt(i, this.colour.lerpColors(this.cool, this.hot, heated));
    }
    streaks.instanceMatrix.needsUpdate = true;
    streaks.instanceColor!.needsUpdate = true;
  }

  /** Where the air is on its way: in from the car's side round the hub, out through the ring, and off its edge. */
  private wayPoint(way: number, angle: number, out: THREE.Vector3): THREE.Vector3 {
    const { x, from, in: inner, out: outer } = this.places.channel!;
    let r: number;
    let along: number;
    let turned = 0;
    if (way < ENTERS) {
      const u = way / ENTERS;
      // Along the axis at first, then outwards into the channel.
      along = from + (x - from) * Math.sin((u * Math.PI) / 2);
      r = inner * (0.72 + 0.28 * u * u);
    } else if (way < LEAVES) {
      const u = (way - ENTERS) / (LEAVES - ENTERS);
      along = x;
      r = inner + (outer - inner) * u;
      turned = 0.35 * u;
    } else {
      const u = (way - LEAVES) / (1 - LEAVES);
      along = x;
      r = outer + 0.85 * u;
      turned = 0.35 + 0.4 * u;
    }
    // The wheel turns from the front down: its angle falls as the car goes forwards.
    const a = angle - turned;
    return out.set(along, r * Math.sin(a), r * Math.cos(a));
  }

  private drawVapour(vapourM3: number): void {
    const { bubbles } = this;
    const { pots } = this.places;
    const most = bubbles.instanceMatrix.count;
    const shown = vapourM3 > 0 ? Math.max(4, Math.round(most * Math.min(1, vapourM3 / VAPOUR_MAX))) : 0;
    this.shown.bubbles = bubbles.count = shown;
    for (let i = 0; i < shown; i++) {
      const { at, half } = pots[i % pots.length]!;
      const up = (spread(i + 1, 0.618034) + this.risen * (0.6 + 0.8 * spread(i, 0.41))) % 1;
      const r = (0.022 + 0.03 * spread(i, 0.754878)) * Math.min(1, 6 * up, 6 * (1 - up));
      // Inside a round pot: the higher, the less room to the sides.
      const y = 2 * up - 1;
      const wide = Math.sqrt(Math.max(0, 1 - y * y));
      this.at.set(at[0] + half[0] * (2 * spread(i, 0.33) - 1) * 0.6, at[1] + half[1] * y, at[2] + half[2] * (2 * spread(i, 0.569) - 1) * wide);
      const gone = this.cutsAt(this.at.y, this.at.z);
      bubbles.setMatrixAt(i, this.matrix.compose(this.at, this.turn.identity(), this.size.setScalar(gone ? 0 : r)));
    }
    bubbles.instanceMatrix.needsUpdate = true;
  }

  /** The arrows and the streaks; the bubbles are the fluid's own and stay. */
  setShown(on: boolean): void {
    this.arrowsOn = on;
    this.arrows.shafts.visible = this.arrows.heads.visible = on;
    if (this.streaks) this.streaks.visible = on;
  }

  /** A brake taken apart has no ways to show. */
  setApart(apart: boolean): void {
    this.setShown(this.arrowsOn);
    if (apart) {
      this.arrows.shafts.visible = this.arrows.heads.visible = false;
      if (this.streaks) this.streaks.visible = false;
    }
    this.bubbles.visible = !apart;
  }

  dispose(): void {
    for (const mesh of [this.arrows.shafts, this.arrows.heads]) mesh.geometry.dispose();
    this.arrows.dispose();
    this.arrowMaterial.dispose();
    for (const mesh of [this.streaks, this.bubbles]) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
