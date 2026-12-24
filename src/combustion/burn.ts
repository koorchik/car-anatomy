// How fast the charge burns: entrain and burn (MIT 2.61, lecture 10). The front swallows fresh charge with its laminar and
// its turbulent speed, and what is swallowed burns out over the time a flame needs to cross an eddy:
//   dm_e/dt = ρ_u·A_f·(u' + S_L)        dm_b/dt = ρ_u·A_f·S_L + (m_e − m_b)/τ
// Three fitted constants, the same for every petrol engine: TURBULENCE, KERNEL_GROWTH_M and EDDY_M.

import type { CrankDegrees, MetresPerS, Seconds } from '../shared/units.ts';
import type { Operating } from './cylinder.ts';

/** u' at inlet closing over the mean piston speed, times the cube root of the compression [fitted]. @source combustion/burn-fit */
export const TURBULENCE = 1.12;
/** The young flame feels only the eddies smaller than itself: u' grows as 1 − exp(−r/this) [fitted]. @source combustion/burn-fit */
export const KERNEL_GROWTH_M = 14e-3;
/** The eddy the flame burns out, in τ = EDDY_M/S_L·√(2/u')·√(6/ρ_u) [fitted]. @source combustion/burn-fit */
export const EDDY_M = 0.2e-3;
/** Radius of the kernel the spark leaves [estimate]. @source combustion/kernel-radius */
export const KERNEL_M = 1.5e-3;
/** Share of the released heat that reaches the gas, by MIT's curve of heat released (lecture 9, p. 11: 905 of 955 J): crevices and blow-by take the rest. @source combustion/burnt-heat-share */
export const COMBUSTION_EFFICIENCY = 0.95;

/**
 * λ a homogeneous petrol charge burns at. Leaner, the flame dies between the plug and the walls (MIT 2.61, lecture 10), and
 * the speed correlation has nothing left but its floor; richer, there is as little to burn with. As in the designer.
 * @source combustion/flammable
 */
export const RICHEST = 0.65;
/** @source combustion/flammable */
export const LEANEST = 1.5;
/**
 * Crank degrees from the spark to a tenth burnt past which a flame is no longer the same from one cycle to the next: some
 * burn late, some go out [estimate: λ 1.4 to 1.5 at full throttle, the usual lean limit of such an engine].
 * @source combustion/flammable
 */
export const STEADY_START = 40 as CrankDegrees;
/** Less than this of the charge burnt when the exhaust opens: the flame did not finish. @source combustion/flammable */
export const FINISHED = 0.98;

/** @source combustion/standard-atmosphere */
const PA_PER_ATM = 101325;

export type NoFlame = 'lean' | 'rich';

/** Why the model has no answer for this mixture in a petrol engine; null when it has one. A missing λ counts as lean. */
export const flammable = (lambda: number): NoFlame | null => (lambda < RICHEST - 1e-9 ? 'rich' : lambda <= LEANEST + 1e-9 ? null : 'lean');

/** Throws where flammable() finds a reason: past the limits the cycle would burn what no spark lights, and burn it all. */
export function refuseMixture(o: Operating): void {
  if (o.injection || o.fire === false) return;
  const reason = flammable(o.lambda);
  if (reason) throw new RangeError(`λ = ${o.lambda} is too ${reason} for a spark: a petrol charge burns from ${RICHEST} to ${LEANEST}`);
}

/**
 * Laminar burning speed by Metghalchi and Keck, as Conway writes it (eqs. 3.6–3.9): temperature (K) and pressure (Pa) of
 * the fresh charge, residual the share of exhaust gas in it. Of iso-octane: see PETROL_FLAME.
 * @source combustion/laminar-speed
 */
export function laminarSpeed(lambda: number, t: number, p: number, residual: number): MetresPerS {
  const richness = 1 / lambda;
  const s0 = Math.max(0.05, 0.3372 - 1.1082 * (richness - 1.13) ** 2);
  const alpha = 2.18 - 0.8 * (richness - 1);
  const beta = -0.16 + 0.22 * (richness - 1);
  return (s0 * (t / 298) ** alpha * (p / PA_PER_ATM) ** beta * Math.max(0.15, 1 - 2.1 * residual)) as MetresPerS;
}

/** How much faster petrol burns than the iso-octane of that correlation, at the pressures of an engine (Conway, p. 167). @source combustion/laminar-speed */
export const PETROL_FLAME = 1.1;

/**
 * Turbulence of the charge: it scales with the mean piston speed and spins up as the charge is squeezed.
 * squeeze is the fresh charge's density over that at inlet closing.
 * @source combustion/burn-fit
 */
export const turbulence = (pistonSpeed: MetresPerS, compression: number, squeeze: number): MetresPerS =>
  (TURBULENCE * pistonSpeed * Math.cbrt(squeeze / compression)) as MetresPerS;

/** The part of it a flame of this radius (m) feels, and that drives its front. The burn-out takes the whole of it. @source combustion/entrain-burn */
export const feltTurbulence = (u: MetresPerS, radius: number): MetresPerS => (u * (1 - Math.exp(-radius / KERNEL_GROWTH_M))) as MetresPerS;

/** Time for what the front has swallowed to burn out. density in kg/m³. @source combustion/entrain-burn */
export const burnOutTime = (laminar: MetresPerS, u: MetresPerS, density: number): Seconds =>
  ((EDDY_M / laminar) * Math.sqrt((2 / Math.max(u, 0.5)) * (6 / density))) as Seconds;

/**
 * Share of the fuel's heat the fire can release: 1 with air enough. A rich mixture lacks the air to burn all its fuel and
 * leaves carbon monoxide.
 * @source combustion/rich-heat
 */
export function releasedShare(lambda: number): number {
  const richness = 1 / lambda;
  return richness > 1 ? Math.max(0, richness - 1.39 * (richness - 1)) / richness : 1;
}
