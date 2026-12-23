import type { Source } from '../src/shared/stated.ts';

/** The addresses among the sources of a record; a document that stands nowhere open has a name instead (Citation). */
export const linksIn = (sources: readonly Source[]): string[] => sources.filter((s): s is string => typeof s === 'string');
