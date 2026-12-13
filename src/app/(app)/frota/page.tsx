import { Badge, Card, EmptyState, PageHeader, Plate, StatusBadge } from "@/components/ui";
import { ListFilters, matches } from "@/components/list-filters";
import { STATUS } from "@/lib/labels";
import { expiryOf, expiryText } from "@/lib/expiry";
import { getStore } from "@/server/store";
import { fmtDate, num } from "@/lib/format";

export const metadata = { title: "Frota" };

export default async function Frota({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { VEHICLES, carrierName } = await getStore();
  const { status, q } = await searchParams;
  const term = q?.trim().toLowerCase();
  const today = new Date();
  const rows = VEHICLES.filter((v) => !status || v.status === status)
    .filter((v) => matches(term, [v.plate, v.type, carrierName(v.carrierId)]))
    .map((v) => ({ v, maint: expiryOf(v.nextMaintenance, today) }));
  const filters = [{ key: "", label: "Todos" }, ...Object.entries(STATUS.vehicle).map(([key, x]) => ({ key, label: x.label }))];
  return (
    <>
      <PageHeader eyebrow="cadastros" title="Frota" description="Veículos próprios e de terceiros habilitados, com capacidade e próxima manutenção." />
      <ListFilters basePath="/frota" filters={filters} status={status} q={q} placeholder="Placa, tipo ou transportadora" />
      {rows.length ? (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ v, maint }) => (
          <Card key={v.plate} className="grid gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <Plate plate={v.plate} />
              <StatusBadge kind="vehicle" status={v.status} />
            </div>
            <div>
              <p className="font-display text-xl text-fg">{v.type}</p>
              <p className="text-xs text-muted">
                {carrierName(v.carrierId)} · {v.year}
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
              <div>
                <dt className="text-muted">Peso</dt>
                <dd className="font-mono text-fg">{num(v.capacityKg / 1000)} t</dd>
              </div>
              <div>
                <dt className="text-muted">Volume</dt>
                <dd className="font-mono text-fg">{v.capacityM3} m³</dd>
              </div>
              <div>
                <dt className="text-muted">Manutenção</dt>
                <dd className={maint.state === "ok" ? "font-mono text-fg" : "font-mono font-semibold text-fg"}>{fmtDate(v.nextMaintenance)}</dd>
              </div>
            </dl>
            {maint.state !== "ok" ? (
              <Badge tone={maint.state === "expired" ? "danger" : "warning"}>{expiryText(maint, "Manutenção")}</Badge>
            ) : null}
          </Card>
        ))}
      </div>
      ) : (
        <Card>
          <EmptyState title="Nenhum veículo encontrado" description="Mude o filtro ou a busca." />
        </Card>
      )}
    </>
  );
}
