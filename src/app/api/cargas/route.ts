import { authorizeApi } from "@/server/auth/session";
import { ORIGIN_COORDS } from "@/lib/demo-data";
import { db, tenantTx } from "@/server/db";
import { geocode, optimize, routeInOrder } from "@/server/routing";
import { LoadBody } from "@/lib/schemas";

/** Erro do Postgres usado pela guarda de reserva (divisão por zero) para abortar a transação. */
const RESERVATION_FAILED = "22012";

/** "Av. X, 100, Sorocaba, SP" → "Sorocaba · SP" */
function cityOf(address: string) {
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2 && /^[A-Z]{2}$/.test(parts[parts.length - 1])) return `${parts[parts.length - 2]} · ${parts[parts.length - 1]}`;
  return parts[parts.length - 1] ?? address;
}

/**
 * POST /api/cargas — cria a carga validada: traça a rota pela estrada no servidor (a fonte da
 * verdade), grava carga, paradas e traçado, e marca os pedidos do ORION como "em carga".
 */
export async function POST(req: Request) {
  const auth = await authorizeApi("load.create");
  if (auth instanceof Response) return auth;
  const sql = db();
  if (!sql) return Response.json({ error: "Banco não configurado (DATABASE_URL)." }, { status: 503 });
  const parsed = LoadBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Dados da carga inválidos." }, { status: 400 });
  const { departure, stops, vehiclePlate } = parsed.data;
  // toda leitura/escrita é da empresa da sessão: filtro explícito + app.company_id para o RLS
  const cid = auth.companyId;

  try {
    // pedidos do ORION: precisam existir e estar livres
    const codes = [...new Set(stops.map((s) => s.shipment).filter((c): c is string => !!c))];
    const ships = codes.length
      ? (await tenantTx(sql, cid, (q) => [q`select * from tms.shipments where company_id = ${cid} and order_code = any(${codes})`]))[0]
      : [];
    const busy = ships.filter((s) => s.status !== "ready");
    if (busy.length) {
      return Response.json(
        { error: `Pedido ${busy.map((s) => s.order_code).join(", ")} não está pronto para carregar (aguardando conferência ou já em outra carga).` },
        { status: 409 },
      );
    }
    if (ships.length !== codes.length) return Response.json({ error: "Algum pedido não foi encontrado." }, { status: 404 });

    // veículo: precisa existir, estar disponível e comportar o peso/volume dos pedidos (422)
    const vehicle = vehiclePlate
      ? ((await tenantTx(sql, cid, (q) => [q`select * from tms.vehicles where company_id = ${cid} and plate = ${vehiclePlate}`]))[0][0] ?? null)
      : null;
    if (vehiclePlate && !vehicle) return Response.json({ error: "Veículo não encontrado." }, { status: 422 });
    const totals = ships.reduce(
      (t, s) => ({ kg: t.kg + Number(s.weight_kg ?? 0), m3: t.m3 + Number(s.volume_m3 ?? 0), nf: t.nf + Number(s.invoice_value ?? 0) }),
      { kg: 0, m3: 0, nf: 0 },
    );
    if (vehicle) {
      if (vehicle.status !== "available") return Response.json({ error: `Veículo ${vehicle.plate} não está disponível.` }, { status: 422 });
      if (totals.kg > Number(vehicle.capacity_kg) || totals.m3 > Number(vehicle.capacity_m3)) {
        return Response.json({ error: `Os pedidos excedem a capacidade do veículo ${vehicle.plate}.` }, { status: 422 });
      }
    }

    const pts: [number, number][] = [];
    for (const s of stops) {
      const at = s.at ?? (await geocode(s.address))?.at;
      if (!at) return Response.json({ error: `Endereço não encontrado: ${s.address}` }, { status: 422 });
      pts.push(at);
    }
    const route = parsed.data.optimize
      ? await optimize(ORIGIN_COORDS, pts, stops.map((s) => ({ window: s.window ?? null, serviceMin: s.serviceMin })), departure)
      : await routeInOrder(ORIGIN_COORDS, pts);
    const ordered = route.order.map((i) => ({ stop: stops[i], at: pts[i], ship: ships.find((x) => x.order_code === stops[i].shipment) }));

    // contador de código por empresa (tms.company_counters, migração 003)
    const [[{ n }]] = await tenantTx(sql, cid, (q) => [
      q`insert into tms.company_counters (company_id, name, value) values (${cid}, 'load_code', 2423)
        on conflict (company_id, name) do update set value = tms.company_counters.value + 1
        returning value::int as n`,
    ]);
    const code = `CG-${String(n).padStart(5, "0")}`;
    const last = ordered[ordered.length - 1];
    const geometry = { coords: route.coords, stopIdx: route.stopIdx, legs: route.legs, km: Math.round(route.km), min: route.min };

    await tenantTx(sql, cid, (sql) => [
      sql`insert into tms.loads (company_id, code, origin, destination, km, departure, status, vehicle_plate, carrier_id, dock, wave, weight_kg, volume_m3, invoice_value, freight, route)
          values (${cid}, ${code}, 'CD Guarulhos · SP', ${cityOf(last.stop.address)}, ${route.km}, ${departure}, 'planned', ${vehicle?.plate ?? null},
                  ${vehicle?.carrier_id ?? "own"}, 'D-01', ${ordered.find((o) => o.ship)?.ship?.wave ?? ""}, ${totals.kg}, ${totals.m3}, ${totals.nf}, 0, ${JSON.stringify(geometry)})`,
      ...ordered.map(
        (o, k) =>
          sql`insert into tms.load_stops (company_id, load_code, seq, customer, city, address, "window", invoice, volumes, weight_kg, status, lat, lng)
              values (${cid}, ${code}, ${k + 1}, ${o.stop.customer}, ${o.ship?.city ?? cityOf(o.stop.address)}, ${o.stop.address},
                      ${o.stop.window ? `${o.stop.window[0].replace(":00", "h")}–${o.stop.window[1].replace(":00", "h")}` : "sem janela"},
                      '', ${o.ship?.volumes ?? 0}, ${o.ship?.weight_kg ?? 0}, 'pending', ${o.at[0]}, ${o.at[1]})`,
      ),
      // Reserva atômica: só pega pedidos ainda 'ready'. A transação HTTP do Neon não permite lógica
      // condicional entre comandos, então a guarda abaixo divide por zero (SQLSTATE 22012) quando
      // menos pedidos que o esperado foram reservados, abortando tudo (rollback) → 409.
      sql`update tms.shipments set status = 'assigned', load_code = ${code} where company_id = ${cid} and order_code = any(${codes}) and status = 'ready'`,
      sql`select 1 / (case when (select count(*) from tms.shipments where company_id = ${cid} and load_code = ${code} and status = 'assigned') = ${codes.length} then 1 else 0 end)`,
    ]);

    return Response.json({ code, km: route.km, stops: ordered.length }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string } | null)?.code === RESERVATION_FAILED) {
      return Response.json({ error: "Algum pedido acabou de entrar em outra carga. Atualize a lista e tente de novo." }, { status: 409 });
    }
    console.error("[api/cargas] falha ao criar a carga", e);
    return Response.json({ error: "Falha ao criar a carga." }, { status: 500 });
  }
}
