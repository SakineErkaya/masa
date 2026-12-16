import { describe, expect, it } from "vitest";
import { MAX_FAILED_JOIN_ATTEMPTS, newJoinCode, tryJoin } from "./join-code";

describe("newJoinCode", () => {
  it("is always four digits, leading zeros included", () => {
    for (let i = 0; i < 2_000; i++) expect(newJoinCode()).toMatch(/^[0-9]{4}$/);
  });
});

describe("tryJoin", () => {
  const check = { joinCode: "0427", failedJoinAttempts: 0 };

  it("admits only the exact code", () => {
    expect(tryJoin(check, "0427")).toBe("ADMITTED");
    expect(tryJoin(check, "427")).toBe("WRONG_CODE");
    expect(tryJoin(check, "0428")).toBe("WRONG_CODE");
  });

  it("still accepts the last allowed guess", () => {
    expect(tryJoin({ ...check, failedJoinAttempts: MAX_FAILED_JOIN_ATTEMPTS - 1 }, "0427")).toBe("ADMITTED");
  });

  it("refuses even the right code once locked", () => {
    expect(tryJoin({ ...check, failedJoinAttempts: MAX_FAILED_JOIN_ATTEMPTS }, "0427")).toBe("LOCKED");
  });
});
