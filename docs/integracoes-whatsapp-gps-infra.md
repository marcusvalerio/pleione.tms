# Notas: WhatsApp, automações, VPS e GPS

Anotações de pesquisa (dez/2026) para decisões futuras do Pleione TMS.
Origem: análise de um sistema de frota de terceiros (`frota-app`) que recebe dados de motoristas pelo WhatsApp.

## 1. Referência: como o sistema de frota funciona

- **Backend:** Next.js + Prisma + Postgres, rodando em Docker numa VPS Ubuntu 24.04.
- **Entrada pelo WhatsApp:** o motorista manda mensagem com o "EQ" (veículo/equipe), quem foi no dia (motorista/ajudante, aceitando apelidos tipo "Nariz" = Julio), foto do cupom e foto do ARLA.
- **n8n:** recebe a mensagem, separa o texto e as fotos, salva a foto num storage e grava o link (`foto_arla_url`) e o valor (`total_cupom`) na planilha/banco.
- **Regra de negócio** (ex.: `regra_pagamento_equipe`): fica no backend, não no n8n.
- Funciona como um *formulário de campo* pelo WhatsApp. Não é um CRM, porque quem manda mensagem é a equipe, não o cliente.

## 2. WhatsApp Cloud API (oficial da Meta): custos

Regras a partir de 1º de outubro de 2026. Confirmar sempre na tabela da Meta antes de ir para produção.

| Situação | Custo |
|---|---|
| Usuário manda mensagem para a empresa | Grátis |
| Resposta livre (texto/bot) dentro da janela de 24h | **Cobrada por mensagem** depois da cota mensal grátis (era grátis até 30/09/2026) |
| Template iniciado pela empresa (marketing, utilidade) | Cobrado |
| **Reação (👍 / 👎) na mensagem do usuário** | **Grátis**, segundo a YCloud (parceira da Meta). Validar no webhook de status (`billable`) |
| Conversa aberta por anúncio click-to-WhatsApp | Janela grátis estendida |

**Estratégia de custo quase zero:** receber tudo e confirmar com reação.
- 👍 = recebido ok
- 👎 / ❌ = reenviar
- Opcional: reações específicas (📷 faltou foto, 👥 faltou equipe)
- Combinar o código com os motoristas antes.
- Texto só em caso de erro (pago, mas raro).

**APIs não oficiais** (Evolution, WAHA, Z-API): não pagam a Meta, mas há **risco de banimento** do número.

**Imagens:** a API entrega um *media id*. O backend baixa a mídia, sobe para um storage e grava a URL. No Google Sheets dá para exibir com `=IMAGE(url)`. Também dá para passar o cupom por OCR/IA para extrair o valor.

**Requisitos:** conta Meta Business, número dedicado e app no painel de desenvolvedor da Meta.

## 3. n8n

- Automação visual em blocos: **gatilho → ações → destino**. Self-hosted é grátis.
- Bom para "colar" integrações rápido e para quem não programa.
- Fica difícil de manter com lógica pesada. Regra de negócio vai no código.
- Num TMS, se for usar: **vários fluxos pequenos** (recepção do motorista, notificação ao cliente, comprovante de entrega, relatório diário, alertas de atraso), todos falando com a API do TMS. Usar sub-workflows para as partes repetidas.
- **Licença fair-code:** uso interno livre. Embutir no produto e vender exige licença paga (n8n Embed).

### Decisão para o Pleione: tudo em código, sem n8n
- Webhook do WhatsApp → rota de API (`/api/whatsapp/webhook`)
- Fotos → storage (Vercel Blob / Supabase / S3)
- Rotinas → Vercel Cron
- Avisos → API do WhatsApp / Resend

### Ideia: painel de automações no admin central
1. **(Começar por aqui)** Lista de automações com liga/desliga, histórico de execuções (ok/falha + etapa), erro e botão "reprocessar".
2. Visualização do fluxo em blocos com React Flow (somente leitura, etapa com falha em vermelho).
3. Editor visual completo estilo n8n: é um produto à parte, evitar.

## 4. VPS e Ubuntu

- **VPS** = computador alugado, ligado 24h. Não é um banco: o banco é só uma das coisas que rodam nele.
- **Ubuntu Server (LTS)** = sistema operacional Linux padrão de servidores, operado por linha de comando/SSH.
- No caso da frota, a VPS roda o app, o Postgres e o n8n em Docker.
- **Vercel + Neon:** sem manutenção de servidor. É o padrão atual do Pleione.
- **VPS:** preço fixo e controle total, mas você vira o "zelador" (updates, reboot, segurança).

### Quando levar parte do Pleione para uma VPS
- Serviços que precisam ficar sempre ligados (n8n, bots, listener TCP)
- Processos longos que estouram o limite de tempo da Vercel
- Custo da Vercel/Neon alto perto de uma VPS fixa
- Cliente exigir servidor dedicado

## 5. GPS / rastreamento

| Fonte | Precisa de VPS? | Observação |
|---|---|---|
| Rastreador físico (Teltonika, Coban, Suntech…) | **Sim** | Usa conexão TCP persistente. Usar o **Traccar** (open source) na VPS e o TMS consulta a API dele |
| Celular do motorista (app/PWA) | Não | HTTPS normal na Vercel. Enviar a cada 30–60s para não explodir o banco |
| Empresa de rastreamento já contratada | Não | O TMS só consome a API dela |

Para começar: celular do motorista ou API do rastreador já contratado.
