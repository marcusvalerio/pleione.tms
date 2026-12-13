-- PLEIONE TMS · 004 · isolamento por empresa (multiempresa), sessões revogáveis e RLS
--
-- Idempotente: pode rodar de novo sem efeito. Roda dentro da transação de scripts/db.ts (sem begin/commit aqui).
-- Backfill: os dados operacionais existentes vão para a única empresa cadastrada. Com mais de uma empresa,
-- rode antes, na mesma sessão:  set tms.backfill_company = '<uuid>';
--
-- RLS é a SEGUNDA barreira (a primeira é o filtro company_id em todo SQL do app). Só vale de fato quando o app
-- conecta com uma role SEM BYPASSRLS e que NÃO seja dona das tabelas. Para ligar (rodar como dono, uma vez):
--   create role tms_app login password '<forte>' nobypassrls;
--   grant usage on schema tms to tms_app;
--   grant select, insert, update, delete on all tables in schema tms to tms_app;
--   grant usage, select on all sequences in schema tms to tms_app;
--   -> DATABASE_URL do app passa a usar tms_app; migrações/seed continuam com a role dona.
-- O app abre cada leitura/escrita de dados em sql.transaction([...]) com set_config('app.company_id', ..., true)
-- como primeira instrução (src/server/db.ts · tenantTx). Sem app.company_id, as políticas não retornam linhas.
-- users, companies e sessions ficam sem RLS: são lidas antes de se saber a empresa (login).

-- 0) empresa que recebe os dados atuais
do $$
declare n int; has_rows boolean;
begin
  select count(*) into n from tms.companies;
  select exists (select 1 from tms.carriers) or exists (select 1 from tms.loads) or exists (select 1 from tms.shipments)
         or exists (select 1 from tms.incidents) or exists (select 1 from tms.delivery_stats) or exists (select 1 from tms.freight_tables)
    into has_rows;
  if n = 0 and has_rows then
    insert into tms.companies (name, legal_name, document, is_demo)
    values ('MetalSupply Componentes', 'MetalSupply Componentes Industriais Ltda.', '12345678000190', true);
  elsif n > 1 and coalesce(current_setting('tms.backfill_company', true), '') = '' and has_rows then
    -- só exige a escolha se ainda houver linha sem empresa
    if to_regclass('tms.carriers') is not null and not exists (
         select 1 from information_schema.columns where table_schema = 'tms' and table_name = 'carriers' and column_name = 'company_id') then
      raise exception 'Mais de uma empresa: rode  set tms.backfill_company = ''<uuid>''  antes da migração';
    end if;
  end if;
end $$;

-- 1) company_id + backfill + not null + default vindo do contexto da requisição
do $$
declare t text; bf uuid;
begin
  bf := coalesce(nullif(current_setting('tms.backfill_company', true), '')::uuid,
                 (select id from tms.companies order by created_at limit 1));
  foreach t in array array['carriers','vehicles','drivers','freight_tables','loads','load_stops','shipments','incidents','delivery_stats','dispatches','load_events'] loop
    continue when to_regclass(format('tms.%I', t)) is null; -- dispatches/load_events só existem onde a 003_campo foi aplicada
    execute format('alter table tms.%I add column if not exists company_id uuid', t);
    if bf is not null then
      execute format('update tms.%I set company_id = $1 where company_id is null', t) using bf;
    end if;
    execute format('alter table tms.%I alter column company_id set not null', t);
    execute format($d$alter table tms.%I alter column company_id set default nullif(current_setting('app.company_id', true), '')::uuid$d$, t);
    if not exists (select 1 from pg_constraint where conname = t || '_company_fk') then
      execute format('alter table tms.%I add constraint %I foreign key (company_id) references tms.companies(id)', t, t || '_company_fk');
    end if;
  end loop;
end $$;

-- 2) FKs antigas (simples) saem antes da troca de PK
alter table tms.vehicles   drop constraint if exists vehicles_carrier_id_fkey;
alter table tms.drivers    drop constraint if exists drivers_carrier_id_fkey;
alter table tms.loads      drop constraint if exists loads_vehicle_plate_fkey;
alter table tms.loads      drop constraint if exists loads_driver_id_fkey;
alter table tms.loads      drop constraint if exists loads_carrier_id_fkey;
alter table tms.load_stops drop constraint if exists load_stops_load_code_fkey;
alter table tms.shipments  drop constraint if exists shipments_load_code_fkey;
alter table if exists tms.dispatches  drop constraint if exists dispatches_load_code_fkey;
alter table if exists tms.dispatches  drop constraint if exists dispatches_vehicle_plate_fkey;
alter table if exists tms.dispatches  drop constraint if exists dispatches_driver_id_fkey;
alter table if exists tms.load_events drop constraint if exists load_events_load_code_fkey;
alter table tms.users drop constraint if exists users_driver_id_fkey; -- users.driver_id vem da 003_campo

-- 3) PKs compostas (só troca se a PK atual ainda não tiver company_id)
do $$
declare r record;
begin
  for r in select * from (values
      ('carriers', 'company_id, id'), ('vehicles', 'company_id, plate'), ('drivers', 'company_id, id'),
      ('freight_tables', 'company_id, id'), ('loads', 'company_id, code'), ('load_stops', 'company_id, load_code, seq'),
      ('shipments', 'company_id, order_code'), ('incidents', 'company_id, id'), ('delivery_stats', 'company_id, day'), ('dispatches', 'company_id, load_code')) v(t, cols)
  loop
    continue when to_regclass(format('tms.%I', r.t)) is null;
    if not exists (
      select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
      where c.conrelid = format('tms.%I', r.t)::regclass and c.contype = 'p' and a.attname = 'company_id'
    ) then
      execute format('alter table tms.%I drop constraint if exists %I', r.t, r.t || '_pkey');
      execute format('alter table tms.%I add constraint %I primary key (%s)', r.t, r.t || '_pkey', r.cols);
    end if;
  end loop;
end $$;

-- 4) FKs compostas: impedem referência cruzada entre empresas
do $$
declare r record;
begin
  for r in select * from (values
      ('vehicles',   'vehicles_carrier_fk',   '(company_id, carrier_id) references tms.carriers (company_id, id)'),
      ('drivers',    'drivers_carrier_fk',    '(company_id, carrier_id) references tms.carriers (company_id, id)'),
      ('loads',      'loads_carrier_fk',      '(company_id, carrier_id) references tms.carriers (company_id, id)'),
      ('loads',      'loads_vehicle_fk',      '(company_id, vehicle_plate) references tms.vehicles (company_id, plate)'),
      ('loads',      'loads_driver_fk',       '(company_id, driver_id) references tms.drivers (company_id, id)'),
      ('load_stops', 'load_stops_load_fk',    '(company_id, load_code) references tms.loads (company_id, code) on delete cascade'),
      ('shipments',  'shipments_load_fk',     '(company_id, load_code) references tms.loads (company_id, code)'),
      ('dispatches', 'dispatches_load_fk',    '(company_id, load_code) references tms.loads (company_id, code) on delete cascade'),
      ('dispatches', 'dispatches_vehicle_fk', '(company_id, vehicle_plate) references tms.vehicles (company_id, plate)'),
      ('dispatches', 'dispatches_driver_fk',  '(company_id, driver_id) references tms.drivers (company_id, id)'),
      ('users',      'users_driver_fk',       '(company_id, driver_id) references tms.drivers (company_id, id)'),
      ('load_events','load_events_load_fk',   '(company_id, load_code) references tms.loads (company_id, code) on delete cascade')) v(t, name, def)
  loop
    continue when to_regclass(format('tms.%I', r.t)) is null;
    continue when r.name = 'users_driver_fk' and not exists (
      select 1 from information_schema.columns where table_schema = 'tms' and table_name = 'users' and column_name = 'driver_id');
    if not exists (select 1 from pg_constraint where conname = r.name) then
      execute format('alter table tms.%I add constraint %I foreign key %s', r.t, r.name, r.def);
    end if;
  end loop;
end $$;

-- incidents.load_code nunca teve FK: pode haver ocorrências órfãs. A FK entra NOT VALID (vale para linhas novas)
-- e só é validada se não houver órfãs; senão fica um aviso e a lista em tms.incidents_orphans_003 para revisão.
do $$
declare orphans int;
begin
  if not exists (select 1 from pg_constraint where conname = 'incidents_load_fk') then
    alter table tms.incidents add constraint incidents_load_fk
      foreign key (company_id, load_code) references tms.loads (company_id, code) not valid;
  end if;
  select count(*) into orphans from tms.incidents i
  where not exists (select 1 from tms.loads l where l.company_id = i.company_id and l.code = i.load_code);
  if orphans = 0 then
    alter table tms.incidents validate constraint incidents_load_fk;
  else
    create table if not exists tms.incidents_orphans_003 as select * from tms.incidents with no data;
    insert into tms.incidents_orphans_003
      select i.* from tms.incidents i
      where not exists (select 1 from tms.loads l where l.company_id = i.company_id and l.code = i.load_code)
        and not exists (select 1 from tms.incidents_orphans_003 o where o.company_id = i.company_id and o.id = i.id);
    raise notice '% ocorrência(s) sem carga: FK incidents_load_fk ficou NOT VALID. Revise tms.incidents_orphans_003, corrija/apague e rode: alter table tms.incidents validate constraint incidents_load_fk;', orphans;
  end if;
end $$;

-- 5) índices de acesso por empresa
drop index if exists tms.loads_status_idx;
create index if not exists loads_company_status_idx     on tms.loads (company_id, status);
create index if not exists shipments_company_status_idx on tms.shipments (company_id, status, deadline);
create index if not exists shipments_company_load_idx   on tms.shipments (company_id, load_code);
create index if not exists incidents_company_status_idx on tms.incidents (company_id, status);
create index if not exists incidents_company_load_idx   on tms.incidents (company_id, load_code);
create index if not exists vehicles_company_carrier_idx on tms.vehicles (company_id, carrier_id);
create index if not exists drivers_company_carrier_idx  on tms.drivers (company_id, carrier_id);

-- 6) código de carga por empresa (substitui tms.load_code_seq, que fica só por compatibilidade)
create table if not exists tms.company_counters (
  company_id uuid not null references tms.companies(id) default nullif(current_setting('app.company_id', true), '')::uuid,
  name       text not null,
  value      bigint not null,
  primary key (company_id, name)
);
insert into tms.company_counters (company_id, name, value)
select company_id, 'load_code', greatest(2422, coalesce(max(nullif(regexp_replace(code, '\D', '', 'g'), '')::bigint), 0))
from tms.loads group by company_id
on conflict (company_id, name) do nothing;
-- uso (src/app/api/cargas/route.ts): insert ... on conflict do update set value = value + 1 returning value

-- 7) sessões revogáveis (12 h; troca de senha revoga todas do usuário)
create table if not exists tms.sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references tms.users(id) on delete cascade,
  company_id   uuid not null references tms.companies(id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  last_seen_at timestamptz,
  ip           text,
  user_agent   text
);
create index if not exists sessions_user_active_idx on tms.sessions (user_id) where revoked_at is null;
create index if not exists sessions_expires_idx on tms.sessions (expires_at);

-- 8) RLS em todas as tabelas com dado de empresa (exceto users/companies/sessions, ver topo)
do $$
declare t text;
begin
  foreach t in array array['carriers','vehicles','drivers','freight_tables','loads','load_stops','shipments','incidents',
                           'delivery_stats','audit_log','company_counters','dispatches','load_events'] loop
    continue when to_regclass(format('tms.%I', t)) is null;
    execute format('alter table tms.%I enable row level security', t);
    execute format('drop policy if exists tenant_isolation on tms.%I', t);
    execute format($p$create policy tenant_isolation on tms.%I
      using (company_id = nullif(current_setting('app.company_id', true), '')::uuid)
      with check (company_id = nullif(current_setting('app.company_id', true), '')::uuid)$p$, t);
  end loop;
end $$;
