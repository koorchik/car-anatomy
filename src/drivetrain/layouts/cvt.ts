// A belt or chain CVT with a reduction pair behind the secondary pulley (research §11; Subaru Lineartronic TR580, stage
// K14). The turbine turns the input; the forward clutch joins it to the primary pulley; the variator ties the primary
// to the secondary pulley by a ratio that changes as it runs; a helical pair takes the secondary's shaft to the output
// (the front drive shaft, whose pinion turns the front differential and whose end the transfer clutch takes to the rear).
//
// The variator is not a shift element of the matrix: `topology.ts` sees the forward clutch close and the output stay
// free, because no permanent link joins the two pulleys. Its row lives in the solver (core.ts, VARIATOR), so the
// derived states call D a state with two motions, input and output, and the ratio comes from the variator.
//
// The reverse set (a double-pinion planetary with a reverse brake) is not built: its teeth are not published. The
// states are N and D.
//
// No DOM, no text: the audio thread gets the flat core, never this file.

import { Degrees, KilogramSquareMetres, Millimetres, type NewtonMetres, Newtons, RAD_PER_DEG, RadPerS } from '../../shared/units.ts';
import { WET_PACK } from '../elements.ts';
import { pairGeometry } from '../gear-geometry.ts';
import type { AxisDef, ElementDef, FrictionDef, GearboxSpec, GearDef, MemberDef, SpinLossDef, VariatorDef } from '../spec.ts';

export const INPUT = 'input';
export const PRIMARY = 'primary';
export const SECONDARY = 'secondary';
export const OUTPUT = 'output';
export const FORWARD = 'FWD';

/** A pair of parallel-axis helical gears: the first on the secondary pulley's shaft. */
export interface CvtPairDesc {
  teeth: [number, number];
  module: Millimetres;
  /** Helix of the first gear, degrees; the second has the other hand. */
  helix: Degrees;
  faceWidth: Millimetres;
  /** Middle of the face, mm behind the front face. */
  z: Millimetres;
}

export interface CvtDesc {
  id: string;
  pressureAngle: Degrees;
  /** The variator; its primary and secondary are this layout's members. */
  variator: Omit<VariatorDef, 'primary' | 'secondary'>;
  /** Direction of the secondary pulley's axis from the primary's, and of the output shaft from the secondary's, degrees clockwise from +Y seen from the front. */
  secondaryDirection: Degrees;
  outputDirection: Degrees;
  /** Where the pulleys sit along the shafts: middle of the primary and of the secondary pulley, mm behind the front face. */
  pulleyZ: Millimetres;
  /** One pulley (two sheaves, the shaft and the movable sheave's piston) as one inertia, kg·m². */
  pulleyInertia: KilogramSquareMetres;
  reduction: CvtPairDesc;
  /** The forward clutch: a wet pack between the input and the primary. */
  forward: FrictionDef;
  spinLoss: SpinLossDef;
  meshEfficiency: number;
  /** The variator's own efficiency under load: belt or chain friction on the sheaves. */
  variatorEfficiency: number;
}


/** Expands the description into the core's GearboxSpec. @source gearboxes/cvt-symmetric */
export function cvtSpec(desc: CvtDesc): GearboxSpec {
  const alpha = desc.pressureAngle;
  const c = desc.variator.centre;
  const sx = c * Math.sin(desc.secondaryDirection * RAD_PER_DEG);
  const sy = c * Math.cos(desc.secondaryDirection * RAD_PER_DEG);
  const axes: AxisDef[] = [{ id: 'primary', x: Millimetres(0), y: Millimetres(0) }, { id: 'secondary', x: Millimetres(sx), y: Millimetres(sy) }];
  const members: MemberDef[] = [
    { id: INPUT, axis: 'primary', inertia: KilogramSquareMetres(0.004) },
    { id: PRIMARY, axis: 'primary', inertia: desc.pulleyInertia },
    { id: SECONDARY, axis: 'secondary', inertia: desc.pulleyInertia },
  ];
  const p = desc.reduction;
  const tooth = { module: p.module, pressureAngle: alpha, faceWidth: p.faceWidth, z: p.z, shift: 0 };
  const drive: GearDef = { id: 'reduction-drive', member: SECONDARY, teeth: p.teeth[0], helix: p.helix, ...tooth };
  const driven: GearDef = { id: 'reduction-driven', member: OUTPUT, teeth: p.teeth[1], helix: Degrees(p.helix === 0 ? 0 : -p.helix), ...tooth };
  const centre = pairGeometry(drive, driven).centre;
  axes.push({ id: 'output', x: Millimetres(sx + centre * Math.sin(desc.outputDirection * RAD_PER_DEG)), y: Millimetres(sy + centre * Math.cos(desc.outputDirection * RAD_PER_DEG)) });
  members.push({ id: OUTPUT, axis: 'output', inertia: KilogramSquareMetres(0.003) });
  const elements: ElementDef[] = [{ id: FORWARD, kind: 'clutch', a: INPUT, b: PRIMARY, friction: desc.forward, actuator: 'hydraulic' }];
  return {
    id: desc.id,
    kind: 'cvt',
    axes,
    members,
    gears: [drive, driven],
    meshes: [{ a: drive.id, b: driven.id }],
    couplings: [],
    elements,
    states: [{ name: 'N', closed: [] }, { name: 'D', closed: [FORWARD] }],
    input: INPUT,
    output: OUTPUT,
    variator: { ...desc.variator, primary: PRIMARY, secondary: SECONDARY },
    spinLoss: desc.spinLoss,
    meshEfficiency: desc.meshEfficiency,
  };
}

/**
 * Speed ratio of the reduction pair, secondary over output (positive: the output turns the crank's way as published).
 * @source gearboxes/cvt-symmetric
 */
export const reductionRatio = (desc: CvtDesc): number => desc.reduction.teeth[1] / desc.reduction.teeth[0];

/**
 * A wet forward clutch [estimate: the size of TR580's pack is not published]: `plates` friction plates of 75–100 mm in ATF,
 * clamped for `reserve` times the torque it holds, which is the engine's peak times the converter's stall ratio.
 * @source gearboxes/wet-clutch
 */
export function forwardClutch(holdNm: NewtonMetres, plates: number, reserve = 1.3): FrictionDef {
  const rIn = 75;
  const rOut = 100;
  const faces = 2 * plates;
  const clampN = (reserve * holdNm) / (WET_PACK.muStatic * ((rIn + rOut) / 2000) * faces);
  return { faces, rIn: Millimetres(rIn), rOut: Millimetres(rOut), muStatic: WET_PACK.muStatic, muKinetic: WET_PACK.muKinetic, stribeck: RadPerS(5), clampN: Newtons(clampN), actuator: 'hydraulic' };
}
