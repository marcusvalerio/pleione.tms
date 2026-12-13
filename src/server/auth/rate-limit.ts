/**
 * Limite de tentativas de login em memória (por instância do servidor; sem coluna no banco).
 * Janela fixa: até `max` falhas em `windowMs` por chave (e-mail + IP).
 */
export function createLoginLimiter({ max = 5, windowMs = 15 * 60 * 1000, maxKeys = 10_000 } = {}) {
  const fails = new Map<string, { count: number; resetAt: number }>();
  const live = (key: string, now: number) => {
    const e = fails.get(key);
    if (e && e.resetAt <= now) {
      fails.delete(key);
      return undefined;
    }
    return e;
  };
  return {
    /** Minutos até liberar, ou 0 se pode tentar. */
    blockedFor(key: string, now = Date.now()): number {
      const e = live(key, now);
      return e && e.count >= max ? Math.ceil((e.resetAt - now) / 60_000) : 0;
    },
    fail(key: string, now = Date.now()) {
      const e = live(key, now);
      if (e) e.count++;
      else {
        if (fails.size >= maxKeys) fails.delete(fails.keys().next().value!);
        fails.set(key, { count: 1, resetAt: now + windowMs });
      }
    },
    reset(key: string) {
      fails.delete(key);
    },
  };
}

export const loginLimiter = createLoginLimiter();
