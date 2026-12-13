# Fontes

| Papel | Fonte | Origem hoje |
|---|---|---|
| Títulos e números | Gambetta (500, 500 itálico, 600) | `<link>` para `api.fontshare.com` em `src/app/layout.tsx` |
| Reserva dos títulos | Newsreader | `next/font/google` (empacotada no build) |
| Texto | Inter | `next/font/google` |
| Códigos e placas | Space Mono | `next/font/google` |

Onde `api.fontshare.com` é bloqueado (rede da empresa, alguns proxies), o navegador não baixa a
Gambetta e os títulos aparecem em Newsreader. Nada quebra, mas a marca perde a fonte de títulos.
A saída é servir a Gambetta pelo próprio app com `next/font/local`.

## Como colocar os arquivos

1. Numa máquina com acesso livre, baixe a família **Gambetta** em fontshare.com (licença ITF Free
   Font License, que permite embutir em sites e apps). Não baixe pelo servidor de build.
2. No pacote, pegue os arquivos `.woff2` da pasta `WEB/fonts` e copie para `src/app/fonts/` com
   estes nomes exatos:
   - `src/app/fonts/Gambetta-Medium.woff2` (500)
   - `src/app/fonts/Gambetta-MediumItalic.woff2` (500 itálico)
   - `src/app/fonts/Gambetta-Semibold.woff2` (600)
3. Guarde a licença junto: `src/app/fonts/LICENSE-Gambetta.txt`.
4. Em `src/app/layout.tsx`, siga os quatro passos do comentário "Gambetta local":
   descomente `localFont`, some `gambetta.variable` na `className` do `<html>`, apague o `<link>`
   do Fontshare.
5. Em `src/app/globals.css`, troque a primeira entrada de `--font-display`:
   `--font-display: var(--font-gambetta), var(--font-newsreader), "Newsreader", Georgia, serif;`
6. Rode `npm run build` e confira um título em DevTools → Computed → Rendered Fonts: deve dizer
   "Gambetta".

## Por que não está ativado

`next/font/local` lê os arquivos na hora do build e **falha o build** se algum não existir. Por
isso o código fica comentado até os `.woff2` estarem no repositório. Com os arquivos presentes,
os passos acima levam poucos minutos e o `<link>` externo deixa de existir (sem requisição a
terceiros, sem troca de fonte na tela).
