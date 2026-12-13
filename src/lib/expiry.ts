/** Situação de um prazo (CNH, manutenção) em relação a hoje. Calculado no servidor. */
export type Expiry = { state: "expired" | "soon" | "ok"; days: number };

const DAY = 86_400_000;

export function expiryOf(isoDate: string, today: Date = new Date(), warnDays = 30): Expiry {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`) - start) / DAY);
  return { state: days < 0 ? "expired" : days <= warnDays ? "soon" : "ok", days };
}

/** Texto curto que acompanha a cor (acessível para quem não distingue cores). */
export function expiryText(e: Expiry, what: string): string | null {
  if (e.state === "expired") return `${what} vencida há ${-e.days} ${-e.days === 1 ? "dia" : "dias"}`;
  if (e.state === "soon") return e.days === 0 ? `${what} vence hoje` : `${what} vence em ${e.days} ${e.days === 1 ? "dia" : "dias"}`;
  return null;
}
