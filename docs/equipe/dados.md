# Dados e banco: revisão e propostas

## Diagnóstico
- `getStore()` (`src/server/store.ts`) dispara **9 `select *` em toda renderização**, sem filtro, sem paginação, sem cache. Cada aba chama `getStore()` e usa uma fração. `loads.route` (traçado jsonb com milhares de coordenadas) vem em toda listagem: é o maior custo de rede.
- O layout e a página chamam separadamente: sem `cache()`, a mesma requisição pode repetir as 9 queries.
- Helpers `carrierName`, `loadByCode` fazem `find` linear (ok em demo, ruim em volume).
- Índices: só PKs + `loads_status_idx`. Faltam FKs indexadas (`loads.vehicle_plate`, `driver_id`, `carrier_id`, `shipments.load_code`, `incidents.load_code`).
- `loads.departure`, `incidents.opened`, `load_stops.window/time` são `text`: impossível filtrar por período no banco. Migrar para `timestamptz`/`tstzrange`.
- `delivery_stats` é agregado manual; deveria ser derivado das baixas (view materializada).
- Posição atual em `loads.vehicle_position` jsonb: sem histórico e cada update reescreve a linha inteira (inclusive o jsonb do traçado → bloat/TOAST).

## Propostas (ordem de ganho)
1. **Quebrar o store em funções por caso de uso** em `src/server/data/*`, cada uma com colunas explícitas e `company_id`:
   `listLoads({companyId, status?, from?, to?, cursor?, limit=50})`, `getLoad(companyId, code)` (única que traz `route`), `listReadyShipments`, `dashboardKpis` (agregado em SQL: `count(*) filter (where ...)`), `listOpenIncidents`, `listCarriers` etc.
2. **`React.cache()`** em cada função (dedup por requisição; layout+página compartilham). Cadastros pouco voláteis (carriers, freight_tables, vehicles) podem usar `"use cache"`/`unstable_cache` com tag `company:<id>:carriers` e `revalidateTag` nas mutações. Operação viva (cargas, rastreio) sem cache entre requisições.
3. **Paginação por cursor (keyset)**: `where company_id=$1 and (created_at, code) < ($2,$3) order by created_at desc, code desc limit 51`. Evitar `offset`. Contagem total só quando a UI precisar (painel usa agregado).
4. **Índices** (após 003 com company_id à frente):
   ```sql
   create index on tms.loads (company_id, status, departure_at);
   create index on tms.loads (company_id, created_at desc, code desc);
   create index on tms.loads (company_id, vehicle_plate) where status in ('loading','in_transit','at_risk','incident');
   create index on tms.loads (company_id, driver_id)     where status in ('loading','in_transit','at_risk','incident');
   create index on tms.shipments (company_id, status, deadline) ; -- embarques prontos
   create index on tms.shipments (company_id, load_code);
   create index on tms.incidents (company_id, status, opened_at desc);
   create index on tms.load_stops (company_id, status) where status in ('pending','at_risk');
   ```
5. **Tirar `route` da tabela quente**: `tms.load_routes(company_id, load_code, geometry jsonb ou polyline text, km, min)`; listagem nunca lê. Polyline codificada reduz ~5–10x.
6. Mapa do rastreio: endpoint leve `GET /api/rastreio/posicoes` devolvendo só `{code, lat, lng, at, status}` das cargas em viagem, com polling 30 s ou SSE.

## Modelo de eventos de rastreio (escala)
Volume de referência: 500 veículos × 1 posição/30 s × 12 h ≈ 720 mil linhas/dia (~260 M/ano).

```sql
create table tms.vehicle_positions (
  company_id  uuid        not null,
  load_code   text,                     -- null fora de viagem (idealmente não coletar)
  vehicle_plate text      not null,
  recorded_at timestamptz not null,     -- hora do dispositivo
  received_at timestamptz not null default now(),
  lat double precision not null, lng double precision not null,
  speed_kmh real, heading smallint, accuracy_m real,
  source text not null default 'app',   -- app | tracker | manual
  primary key (company_id, vehicle_plate, recorded_at)   -- idempotência de reenvio
) partition by range (recorded_at);
-- partições mensais (pg_partman ou job), BRIN em recorded_at, btree (company_id, load_code, recorded_at)
create index on tms.vehicle_positions using brin (recorded_at);

create table tms.vehicle_last_position (    -- 1 linha por veículo, alimenta o mapa
  company_id uuid, vehicle_plate text, load_code text,
  recorded_at timestamptz, lat double precision, lng double precision, speed_kmh real,
  primary key (company_id, vehicle_plate)
);

create table tms.tracking_events (           -- eventos de negócio derivados
  id bigserial primary key, company_id uuid not null, load_code text not null, stop_seq int,
  kind text not null check (kind in ('departed','arrived_stop','left_stop','delivered','unplanned_stop','route_deviation','eta_changed','incident')),
  at timestamptz not null, payload jsonb not null default '{}'
);
create index on tms.tracking_events (company_id, load_code, at);
```
- Ingestão: `POST /api/posicoes` em lote (até 100 pontos), autenticado por token de dispositivo; `insert ... on conflict do nothing` + `upsert` em `vehicle_last_position` só se `recorded_at` for mais novo.
- Retenção: dropar partições > 180 dias (alinhado à LGPD em seguranca.md); antes, gerar trilha simplificada (Douglas-Peucker) por carga para histórico.
- PostGIS opcional (`geography(Point)`) quando houver geocerca/desvio no banco; até lá, cálculo na aplicação (`src/lib/geo.ts`).
- Se passar de ~5 k veículos: considerar TimescaleDB (não disponível em todos os planos Neon) ou fila (ingestão assíncrona).

## Neon/driver
- Driver HTTP: uma ida por query; `Promise.all` já paraleliza. Para RLS ou transações multi-passo, `sql.transaction([...])`.
- Usar o endpoint pooled; região do Neon igual à da Vercel.
