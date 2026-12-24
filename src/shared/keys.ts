/** The keys of a record whose type names every key it can have, as that type: Object.keys() gives plain strings. */
export const keysOf = <K extends string>(record: Readonly<Partial<Record<K, unknown>>>): K[] => Object.keys(record) as K[];
