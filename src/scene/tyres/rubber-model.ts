// The scene «Rubber» (src/ui/tyres/rubber-scene.ts): one tread block, drawn a hundred times life size and cut open along
// its slide, on asphalt stones, on snow or on ice. The block stands still and the road goes by under it, so that the
// block stays large on a phone. Its bottom takes the shape of rubber-press.ts in the vertex shader; how deep, how late
// and what else there is to see comes from rubber-look.ts. The arrows are the road's drag, whose length to the weight's
// is the friction the page gives it: nothing here works a force out.
//
// Scene units are millimetres of the drawing. The rig is the block's frame (slide +Z, cut at −X) turned half round, so
// that the cut faces the stage's light and the block slides to the visitor's right.

import * as THREE from 'three';
import { Celsius, FrictionCoefficient, type Millimetres } from '../../shared/units.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { newTread } from '../../tyres/shod.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, overlayMaterial } from '../arrows.ts';
import { tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { OVERLAY_WHITE, ROAD_FILM, RUBBER_SCENE, SUSPENSION_FORCE } from '../palette.ts';
import { treadColour } from './heat-colour.ts';
import { blockGeometry, fillGeometry, lamellae, roadGeometry } from './rubber-geometry.ts';
import { hasStuds, lookOf, newLook, onBareIce, sipesOf, SMEARED_AWAY, type RubberLook, type RubberRoad } from './rubber-look.ts';
import { RUBBER_PARTS } from './rubber-parts.ts';
import { BLOCK, PRESS_GLSL, ROAD_PERIOD, STONES } from './rubber-press.ts';

export interface RubberKind {
  readonly type: TyreId;
  readonly road: RubberRoad;
}

export interface RubberFrame {
  /** Of the tread. */
  tread: Celsius;
  friction: FrictionCoefficient;
  /** How far the block has slid, in millimetres of a real one. */
  travel: Millimetres;
  /** How much of the snow or the water its sipes take is in them already, 0–1. */
  filled: number;
}

const RUBBER = new THREE.Color('#1b1c1e');
/** The tread stays rubber under the colour of its heat: the share of it at the root, what the foot has more, and how far up that goes. */
const HEAT = { root: 0.16, foot: 0.7, over: '3.2' } as const;
/** The road fades out past the block, over these distances from its middle. */
const FADE = { from: 15.5, to: 21.5 } as const;
/** The rubber over the block, which joins it to its neighbours. */
const ROOT = { thick: 2.2, length: 44 } as const;
/** How far friction drags the block's foot back at a friction of 1 [estimate, for the drawing]. */
const DRAG_LEAN = 1.7;
/**
 * An arrow as long as the weight's: a friction of 1. Both lie over the cut, side by side: beyond the block a slick's drag
 * would run off the stage, and the page is about how long the one is against the other.
 */
const ARROW = 6;
const DRAG_AT = { up: 2.4, back: -0.8 } as const;
const ARROW_WIDTHS = [0.26, 0.26, 0.2];
/** What the stage frames: the block and the arrows about it, the same for every type and road. */
export const FRAME = { size: [12, 15, 27], at: [0, 4.8, 0] } as const;
/** The studs of the scene, across and along: one in the cut and two behind it, each in the middle of a lamella. */
const STUDS: ReadonlyArray<{ readonly x: number; readonly lamella: number }> = [{ x: -BLOCK.width / 2, lamella: 4 }, { x: -0.5, lamella: 1 }, { x: 3.2, lamella: 5 }];
const STUD = { body: 1.05, pin: 0.5, deep: 5.2 } as const;
/** Lifted by this much when pulled apart: its whole foot shows, and it does not go behind the title. */
const PULLED = 4.5;
/** Places in an instance's matrix, written straight into it: a call with a number an argument would box each of them every frame. */
const [TALL, AT_Y, AT_Z] = [5, 13, 14];

const LOOKS_OUT = { solid: 1, xray: 0.34, mechanism: 0.1 } as const satisfies Record<ViewMode, number>;

const FADE_VERTEX = 'varying float vAway;';
const fadeOut = (vertex: string): string => vertex.replace('#include <project_vertex>', `#include <project_vertex>
  #ifdef USE_INSTANCING
    vAway = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).z;
  #else
    vAway = (modelMatrix * vec4(transformed, 1.0)).z;
  #endif`);
const FADE_FRAGMENT = `diffuseColor.a *= 1.0 - smoothstep(${FADE.from.toFixed(1)}, ${FADE.to.toFixed(1)}, abs(vAway));`;

type Uniforms = Readonly<Record<string, { value: unknown }>>;

/** Rewrites a lit material's shader: declarations, what happens to the normal, to the position and to the colour. */
function patch<M extends THREE.Material>(material: M, key: string, uniforms: Uniforms, parts: { declare: string; normal?: string; position?: string; fragment: string; colour: string }): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = fadeOut(shader.vertexShader)
      .replace('#include <common>', `#include <common>\n${FADE_VERTEX}\n${parts.declare}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${parts.normal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${parts.position ?? ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_VERTEX}\n${parts.fragment}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${parts.colour}\n${FADE_FRAGMENT}`);
  };
  material.customProgramCacheKey = () => `rubber-${key}`;
  return material;
}

export class RubberModel implements SceneModel<RubberFrame> {
  readonly group = new THREE.Group();
  readonly parts = RUBBER_PARTS;
  private kind: RubberKind;
  /** Everything the block carries: it lifts off the road when the picture is pulled apart. */
  private readonly rig = new THREE.Group();
  private readonly upper = new THREE.Group();
  private readonly look: RubberLook = newLook();
  private height = 8;
  private lamellae = lamellae(0);
  private readonly uniforms = {
    uStones: { value: STONES.map(({ x, z, top, fall }) => new THREE.Vector4(x, z, top, fall)) },
    uPress: { value: new THREE.Vector3(0, 1, 0) },
    /** Height of the block, how high its bottom stands, how far friction drags its foot, the share its lamellae narrow by. */
    uBlock: { value: new THREE.Vector4(8, 0, 0, 0) },
    /** 1 on stones, which hold the rubber only where they touch it; and how much a flat road holds all of it. */
    uRoad: { value: new THREE.Vector2(1, 0) },
    /** Half the sipe's width at the road, and the share of its height that is filled. */
    uFill: { value: new THREE.Vector2(0, 0) },
    /** How opaque the rubber is that touches nothing. */
    uGlass: { value: 1 },
    uHeat: { value: new THREE.Color() },
    uTouch: { value: new THREE.Color(RUBBER_SCENE.touch) },
    uSmear: { value: 0 },
    /** 1 where a block presses the road's surface down, as snow. */
    uPacks: { value: 0 },
    /** The studs' scratches in the ice: across, along, how deep. */
    uStuds: { value: STUDS.map(() => new THREE.Vector3()) },
  };
  private readonly road: THREE.InstancedMesh;
  private readonly roads = new Map<RubberRoad, THREE.BufferGeometry>();
  private readonly block: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly root: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly film: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly studs: THREE.InstancedMesh;
  private readonly pins: THREE.InstancedMesh;
  private readonly arrows: Arrows;
  private readonly arrowParts = { shaft: arrowShaftGeometry(), head: arrowHeadGeometry(), material: overlayMaterial(OVERLAY_WHITE) };
  private readonly forces = new THREE.Group();
  private readonly frame = new THREE.Mesh(new THREE.BoxGeometry(...FRAME.size));
  private readonly place = new THREE.Matrix4();
  /** What the block has taken its shape from, and the share of a sipe that fills there; NaN is none yet. */
  private tread = Celsius(Number.NaN);
  private friction = FrictionCoefficient(Number.NaN);
  private fills = 0;

  constructor(kind: RubberKind) {
    this.kind = kind;
    const { uniforms } = this;
    this.road = tag(new THREE.InstancedMesh(new THREE.BufferGeometry(), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, transparent: true }), 'road', uniforms, {
      declare: `uniform float uPacks; uniform vec3 uPress; uniform vec4 uBlock; uniform vec3 uStuds[${STUDS.length}]; attribute float aTop; varying float vCut; varying float vSkin; varying vec2 vRoad;`,
      position: `{
        // The slide of the block's frame: the rig is turned half round, so it runs against the world's z.
        float ahead = (instanceMatrix * vec4(transformed, 1.0)).z;
        vRoad = vec2(transformed.y, ahead);
        vCut = 0.0;
        vSkin = pow(aTop, 12.0);
        if (uPacks > 0.5) {
          float front = ahead - ${(BLOCK.length / 2).toFixed(2)} + uBlock.z;
          float under = (1.0 - smoothstep(-0.3, 1.1, front)) * (1.0 - smoothstep(${(BLOCK.width / 2).toFixed(2)}, ${(BLOCK.width / 2 + 0.7).toFixed(2)}, transformed.x));
          float bow = 0.9 * exp(-(front - 1.5) * (front - 1.5) / 1.4) * (1.0 - smoothstep(${(BLOCK.width / 2).toFixed(2)}, ${(BLOCK.width / 2 + 1.5).toFixed(2)}, transformed.x));
          float to = mix(transformed.y + bow, min(transformed.y, uBlock.y), under);
          transformed.y += (to - transformed.y) * aTop * aTop;
        }
        for (int i = 0; i < ${STUDS.length}; i++) {
          vec3 stud = uStuds[i];
          float into = stud.z * (1.0 - smoothstep(${(STUD.pin * 0.8).toFixed(2)}, ${(STUD.pin * 1.5).toFixed(2)}, abs(transformed.x - stud.x))) * (1.0 - smoothstep(stud.y, stud.y + 0.3, ahead));
          transformed.y -= into * aTop * aTop;
          vCut = max(vCut, step(0.05, into) * vSkin);
        }
      }`,
      fragment: 'uniform float uSmear; uniform vec4 uBlock; varying float vCut; varying float vSkin; varying vec2 vRoad;',
      // Where hot rubber has passed over a stone it leaves a film of itself.
      colour: `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), 0.75 * vCut);
        float smeared = uSmear * vSkin * smoothstep(uBlock.y - 0.1, uBlock.y + 0.35, vRoad.x) * (1.0 - smoothstep(${(BLOCK.length / 2 - 1).toFixed(1)}, ${(BLOCK.length / 2).toFixed(1)}, vRoad.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.016, 0.014), 0.92 * smeared);`,
    }), 3), 'tyr.road');
    this.road.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Its bounds are those of the frame; the three stretches of road move under the block every frame.
    this.road.frustumCulled = false;

    this.block = tag(new THREE.Mesh(new THREE.BufferGeometry(), patch(new THREE.MeshStandardMaterial({ color: RUBBER, roughness: 0.78, transparent: true }), 'block', uniforms, {
      declare: `${PRESS_GLSL}
uniform vec4 uBlock; uniform vec2 uRoad; attribute float aLamella; attribute float aUnder; varying float vHeld; varying float vUp;
float rootward(float y) { return clamp(y / uBlock.x, 0.0, 1.0); }
float alongAt(vec3 at) { float low = 1.0 - rootward(at.y); return aLamella + (at.z - aLamella) * (1.0 - uBlock.w * low) - uBlock.z * pow(low, 1.5); }`,
      normal: `if (aUnder > 0.5 && uRoad.x > 0.5) {
        float no;
        float at = alongAt(position);
        float here = indentAt(position.x, at, no);
        objectNormal = normalize(vec3(indentAt(position.x + 0.12, at, no) - here, -0.12, indentAt(position.x, at + 0.12, no) - here));
      }`,
      position: `{
        float low = 1.0 - rootward(position.y);
        transformed.z = alongAt(position);
        float onStone = 0.0;
        float up = uRoad.x > 0.5 ? indentAt(position.x, transformed.z, onStone) : 0.0;
        transformed.y = uBlock.y + position.y + up * low * low;
        vHeld = max(onStone * uRoad.x, uRoad.y);
        vUp = position.y;
      }`,
      fragment: 'uniform float uGlass; uniform float uSmear; uniform vec3 uTouch; uniform vec3 uHeat; varying float vHeld; varying float vUp;',
      // Its heat comes from the road, so the colour is at its foot. The rubber that rests on the road is lined with
      // another: along the cut, and over the bottom seen through the glass.
      colour: `diffuseColor.rgb = mix(diffuseColor.rgb, uHeat, ${HEAT.root} + ${HEAT.foot} * exp(-vUp / ${HEAT.over}));
        float touches = smoothstep(0.45, 0.62, vHeld) * (1.0 - smoothstep(0.2, 0.32, vUp)) * (1.0 - ${SMEARED_AWAY.toFixed(2)} * uSmear);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTouch, touches);
        diffuseColor.a = mix(uGlass, 1.0, touches);`,
    })), 'tyr.block');
    this.block.frustumCulled = false;
    this.root = tag(new THREE.Mesh(new THREE.BoxGeometry(BLOCK.width, ROOT.thick, ROOT.length, 1, 1, 40).translate(0, ROOT.thick / 2, 0), patch(new THREE.MeshStandardMaterial({ roughness: 0.85, transparent: true }), 'root', uniforms, {
      declare: '', fragment: 'uniform float uGlass;', colour: 'diffuseColor.a = uGlass;',
    })), 'tyr.root');
    this.fill = tag(new THREE.Mesh(new THREE.BufferGeometry(), patch(new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true }), 'fill', uniforms, {
      declare: 'uniform vec4 uBlock; uniform vec2 uFill; attribute float aLamella;',
      position: `{
        float share = position.y * uFill.y;
        float low = 1.0 - share;
        transformed = vec3(position.x, uBlock.y + share * uBlock.x, aLamella + position.z * uFill.x * low - uBlock.z * pow(low, 1.5));
      }`,
      fragment: '', colour: '',
    })), 'tyr.sipe-fill');
    this.fill.frustumCulled = false;
    this.film = tag(new THREE.Mesh(new THREE.BoxGeometry(BLOCK.width + 0.1, 1, 40, 1, 1, 60).translate(0, 0.5, -20 + BLOCK.length / 2 + 0.6), patch(new THREE.MeshStandardMaterial({ color: RUBBER_SCENE.water, roughness: 0.08, transparent: true, opacity: 0.86 }), 'film', uniforms, {
      declare: '', fragment: '', colour: '',
    })), 'tyr.film');
    const steel = new THREE.MeshStandardMaterial({ color: '#c9cfd3', metalness: 0.85, roughness: 0.32 });
    this.studs = tag(new THREE.InstancedMesh(new THREE.CylinderGeometry(STUD.body, STUD.body, 1, 24).translate(0, 0.5, 0), steel, STUDS.length), 'tyr.stud');
    this.pins = tag(new THREE.InstancedMesh(new THREE.CylinderGeometry(STUD.pin, STUD.pin * 0.72, 1, 16).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#7d858b', metalness: 0.9, roughness: 0.25 }), STUDS.length), 'tyr.stud');
    this.studs.frustumCulled = this.pins.frustumCulled = false;
    for (let i = 0; i < 3; i++) this.road.setMatrixAt(i, this.place);
    STUDS.forEach(({ x }, i) => {
      this.studs.setMatrixAt(i, this.place.makeScale(1, STUD.deep, 1).setPosition(x, 0, 0));
      this.pins.setMatrixAt(i, this.place.makeTranslation(x, 0, 0));
    });
    // The see-through rubber over what lies behind it, the film over the ice.
    [this.road, this.film, this.fill, this.block, this.root].forEach((mesh, i) => (mesh.renderOrder = i));

    const { shaft, head, material } = this.arrowParts;
    this.arrows = new Arrows(shaft, head, material, [SUSPENSION_FORCE.tyre, SUSPENSION_FORCE.weight, OVERLAY_WHITE], ARROW_WIDTHS);
    this.forces.add(this.arrows.shafts, this.arrows.heads);
    this.upper.add(this.block, this.root, this.fill, this.film, this.studs, this.pins, this.forces);
    this.rig.add(this.road, this.upper);
    this.rig.rotation.y = Math.PI;
    this.rig.userData.noFit = true;
    this.frame.position.set(...FRAME.at);
    this.frame.visible = false;
    this.group.add(this.rig, this.frame);
    this.build();
  }

  /** Another type or another road: what differs is built anew. */
  setKind(kind: RubberKind): void {
    const was = this.kind;
    this.kind = kind;
    if (was.type !== kind.type || was.road !== kind.road) this.build();
  }

  private build(): void {
    const { type, road } = this.kind;
    this.tread = Number.NaN as Celsius;
    let ground = this.roads.get(road);
    if (!ground) this.roads.set(road, (ground = roadGeometry(road)));
    this.road.geometry = ground;
    (this.road.material as THREE.MeshStandardMaterial).roughness = road === 'ice' ? 0.16 : 0.9;
    this.height = newTread(type);
    const sipes = sipesOf(type);
    this.lamellae = lamellae(sipes);
    this.block.geometry.dispose();
    this.block.geometry = blockGeometry(sipes, this.height);
    const fill = fillGeometry(sipes);
    if (fill) {
      this.fill.geometry.dispose();
      this.fill.geometry = fill;
    }
    this.fill.visible = fill !== null && road !== 'dry';
    this.fill.material.color.set(road === 'snow' ? ROAD_FILM.snow : RUBBER_SCENE.water);
    this.film.visible = road === 'ice';
    this.studs.visible = this.pins.visible = hasStuds(type);
    // The load and the slide stand still over the block; the friction follows it.
    this.arrows.set(1, -BLOCK.width / 2, this.height + ROOT.thick, 0, 0, -ARROW, 0);
    this.arrows.set(2, -BLOCK.width / 2, this.height + ROOT.thick / 2, 2.5, 0, 0, 5);
    this.uniforms.uRoad.value.x = road === 'dry' ? 1 : 0;
    this.uniforms.uPacks.value = road === 'snow' ? 1 : 0;
  }

  update({ tread, friction, travel, filled }: RubberFrame): void {
    if (tread !== this.tread || friction !== this.friction) {
      this.tread = tread;
      this.friction = friction;
      this.takeShape();
    }
    const { uPress, uFill } = this.uniforms;
    uPress.value.z = travel;
    uFill.value.y = this.fills * filled;
    this.poseRoad(travel);
  }

  /** What the temperature and the friction make of the block. They stand still while it slides, so a frame of the slide does none of this. */
  private takeShape(): void {
    const { look, uniforms, height, tread, friction } = this;
    const { type, road } = this.kind;
    lookOf(type, road, tread, look);
    const bottom = road === 'ice' ? look.film : road === 'snow' ? 0 : -look.settle;
    const lean = DRAG_LEAN * friction;
    const { half, middles } = this.lamellae;
    uniforms.uPress.value.x = look.settle;
    uniforms.uPress.value.y = look.lag;
    uniforms.uBlock.value.set(height, bottom, lean, middles.length > 1 ? look.open / (2 * half) : 0);
    uniforms.uRoad.value.y = road === 'snow' ? 1 : road === 'ice' && onBareIce(look) ? 1 : 0;
    uniforms.uFill.value.x = look.open / 2;
    // A wedge of snow fills most of a sipe; water rises in it only as far as there is any.
    this.fills = road === 'snow' ? 0.8 : 0.5 * Math.min(1, look.film);
    uniforms.uSmear.value = look.smear;
    this.film.scale.y = Math.max(0.001, look.film);
    this.film.visible = road === 'ice' && look.film > 0.01;
    this.root.position.y = bottom + height;
    this.poseStuds();
    this.warm(tread);

    this.forces.position.y = bottom;
    this.arrows.set(0, -BLOCK.width / 2, DRAG_AT.up, DRAG_AT.back, 0, 0, -ARROW * friction);
    this.arrows.commit();
  }

  private poseRoad(travel: number): void {
    const gone = travel - ROAD_PERIOD * Math.floor(travel / ROAD_PERIOD);
    const at = this.road.instanceMatrix.array;
    for (let i = 0; i < 3; i++) at[16 * i + AT_Z] = (i - 1) * ROAD_PERIOD - gone;
    this.road.instanceMatrix.needsUpdate = true;
  }

  private poseStuds(): void {
    const { look, uniforms } = this;
    const { y: bottom, z: lean } = uniforms.uBlock.value;
    const { road } = this.kind;
    const on = this.studs.visible;
    const body = this.studs.instanceMatrix.array;
    const pin = this.pins.instanceMatrix.array;
    const { middles } = this.lamellae;
    // On stones the pin is pushed back until it stands on their peaks; snow it goes through.
    const tip = road === 'ice' ? -look.bite : road === 'snow' ? -0.9 : Math.min(0, bottom + 0.05);
    for (let i = 0; i < STUDS.length; i++) {
      const { x, lamella } = STUDS[i]!;
      const z = (middles[lamella] ?? 0) - 0.75 * lean;
      const first = 16 * i;
      body[first + AT_Y] = bottom + 0.12;
      pin[first + AT_Y] = tip;
      pin[first + TALL] = bottom + 0.4 - tip;
      body[first + AT_Z] = pin[first + AT_Z] = z;
      const cut = uniforms.uStuds.value[i]!;
      cut.x = x;
      cut.y = z;
      cut.z = on && road === 'ice' ? look.bite : 0;
    }
    this.studs.instanceMatrix.needsUpdate = this.pins.instanceMatrix.needsUpdate = true;
  }

  /** The colour of the block is its temperature against the type's window. */
  private warm(tread: Celsius): void {
    const heat = this.uniforms.uHeat.value;
    treadColour(this.kind.type, tread, heat);
    this.root.material.color.copy(RUBBER).lerp(heat, HEAT.root);
  }

  setView(view: ViewMode): void {
    this.uniforms.uGlass.value = LOOKS_OUT[view];
    this.root.visible = view !== 'mechanism';
    // Glass must not hide what stands behind it.
    this.block.material.depthWrite = this.root.material.depthWrite = view === 'solid';
  }

  /** Lifts the block off the road, with the shape the stones have given it. */
  setExplode(amount: number): void {
    this.upper.position.y = PULLED * amount;
  }

  setFailure(): void {}

  dispose(): void {
    this.arrows.dispose();
    for (const ground of this.roads.values()) ground.dispose();
    for (const mesh of [this.road, this.studs, this.pins]) mesh.dispose();
    for (const mesh of [this.block, this.root, this.fill, this.film, this.studs, this.pins, this.road, this.frame]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    const { shaft, head, material } = this.arrowParts;
    shaft.dispose();
    head.dispose();
    material.dispose();
  }
}
