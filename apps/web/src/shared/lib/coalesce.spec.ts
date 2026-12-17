import { describe, expect, it } from "vitest";
import { coalesce } from "./coalesce";

// A call that finishes when the test says so
function controlled() {
  const finishers: (() => void)[] = [];
  let calls = 0;
  const fn = () =>
    new Promise<void>((resolve) => {
      calls++;
      finishers.push(resolve);
    });
  return { fn, calls: () => calls, finish: () => finishers.shift()?.() };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("coalesce", () => {
  it("folds calls made while running into one more run", async () => {
    const c = controlled();
    const run = coalesce(c.fn);
    void run();
    void run();
    void run();
    expect(c.calls()).toBe(1);
    c.finish();
    await tick();
    expect(c.calls()).toBe(2);
    c.finish();
    await tick();
    expect(c.calls()).toBe(2);
  });

  it("runs again later, and keeps going after a failure", async () => {
    let calls = 0;
    const run = coalesce(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
    });
    await run();
    await run();
    expect(calls).toBe(2);
  });
});
