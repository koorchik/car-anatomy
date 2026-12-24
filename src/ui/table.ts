// The small plan of an engine layout, computed from its own bank angles: the sketch on its card in the table 'All
// engines' (src/ui/engines/catalogue.ts).

import { buildEngine } from '../engine/kinematics.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { RAD_PER_DEG } from '../shared/units.ts';

/** The row of an inline engine from its side: from the end every one of them is the same single cylinder. */
function rowGlyph(cylinders: number, size: number): string {
  const step = Math.min(9, 40 / cylinders);
  const wide = step * 0.68;
  const left = (size - step * cylinders) / 2;
  const row = Array.from({ length: cylinders }, (_, i) => `<rect x="${(left + step * i + (step - wide) / 2).toFixed(1)}" y="8" width="${wide.toFixed(1)}" height="21" class="glyph-bore" />`);
  return `<svg viewBox="0 0 ${size} ${size}" class="glyph" aria-hidden="true">${row.join('')}<rect x="${left.toFixed(1)}" y="31" width="${(step * cylinders).toFixed(1)}" height="6" rx="1" class="glyph-fill" /></svg>`;
}

/** End-on sketch of the engine: where the cylinders point. An inline one from its side: how many stand in the row. */
export function layoutGlyph(spec: EngineSpec): string {
  const engine = buildEngine(spec);
  const size = 44;
  const c = size / 2;
  if (spec.family === 'inline') return rowGlyph(spec.cylinders, size);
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
    const ax = Math.sin(a * RAD_PER_DEG);
    const ay = -Math.cos(a * RAD_PER_DEG);
    const x = c + ax * armLen;
    const y = cy + ay * armLen;
    return `<line x1="${c}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="glyph-arm" />`;
  });
  return `<svg viewBox="0 0 ${size} ${size}" class="glyph" aria-hidden="true">${parts.join('')}<circle cx="${c}" cy="${cy}" r="4" class="glyph-fill" /></svg>`;
}
