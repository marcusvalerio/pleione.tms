# Segurança: isolamento por empresa, sessão e LGPD

## Situação atual (achados)
- `tms.companies`/`tms.users` existem (002), mas **nenhuma tabela operacional tem `company_id`** (carriers, vehicles, drivers, freight_tables, loads, load_stops, shipments, incidents, delivery_stats). `getStore()` (`src/server/store.ts`) lê tudo de todas as empresas: um segundo cliente veria os dados do primeiro.
- PKs naturais globais (`vehicles.plate`, `loads.code`, `carriers.id`, `delivery_stats.day`) colidem entre empresas.
- `store.COMPANY` vem fixo de `demo-data` mesmo no modo Neon.
- Sessão: token HMAC `{uid, exp}` de 12 h (`src/server/auth/token.ts`), sem id de sessão. Revogação só desativando o usuário (`loadSessionUser` relê a cada requisição). Não há "sair de todos os dispositivos", troca de senha não invalida tokens antigos.
- `POST /api/cargas` consulta `tms.shipments where order_code = any(...)` sem filtro de empresa.
- `incidents.load_code` sem FK.

## Proposta de isolamento
1. **Coluna `company_id uuid not null references tms.companies`** em todas as tabelas operacionais; PKs viram compostas `(company_id, chave)` ou mantêm surrogate + unique `(company_id, chave)`. FKs compostas incluem `company_id` (impede carga da empresa A apontar para veículo da B).
2. **Filtro obrigatório no store**: `getStore(companyId)` recebe o id da sessão; nenhuma função de dados aceita consulta sem `companyId`. Padrão: helper `tenantSql(user)` que só expõe funções já filtradas; lint/grep em CI proibindo `from tms.` fora de `src/server/data/*`.
3. **RLS no Postgres (defesa em profundidade, recomendado)**: role de app sem BYPASSRLS; cada requisição roda em transação com `select set_config('app.company_id', $1, true)`; policy `using (company_id = current_setting('app.company_id')::uuid)`. Atenção: o driver HTTP do Neon (`neon()` tagged template) não mantém sessão entre queries; usar `sql.transaction([...])` com o `set_config` como primeira instrução, ou `Pool`/WebSocket. Custo: toda leitura vira transação. Sem RLS, o filtro no store é a única barreira.
4. **Sequência de código de carga por empresa** (tabela `company_counters`) em vez da `load_code_seq` global.

Rascunho: `003_tenant.sql` nesta pasta.

## Revogação de sessão
- Tabela `tms.sessions(id uuid, user_id, company_id, created_at, expires_at, revoked_at, ip, user_agent, last_seen_at)`; token passa a carregar `sid`. `getSessionUser` valida `revoked_at is null and expires_at > now()` (já há uma ida ao banco por requisição; fazer em um único join com `users`).
- Revogar: logout (só a sessão), troca/reset de senha (todas do usuário), inativação, admin "encerrar sessões". Alternativa mínima: `users.session_version int` no token, incrementado para revogar todas.
- Rotação de `SESSION_SECRET` com chave atual + anterior.
- Limite de tentativas de login por e-mail+IP; registrar `login_failed` no audit_log.

## LGPD: dados de motorista
| Dado | Finalidade | Base legal (art. 7º) | Retenção sugerida | Acesso |
|---|---|---|---|---|
| Nome, telefone | alocação e contato na viagem | execução de contrato (V) | vínculo + 5 anos | operação |
| CPF, nº/categoria/validade CNH | habilitação exigida (CTB), MDF-e/CIOT exigem CPF do condutor | obrigação legal (II) e contrato (V) | vínculo + 5 anos (prazo fiscal do MDF-e/CT-e) | operação vê mascarado (***.123.456-**); admin vê completo com registro em auditoria |
| Localização (posições) | rastreio da carga, segurança, ETA | legítimo interesse (IX) com LIA documentado; contrato para frota própria | detalhada 90–180 dias; depois agregada/anonimizada; manter só trilha de cargas com ocorrência/sinistro até encerrar o caso | operação da empresa; cliente final só posição aproximada e só durante a entrega |
| Foto do canhoto / assinatura do recebedor | prova de entrega | contrato (V) / exercício de direitos (VI) | 5 anos | operação, auditor |

Regras:
- Coletar posição **só com carga em viagem** (não rastrear fora da jornada; app do motorista para de enviar ao encerrar).
- CPF/CNH cifrados em coluna (pgcrypto ou cifra na aplicação) e nunca em logs; não aparecer em `demo-data` real.
- Motorista terceiro é titular, a transportadora é co-controladora/operadora: contrato com cláusula de dados.
- Direitos do titular: exportar dados do motorista (JSON) e anonimizar após retenção (job mensal).
- Aviso de privacidade no app do motorista; registro de operações (ROPA) e encarregado (DPO) definidos pelo dono.
- Auditoria de leitura de dados sensíveis (`audit_log` com action `driver.pii.view`).
