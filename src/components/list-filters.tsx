import Link from "next/link";
import { cn } from "@/components/ui";

/** Busca (?q=) e abas de situação (?status=), no mesmo padrão da lista de cargas. Sem JS no cliente. */
export function ListFilters({
  basePath,
  filters,
  status,
  q,
  placeholder,
}: {
  basePath: string;
  filters: { key: string; label: string }[];
  status?: string;
  q?: string;
  placeholder: string;
}) {
  const href = (s: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q?.trim()) p.set("q", q.trim());
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por situação">
        {filters.map((f) => {
          const active = (status ?? "") === f.key;
          return (
            <Link
              key={f.key}
              href={href(f.key)}
              role="tab"
              aria-selected={active}
              className={cn("rounded-pill border px-3 py-1 text-xs", active ? "border-fg bg-fg text-canvas" : "border-line-strong bg-surface text-fg-2 hover:bg-subtle")}
            >
              {f.label}
            </Link>
          );
        })}
      </div>
      <form action={basePath} method="get" role="search" className="ml-auto">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <label className="sr-only" htmlFor="list-q">
          Buscar
        </label>
        <input
          id="list-q"
          type="search"
          name="q"
          defaultValue={q ?? ""}
          maxLength={80}
          placeholder={placeholder}
          className="w-56 rounded-pill border border-line-strong bg-surface px-3 py-1 text-xs text-fg placeholder:text-muted"
        />
      </form>
    </div>
  );
}

export const matches = (term: string | undefined, values: (string | null | undefined)[]) =>
  !term || values.some((v) => (v ?? "").toLowerCase().includes(term));
