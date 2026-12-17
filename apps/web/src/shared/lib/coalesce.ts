// Runs fn one at a time. Calls made while it runs fold into a single run afterwards, so a burst
// of "something changed" ends in one fresh answer, and an older answer can't arrive after it.
export function coalesce(fn: () => Promise<unknown>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;

  const run = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        await fn();
      } catch {
        // The caller's fn reports its own errors; a failure must not stop the next run
      } finally {
        running = null;
      }
      if (again) {
        again = false;
        await run();
      }
    })();
    return running;
  };
  return run;
}
