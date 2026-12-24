// The state of a simulation, declared once. A load that goes from the audio thread to the main thread and back hands over
// everything its next step reads, as one flat Float64Array. A class says what that is in one method,
//
//   carry(state: State): void {
//     this.time = state.num(this.time);
//     this.locked = state.flag(this.locked);
//     state.array(this.phi);
//     this.control.carry(state);
//     if (state.reading) this.forgetWhatIsDerived();
//   }
//
// and the same method runs three ways: it counts the numbers, writes them, or reads them back. Written by hand the three
// were a size, a list of writes and a list of reads, and a field added to two of them was a silent mistake. Each call
// gives back what it was given except while it reads, so counting and writing leave the object as it was. The two names of
// a line are the one thing left to get wrong, and tests/state.test.ts reads the sources for that; that nothing is left out
// at all is tests/load-state.test.ts.
//
// An exchange and not `state.num(this, 'time')`: a name in a string cannot reach a private field, loses the unit of a
// branded number, and makes every read a look-up by a changing key, which allocates a number on each.
//
// Nothing is allocated but the snapshot. No DOM: the audio worklet runs it.

/** What has a state to hand over. */
export interface Carried {
  carry(state: State): void;
}

type Numbers = Float64Array | Float32Array | Int32Array | Int16Array | Int8Array | Uint8Array;

const NOTHING = new Float64Array(0);

/** One run of the declarations over a snapshot. */
export class State {
  /** The values are being taken back: what follows from them is to be worked out anew. */
  reading = false;
  private writing = false;
  private values: Float64Array = NOTHING;
  private at = 0;

  num<T extends number>(value: T): T {
    const at = this.at++;
    if (this.reading) return this.values[at] as T;
    if (this.writing) this.values[at] = value;
    return value;
  }

  flag(value: boolean): boolean {
    return this.num(value ? 1 : 0) === 1;
  }

  /** One of a list: its place there. */
  pick<T>(list: readonly T[], value: T): T {
    return list[this.num(list.indexOf(value))]!;
  }

  /** A number that may be absent, `none`; NaN stands for it, so the number itself is never one. */
  maybe<T extends number, N extends null | undefined>(value: T | N, none: N): T | N {
    const v = this.num((value ?? Number.NaN) as T);
    return Number.isNaN(v) ? none : v;
  }

  /** An array of a length that does not change, in place. */
  array(values: Numbers): void {
    const { at } = this;
    this.at += values.length;
    if (this.reading) values.set(this.values.subarray(at, this.at));
    else if (this.writing) this.values.set(values, at);
  }

  /** Runs over `x` and gives the count of its numbers. For the functions below. */
  run(x: Carried, values: Float64Array | null, reading: boolean): number {
    this.values = values ?? NOTHING;
    this.writing = values !== null && !reading;
    this.reading = reading;
    this.at = 0;
    try {
      x.carry(this);
      return this.at;
    } finally {
      this.values = NOTHING;
      this.reading = this.writing = false;
    }
  }
}

// One for all: a run is over before the next begins, for carry() calls only the carry() of its parts.
const state = new State();
/** The count of an object's numbers, which follows from what it was built of. */
const sizes = new WeakMap<Carried, number>();

export function stateSize(x: Carried): number {
  let size = sizes.get(x);
  if (size === undefined) sizes.set(x, (size = state.run(x, null, false)));
  return size;
}

/** The whole state as flat numbers, new. */
export function stateOf(x: Carried): Float64Array {
  const values = new Float64Array(stateSize(x));
  if (state.run(x, values, false) !== values.length) throw new Error(`${x.constructor.name}: its state is not of one size`);
  return values;
}

/** Goes on from stateOf() of one built alike; numbers of another size are another thing's and change nothing: false. */
export function setState(x: Carried, values: Float64Array): boolean {
  if (values.length !== stateSize(x)) return false;
  state.run(x, values, true);
  return true;
}
