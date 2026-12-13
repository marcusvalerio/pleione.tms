import "server-only";
import { neon, type NeonQueryFunction, type NeonQueryPromise } from "@neondatabase/serverless";

export type Sql = NeonQueryFunction<false, false>;
// linhas do driver HTTP do Neon (o tipo padrão dele também é Record<string, any>)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

let client: Sql | null = null;

/** Conexão com o Neon (HTTP, funciona em servidor e serverless). Null se DATABASE_URL não existir. */
export function db() {
  if (!process.env.DATABASE_URL) return null;
  client ??= neon(process.env.DATABASE_URL);
  return client;
}

/**
 * Roda as consultas de uma empresa numa única transação, com `app.company_id` definido antes de tudo
 * (é o que as políticas RLS da migração 003 leem). As consultas ainda filtram `company_id` explicitamente:
 * o filtro é a primeira barreira e o RLS a segunda. Devolve o resultado de cada consulta, na ordem.
 */
export async function tenantTx(
  sql: Sql,
  companyId: string,
  build: (sql: Sql) => NeonQueryPromise<false, false>[],
): Promise<Row[][]> {
  if (!companyId) throw new Error("tenantTx sem empresa");
  const queries = build(sql);
  const results = (await sql.transaction([sql`select set_config('app.company_id', ${companyId}, true)`, ...queries])) as unknown as Row[][];
  return results.slice(1);
}
