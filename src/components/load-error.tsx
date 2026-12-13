"use client";

import { RefreshCw } from "lucide-react";
import { LoadBody } from "@/lib/schemas";
import { Button } from "./ui";

/** Erro de criação de carga já traduzido para quem opera. */
export type LoadError = {
  kind: "reserved" | "vehicle" | "invalid" | "server" | "offline";
  title: string;
  message: string;
  /** Campos com problema (400), já em português. */
  fields?: string[];
};

const FIELD: Record<string, string> = {
  departure: "Saída do CD",
  vehiclePlate: "Veículo",
  optimize: "Modo de rota",
  stops: "Paradas",
  shipment: "pedido",
  customer: "cliente",
  address: "endereço",
  at: "coordenada",
  window: "janela de atendimento",
  serviceMin: "tempo de atendimento",
};

/** ["stops", 2, "address"] → "Parada 3: endereço" */
function fieldLabel(path: ReadonlyArray<PropertyKey>): string {
  if (path[0] === "stops" && typeof path[1] === "number") {
    const rest = path.slice(2).find((p): p is string => typeof p === "string");
    return `Parada ${path[1] + 1}${rest ? `: ${FIELD[rest] ?? rest}` : ""}`;
  }
  const key = path.find((p): p is string => typeof p === "string");
  return key ? (FIELD[key] ?? key) : "Dados da carga";
}

type Issue = { path: ReadonlyArray<PropertyKey>; message: string };

function issuesToFields(issues: Issue[]) {
  return [...new Set(issues.map((i) => `${fieldLabel(i.path)} — ${i.message}`))];
}

/**
 * Confere o corpo com o mesmo esquema do servidor antes de enviar.
 * Devolve o erro pronto (400 local) ou null se estiver tudo certo.
 */
export function checkLoadBody(body: unknown): LoadError | null {
  const r = LoadBody.safeParse(body);
  if (r.success) return null;
  return {
    kind: "invalid",
    title: "Confira os dados da carga",
    message: "Corrija os campos abaixo e tente de novo.",
    fields: issuesToFields(r.error.issues),
  };
}

/** Lê campos que o servidor mandar no 400 (issues do zod, lista ou mapa campo → mensagem). */
function serverFields(json: Record<string, unknown>): string[] | undefined {
  const raw = json.issues ?? json.fields ?? json.details;
  if (Array.isArray(raw)) {
    return raw
      .map((x) => {
        if (typeof x === "string") return x;
        if (x && typeof x === "object" && "message" in x) {
          const i = x as { path?: unknown; message: unknown };
          const path = Array.isArray(i.path) ? i.path : typeof i.path === "string" ? i.path.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [];
          return `${fieldLabel(path)} — ${String(i.message)}`;
        }
        return null;
      })
      .filter((x): x is string => !!x);
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([k, v]) => `${fieldLabel(k.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)))} — ${Array.isArray(v) ? v.join("; ") : String(v)}`);
  }
  return undefined;
}

/** Traduz a resposta de POST /api/cargas. `body` é o que foi enviado (para listar campos no 400). */
export function loadErrorFrom(status: number, json: unknown, body?: unknown): LoadError {
  const j = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const said = typeof j.error === "string" ? j.error : null;
  if (status === 409 || status === 404) {
    return {
      kind: "reserved",
      title: "Pedido já reservado",
      message: `${said ?? "Algum pedido já está em outra carga."} Recarregue a seleção para ver só os pedidos livres.`,
    };
  }
  if (status === 422) {
    const address = said?.startsWith("Endereço");
    return {
      kind: "vehicle",
      title: address ? "Endereço não encontrado" : "Veículo não serve para esta carga",
      message: `${said ?? "O veículo está indisponível ou acima da capacidade."} ${address ? "Confira rua, número e cidade." : "Escolha outro veículo ou tire pedidos da seleção."}`,
    };
  }
  if (status === 400) {
    const fields = serverFields(j) ?? (body !== undefined ? checkLoadBody(body)?.fields : undefined);
    return { kind: "invalid", title: "Dados inválidos", message: said ?? "O servidor recusou os dados da carga.", fields: fields?.length ? fields : undefined };
  }
  if (status === 401 || status === 403) {
    return { kind: "server", title: "Sem permissão", message: said ?? "Seu perfil não pode criar cargas. Entre de novo ou fale com o gestor." };
  }
  return {
    kind: "server",
    title: "Não foi possível criar a carga",
    message: `Falha no servidor${status ? ` (${status})` : ""}. Nada foi gravado; tente de novo em instantes.`,
  };
}

export const offlineLoadError: LoadError = {
  kind: "offline",
  title: "Sem conexão com o servidor",
  message: "Nada foi gravado. Confira a rede e tente de novo.",
};

/** Alerta de erro da criação de carga, com a ação certa para cada caso. */
export function LoadErrorAlert({ error, onReload, className }: { error: LoadError; onReload?: () => void; className?: string }) {
  return (
    <div role="alert" className={`grid gap-2 rounded-md bg-crit-bg px-3 py-2.5 text-sm text-crit-fg ${className ?? ""}`}>
      <p className="font-semibold">{error.title}</p>
      <p>{error.message}</p>
      {error.fields?.length ? (
        <ul className="list-disc space-y-0.5 pl-5">
          {error.fields.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
      {error.kind === "reserved" && onReload ? (
        <Button type="button" size="sm" variant="secondary" className="justify-self-start" onClick={onReload}>
          <RefreshCw className="size-3.5" aria-hidden />
          Recarregar seleção
        </Button>
      ) : null}
    </div>
  );
}
