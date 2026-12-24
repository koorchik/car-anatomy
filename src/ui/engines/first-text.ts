// What an engine's page says before its 3D is here (SectionEntry.text): its name, the line under it and its article, the
// same the page itself writes. A chunk of data and text without styles or Three.js, all of which the page needs anyway.

import { ASPIRATION_NAMES } from '../../data/engine-names.ts';
import { engineById } from '../../data/engines.ts';
import { buildEngine } from '../../engine/kinematics.ts';
import type { EngineSpec } from '../../engine/spec.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { articleHtml, escapeHtml } from '../article.ts';
import { catalogueEngineId, DEFAULT_ENGINE } from './routes.ts';

/** The engine a catalogue address asks for. A variant that no longer exists falls back to its page rather than to another engine. */
export function routeEngine(route: Route): EngineSpec {
  const wanted = catalogueEngineId(route);
  return (wanted && (engineById(wanted) ?? engineById(wanted.split('/')[0]!))) || engineById(DEFAULT_ENGINE)!;
}

/** An engine's heading: its name and the engine it was taken from, with how it breathes. */
export function engineHeading(spec: EngineSpec): { title: string; sub: string } {
  return { title: spec.title, sub: `${spec.example}${spec.aspiration === 'na' ? '' : `, ${ASPIRATION_NAMES[spec.aspiration]}`}` };
}

export function firstText(route: Route): FirstText | null {
  if (route.page !== 'catalogue') return null;
  const spec = routeEngine(route);
  const { title, sub } = engineHeading(spec);
  return { title, sub: escapeHtml(sub), panel: { heading: t('Про двигун'), tabs: true, note: modelNoteHtml(), html: articleHtml(buildEngine(spec)) } };
}
