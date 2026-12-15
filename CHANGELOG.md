# Changelog

## 1.1.0 — 2026-12-14

- Balanços e gráficos: saldo atual (todos os meses), navegação
  entre meses com entradas/saídas do mês, gráfico de barras de
  entradas x saídas dos últimos 6 meses e balanço por categoria.
  A lista mostra as movimentações do mês selecionado.
- Feedback de clique (hover/toque) em todos os botões e barra de
  status sólida na cor do tema.

## 1.0.0 — 2026-12-14

- Reconstrução em Expo/React Native (antes: PWA vanilla na raiz,
  que continua servindo o GitHub Pages).
- Tela inicial com botão grande `+`, modal de commit de
  movimentação (valor, entrada/saída, descrição, categoria),
  lista de recentes e total do mês.
- PT/EN pelo aparelho com troca manual; tema monospace
  branco/preto, dark do sistema com toggle manual.
- Conta STOIC via stoic-kit (conta/amigos/perfil/feedback) e sync
  JSON das movimentações com aviso de dados mais novos de outro
  aparelho; sem login funciona local.
- PWA instalável/offline (manifest + Workbox) e deploy automático
  da `main` para cash.crcs.pro (`/var/www/CASH` no Oracle).
