import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, type Permission } from "@/lib/permissions";
import { db } from "../db";
import { COMPANY } from "@/lib/demo-data";
import { createToken, verifyToken } from "./token";
import type { SessionUser } from "./users";
import { createSessionRow, loadSessionUserBySid, revokeSession } from "./sessions";

export const SESSION_COOKIE = "pleione_session";
const TTL_SECONDS = 60 * 60 * 12; // 12 horas, um turno (igual ao ORION)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Login: grava a sessão em tms.sessions e põe no cookie um token assinado com uid + sid. */
export async function startSession(user: Pick<SessionUser, "id" | "companyId">): Promise<void> {
  const h = await headers();
  const sid = await createSessionRow(user, TTL_SECONDS, {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: h.get("user-agent"),
  });
  (await cookies()).set(SESSION_COOKIE, createToken(user.id, TTL_SECONDS, undefined, sid ?? undefined), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

/** Logout: revoga a sessão no banco (o token deixa de valer mesmo se copiado) e apaga o cookie. */
export async function endSession(): Promise<void> {
  const jar = await cookies();
  const sid = verifyToken(jar.get(SESSION_COOKIE)?.value)?.sid;
  if (sid && UUID.test(sid)) await revokeSession(sid);
  jar.delete(SESSION_COOKIE);
}

/** Sem banco configurado, o app roda em demonstração: entra como administradora da empresa de exemplo. */
export function isDemoMode(): boolean {
  return !db();
}

const DEMO_ADMIN: SessionUser = {
  id: "demo",
  companyId: "demo",
  companyName: COMPANY.name,
  companyDocument: COMPANY.cnpj.replace(/\D/g, ""),
  companyIsDemo: true,
  name: "Carla Mendes",
  email: "admin@metalsupply.demo",
  role: "admin",
  mustChangePassword: false,
};

/**
 * Usuário do cookie; recarregado do banco a cada requisição junto com a sessão (um join):
 * sessão revogada ou vencida, ou usuário inativado, deixa de valer na hora. Token sem sid é recusado.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (isDemoMode()) return DEMO_ADMIN;
  const payload = verifyToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!payload?.sid || !UUID.test(payload.sid)) return null;
  return loadSessionUserBySid(payload.uid, payload.sid);
});

/** Para páginas: sem sessão, vai para o login; senha temporária, vai para a troca. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/trocar-senha");
  return user;
}

/** Para rotas de API: devolve o usuário ou uma resposta 401/403 pronta. */
export async function authorizeApi(permission: Permission): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sua sessão expirou. Entre de novo." }, { status: 401 });
  if (!can(user.role, permission)) return Response.json({ error: "Seu perfil não pode fazer esta operação." }, { status: 403 });
  return user;
}
