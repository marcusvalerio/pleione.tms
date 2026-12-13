-- PLEIONE TMS · 004 · retenção de dados (LGPD, decisão do dono)
--   posições de veículo ........ 180 dias
--   comprovantes e documentos .. 5 anos
--
-- tms.purge_retention(dry_run) apaga (ou só conta, com dry_run = true) o que passou do prazo, em todas as empresas.
-- Nada é agendado aqui. Rodar com a role dona das tabelas (ignora RLS), por ex. mensalmente:
--   select * from tms.purge_retention(true);   -- só conta
--   select * from tms.purge_retention();       -- apaga
-- Tabelas que ainda não existem são ignoradas (a função se adapta quando elas forem criadas):
--   tms.vehicle_positions (recorded_at)                     → > 180 dias
--   tms.loads.vehicle_position (jsonb da última posição)    → zerado em cargas criadas há > 180 dias
--   tms.delivery_proofs, tms.documents (created_at)         → > 5 anos
-- Cargas com ocorrência aberta/em tratamento são preservadas (trilha do caso até encerrar).
create or replace function tms.purge_retention(dry_run boolean default false)
returns table (item text, affected bigint)
language plpgsql
as $$
declare
  pos_cutoff timestamptz := now() - interval '180 days';
  doc_cutoff timestamptz := now() - interval '5 years';
  t text;
  n bigint;
begin
  if to_regclass('tms.vehicle_positions') is not null then
    if dry_run then
      execute 'select count(*) from tms.vehicle_positions where recorded_at < $1' into n using pos_cutoff;
    else
      execute 'delete from tms.vehicle_positions where recorded_at < $1' using pos_cutoff;
      get diagnostics n = row_count;
    end if;
    item := 'vehicle_positions'; affected := n; return next;
  end if;

  if dry_run then
    select count(*) into n from tms.loads l
    where l.vehicle_position is not null and l.created_at < pos_cutoff
      and not exists (select 1 from tms.incidents i where i.company_id = l.company_id and i.load_code = l.code and i.status <> 'closed');
  else
    update tms.loads l set vehicle_position = null
    where l.vehicle_position is not null and l.created_at < pos_cutoff
      and not exists (select 1 from tms.incidents i where i.company_id = l.company_id and i.load_code = l.code and i.status <> 'closed');
    get diagnostics n = row_count;
  end if;
  item := 'loads.vehicle_position'; affected := n; return next;

  foreach t in array array['delivery_proofs', 'documents'] loop
    if to_regclass(format('tms.%I', t)) is not null and exists (
         select 1 from information_schema.columns where table_schema = 'tms' and table_name = t and column_name = 'created_at') then
      if dry_run then
        execute format('select count(*) from tms.%I where created_at < $1', t) into n using doc_cutoff;
      else
        execute format('delete from tms.%I where created_at < $1', t) using doc_cutoff;
        get diagnostics n = row_count;
      end if;
      item := t; affected := n; return next;
    end if;
  end loop;

  -- sessões vencidas há mais de 30 dias não servem nem para auditoria de acesso recente
  if dry_run then
    select count(*) into n from tms.sessions where expires_at < now() - interval '30 days';
  else
    delete from tms.sessions where expires_at < now() - interval '30 days';
    get diagnostics n = row_count;
  end if;
  item := 'sessions'; affected := n; return next;
end $$;

comment on function tms.purge_retention(boolean) is
  'Retenção LGPD: posições > 180 dias, comprovantes/documentos > 5 anos, sessões vencidas > 30 dias. dry_run=true só conta. Não agendada.';
