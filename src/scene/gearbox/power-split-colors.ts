// Colours the power-split page shows the same way in 3D and on its nomogram, so the two read as one thing: the engine's
// carrier, MG1 on the sun, the ring that goes to the wheels, MG2 on the second sun. No text.

export const POWER_SPLIT_COLORS = {
  engine: '#e3a43b',
  mg1: '#47b8d0',
  ring: '#7cc46b',
  mg2: '#ad80e6',
  /** The second set's carrier, bolted to the case. */
  held: '#9aa1a8',
  steel: '#b9bdc1',
} as const;
