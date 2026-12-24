// What else sets two cars apart beside their drives, where no record of the site holds it: the overall steering ratio and
// a lock in the rear differential that could be ordered. The pair page's scenes on the move say it beside their runs
// (src/ui/drivetrains/pair/motion-words.ts); no run reads it. The sources are docs/research/awd-layouts.md §1.4.

export interface PairExtras {
  /** Turns of the steering wheel per turn of the road wheels about their kingpins, near straight ahead. */
  readonly steeringRatio: number;
  /** A lock of the rear differential that was an option, by the maker's name for it. */
  readonly rearLockOption?: string;
  readonly sources: readonly string[];
  /** Paths of what no maker's paper gives. */
  readonly unverified: readonly string[];
}

/** The 8R's ratio is a secondary figure, and its row names no source for it. */
export const PAIR_EXTRAS: Readonly<Record<string, PairExtras>> = {
  'audi-q5-8r': { steeringRatio: 16.3, sources: [], unverified: ['steeringRatio'] },
  'audi-q5-fy': {
    steeringRatio: 15.9,
    sources: ['https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf'],
    unverified: [],
  },
  'porsche-macan-95b': { steeringRatio: 14.3, rearLockOption: 'PTV Plus', sources: ['https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf'], unverified: [] },
};
