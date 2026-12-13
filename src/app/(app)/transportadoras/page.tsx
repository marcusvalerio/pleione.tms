import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ListFilters, matches } from "@/components/list-filters";
import { getStore } from "@/server/store";
import { brl, num } from "@/lib/format";

export const metadata = { title: "Transportadoras" };

const KINDS = [
  { key: "", label: "Todas" },
  { key: "own", label: "Própria" },
  { key: "third", label: "Terceiros" },
];

export default async function Transportadoras({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { CARRIERS } = await getStore();
  const { status, q } = await searchParams;
  const term = q?.trim().toLowerCase();
  const rows = CARRIERS.filter((c) => !status || (status === "own" ? c.kind === "own" : c.kind !== "own")).filter((c) =>
    matches(term, [c.name, c.cnpj, c.rntrc, c.regions]),
  );
  return (
    <>
      <PageHeader eyebrow="cadastros" title="Transportadoras" description="Frota própria e terceiros, com nível de serviço e custo dos últimos 30 dias." />
      <ListFilters basePath="/transportadoras" filters={KINDS} status={status} q={q} placeholder="Nome, CNPJ, RNTRC ou região" />
      <Card>
        {rows.length ? (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Transportadora</th>
                <th>CNPJ</th>
                <th>RNTRC</th>
                <th>Regiões</th>
                <th className="num">Cargas 30d</th>
                <th className="num">Custo/kg</th>
                <th className="num">OTIF</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="text-fg">{c.name}</span> {c.kind === "own" ? <Badge tone="info">Própria</Badge> : null}
                  </td>
                  <td className="code">{c.cnpj}</td>
                  <td className="code">{c.rntrc}</td>
                  <td>{c.regions}</td>
                  <td className="num">{c.loads30d}</td>
                  <td className="num code">{brl(c.costPerKg)}</td>
                  <td className="num">
                    <Badge tone={c.otif >= 95 ? "success" : c.otif >= 93 ? "warning" : "danger"}>{num(c.otif)}%</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        ) : (
          <EmptyState title="Nenhuma transportadora encontrada" description="Mude o filtro ou a busca." />
        )}
      </Card>
    </>
  );
}
