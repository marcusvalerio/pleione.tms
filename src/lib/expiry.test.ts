import { describe, expect, it } from "vitest";
import { expiryOf, expiryText } from "./expiry";

const today = new Date(2026, 11, 13);

describe("expiryOf", () => {
  it("classifica vencida, vencendo (≤30 dias) e ok", () => {
    expect(expiryOf("2026-12-10", today)).toEqual({ state: "expired", days: -3 });
    expect(expiryOf("2026-12-13", today).state).toBe("soon");
    expect(expiryOf("2027-01-12", today)).toEqual({ state: "soon", days: 30 });
    expect(expiryOf("2027-01-13", today).state).toBe("ok");
  });
  it("gera texto além da cor", () => {
    expect(expiryText(expiryOf("2026-12-20", today), "CNH")).toBe("CNH vence em 7 dias");
    expect(expiryText(expiryOf("2026-12-12", today), "Manutenção")).toBe("Manutenção vencida há 1 dia");
    expect(expiryText(expiryOf("2028-01-01", today), "CNH")).toBeNull();
  });
});
