import { describe, expect, it } from "vitest";
import { createLoginLimiter } from "./rate-limit";

describe("createLoginLimiter", () => {
  it("bloqueia após 5 falhas e libera depois de 15 min", () => {
    const l = createLoginLimiter();
    const t = 1_000_000;
    for (let i = 0; i < 4; i++) l.fail("a|1", t);
    expect(l.blockedFor("a|1", t)).toBe(0);
    l.fail("a|1", t);
    expect(l.blockedFor("a|1", t)).toBe(15);
    expect(l.blockedFor("a|2", t)).toBe(0); // outro IP não é afetado
    expect(l.blockedFor("a|1", t + 15 * 60_000)).toBe(0);
  });

  it("login certo zera o contador", () => {
    const l = createLoginLimiter({ max: 2 });
    l.fail("k");
    l.reset("k");
    l.fail("k");
    expect(l.blockedFor("k")).toBe(0);
  });
});
