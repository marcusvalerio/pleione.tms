import { test, expect } from "@playwright/test";

// Modo banco (Neon de teste com seed). Credenciais via env, nunca no código.
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL!, senha: process.env.E2E_ADMIN_PASSWORD! };
test.skip(!process.env.E2E_ADMIN_EMAIL, "requer banco de teste");

test("sem sessão redireciona para login", async ({ page }) => {
  await page.goto("/cargas");
  await expect(page).toHaveURL(/\/login/);
});

test("senha errada não cria sessão", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).fill(ADMIN.email);
  await page.getByLabel(/senha/i).fill("errada-123");
  await page.getByRole("button", { name: /entrar/i }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect((await context.cookies()).find((c) => c.name === "pleione_session")).toBeUndefined();
});

test("login e logout", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).fill(ADMIN.email);
  await page.getByLabel(/senha/i).fill(ADMIN.senha);
  await page.getByRole("button", { name: /entrar/i }).click();
  await expect(page).toHaveURL(/\/painel/);
  const c = (await context.cookies()).find((c) => c.name === "pleione_session");
  expect(c?.httpOnly).toBe(true);
  await page.getByRole("button", { name: /sair/i }).click();
  await expect(page).toHaveURL(/\/login/);
});
