import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  withDb: true,
  user: null as null | Record<string, unknown>,
  tx: [] as { q: string; values: unknown[] }[][],
}));

vi.mock("./auth/session", () => ({ getSessionUser: async () => state.user }));
vi.mock("./db", async () => {
  type Q = { q: string; values: unknown[] };
  const sql = (strings: TemplateStringsArray, ...values: unknown[]): Q => ({ q: strings.join("?"), values });
  sql.transaction = async (qs: Q[]) => {
    state.tx.push(qs);
    return qs.map(() => []);
  };
  const { tenantTx } = await vi.importActual<typeof import("./db")>("./db");
  return { db: () => (state.withDb ? sql : null), tenantTx };
});

const { getStore } = await import("./store");

beforeEach(() => {
  state.withDb = true;
  state.tx = [];
  state.user = { id: "u1", companyId: "empresa-A", companyName: "Transportes A", companyDocument: "11222333000144", companyIsDemo: false };
});

describe("getStore", () => {
  it("lê só a empresa da sessão, numa transação com app.company_id", async () => {
    const store = await getStore();
    expect(store.source).toBe("neon");
    expect(store.COMPANY).toMatchObject({ name: "Transportes A", cnpj: "11.222.333/0001-44" });
    expect(state.tx).toHaveLength(1);
    const [config, ...reads] = state.tx[0];
    expect(config.q).toContain("set_config('app.company_id'");
    expect(config.values).toEqual(["empresa-A"]);
    expect(reads).toHaveLength(9);
    for (const r of reads) {
      expect(r.q).toMatch(/where company_id = \?/);
      expect(r.values[0]).toBe("empresa-A");
    }
  });

  it("sem sessão não consulta nada", async () => {
    state.user = null;
    const store = await getStore();
    expect(state.tx).toHaveLength(0);
    expect(store.LOADS).toEqual([]);
  });

  it("modo demonstração (sem banco) continua com a empresa demo", async () => {
    state.withDb = false;
    const store = await getStore();
    expect(store.source).toBe("demo");
    expect(store.LOADS.length).toBeGreaterThan(0);
    expect(state.tx).toHaveLength(0);
  });
});
