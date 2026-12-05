// The small plan of an engine layout, computed from its own bank angles: the sketch on its card in the table 'All
// engines' (src/ui/engines/catalogue.ts).

import { DEG, buildEngine } from '../engine/kinematics.ts';
import type { EngineSpec } from '../engine/spec.ts';

/** End-on sketch of the engine: where the cylinders point. */
export function layoutGlyph(spec: EngineSpec): string {
  const engine = buildEngine(spec);
  const size = 44;
  const c = size / 2;
  if (engine.isRotary) {
    return `<svg viewBox="0 0 ${size} ${size}" class="glyph" aria-hidden="true">
      <ellipse cx="${c}" cy="${c}" rx="14" ry="17" class="glyph-line" />
      <path d="M ${c} ${c - 11} L ${c + 10} ${c + 6} L ${c - 10} ${c + 6} Z" class="glyph-fill" />
    </svg>`;
  }
  const alphas = [...new Set(engine.cylinders.map((x) => Math.round(x.alpha * 10) / 10))];
  const flat = alphas.some((a) => Math.abs(a) >= 90);
  const cy = flat ? c : c + 10;
  const armLen = flat ? 15 : 22;
  const parts = alphas.map((a) => {
    const ax = Math.sin(a * DEG);
    const ay = -Math.cos(a * DEG);
    const x = c + ax * armLen;
    const y = cy + ay * armLen;
    return `<line x1="${c}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="glyph-arm" />`;
  });
  return `<svg viewBox="0 0 ${size} ${size}" class="glyph" aria-hidden="true">${parts.join('')}<circle cx="${c}" cy="${cy}" r="4" class="glyph-fill" /></svg>`;
}
