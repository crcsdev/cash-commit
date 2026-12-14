# Cash Commit

Controle financeiro pessoal inspirado em commits: um botão grande
`+` para comitar cada movimentação (valor, entrada/saída, descrição
e categoria), lista de movimentações recentes e o total do mês.
Sem gráficos/balanços por enquanto.

Reconstruído em Expo/React Native no padrão dos outros apps do Caio
(MSGTOOL, HIDRATE.SE, CALC): PWA instalável/offline (Workbox),
monospace em tudo, fundo branco/preto, dark seguindo o sistema com
troca manual, PT/EN seguindo o aparelho com troca manual.

- Produção: https://cash.crcs.pro/ (Oracle, `/var/www/CASH`)
- O PWA antigo em HTML/CSS/JS continua na raiz do repo
  (`index.html`, `manifest.json`, `sw.js`) servindo o GitHub Pages
  (https://crcsdev.github.io/cash-commit/) — não apagar.

## Rodar

```bash
npm install
npm start          # Expo (web/android/ios)
npm run typecheck  # tsc --noEmit
npm test           # node --test (lógica pura em src/lib/transactions.ts)
npm run build      # expo export web (static) + workbox generateSW -> dist/
```

## Dados e conta STOIC

- Sem login: tudo fica no aparelho (AsyncStorage,
  `@cash-commit/transactions:v1`).
- Com login STOIC (menu → conta STOIC): o sync JSON do stoic-kit
  guarda as movimentações como `data.json` na pasta `cash-commit`
  da conta (`users/<id>/cash-commit/data.json`), salvando a cada
  alteração com debounce de 3s. Servidor mais novo vindo de outro
  aparelho nunca sobrescreve em silêncio: a tela pergunta se quer
  carregar ou manter as deste aparelho.
- Amigos, perfil e feedback vêm do stoic-kit (menu). A cópia do kit
  mora em `packages/stoic-kit` para o CI buildar sem o repo STOIC;
  a fonte da verdade é o repo STOIC — depois de mexer lá, rode
  `npm run sync:stoic-kit` (precisa do repo STOIC como pasta vizinha)
  e commite a cópia. Não edite `packages/stoic-kit` na mão.

## Deploy

Push na `main` dispara `.github/workflows/deploy-main.yml`:
`npm ci`, typecheck, testes, build e rsync de `dist/` para
`/var/www/CASH/` no Oracle (mesmo padrão do MSGTOOL). Secrets do
repo (só os nomes): `SERVER_SSH_KEY`, `SERVER_IP`, `SERVER_USER`.
O vhost `cash.crcs.pro` e o certificado já existem no Oracle;
documentação completa em `servers/README.md` do repo STOIC.

Trabalho novo vai na branch `development`; merge para `main`
publica.
