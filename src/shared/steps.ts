// Long work cut into steps: a generator that yields wherever a page may stop and draw a frame (ctx.idle of the shell).

/** The work run to its end at once: for the tests, the scripts and what is short. */
export function runAll<T>(work: Generator<void, T, void>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
