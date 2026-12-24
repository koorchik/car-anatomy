// What time and air a diesel's spray needs to mix, the same in the performance model (src/designer/) and in the cylinder
// model (src/combustion/). Pure numbers; sources: docs/engine-designer-model.md and docs/in-cylinder-model.md.

/** Speed at which the fuel still burns in time in a cylinder of 86 mm, rpm × mm [estimate, from rated speeds of car diesels at 4000–5000 rpm and of 130 mm truck engines at 1600–2200]. @source combustion/diesel-smoke */
const BORE_SPEED = 4800 * 86;
/** λ under which a diesel with time enough smokes, and how much more it takes at twice that speed [estimate]. @source combustion/diesel-smoke */
const SMOKE_LAMBDA = 1.25;
/** @source combustion/diesel-smoke */
const SMOKE_HASTE = 0.5;
/**
 * Fuel left unburnt for each unit it lacks to the smoke limit's air. Several diesels leave 0.4 % of CO at λ 1.17, which
 * is 1.4 % of the fuel's heat (Heywood, figure 4-22, in MIT 2.61 lecture 4); soot and vapour bring a little more. Their
 * points end there: further on the line is only drawn on [estimate], to 6 % at λ 1.
 * @source combustion/diesel-smoke
 */
const LEFT_UNBURNT = 0.25;

/**
 * How far past the speed at which its fuel still burns in time a diesel is turned: 0 up to it, 1 at twice it. Mixing takes
 * about as long as the bore is wide, so the speed goes with 1 / bore. Bore in mm.
 */
export const mixingHaste = (rpm: number, bore: number): number => Math.max(0, (rpm * bore) / BORE_SPEED - 1);

/** Lambda under which a diesel smokes: the less time to mix, the more air it takes. */
export const smokeLimit = (haste: number): number => SMOKE_LAMBDA + SMOKE_HASTE * haste;

/** Share of the fuel that finds its air: all of it down to the smoke limit, less and less under it. What the air itself lacks below λ 1 comes on top. @source combustion/diesel-smoke */
export const mixedShare = (lambda: number, limit: number): number => Math.max(0.3, 1 - LEFT_UNBURNT * Math.max(0, limit / lambda - 1));
