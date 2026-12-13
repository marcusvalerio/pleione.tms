# Plano de testes E2E

Ambientes: (A) demo sem DATABASE_URL (entra como admin "Carla Mendes", dados de `src/lib/demo-data.ts`); (B) Neon de teste com `npm run db:migrate && npm run db:seed` e usuários por perfil (admin, coordinator, planner, auditor) em 2 empresas.
Rascunhos Playwright: `e2e/*.spec.ts` nesta pasta (não instalados no repo; para usar: `npm i -D @playwright/test`, `npx playwright install chromium`, `baseURL=http://localhost:3000`).

| ID | Fluxo | Dados | Passos | Esperado |
|---|---|---|---|---|
| NAV-01 | Todas as abas carregam (A) | demo | abrir cada rota de `(app)` | HTTP 200, h1/título visível, sem erro no console |
| AUTH-01 | Login válido (B) | admin da empresa 1 | /login, e-mail+senha | vai para /painel; cookie `pleione_session` httpOnly |
| AUTH-02 | Senha errada | — | login | mensagem genérica, sem cookie |
| AUTH-03 | Senha temporária | usuário must_change_password | login | redireciona /trocar-senha; outras rotas também redirecionam |
| AUTH-04 | Sem sessão | — | GET /cargas | redireciona /login |
| AUTH-05 | Logout | logado | sair, voltar | /login; cookie apagado |
| AUTH-06 | Usuário inativado | inativar no banco com sessão aberta | recarregar | perde acesso na próxima requisição |
| PERM-01 | Auditor não cria carga | auditor | POST /api/cargas | 403 |
| PERM-02 | Planner cria carga mas não despacha | planner | POST cargas; ação despachar | 201; despachar oculto e 403 na API |
| LOAD-01 | Criar carga com pedidos prontos | 2 pedidos `ready` | roteirizar, salvar | carga nova (código da sequência), pedidos `assigned`, paradas na ordem |
| LOAD-02 | Pedido não pronto | pedido `waiting` | POST | 409 citando o pedido |
| LOAD-03 | Corrida: dois usuários no mesmo pedido | mesmo pedido, 2 POST paralelos | — | um 201, outro 409; nada duplicado |
| LOAD-04 | Corpo inválido | JSON quebrado | POST | 400 |
| LOAD-05 | Sem banco | modo A | POST | 503 |
| ROUTE-01 | Simulador de frete | tabela vigente, 1.200 kg, NF R$ 50.000 | fretes/simulador | valor = `freight.ts` (testes unitários já cobrem a fórmula; aqui só UI) |
| TRACK-01 | Mapa e ocorrências | demo | /rastreio | marcadores das cargas em trânsito; lista de ocorrências com status |
| CARGO-01 | Detalhe da carga | código existente / inexistente | /cargas/[code] | paradas e docs; inexistente = 404 |
| TEN-01 | Isolamento entre empresas (após 003) | usuário empresa 2 | /cargas, /cargas/<código da empresa 1>, POST com pedido da empresa 1 | não vê; 404; 409/404 |
| FUT-01 | Despacho (quando existir) | carga planned, motorista CNH vencida | despachar | bloqueado com motivo |
| FUT-02 | Baixa com comprovante | parada pendente | baixar sem foto / com foto | sem foto bloqueia; com foto `delivered`; última parada fecha carga |
| FUT-03 | Ocorrência | parada | abrir, tratar, fechar | trilha com responsável e horários; auditoria registrada |

Não funcionais: tempo de /painel < 1,5 s com 5.000 cargas (após paginação); a11y básico (axe) nas abas; mobile 390px no rastreio.
Regressão: rodar `npm run check` + Playwright em CI no modo A (sem segredo) e no modo B em branch Neon efêmero.
