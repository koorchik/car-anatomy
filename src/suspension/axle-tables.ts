// The tables of a chassis's axle and how a step reads them. chassis-axle.ts solves them from the linkage; everything
// that only runs a car reads them here, so the audio thread, which gets them ready made (chassis-core.ts), does not
// carry the solvers of every linkage.

import type { AnyAxleLinkage, AxleSpec, CornerLinkage, PivotLinkage, SwayBarSpec } from './spec.ts';
import type { Axle } from './kinematics.ts';

/** One wheel of an axle at a pair of travels. Angles in radians, lengths in metres, car frame. */
export interface WheelSample {
  /** Camber and toe relative to the body (camber positive top out, toe positive in), as the axle modules give them. */
  camber: number;
  toe: number;
  /** Contact point and wheel centre relative to the axle's origin (on the road under its middle at design). */
  contactX: number;
  contactY: number;
  contactZ: number;
  wheelX: number;
  wheelY: number;
  wheelZ: number;
  /** Lengths of this wheel's spring and damper; rise of its bar link from design (0 without a bar). */
  springLen: number;
  damperLen: number;
  barZ: number;
  /** Slopes per metre of this wheel's travel, the other held: −dL/dq of the spring and damper, the bar link's rise,
   *  dC_y/dq and dW_y/dq (car frame), dC_x/dq of the contact point (as the axle module defines it), of the wheel
   *  centre and of the knuckle's (arm's, axle's) own point at the contact patch, dγ/dq. */
  mrSpring: number;
  mrDamper: number;
  mrBar: number;
  tanBeta: number;
  tanBetaWC: number;
  tanThetaCP: number;
  tanThetaWC: number;
  tanThetaKP: number;
  camberGain: number;
  /** The same per metre of the other wheel's travel, this one held; zero on an independent axle. */
  mrSpringCross: number;
  mrDamperCross: number;
  mrBarCross: number;
  tanBetaCross: number;
  tanBetaWCCross: number;
  tanThetaCPCross: number;
  tanThetaWCCross: number;
  tanThetaKPCross: number;
  camberGainCross: number;
  /** Roll centre above the road under this wheel, m (symmetric travel on a corner, opposite travel on a beam). */
  rcHeight: number;
  /** Twist of a twist beam, rad (left wheel up positive, the same on both sides), and its slope per metre of this
   *  wheel's travel; zero on other axles. */
  beamTwist: number;
  twistRate: number;
}

export const FIELDS = [
  'camber', 'toe', 'contactX', 'contactY', 'contactZ', 'wheelX', 'wheelY', 'wheelZ', 'springLen', 'damperLen', 'barZ',
  'mrSpring', 'mrDamper', 'mrBar', 'tanBeta', 'tanBetaWC', 'tanThetaCP', 'tanThetaWC', 'camberGain', 'mrSpringCross',
  'mrDamperCross', 'mrBarCross', 'tanBetaCross', 'tanBetaWCCross', 'tanThetaCPCross', 'tanThetaWCCross',
  'camberGainCross', 'rcHeight', 'beamTwist', 'twistRate', 'tanThetaKP', 'tanThetaKPCross',
] as const satisfies readonly (keyof WheelSample)[];
export type Field = (typeof FIELDS)[number];
export const NF = FIELDS.length;

export const newWheelSample = (): WheelSample => ({
  camber: 0, toe: 0, contactX: 0, contactY: 0, contactZ: 0, wheelX: 0, wheelY: 0, wheelZ: 0, springLen: 0, damperLen: 0,
  barZ: 0, mrSpring: 0, mrDamper: 0, mrBar: 0, tanBeta: 0, tanBetaWC: 0, tanThetaCP: 0, tanThetaWC: 0, camberGain: 0,
  mrSpringCross: 0, mrDamperCross: 0, mrBarCross: 0, tanBetaCross: 0, tanBetaWCCross: 0, tanThetaCPCross: 0,
  tanThetaWCCross: 0, camberGainCross: 0, rcHeight: 0, beamTwist: 0, twistRate: 0, tanThetaKP: 0, tanThetaKPCross: 0,
});

/**
 * One interpolated row (FIELDS order) into a sample. Named stores, not `out[f]` with a variable key: V8 boxes every
 * number a keyed store writes into an object, which allocated 1.4–1.7 kB per chassis step and took most of its time.
 * @source suspension/numerics
 */
function unpack(b: Float64Array, o: WheelSample): void {
  o.camber = b[0]!;
  o.toe = b[1]!;
  o.contactX = b[2]!;
  o.contactY = b[3]!;
  o.contactZ = b[4]!;
  o.wheelX = b[5]!;
  o.wheelY = b[6]!;
  o.wheelZ = b[7]!;
  o.springLen = b[8]!;
  o.damperLen = b[9]!;
  o.barZ = b[10]!;
  o.mrSpring = b[11]!;
  o.mrDamper = b[12]!;
  o.mrBar = b[13]!;
  o.tanBeta = b[14]!;
  o.tanBetaWC = b[15]!;
  o.tanThetaCP = b[16]!;
  o.tanThetaWC = b[17]!;
  o.camberGain = b[18]!;
  o.mrSpringCross = b[19]!;
  o.mrDamperCross = b[20]!;
  o.mrBarCross = b[21]!;
  o.tanBetaCross = b[22]!;
  o.tanBetaWCCross = b[23]!;
  o.tanThetaCPCross = b[24]!;
  o.tanThetaWCCross = b[25]!;
  o.camberGainCross = b[26]!;
  o.rcHeight = b[27]!;
  o.beamTwist = b[28]!;
  o.twistRate = b[29]!;
  o.tanThetaKP = b[30]!;
  o.tanThetaKPCross = b[31]!;
}

/** The right wheel of two mirrored corners: the left corner's lateral numbers with the other sign. */
function mirrorLateral(o: WheelSample): void {
  o.contactY = -o.contactY;
  o.wheelY = -o.wheelY;
  o.tanBeta = -o.tanBeta;
  o.tanBetaWC = -o.tanBetaWC;
  o.tanBetaCross = -o.tanBetaCross;
  o.tanBetaWCCross = -o.tanBetaWCCross;
}

/** An axle's tables as plain data, for another thread (chassis-core.ts): AxleTables needs no solve. */
export interface ChassisAxleCore {
  spec: AxleSpec<AnyAxleLinkage>;
  bar: SwayBarSpec | null;
  kind: 'corner' | 'beam';
  travel0: number;
  step: number;
  n: number;
  left: Float64Array;
  right: Float64Array | null;
}

/** Both wheels of one axle of a chassis at a pair of travels, from its tables. */
export class AxleTables {
  readonly spec: AxleSpec<AnyAxleLinkage>;
  readonly bar: SwayBarSpec | null;
  /** 'corner': two mirrored corners; 'beam': a twist beam or a solid axle on a (q_L, q_R) grid. */
  readonly kind: 'corner' | 'beam';
  /** Travel of node 0 and the step of each grid axis, and the node counts (one axis for a corner). */
  readonly travel0: number;
  readonly step: number;
  readonly n: number;
  /** The corner of an independent axle, for its exact poses (null on a beam). */
  readonly corner: Axle<CornerLinkage | PivotLinkage> | null;
  /** Tables, a row of the FIELDS per node: the left corner's on a corner axle; on a beam, the left and the right
   *  wheel's, node (i, j) at i + n·j for q_L = travel0 + i·step, q_R = travel0 + j·step. */
  private readonly left: Float64Array;
  private readonly right: Float64Array | null;
  /** Interpolated rows of the two wheels, reused by every sample. */
  private readonly rowL = new Float64Array(NF);
  private readonly rowR = new Float64Array(NF);

  /** From the tables alone, as the audio thread takes them, `corner` is null: nothing that runs a car asks for exact poses. */
  constructor(core: ChassisAxleCore, corner: Axle<CornerLinkage | PivotLinkage> | null = null) {
    this.spec = core.spec;
    this.bar = core.bar;
    this.kind = core.kind;
    this.travel0 = core.travel0;
    this.step = core.step;
    this.n = core.n;
    this.left = core.left;
    this.right = core.right;
    this.corner = corner;
  }

  /** The tables as plain data (ChassisAxleCore); the corner's exact poses stay behind. */
  toCore(): ChassisAxleCore {
    return { spec: this.spec, bar: this.bar, kind: this.kind, travel0: this.travel0, step: this.step, n: this.n, left: this.left, right: this.right };
  }

  /** Both wheels at travels q_L, q_R into `l` and `r`. Linear (bilinear on a beam) between nodes and beyond the ends.
   *  Allocates nothing. */
  sample(qL: number, qR: number, l: WheelSample, r: WheelSample): void {
    const n = this.n;
    let x = (qL - this.travel0) / this.step;
    let i = Math.floor(x);
    if (i < 0) i = 0;
    else if (i > n - 2) i = n - 2;
    x -= i;
    let y = (qR - this.travel0) / this.step;
    let j = Math.floor(y);
    if (j < 0) j = 0;
    else if (j > n - 2) j = n - 2;
    y -= j;
    const a = this.left;
    const bl = this.rowL;
    const br = this.rowR;
    if (!this.right) {
      // Two mirrored corners: the left at q_L, the right at q_R mirrored.
      const i0 = i * NF;
      const j0 = j * NF;
      for (let f = 0; f < NF; f++) {
        bl[f] = a[i0 + f]! + (a[i0 + NF + f]! - a[i0 + f]!) * x;
        br[f] = a[j0 + f]! + (a[j0 + NF + f]! - a[j0 + f]!) * y;
      }
      unpack(bl, l);
      unpack(br, r);
      mirrorLateral(r);
      return;
    }
    const b = this.right;
    const k00 = (i + n * j) * NF;
    const k10 = k00 + NF;
    const k01 = k00 + n * NF;
    const k11 = k01 + NF;
    const w00 = (1 - x) * (1 - y);
    const w10 = x * (1 - y);
    const w01 = (1 - x) * y;
    const w11 = x * y;
    for (let f = 0; f < NF; f++) {
      bl[f] = a[k00 + f]! * w00 + a[k10 + f]! * w10 + a[k01 + f]! * w01 + a[k11 + f]! * w11;
      br[f] = b[k00 + f]! * w00 + b[k10 + f]! * w10 + b[k01 + f]! * w01 + b[k11 + f]! * w11;
    }
    unpack(bl, l);
    unpack(br, r);
  }
}
