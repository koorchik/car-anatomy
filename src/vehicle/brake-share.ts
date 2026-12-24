// The front axle's share of the brakes (stage P2 of the audit of 2026-12-23), one rule for the whole site: the gearbox
// pages' pedal, the suspension designer and its catalogue, the braking scene. Makers do not publish it, so it is an
// estimate: the share the axle loads have at a hard stop, static share plus the transfer h/L·a/g at BRAKE_BALANCE_G.
// Below that deceleration the front axle then locks first and above it the rear one, which is what the rules ask of
// real cars (UN R13-H, Annex 5: the rear axle's use of the grip may not stand above the front's at 0.15–0.8 g).
// One figure for every car (0.7 until this stage) braked a nose-heavy hatchback's rear axle too hard and a
// rear-engined car's front one. Plain numbers, no DOM, no text.

import { Gravities, type Metres } from '../shared/units.ts';

/** Deceleration at which the brakes are shared as the axle loads are. @source brakes/site-front-share */
export const BRAKE_BALANCE_G = Gravities(0.8);

/** The most a car's front brakes take [estimate: the rear ones are never idle]. @source brakes/site-front-share */
const FRONT_MOST = 0.9;

/** @source brakes/site-front-share */
export const brakeFrontShare = (frontShare: number, cgHeightM: Metres, wheelbaseM: Metres): number =>
  Math.min(FRONT_MOST, frontShare + (BRAKE_BALANCE_G * cgHeightM) / wheelbaseM);
