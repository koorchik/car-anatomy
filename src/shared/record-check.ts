// What the doors of the written records share (defineCar in src/vehicle/define-car.ts, those of
// src/drivetrain/define-record.ts): a file writes plain numbers, a door checks what a type cannot see and names the units.

/** Whether the path names a field the record has: each step ('speeds[0].module') a key of what the one before gives. */
export function hasPath(record: object, path: string): boolean {
  let at: unknown = record;
  for (const key of path.replaceAll('[', '.').replaceAll(']', '').split('.')) {
    if (typeof at !== 'object' || at === null || !Object.hasOwn(at, key)) return false;
    at = (at as Record<string, unknown>)[key];
  }
  return true;
}

/** Calls `visit` on every number of a record with the path it stands at ('body.trackFrontM'). */
export function eachNumber(value: unknown, visit: (value: number, path: string) => void, path = ''): void {
  if (typeof value === 'number') visit(value, path);
  else if (typeof value === 'object' && value !== null) {
    for (const [key, inner] of Object.entries(value)) eachNumber(inner, visit, path ? `${path}.${key}` : key);
  }
}
