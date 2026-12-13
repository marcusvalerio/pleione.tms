# PO de logística: fluxo real e backlog por aba

Base lida: `src/app/(app)/*` (painel, embarques, roteirizar, cargas, rastreio, documentos, fretes, frota, motoristas, transportadoras, integracao), `src/app/api/cargas/route.ts` (única escrita operacional), `src/lib/permissions.ts`.
Constatação geral: o app hoje é quase todo leitura. A única ação que grava é criar carga (POST /api/cargas). Não há despacho, baixa, comprovante, abertura/tratativa de ocorrência, nem emissão fiscal (documentos = "Chega na fase 2").

## Fluxo real (embarcador com frota própria + terceiros, Brasil)
1. **Expedição**: pedido faturado (NF-e emitida pelo ERP, aqui "ORION") fica *pronto* após conferência/separação; onda e doca definidas.
2. **Roteirização/montagem**: agrupa pedidos por região/janela, respeitando peso, m³, restrição de veículo (VUC em ZMRC de SP, rodízio), janela do cliente e agendamento.
3. **Contratação/alocação**: frota própria ou transportadora (cotação ou tabela); motorista com CNH válida e categoria compatível, veículo com licenciamento/tacógrafo ok.
4. **Documentação antes de sair**: CT-e (se transportadora emite, embarcador recebe; se frota própria transportando carga própria, não há CT-e, só NF-e + MDF-e próprio quando interestadual ou mais de uma NF-e), MDF-e, CIOT (TAC/equiparado, frete pago), vale-pedágio obrigatório (Lei 10.209), averbação de seguro RCTR-C/RCF-DC.
5. **Despacho**: carga carregada, lacre, check-out na portaria; status `in_transit`; motorista recebe roteiro no app.
6. **Rastreio**: posições (app ou rastreador), ETA por parada, alerta de desvio/parada longa/atraso de janela.
7. **Baixa de entrega com comprovante**: canhoto da NF-e assinado (foto), nome/documento do recebedor, geolocalização e horário; entrega parcial/devolução com motivo.
8. **Ocorrências**: cliente ausente, recusa, avaria, falta, endereço não localizado, sinistro, atraso; tratativa (reentrega, devolução, cobrança de diária/TDE/reentrega), SLA.
9. **Encerramento fiscal e financeiro**: encerrar MDF-e, conferência de frete (CT-e x tabela), pré-fatura da transportadora, contestação, custo por entrega/kg.

## Por aba

### Painel
Falta: indicadores por janela de tempo e filtro por filial; OTIF real calculado das baixas (hoje `delivery_stats` é tabela agregada estática).
- **Must** Como coordenador, vejo cargas atrasadas pela janela da próxima parada. *Aceite*: carga com ETA > fim da janela aparece em "Precisa de atenção" em até 2 min da posição.
- **Should** OTIF dos últimos 14 dias calculado das baixas. *Aceite*: entrega no prazo e completa conta OK; parcial ou fora da janela conta atraso.

### Embarques (pedidos prontos)
Falta: importação de NF-e (XML/chave), agendamento com cliente, restrições do cliente (veículo máx., horário, paletizado), priorização.
- **Must** Importar pedidos pela chave/XML da NF-e. *Aceite*: chave de 44 dígitos válida cria pedido com peso, volumes, valor e destinatário; chave duplicada é rejeitada.
- **Must** Pedido com status `waiting` não entra em carga (já há guarda no POST). *Aceite*: 409 com o número do pedido.
- **Could** Agendamento de entrega (data/hora, protocolo).

### Roteirizar
Falta: restrições de veículo por área (ZMRC, rodízio), tempo de serviço por parada, múltiplos veículos, pedágio estimado.
- **Must** Bloquear excesso de peso/m³ do veículo. *Aceite*: soma > capacidade impede salvar com mensagem.
- **Should** Restrição de veículo por cliente/cidade. *Aceite*: carreta não pode ser alocada a cliente "somente VUC".
- **Should** Custo estimado (diesel + pedágio + frete tabela) por rota.

### Cargas e Cargas/[code]
Falta: ações de ciclo de vida. Hoje status só muda no banco.
- **Must** Despachar carga (`load.dispatch`). *Aceite*: só admin/coordenador; exige motorista com CNH válida, veículo `available`, MDF-e autorizado quando obrigatório; muda para `in_transit` e grava auditoria.
- **Must** Baixa por parada com comprovante. *Aceite*: foto do canhoto obrigatória, nome do recebedor, hora e lat/lng; parada `delivered`; última parada fecha a carga `delivered` e libera veículo/motorista.
- **Must** Entrega parcial/recusa com motivo padronizado (abre ocorrência automaticamente).
- **Should** Cancelar carga antes do despacho devolve pedidos para `ready`.

### Rastreio
Falta: ingestão de posições (hoje `vehicle_position` é um jsonb na carga), ETA, histórico, link público para o cliente.
- **Must** Receber posição do app do motorista/rastreador (API autenticada por dispositivo). *Aceite*: posição aparece no mapa em < 60 s; histórico de trilha disponível por carga.
- **Must** Abrir e tratar ocorrência (`incident.handle`). *Aceite*: tipo, parada, descrição, foto opcional; status open→handling→closed com responsável e tempo de tratativa.
- **Should** Alerta de parada não programada > 30 min e desvio > 2 km da rota.
- **Could** Link de rastreio para o destinatário (sem login, expira na entrega).

### Documentos (CT-e/MDF-e)
Falta: tudo (fase 2). Decidir modelo: emitir via provedor (ex.: API de DF-e) ou apenas receber/validar CT-e da transportadora.
- **Must** Receber XML do CT-e da transportadora e vincular à carga/NF-e. *Aceite*: valida chave, CNPJ do emitente = transportadora da carga, NF-e referenciadas.
- **Must** MDF-e: emitir/registrar antes do despacho e encerrar após última baixa. *Aceite*: despacho bloqueado sem MDF-e quando interestadual; encerramento automático sugerido.
- **Should** CIOT e vale-pedágio registrados para terceiros TAC.
- **Should** Averbação do seguro.

### Fretes (tabelas + simulador)
Falta: vigência de tabela, versão, conferência CT-e x tabela, componentes (TDE, TRT, TDA, diária, reentrega).
- **Must** Auditoria de frete. *Aceite*: diferença entre CT-e e cálculo > tolerância (ex.: 2%) marca divergência para contestação.
- **Should** Tabelas com vigência e histórico (não sobrescrever).

### Frota
- **Must** Bloquear despacho com manutenção vencida / licenciamento vencido. *Aceite*: veículo com `next_maintenance` < hoje não aparece como disponível.
- **Could** Checklist pré-viagem pelo app.

### Motoristas
- **Must** Validar CNH (validade e categoria x tipo de veículo) e status `rest` (Lei 13.103, jornada). *Aceite*: motorista com CNH vencida não pode ser alocado.
- **Should** Controle de jornada/descanso a partir dos eventos do app.

### Transportadoras
- **Should** RNTRC validado e vigente; documentos (apólice, contrato). OTIF calculado das baixas.

### Integração
- **Must** Eventos de entrada/saída com ORION idempotentes (pedido pronto, carga criada, entregue). *Aceite*: reprocessar o mesmo evento não duplica.
- **Should** Webhook de entrega para o ERP com link do comprovante.

## Ordem sugerida
1) Despacho + baixa com comprovante + ocorrências (fecha o ciclo operacional). 2) Ingestão de posições. 3) Recebimento de CT-e e MDF-e. 4) Auditoria de frete.
