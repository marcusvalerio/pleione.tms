import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, ROLE_LABELS, can, type Permission, type Role } from "./permissions";

const matrix: Record<Permission, Role[]> = {
  "load.create": ["admin", "coordinator", "planner"],
  "load.dispatch": ["admin", "coordinator"],
  "route.plan": ["admin", "coordinator", "planner"],
  "incident.handle": ["admin", "coordinator", "planner"],
  "freight.manage": ["admin", "coordinator"],
  "fleet.manage": ["admin", "coordinator"],
  "audit.view": ["admin", "coordinator", "auditor"],
  "users.manage": ["admin"],
};

describe("matriz de permissões", () => {
  it("cobre exatamente as permissões esperadas", () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual(Object.keys(matrix).sort());
  });

  for (const perm of Object.keys(matrix) as Permission[]) {
    for (const role of ROLES) {
      const allowed = matrix[perm].includes(role);
      it(`${role} ${allowed ? "pode" : "não pode"} ${perm}`, () => expect(can(role, perm)).toBe(allowed));
    }
  }

  it("auditor só consulta", () => {
    const granted = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can("auditor", p));
    expect(granted).toEqual(["audit.view"]);
  });

  it("admin tem tudo e todo perfil tem rótulo", () => {
    expect((Object.keys(PERMISSIONS) as Permission[]).every((p) => can("admin", p))).toBe(true);
    for (const r of ROLES) expect(ROLE_LABELS[r]).toBeTruthy();
  });
});
