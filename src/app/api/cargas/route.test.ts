import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  shipments: [] as Record<string, unknown>[],
  vehicles: [] as Record<string, unknown>[],
  txError: null as unknown,
  txCalls: 0,
  queries: [] as { q: string; values: unknown[] }[],
  configs: [] as unknown[],
}));

vi.mock("@/server/auth/session", () => ({ authorizeApi: async () => ({ id: "u1", role: "admin", companyId: "empresa-A" }) }));
vi.mock("@/server/routing", () => ({
  geocode: async () => ({ at: [-23.5, -46.6], label: "x", precision: "exato" }),
  routeInOrder: async (_o: unknown, pts: unknown[]) => ({ order: pts.map((_, i) => i), coords: [], stopIdx: [], legs: [], km: 10, min: 20 }),
  optimize: async () => {
    throw new Error("não usado");
  },
}));
vi.mock("@/server/db", async () => {
  type Q = { q: string; values: unknown[] };
  const sql = (strings: TemplateStringsArray, ...values: unknown[]): Q => ({ q: strings.join("?"), values });
  const run = ({ q, values }: Q) => {
    state.queries.push({ q, values });
    if (q.includes("set_config('app.company_id'")) {
      state.configs.push(values[0]);
      return [];
    }
    // o mock só devolve linhas da empresa filtrada: simula a separação por company_id
    const cid = values[0];
    if (q.includes("from tms.shipments where company_id")) return state.shipments.filter((s) => s.company_id === cid && (values[1] as string[]).includes(s.order_code as string));
    if (q.includes("from tms.vehicles")) return state.vehicles.filter((v) => v.company_id === cid);
    if (q.includes("company_counters")) return [{ n: 7 }];
    return [];
  };
  sql.transaction = async (qs: Q[]) => {
    if (qs.some((x) => x.q.includes("insert into tms.loads"))) {
      state.txCalls++;
      if (state.txError) throw state.txError;
    }
    return qs.map(run);
  };
  const { tenantTx } = await vi.importActual<typeof import("@/server/db")>("@/server/db");
  return { db: () => sql, tenantTx };
});

const { POST } = await import("./route");

const post = (body: unknown) => POST(new Request("http://x/api/cargas", { method: "POST", body: JSON.stringify(body) }));
const ship = (code: string, status = "ready", company_id = "empresa-A") => ({ company_id, order_code: code, status, weight_kg: 1000, volume_m3: 5, invoice_value: 100, volumes: 2, city: "X", wave: "O1" });
const stop = (shipment: string) => ({ shipment, customer: "Cliente", address: "Rua A, 100, Sorocaba, SP", at: [-23.5, -47.4] });

beforeEach(() => {
  state.shipments = [ship("P1"), ship("P2")];
  state.vehicles = [{ company_id: "empresa-A", plate: "ABC1D23", status: "available", capacity_kg: 14000, capacity_m3: 48, carrier_id: "own" }];
  state.txError = null;
  state.txCalls = 0;
  state.queries = [];
  state.configs = [];
});

describe("POST /api/cargas", () => {
  it("cria a carga com pedidos livres (201)", async () => {
    const res = await post({ vehiclePlate: "ABC1D23", stops: [stop("P1"), stop("P2")] });
    expect(res.status).toBe(201);
    expect(state.txCalls).toBe(1);
  });

  it.each([
    ["coordenada fora da faixa", { stops: [{ ...stop("P1"), at: [91, 0] }] }],
    ["horário inválido", { departure: "24:00", stops: [stop("P1")] }],
    ["janela invertida", { stops: [{ ...stop("P1"), window: ["12:00", "08:00"] }] }],
    ["texto longo demais", { stops: [{ ...stop("P1"), customer: "x".repeat(500) }] }],
    ["sem paradas", { stops: [] }],
  ])("rejeita %s (400)", async (_, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(state.txCalls).toBe(0);
  });

  it("recusa pedido que já está em outra carga (409)", async () => {
    state.shipments = [ship("P1"), ship("P2", "assigned")];
    expect((await post({ stops: [stop("P1"), stop("P2")] })).status).toBe(409);
  });

  it("devolve 409 quando a reserva perde a corrida dentro da transação", async () => {
    state.txError = Object.assign(new Error("division by zero"), { code: "22012" });
    const res = await post({ stops: [stop("P1"), stop("P2")] });
    expect(res.status).toBe(409);
  });

  it("deduplica códigos repetidos antes de conferir os pedidos", async () => {
    state.shipments = [ship("P1")];
    expect((await post({ stops: [stop("P1"), stop("P1")] })).status).toBe(201);
  });

  it("recusa veículo indisponível (422)", async () => {
    state.vehicles[0].status = "on_trip";
    expect((await post({ vehiclePlate: "ABC1D23", stops: [stop("P1")] })).status).toBe(422);
  });

  it("recusa carga acima da capacidade (422)", async () => {
    state.vehicles[0].capacity_kg = 1500;
    expect((await post({ vehiclePlate: "ABC1D23", stops: [stop("P1"), stop("P2")] })).status).toBe(422);
  });

  it("erro inesperado vira 500 genérico sem vazar a mensagem", async () => {
    state.txError = new Error("senha do banco: segredo");
    state.shipments = [ship("P1")];
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ stops: [stop("P1")] });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("segredo");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("filtra toda consulta pela empresa da sessão e define app.company_id (RLS)", async () => {
    const res = await post({ vehiclePlate: "ABC1D23", stops: [stop("P1"), stop("P2")] });
    expect(res.status).toBe(201);
    const data = state.queries.filter((x) => !x.q.includes("set_config"));
    expect(data.length).toBeGreaterThan(0);
    for (const x of data) {
      expect(x.q).toMatch(/company_id/);
      expect(x.values).toContain("empresa-A");
    }
    expect(state.configs.length).toBeGreaterThan(0);
    expect(new Set(state.configs)).toEqual(new Set(["empresa-A"]));
    expect(state.queries.some((x) => x.q.includes("nextval"))).toBe(false);
  });

  it("não enxerga pedido nem veículo de outra empresa", async () => {
    state.shipments = [ship("P1", "ready", "empresa-B")];
    expect((await post({ stops: [stop("P1")] })).status).toBe(404);
    state.shipments = [ship("P1")];
    state.vehicles[0].company_id = "empresa-B";
    expect((await post({ vehiclePlate: "ABC1D23", stops: [stop("P1")] })).status).toBe(422);
    expect(state.txCalls).toBe(0);
  });
});
