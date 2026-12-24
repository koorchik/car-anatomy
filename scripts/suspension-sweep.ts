// Kinematic curves of the macpherson page corner and its quarter car over a bump, and the curves of its tyre, as CSV in
// .tmp/suspension-sweep/.
// node scripts/suspension-sweep.ts [speed=30] [bump=50] [length=0.5] [spring=25] [damper=comfort|worn|sport|track|0.3]
//                                  [ride=0] [camber=factory|-1.5] [toe=factory|0.1] [pressure=2.3]
//                                  [tyre=street|semi|slick|classic] [surface=1]
// Speed in km/h, bump height in mm, length in m, spring in N/mm, ride height in mm, angles in degrees, pressure in bar,
// surface as the share of dry friction.

import { mkdirSync, writeFileSync } from 'node:fs';
import { BarGauge, DEG_PER_RAD, Degrees, G, Metres, Newtons, NewtonsPerMm, RAD_PER_DEG, Radians, SlipRatio } from '../src/shared/units.ts';
import { jtektCorner } from '../src/suspension/templates/macpherson.ts';
import { factorySetup, resolveCorner, type CornerSetup, type DamperPreset } from '../src/suspension/setup.ts';
import { newCornerSample } from '../src/suspension/kinematics.ts';
import { QuarterSim } from '../src/suspension/quarter.ts';
import { EventRoad, RoadBuffer } from '../src/suspension/road.ts';
import { mfEval, newMfForces, sigmaAlpha, sigmaKappa, tyreAt } from '../src/vehicle/tyre.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=') as [string, string]));
const num = (key: string, fallback: number): number => (args[key] !== undefined ? Number(args[key]) : fallback);
const corner = jtektCorner();
const factory = factorySetup(corner);
const damperArg = args.damper;
const setup: CornerSetup = {
  springNmm: NewtonsPerMm(num('spring', factory.springNmm)),
  damper: damperArg === undefined ? factory.damper : Number.isFinite(Number(damperArg)) ? Number(damperArg) : (damperArg as DamperPreset),
  rideHeightM: Metres(num('ride', 0) / 1000),
  camberDeg: args.camber === undefined || args.camber === 'factory' ? 'factory' : Degrees(Number(args.camber)),
  toeDeg: args.toe === undefined || args.toe === 'factory' ? 'factory' : Degrees(Number(args.toe)),
  pressureBar: BarGauge(num('pressure', factory.pressureBar)),
};
const rc = resolveCorner(corner, setup);
const dir = '.tmp/suspension-sweep';
mkdirSync(dir, { recursive: true });

// Kinematic curves over the whole travel.
const s = newCornerSample();
const rows = ['travel_mm,camber_deg,toe_deg,contact_y_mm,wheel_x_mm,strut_mm,spring_mm,mr_spring,tan_beta,roll_centre_mm,kpi_deg,caster_deg,scrub_mm,trail_mm,plunge_mm,cv_inner_deg,cv_outer_deg'];
const travel = corner.axle.travel;
for (let z = -travel.droopM; z <= travel.bumpM + 1e-9; z += 0.002) {
  rc.axle.sample('left', Metres(z), Metres(0), s);
  rows.push([
    z * 1000, s.camber * DEG_PER_RAD, s.toe * DEG_PER_RAD, s.contactY * 1000, s.wheelX * 1000, s.damperLen * 1000, s.springLen * 1000, s.mrSpring,
    s.tanBeta, s.contactY * s.tanBeta * 1000, s.kpi * DEG_PER_RAD, s.caster * DEG_PER_RAD, s.scrub * 1000, s.trail * 1000, s.plunge * 1000,
    s.cvInner * DEG_PER_RAD, s.cvOuter * DEG_PER_RAD,
  ].map((v) => +v.toFixed(5)).join(','));
}
writeFileSync(`${dir}/kinematics.csv`, rows.join('\n') + '\n');

// Quarter car over the bump.
const speed = num('speed', 30) / 3.6;
const bumpM = num('bump', 50) / 1000;
const lengthM = num('length', 0.5);
const at = 3;
const road = new RoadBuffer(new EventRoad([{ kind: 'bump', atM: at, lengthM, heightM: bumpM }]), rc.tyre.freeRadiusM, rc.tyre.patchM);
const sim = new QuarterSim(rc, road, speed);
sim.reset(0);
const staticN = (corner.sprungKg + corner.unsprungKg) * G;
const out = ['t_s,x_m,road_mm,body_mm,wheel_mm,travel_mm,tyre_n,spring_n,damper_n,stop_n,body_g'];
let peakAcc = 0;
let minTyre = Infinity;
let maxTyre = 0;
let maxTravel = -Infinity;
let air = 0;
let settled = 0;
const seconds = (at + lengthM) / speed + 2.5;
for (let i = 0; i < Math.round(seconds / 0.001); i++) {
  sim.step();
  const o = sim.out;
  peakAcc = Math.max(peakAcc, Math.abs(o.bodyAcc));
  minTyre = Math.min(minTyre, o.tyreN);
  maxTyre = Math.max(maxTyre, o.tyreN);
  maxTravel = Math.max(maxTravel, o.travel);
  if (o.inAir) air += 0.001;
  if (Math.abs(o.bodyZ - rc.bodyStaticM) > 0.001) settled = o.t;
  out.push([o.t, o.x, o.roadZ * 1000, o.bodyZ * 1000, o.wheelZ * 1000, o.travel * 1000, o.tyreN, o.springN, o.damperN, o.stopN, o.bodyAcc / G].map((v) => +v.toFixed(4)).join(','));
}
writeFileSync(`${dir}/bump.csv`, out.join('\n') + '\n');

const leave = (at + lengthM) / speed;
const toStop = rc.bumpStop.travelM;
console.log(`setup: spring ${setup.springNmm} N/mm, damper ${setup.damper} (ζ ${rc.zeta.toFixed(2)}), ride ${(setup.rideHeightM * 1000).toFixed(0)} mm, camber ${setup.camberDeg} (${(rc.atRest.camber * DEG_PER_RAD).toFixed(2)}° at rest), toe ${setup.toeDeg} (${(rc.atRest.toe * DEG_PER_RAD).toFixed(2)}°), ${setup.pressureBar} bar`);
console.log(`corner: top shift ${(rc.topShiftM * 1000).toFixed(2)} mm, tie rod ${(rc.tieRodM * 1000).toFixed(2)} mm, perch ${(rc.spring.perchM * 1000).toFixed(1)} mm, wheel rate ${(rc.wheelRate / 1000).toFixed(1)} kN/m, body ${rc.bodyHz.toFixed(2)} Hz, hop ${rc.hopHz.toFixed(1)} Hz, tyre ${(rc.tyre.kt / 1000).toFixed(0)} kN/m, patch ${(rc.tyre.patchM * 1000).toFixed(0)} mm`);
console.log(`at rest: roll centre ${(rc.atRest.contactY * rc.atRest.tanBeta * 1000).toFixed(0)} mm, camber gain ${((rc.axle.value('camber', Metres(rc.staticTravelM + 0.001)) - rc.axle.value('camber', Metres(rc.staticTravelM - 0.001))) / 0.002 * DEG_PER_RAD).toFixed(1)}°/m, ${(toStop * 1000).toFixed(0)} mm to the bump stop`);
console.log(`bump ${(bumpM * 1000).toFixed(0)} mm × ${lengthM} m at ${(speed * 3.6).toFixed(0)} km/h: body up to ${(peakAcc / G).toFixed(2)} g, tyre ${(minTyre / staticN).toFixed(2)}–${(maxTyre / staticN).toFixed(2)} of static, in the air ${(air * 1000).toFixed(0)} ms, travel up to ${((maxTravel - rc.staticTravelM) * 1000).toFixed(0)} mm of ${(toStop * 1000).toFixed(0)}, settled ${Math.max(0, settled - leave).toFixed(2)} s after the bump`);
console.log(`wrote ${dir}/kinematics.csv and ${dir}/bump.csv`);

// The tyre of the corner (stage P2): fitted to the corner's static load, so μ there is the lap's μ.
const tyreId = (args.tyre ?? corner.tyre) as TyreId;
if (!(tyreId in TYRES)) throw new Error(`tyre= takes ${Object.keys(TYRES).join(', ')}`);
const surface = num('surface', 1);
const tyre = tyreAt(tyreId, Newtons(staticN));
const mfo = newMfForces();
const loads = [0.5, 1, 1.5, 2].map((k) => k * staticN);

// Side force over slip angle on four loads, and the aligning moment.
const lateral = [`alpha_deg,${loads.map((fz) => `fy_n_${fz.toFixed(0)},mz_nm_${fz.toFixed(0)}`).join(',')}`];
for (let deg = -20; deg <= 20 + 1e-9; deg += 0.25) {
  const cells = [deg.toFixed(2)];
  for (const fz of loads) {
    mfEval(tyre.set, SlipRatio(0), Radians(deg * RAD_PER_DEG), Radians(0), Newtons(fz), surface, mfo);
    cells.push(mfo.fy.toFixed(1), mfo.mz.toFixed(2));
  }
  lateral.push(cells.join(','));
}
writeFileSync(`${dir}/tyre-lateral.csv`, lateral.join('\n') + '\n');

// Friction ellipse at the static load: force along against force across, slip swept at fixed slip angles.
const ellipse = ['alpha_deg,kappa,fx_n,fy_n,ellipse'];
let ellipseMax = 0;
for (const deg of [0, 1, 2, 4, 6, 8, 10, 12]) {
  for (let k = -0.3; k <= 0.3 + 1e-9; k += 0.005) {
    mfEval(tyre.set, SlipRatio(k), Radians(deg * RAD_PER_DEG), Radians(0), Newtons(staticN), surface, mfo);
    const r = Math.hypot(mfo.fx / mfo.dx, mfo.fy / mfo.dy);
    ellipseMax = Math.max(ellipseMax, r);
    ellipse.push([deg, k.toFixed(3), mfo.fx.toFixed(1), mfo.fy.toFixed(1), r.toFixed(4)].join(','));
  }
}
writeFileSync(`${dir}/tyre-ellipse.csv`, ellipse.join('\n') + '\n');

console.log(`tyre ${tyreId} on ${(staticN / 1000).toFixed(2)} kN, surface ${surface}: σ_κ ${(sigmaKappa(tyre.set, Newtons(staticN)) * 1000).toFixed(0)} mm, σ_α ${(sigmaAlpha(tyre.set, Newtons(staticN)) * 1000).toFixed(0)} mm, combined up to ${ellipseMax.toFixed(3)} of the friction ellipse`);
for (const fz of loads) {
  const peak = [0, 0];
  let peakAt = 0;
  let mzPeak = 0;
  let mzAt = 0;
  for (let i = 1; i <= 6000; i++) {
    const a = i * 0.005 * RAD_PER_DEG;
    for (const sign of [1, -1]) {
      mfEval(tyre.set, SlipRatio(0), Radians(sign * a), Radians(0), Newtons(fz), surface, mfo);
      const j = sign > 0 ? 0 : 1;
      if (Math.abs(mfo.fy) > peak[j]!) {
        peak[j] = Math.abs(mfo.fy);
        if (sign < 0) peakAt = a;
      }
      if (sign > 0 && mfo.mz > mzPeak) [mzPeak, mzAt] = [mfo.mz, a];
    }
  }
  mfEval(tyre.set, SlipRatio(0), Radians(0.001), Radians(0), Newtons(fz), surface, mfo);
  const stiff = -mfo.ky / fz;
  const mu = (peak[0]! + peak[1]!) / 2 / fz;
  console.log(`  ${(fz / 1000).toFixed(2)} kN: μ ${mu.toFixed(3)} (${(peak[0]! / fz).toFixed(3)} / ${(peak[1]! / fz).toFixed(3)} the two ways), peak at ${(peakAt / RAD_PER_DEG).toFixed(1)}°, C_α/F_z ${stiff.toFixed(1)} /rad, M_z up to ${mzPeak.toFixed(0)} N·m at ${(mzAt / RAD_PER_DEG).toFixed(1)}°`);
}
console.log(`wrote ${dir}/tyre-lateral.csv and ${dir}/tyre-ellipse.csv`);
