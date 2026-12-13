# Decisões que só o dono pode tomar

1. **Multiempresa de verdade agora ou só um cliente por banco?** Recomendação: aplicar `003_tenant.sql` (company_id + FKs compostas) antes do primeiro cliente real; é barato hoje e caro depois.
2. **Ligar RLS no Postgres?** Recomendação: sim, como segunda barreira, com role de app separada; aceitar o custo de rodar leituras em transação.
3. **CT-e/MDF-e: emitir ou só receber?** Recomendação: fase 2 começa recebendo e validando XML de CT-e das transportadoras e registrando MDF-e; emissão própria via provedor de DF-e terceirizado (não implementar SEFAZ direto).
4. **App do motorista (baixa com foto e posição): próprio ou parceiro?** Recomendação: PWA próprio simples (baixa + foto + GPS durante a viagem); rastreador embarcado via integração depois.
5. **Retenção de posições e comprovantes.** Recomendação: posições detalhadas 180 dias, comprovantes e documentos fiscais 5 anos; aprovar com o jurídico e nomear o encarregado (DPO).
6. **Prioridade do backlog.** Recomendação: despacho → baixa com comprovante → ocorrências → posições → CT-e/MDF-e → auditoria de frete.
7. **Política de sessão.** Recomendação: tabela de sessões revogáveis, 12 h mantidas, troca de senha encerra todas as sessões; MFA para admin quando houver cliente pagante.
8. **Orçamento de infraestrutura** (plano Neon com partições/retenção, armazenamento de fotos em blob). Recomendação: Vercel Blob ou S3 para fotos, nunca no Postgres.
