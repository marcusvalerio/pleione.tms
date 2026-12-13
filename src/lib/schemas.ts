import { z } from "zod";

/** Horário "HH:MM" entre 00:00 e 23:59. */
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (use HH:MM).");

/** Janela de atendimento: início estritamente antes do fim. */
export const timeWindow = z.tuple([hhmm, hhmm]).refine(([a, b]) => a < b, "A janela precisa começar antes de terminar.");

/** [lat, lng] com faixas válidas. */
export const latLng = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);

export const LIMITS = { code: 40, customer: 160, address: 300, id: 64, plate: 10 } as const;

const stopBase = {
  address: z.string().trim().min(5).max(LIMITS.address),
  /** Coordenada já conhecida (ex.: pino ajustado à mão); pula a geocodificação. */
  at: latLng.optional(),
  window: timeWindow.nullable().optional(),
  serviceMin: z.number().min(0).max(240).default(20),
};

export const RouteStop = z.object({ id: z.string().min(1).max(LIMITS.id), ...stopBase });
export const LoadStop = z.object({
  shipment: z.string().trim().min(1).max(LIMITS.code).optional(),
  customer: z.string().trim().min(1).max(LIMITS.customer),
  ...stopBase,
});

export const RoutePlanBody = z.object({
  mode: z.enum(["optimize", "keep"]),
  departure: hhmm.default("06:00"),
  stops: z.array(RouteStop).min(1).max(25),
});

export const LoadBody = z.object({
  departure: hhmm.default("06:00"),
  /** true: o servidor escolhe a ordem (respeitando janelas). false: usa a ordem enviada (a que o usuário validou). */
  optimize: z.boolean().default(false),
  vehiclePlate: z.string().trim().min(1).max(LIMITS.plate).nullable().optional(),
  stops: z.array(LoadStop).min(1).max(25),
});
export type LoadBody = z.infer<typeof LoadBody>;
