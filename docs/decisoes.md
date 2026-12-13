# Decisões do dono

Registro das decisões aprovadas em 13/12/2026. Cada item aponta onde está implementado ou o que falta.

| # | Decisão | Situação |
|---|---|---|
| 1 | Multiempresa de verdade: `company_id` em todas as tabelas operacionais | Migração `db/migrations/004_tenant.sql` e filtro por empresa no store |
| 2 | RLS no Postgres como segunda barreira, com role de app sem BYPASSRLS | Políticas na 003; ligar a role no Neon ao aplicar |
| 3 | CT-e/MDF-e: a fase 2 começa recebendo e validando XML de CT-e e registrando MDF-e; emissão própria via provedor de DF-e, nunca direto na SEFAZ | Aba Documentos com "em breve" explicando o escopo |
| 4 | App do motorista: PWA próprio simples (baixa + foto + GPS na viagem); rastreador embarcado por integração depois | Planejado, depois do despacho e da baixa |
| 5 | Retenção: posições detalhadas 180 dias; comprovantes e documentos fiscais 5 anos | Função `tms.purge_retention()` em `005_retencao.sql`; aprovar com o jurídico e nomear o encarregado (DPO) |
| 6 | Ordem do backlog: despacho → baixa com comprovante → ocorrências → posições → CT-e/MDF-e → auditoria de frete | Próximas rodadas da equipe |
| 7 | Sessões revogáveis, 12 h; logout e troca de senha encerram sessões; MFA para admin quando houver cliente pagante | Tabela `sessions` e `sid` no token |
| 8 | Fotos e comprovantes em armazenamento de objetos (Vercel Blob ou S3), nunca no Postgres | Vale para o PWA do motorista |
| — | Fonte de títulos hospedada no projeto (`next/font/local`) | Ver `docs/fontes.md`; depende dos arquivos da fonte |
| — | Seletor de horário 24 h próprio | Componente de horário nas telas de rota |
| — | Aba Documentos fica no menu com selo "em breve" | Feito |
