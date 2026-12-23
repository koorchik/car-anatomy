// The materials of a brake: what a part looks like at its temperature, and the wedge the section cut leaves out.
//
// Two ways to show heat. `glow` is what the eye sees: iron greys up to about 450 °C, then gives off light of its own.
// `scale` paints every part in false colours (HEAT_SCALE) in place of its own, so that 150 °C shows and so does the
// step between a hot face and the iron behind it. The scale's colours reach the screen as the palette has them, after
// the tone mapping, so a legend made of the palette reads true; only a little shade by the angle of view is left.
//
// All materials of one brake share one set of uniforms (BrakeLook): the model writes numbers, and nothing is built or
// allocated in a frame.

import * as THREE from 'three';
import { DISC_GLOW, DISC_SEEN, HEAT_SCALE } from '../palette.ts';

export type HeatMode = 'glow' | 'scale';

/** Nodes through the iron, from the rubbing face to the far side of the cheek: as many as the heat model has. */
export const RING_NODES = 8;

/** Parts with one temperature all through. */
export type HeatPart = 'hub' | 'pad' | 'fluid';

/** How a part's temperature runs through it. */
export type HeatField =
  /** The disc's ring: from its faces inwards by the nodes. */
  | { kind: 'ring'; middle: number; half: number; cheek: number }
  /**
   * From one plane across the axis to another: the hat between the ring and the hub. `joined` is how much of the
   * ring's heat gets into it, 1 where the two are one casting.
   */
  | { kind: 'hat'; ringX: number; hubX: number; joined: number }
  /** A drum: through its wall by the nodes, rubbed on the inside, and in the wall that closes it down to the hub's at the bore. */
  | { kind: 'drum'; rubbedR: number; wall: number; bore: number }
  | { kind: HeatPart };

export interface BrakeLook {
  /** 0 the eye's way, 1 the false colours. */
  uScale: { value: number };
  uNodes: { value: Float32Array };
  uBulk: { value: number };
  uHub: { value: number };
  uPad: { value: number };
  uFluid: { value: number };
  /** The wedge left out: from its lower side, the angle it opens over; 0 leaves nothing out. */
  uCutFrom: { value: number };
  uCutBy: { value: number };
  /** How far the wheel has turned. */
  uSpin: { value: number };
}

const AMBIENT_C = 20;

export const newBrakeLook = (): BrakeLook => ({
  uScale: { value: 0 },
  uNodes: { value: new Float32Array(RING_NODES).fill(AMBIENT_C) },
  uBulk: { value: AMBIENT_C },
  uHub: { value: AMBIENT_C },
  uPad: { value: AMBIENT_C },
  uFluid: { value: AMBIENT_C },
  uCutFrom: { value: 0 },
  uCutBy: { value: 0 },
  uSpin: { value: 0 },
});

type Stop = { readonly celsius: number; readonly color: string };

/** How much light a glowing disc gives off at each stop of DISC_GLOW, over a lit surface's 1 [for the picture]. */
const GLOW_GAIN = [0, 0.9, 0.95, 1, 1.15, 1.5];

const linear = (stop: Stop, gain = 1): [number, number, number] => {
  const c = new THREE.Color(stop.color);
  return [c.r * gain, c.g * gain, c.b * gain];
};
const display = (stop: Stop): [number, number, number] => {
  const n = parseInt(stop.color.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

type Ramp = ReadonlyArray<{ readonly celsius: number; readonly rgb: readonly [number, number, number] }>;
const GLOW_RAMP: Ramp = DISC_GLOW.map((stop, i) => ({ celsius: stop.celsius, rgb: linear(stop, GLOW_GAIN[i]) }));
const SCALE_RAMP: Ramp = HEAT_SCALE.map((stop) => ({ celsius: stop.celsius, rgb: display(stop) }));

function onRamp(ramp: Ramp, celsius: number): [number, number, number] {
  const above = ramp.findIndex((s) => s.celsius > celsius);
  if (above === 0) return [...ramp[0]!.rgb];
  if (above < 0) return [...ramp[ramp.length - 1]!.rgb];
  const [a, b] = [ramp[above - 1]!, ramp[above]!];
  const f = (celsius - a.celsius) / (b.celsius - a.celsius);
  return a.rgb.map((v, i) => v + (b.rgb[i]! - v) * f) as [number, number, number];
}

/** The light a surface at this temperature gives off, linear RGB; nothing below 450 °C. */
export const glowOf = (celsius: number): [r: number, g: number, b: number] => onRamp(GLOW_RAMP, celsius);

const hex = (rgb: readonly number[]): string => `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

/** The colour of the false scale at a temperature, as it stands on the screen. */
export const scaleColour = (celsius: number): string => hex(onRamp(SCALE_RAMP, celsius));

/** What a legend shows in each mode: the scale's own stops, and for the eye's way an iron disc as the screen has it. */
export const HEAT_LEGEND: Readonly<Record<HeatMode, ReadonlyArray<Stop>>> = {
  glow: DISC_SEEN,
  scale: HEAT_SCALE,
};

/** The ramp written out as a function of the shader, so that the two cannot disagree. */
function rampGlsl(name: string, ramp: Ramp): string {
  const vec = (rgb: readonly number[]): string => `vec3(${rgb.map((v) => v.toFixed(5)).join(', ')})`;
  const steps = ramp.slice(1).map((s, i) => `c = mix(c, ${vec(s.rgb)}, clamp((t - ${ramp[i]!.celsius.toFixed(1)}) / ${(s.celsius - ramp[i]!.celsius).toFixed(1)}, 0.0, 1.0));`);
  return `vec3 ${name}(float t) { vec3 c = ${vec(ramp[0]!.rgb)}; ${steps.join(' ')} return c; }`;
}

const CUT_GLSL = `
uniform float uCutFrom;
uniform float uCutBy;
varying vec3 vHub;
bool brakeCutAway() { return uCutBy > 0.0 && mod(atan(vHub.y, vHub.z) - uCutFrom, 6.28318530718) < uCutBy; }`;

const HEAT_GLSL = `
uniform float uScale;
uniform float uNodes[${RING_NODES}];
uniform float uBulk;
uniform float uHub;
uniform float uPad;
uniform float uFluid;
${rampGlsl('brakeGlow', GLOW_RAMP)}
${rampGlsl('brakeScale', SCALE_RAMP)}`;

function fieldGlsl(field: HeatField): string {
  const f = (v: number): string => v.toFixed(5);
  switch (field.kind) {
    case 'ring':
      // Depth under the nearest rubbing face, as a share of the cheek; past it, in the channels, the last node.
      return `float brakeT() {
        float at = clamp((${f(field.half)} - abs(vHub.x - ${f(field.middle)})) / ${f(field.cheek)}, 0.0, 1.0) * ${f(RING_NODES - 1)};
        int i = min(int(at), ${RING_NODES - 2});
        return mix(uNodes[i], uNodes[i + 1], at - float(i));
      }`;
    case 'hat':
      return `float brakeT() { return mix(uHub + ${f(field.joined)} * (uBulk - uHub), uHub, clamp((vHub.x - ${f(field.ringX)}) / ${f(field.hubX - field.ringX)}, 0.0, 1.0)); }`;
    case 'drum':
      return `float brakeT() {
        float r = length(vHub.yz);
        float at = clamp((r - ${f(field.rubbedR)}) / ${f(field.wall)}, 0.0, 1.0) * ${f(RING_NODES - 1)};
        int i = min(int(at), ${RING_NODES - 2});
        return mix(mix(uNodes[i], uNodes[i + 1], at - float(i)), uHub, clamp((${f(field.rubbedR)} - r) / ${f(field.rubbedR - field.bore)}, 0.0, 1.0));
      }`;
    default:
      return `float brakeT() { return ${{ hub: 'uHub', pad: 'uPad', fluid: 'uFluid' }[field.kind]}; }`;
  }
}

export interface BrakeMaterialOptions {
  look: BrakeLook;
  /** Turns with the wheel, so the wedge must be found where the part stands now. */
  turns?: boolean;
  /** Closes the wedge, so the wedge does not cut it. */
  section?: boolean;
  /** Without one the part keeps its own colour in both modes. */
  heat?: HeatField;
  /** Chips of the fibre in a carbon-ceramic ring. */
  chips?: boolean;
  /** Radius of the disc's edge: inside it, past the rubbing faces, the holes and the channels are dark with dust. */
  dusty?: number;
  /** The grey that iron takes on below its glow, as a share of its light at 450 °C. */
  greys?: boolean;
}

/** Fits a material with the heat and the section cut. A material's own shader changes (glass) stay. */
export function brakeMaterial<T extends THREE.MeshStandardMaterial>(material: T, { look, turns = false, section = false, heat, chips = false, dusty, greys = false }: BrakeMaterialOptions): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const cuts = !section;
  // Glass sets its alpha in the shader and ignores the opacity, which a ghost fades it by.
  const fades = material.transparent;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, look);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHub;\nuniform float uSpin;`).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vHub = transformed;
       #ifdef USE_INSTANCING
         vHub = (instanceMatrix * vec4(transformed, 1.0)).xyz;
       #endif
       ${turns ? 'vHub.yz = vec2(vHub.y * cos(uSpin) - vHub.z * sin(uSpin), vHub.y * sin(uSpin) + vHub.z * cos(uSpin));' : ''}`,
    );
    let fragment = shader.fragmentShader.replace('#include <common>', `#include <common>\n${CUT_GLSL}\n${heat ? HEAT_GLSL + fieldGlsl(heat) : ''}`);
    let colour = '#include <color_fragment>\n';
    if (chips) {
      // Fibre bundles a few millimetres long, lying every way: cells of a jittered grid, each with a shade of its own.
      colour += `vec3 cell = floor(vec3(vHub.x * 4.0, vHub.y * cos(uSpinF) + vHub.z * sin(uSpinF), vHub.z * cos(uSpinF) - vHub.y * sin(uSpinF)) * vec3(1.0, 11.0, 19.0));
        diffuseColor.rgb *= 0.72 + 0.62 * fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);\n`;
      fragment = fragment.replace(CUT_GLSL, `${CUT_GLSL}\nuniform float uSpinF;`);
      shader.uniforms.uSpinF = look.uSpin;
    }
    if (dusty !== undefined && heat?.kind === 'ring') {
      colour += `if (abs(vHub.x - ${heat.middle.toFixed(5)}) < ${(heat.half - 0.004).toFixed(5)}) diffuseColor.rgb *= length(vHub.yz) > ${(dusty - 0.01).toFixed(5)} ? 0.7 : 0.22;\n`;
    }
    if (heat && greys) colour += 'diffuseColor.rgb *= 1.0 - 0.45 * clamp((brakeT() - 80.0) / 370.0, 0.0, 1.0);\n';
    // A glowing part is seen by its own light: what it reflects would wash the red out.
    if (heat) colour += 'diffuseColor.rgb *= 1.0 - 0.85 * smoothstep(440.0, 560.0, brakeT()) * (1.0 - uScale);\n';
    fragment = fragment.replace('#include <color_fragment>', colour);
    if (cuts) fragment = fragment.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (brakeCutAway()) discard;');
    if (heat) {
      fragment = fragment
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += brakeGlow(brakeT()) * (1.0 - uScale);')
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
           if (uScale > 0.5) gl_FragColor.rgb = brakeScale(brakeT()) * (0.72 + 0.28 * saturate(abs(dot(normalize(normal), normalize(vViewPosition)))));`,
        );
    }
    if (fades) fragment = fragment.replace('#include <opaque_fragment>', 'diffuseColor.a *= opacity;\n#include <opaque_fragment>');
    shader.fragmentShader = fragment;
  };
  const own = `brake-${turns ? 't' : 's'}${section ? 'c' : ''}${chips ? 'f' : ''}${greys ? 'g' : ''}${dusty ?? ''}-${JSON.stringify(heat ?? null)}`;
  material.customProgramCacheKey = () => `${key}|${own}`;
  return material;
}

/** Whether a point of a part, in the hub's frame where it stands now, is in the wedge the cut leaves out. */
export function cutAway(look: BrakeLook, y: number, z: number): boolean {
  if (look.uCutBy.value <= 0) return false;
  const turn = 2 * Math.PI;
  return ((((Math.atan2(y, z) - look.uCutFrom.value) % turn) + turn) % turn) < look.uCutBy.value;
}
