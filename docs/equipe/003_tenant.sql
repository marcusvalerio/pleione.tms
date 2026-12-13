-- PLEIONE TMS · 003 · isolamento por empresa (RASCUNHO: revisar antes de aplicar)
-- Estratégia: adiciona company_id, faz backfill para a empresa existente, troca PKs/FKs para compostas.
-- Pré-requisito: existir exatamente uma empresa a receber os dados atuais (a de demo ou a do cliente piloto).
begin;

do $$
declare n int;
begin
  select count(*) into n from tms.companies;
  if n = 0 then
    insert into tms.companies (name, document, is_demo) values ('MetalSupply Componentes', '12345678000190', true);
  elsif n > 1 and current_setting('tms.backfill_company', true) is null then
    raise exception 'Mais de uma empresa: defina set tms.backfill_company = ''<uuid>'' antes de rodar';
  end if;
end $$;

create temporary table _bf on commit drop as
select coalesce(nullif(current_setting('tms.backfill_company', true), '')::uuid,
                (select id from tms.companies order by created_at limit 1)) as company_id;

-- 1) colunas + backfill
do $$
declare t text;
begin
  foreach t in array array['carriers','vehicles','drivers','freight_tables','loads','load_stops','shipments','incidents','delivery_stats'] loop
    execute format('alter table tms.%I add column company_id uuid references tms.companies(id)', t);
    execute format('update tms.%I set company_id = (select company_id from _bf)', t);
    execute format('alter table tms.%I alter column company_id set not null', t);
  end loop;
end $$;

-- 2) derruba FKs antigas (nomes padrão do Postgres)
alter table tms.vehicles   drop constraint vehicles_carrier_id_fkey;
alter table tms.drivers    drop constraint drivers_carrier_id_fkey;
alter table tms.loads      drop constraint loads_vehicle_plate_fkey,
                           drop constraint loads_driver_id_fkey,
                           drop constraint loads_carrier_id_fkey;
alter table tms.load_stops drop constraint load_stops_load_code_fkey;
alter table tms.shipments  drop constraint shipments_load_code_fkey;

-- 3) PKs compostas
alter table tms.carriers       drop constraint carriers_pkey,       add primary key (company_id, id);
alter table tms.vehicles       drop constraint vehicles_pkey,       add primary key (company_id, plate);
alter table tms.drivers        drop constraint drivers_pkey,        add primary key (company_id, id);
alter table tms.freight_tables drop constraint freight_tables_pkey, add primary key (company_id, id);
alter table tms.loads          drop constraint loads_pkey,          add primary key (company_id, code);
alter table tms.load_stops     drop constraint load_stops_pkey,     add primary key (company_id, load_code, seq);
alter table tms.shipments      drop constraint shipments_pkey,      add primary key (company_id, order_code);
alter table tms.incidents      drop constraint incidents_pkey,      add primary key (company_id, id);
alter table tms.delivery_stats drop constraint delivery_stats_pkey, add primary key (company_id, day);

-- 4) FKs compostas (impedem referência cruzada entre empresas)
alter table tms.vehicles   add foreign key (company_id, carrier_id) references tms.carriers (company_id, id);
alter table tms.drivers    add foreign key (company_id, carrier_id) references tms.carriers (company_id, id);
alter table tms.loads      add foreign key (company_id, carrier_id) references tms.carriers (company_id, id),
                           add foreign key (company_id, vehicle_plate) references tms.vehicles (company_id, plate),
                           add foreign key (company_id, driver_id) references tms.drivers (company_id, id);
alter table tms.load_stops add foreign key (company_id, load_code) references tms.loads (company_id, code) on delete cascade;
alter table tms.shipments  add foreign key (company_id, load_code) references tms.loads (company_id, code);
alter table tms.incidents  add foreign key (company_id, load_code) references tms.loads (company_id, code);
-- (incidents.load_code não tinha FK; se houver órfãos, o comando acima falha: limpar antes)

-- 5) índices de acesso por empresa
drop index if exists tms.loads_status_idx;
create index loads_company_status_idx    on tms.loads (company_id, status);
create index shipments_company_status_idx on tms.shipments (company_id, status, deadline);
create index incidents_company_status_idx on tms.incidents (company_id, status);

-- 6) contador de código de carga por empresa (substitui load_code_seq)
create table tms.company_counters (
  company_id uuid not null references tms.companies(id),
  name       text not null,
  value      bigint not null,
  primary key (company_id, name)
);
insert into tms.company_counters
select company_id, 'load_code', greatest(2422, coalesce(max(nullif(regexp_replace(code, '\D', '', 'g'), '')::bigint), 0))
from tms.loads group by company_id;
-- uso: update tms.company_counters set value = value + 1 where company_id=$1 and name='load_code' returning value;

-- 7) sessões revogáveis
create table tms.sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references tms.users(id),
  company_id   uuid not null references tms.companies(id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  last_seen_at timestamptz,
  ip           inet,
  user_agent   text
);
create index sessions_user_active_idx on tms.sessions (user_id) where revoked_at is null;

-- 8) RLS (opcional; só liga de fato se o app usar uma role sem BYPASSRLS e setar app.company_id)
do $$
declare t text;
begin
  foreach t in array array['carriers','vehicles','drivers','freight_tables','loads','load_stops','shipments','incidents','delivery_stats','audit_log'] loop
    execute format('alter table tms.%I enable row level security', t);
    execute format($p$create policy tenant_isolation on tms.%I
      using (company_id = nullif(current_setting('app.company_id', true), '')::uuid)
      with check (company_id = nullif(current_setting('app.company_id', true), '')::uuid)$p$, t);
  end loop;
end $$;
-- Dono da tabela ignora RLS: o app deve conectar com role distinta, ex.:
-- create role tms_app login password '...'; grant usage on schema tms to tms_app;
-- grant select, insert, update, delete on all tables in schema tms to tms_app;
-- Para migrações/seed, usar a role dona (ou alter table ... force row level security só depois de testar).

commit;
