import { beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "t".repeat(40);
const SID_OK = "11111111-1111-4111-8111-111111111111";
const SID_REVOKED = "22222222-2222-4222-8222-222222222222";

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  sessions: new Map<string, { userId: string; revoked: boolean; expired: boolean }>(),
  queries: [] as { q: string; values: unknown[] }[],
  passwordHash: "hash-atual",
}));

vi.hoisted(() => {
  process.env.SESSION_SECRET = "t".repeat(40);
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (state.cookie ? { value: state.cookie } : undefined),
    set: (_: string, v: string) => {
      state.cookie = v;
    },
    delete: () => {
      state.cookie = undefined;
    },
  }),
  headers: async () => new Headers({ "user-agent": "vitest", "x-forwarded-for": "10.0.0.1" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { to });
  },
}));
vi.mock("../auth/password", async () => ({
  ...(await vi.importActual<typeof import("./password")>("./password")),
  verifyPassword: async (p: string) => p === "senha-atual-1",
  hashPassword: async () => "hash-nova",
}));
vi.mock("../db", async () => {
  const user = {
    id: "u1", companyId: "c1", companyName: "Empresa", companyDocument: "12345678000190", companyIsDemo: false,
    name: "Ana", email: "ana@x", role: "admin", mustChangePassword: false,
  };
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join("?");
    state.queries.push({ q, values });
    let rows: unknown[] = [];
    if (q.includes("insert into tms.sessions")) {
      const id = `33333333-3333-4333-8333-33333333333${state.sessions.size % 10}`;
      state.sessions.set(id, { userId: values[0] as string, revoked: false, expired: false });
      rows = [{ id }];
    } else if (q.includes("from tms.sessions s")) {
      const s = state.sessions.get(values[0] as string);
      rows = s && !s.revoked && !s.expired && s.userId === values[1] ? [user] : [];
    } else if (q.includes("update tms.sessions") && q.includes("where id =")) {
      const s = state.sessions.get(values[0] as string);
      if (s) s.revoked = true;
    } else if (q.includes("update tms.sessions") && q.includes("where user_id =")) {
      for (const s of state.sessions.values()) if (s.userId === values[0]) s.revoked = true;
    } else if (q.includes("select password_hash")) {
      rows = [{ password_hash: state.passwordHash }];
    }
    return Object.assign(Promise.resolve(rows), { q, values });
  };
  sql.transaction = async (qs: unknown[]) => qs.map(() => []);
  const { tenantTx } = await vi.importActual<typeof import("../db")>("../db");
  return { db: () => sql, tenantTx };
});

const { createToken } = await import("./token");
const { getSessionUser, endSession } = await import("./session");
const { changePasswordAction } = await import("../actions/auth");

beforeEach(() => {
  state.cookie = undefined;
  state.queries = [];
  state.sessions = new Map([
    [SID_OK, { userId: "u1", revoked: false, expired: false }],
    [SID_REVOKED, { userId: "u1", revoked: true, expired: false }],
  ]);
});

describe("sessão revogável", () => {
  it("aceita sid ativo", async () => {
    state.cookie = createToken("u1", 60, SECRET, SID_OK);
    expect((await getSessionUser())?.id).toBe("u1");
  });

  it("recusa sid revogado, vencido no banco, de outro usuário ou token sem sid", async () => {
    state.cookie = createToken("u1", 60, SECRET, SID_REVOKED);
    expect(await getSessionUser()).toBeNull();
    state.sessions.get(SID_OK)!.expired = true;
    state.cookie = createToken("u1", 60, SECRET, SID_OK);
    expect(await getSessionUser()).toBeNull();
    state.sessions.get(SID_OK)!.expired = false;
    state.cookie = createToken("u2", 60, SECRET, SID_OK);
    expect(await getSessionUser()).toBeNull();
    state.cookie = createToken("u1", 60, SECRET);
    expect(await getSessionUser()).toBeNull();
    state.cookie = createToken("u1", 60, SECRET, "nao-e-uuid");
    expect(await getSessionUser()).toBeNull();
  });

  it("logout revoga só a sessão atual", async () => {
    state.cookie = createToken("u1", 60, SECRET, SID_OK);
    await endSession();
    expect(state.sessions.get(SID_OK)!.revoked).toBe(true);
    expect(state.cookie).toBeUndefined();
  });

  it("troca de senha revoga todas as sessões do usuário e abre uma nova", async () => {
    state.sessions.set("44444444-4444-4444-8444-444444444444", { userId: "u1", revoked: false, expired: false });
    state.cookie = createToken("u1", 60, SECRET, SID_OK);
    const form = new FormData();
    form.set("current", "senha-atual-1");
    form.set("next", "senha-nova-2026");
    form.set("confirm", "senha-nova-2026");
    await expect(changePasswordAction({ ok: true, message: "", ts: 0 } as never, form)).rejects.toMatchObject({ to: "/painel" });
    const old = [...state.sessions.entries()].filter(([id]) => id === SID_OK || id.startsWith("4444"));
    expect(old.every(([, s]) => s.revoked)).toBe(true);
    expect(state.queries.some((x) => x.q.includes("update tms.sessions") && x.q.includes("where user_id ="))).toBe(true);
    const fresh = [...state.sessions.values()].filter((s) => !s.revoked);
    expect(fresh).toHaveLength(1);
  });
});
