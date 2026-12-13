import { test, expect } from "@playwright/test";

test.skip(!process.env.E2E_ADMIN_EMAIL, "requer banco de teste");
// storageState por perfil gerado num global-setup (login de cada usuário de teste).

test.describe("POST /api/cargas", () => {
  test.use({ storageState: "e2e/.auth/planner.json" });

  test("corpo inválido = 400", async ({ request }) => {
    const r = await request.post("/api/cargas", { data: { foo: 1 } });
    expect(r.status()).toBe(400);
  });

  test("pedido não pronto = 409", async ({ request }) => {
    const r = await request.post("/api/cargas", {
      data: { departure: "08:00", vehiclePlate: process.env.E2E_PLATE, stops: [{ shipment: process.env.E2E_WAITING_ORDER, address: "Av. Paulista, 1000, São Paulo, SP" }] },
    });
    expect(r.status()).toBe(409);
  });

  test("dois pedidos simultâneos no mesmo pedido: um vence", async ({ request }) => {
    const body = { departure: "08:00", vehiclePlate: process.env.E2E_PLATE, stops: [{ shipment: process.env.E2E_READY_ORDER, address: "Av. Paulista, 1000, São Paulo, SP" }] };
    const [a, b] = await Promise.all([request.post("/api/cargas", { data: body }), request.post("/api/cargas", { data: body })]);
    expect([a.status(), b.status()].sort()).toEqual([201, 409]);
  });
});

test.describe("auditor", () => {
  test.use({ storageState: "e2e/.auth/auditor.json" });
  test("não cria carga", async ({ request }) => {
    const r = await request.post("/api/cargas", { data: {} });
    expect(r.status()).toBe(403);
  });
});

test.describe("isolamento entre empresas (após 003_tenant)", () => {
  test.use({ storageState: "e2e/.auth/empresa2-admin.json" });
  test("não vê carga da empresa 1", async ({ page }) => {
    const r = await page.goto(`/cargas/${process.env.E2E_EMPRESA1_LOAD}`);
    expect(r?.status()).toBe(404);
  });
});
