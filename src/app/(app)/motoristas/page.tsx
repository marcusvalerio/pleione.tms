import { Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ListFilters, matches } from "@/components/list-filters";
import { STATUS } from "@/lib/labels";
import { expiryOf, expiryText } from "@/lib/expiry";
import { getStore } from "@/server/store";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Motoristas" };

export default async function Motoristas({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { DRIVERS, carrierName } = await getStore();
  const { status, q } = await searchParams;
  const term = q?.trim().toLowerCase();
  const today = new Date();
  const rows = DRIVERS.filter((d) => !status || d.status === status)
    .filter((d) => matches(term, [d.name, d.phone, d.cnh, carrierName(d.carrierId)]))
    .map((d) => ({ d, cnh: expiryOf(d.cnhValid, today) }));
  const filters = [{ key: "", label: "Todos" }, ...Object.entries(STATUS.driver).map(([key, x]) => ({ key, label: x.label }))];
  return (
    <>
      <PageHeader eyebrow="cadastros" title="Motoristas" description="Habilitação, validade da CNH e situação de jornada." />
      <ListFilters basePath="/motoristas" filters={filters} status={status} q={q} placeholder="Nome, telefone ou transportadora" />
      <Card>
        {rows.length ? (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Motorista</th>
                <th>Transportadora</th>
                <th>CNH</th>
                <th>Validade</th>
                <th>Telefone</th>
                <th className="num">Entregas 30d</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ d, cnh }) => (
                <tr key={d.id}>
                  <td className="text-fg">{d.name}</td>
                  <td>{carrierName(d.carrierId)}</td>
                  <td className="code">{d.cnh}</td>
                  <td>
                    <span className="code">{fmtDate(d.cnhValid)}</span>
                    {cnh.state !== "ok" ? (
                      <span className="ml-2">
                        <Badge tone={cnh.state === "expired" ? "danger" : "warning"}>{expiryText(cnh, "CNH")}</Badge>
                      </span>
                    ) : null}
                  </td>
                  <td className="code">{d.phone}</td>
                  <td className="num">{d.deliveries30d}</td>
                  <td>
                    <StatusBadge kind="driver" status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        ) : (
          <EmptyState title="Nenhum motorista encontrado" description="Mude o filtro ou a busca." />
        )}
      </Card>
    </>
  );
}
