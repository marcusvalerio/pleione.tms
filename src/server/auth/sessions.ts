import "server-only";
import { db } from "../db";
import type { SessionUser } from "./users";

/** Sessões revogáveis (tms.sessions). Sem banco (demonstração) tudo aqui é no-op. */

export async function createSessionRow(
  user: Pick<SessionUser, "id" | "companyId">,
  ttlSeconds: number,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<string | null> {
  const sql = db();
  if (!sql) return null;
  const [row] = await sql`
    insert into tms.sessions (user_id, company_id, expires_at, ip, user_agent)
    values (${user.id}, ${user.companyId}, now() + make_interval(secs => ${ttlSeconds}), ${meta.ip ?? null}, ${meta.userAgent?.slice(0, 300) ?? null})
    returning id`;
  return row.id as string;
}

/** Logout: revoga só esta sessão. */
export async function revokeSession(sid: string): Promise<void> {
  const sql = db();
  if (!sql) return;
  await sql`update tms.sessions set revoked_at = now() where id = ${sid} and revoked_at is null`;
}

/** Troca de senha / inativação: revoga todas as sessões do usuário. */
export async function revokeAllUserSessions(userId: string): Promise<void> {
  const sql = db();
  if (!sql) return;
  await sql`update tms.sessions set revoked_at = now() where user_id = ${userId} and revoked_at is null`;
}

/** Usuário da sessão, num único join: sessão não revogada e não vencida, usuário ativo. */
export async function loadSessionUserBySid(uid: string, sid: string): Promise<SessionUser | null> {
  const sql = db();
  if (!sql) return null;
  const [u] = await sql`
    select u.id, u.company_id as "companyId", c.name as "companyName", c.document as "companyDocument", c.is_demo as "companyIsDemo",
           u.name, u.email, u.role, u.must_change_password as "mustChangePassword"
    from tms.sessions s
    join tms.users u on u.id = s.user_id and u.company_id = s.company_id
    join tms.companies c on c.id = u.company_id
    where s.id = ${sid} and s.user_id = ${uid} and s.revoked_at is null and s.expires_at > now() and u.active`;
  return (u as SessionUser) ?? null;
}
