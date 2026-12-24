// When a diesel's main injection starts: one rule for the fuel layer that draws it (fuel.ts) and for the cylinder that burns
// it (src/engine/pressure-table.ts). Apart from fuel.ts, whose imports reach the designer's performance model.

/** Main diesel injection, degrees before TDC: from about TDC with no load to 11 before it at full load (estimate). @source lubrication/diesel-injection */
export const dieselStart = (load: number, rpm: number, redline: number): number => -1 + 12 * load * (0.7 + 0.3 * rpm / redline);
