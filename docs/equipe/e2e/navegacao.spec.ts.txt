import { test, expect } from "@playwright/test";

// Modo demonstração (sem DATABASE_URL): entra direto como admin.
const ABAS = ["painel", "embarques", "roteirizar", "cargas", "rastreio", "documentos", "fretes", "frota", "motoristas", "transportadoras", "integracao"];

for (const aba of ABAS) {
  test(`aba ${aba} carrega sem erro`, async ({ page }) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    const resp = await page.goto(`/${aba}`);
    expect(resp?.status()).toBeLessThan(400);
    await expect(page.locator("main")).toBeVisible();
    expect(erros).toEqual([]);
  });
}

test("detalhe de carga inexistente dá 404", async ({ page }) => {
  const resp = await page.goto("/cargas/NAO-EXISTE");
  expect(resp?.status()).toBe(404);
});
