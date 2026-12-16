# Workbox offline nos meus apps (Expo web)

O que aprendi quando nenhum app abria sem internet — para repetir no próximo app sem cair no mesmo erro.

## A causa, em uma frase

O Workbox **não guarda tudo automaticamente**. Ele só precacheia o que a configuração mandar — e, por padrão, ele **exclui arquivos acima de 2 MB** do precache. O bundle comum do Expo (`__common-*.js`) passa disso (no HIDRATE.SE, 2,65 MB; no CALC, 2,48 MB). Resultado: offline o HTML abria, mas o JS principal não estava guardado, e o app não saía da tela inicial.

## A configuração que resolve

No arquivo de configuração do Workbox (o que gera o `sw.js` depois do build):

```js
module.exports = {
  globDirectory: 'dist/',
  globPatterns: ['**/*.{html,js,css,png,jpg,svg,ico,json,woff2}'],
  // O ponto principal: sem isto, o bundle do Expo fica fora do precache.
  maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10 MB
  // Navegação offline (abrir/recarregar uma rota) entrega o index guardado.
  navigateFallback: '/index.html',
  // Não deixar rotas de API caírem no fallback:
  navigateFallbackDenylist: [/^\/api\//],
  // SW novo assume na hora, sem esperar fechar todas as abas.
  skipWaiting: true,
  clientsClaim: true,
  swDest: 'dist/sw.js',
};
```

Se o app usa `injectManifest` em vez de `generateSW`, as mesmas chaves valem: `maximumFileSizeToCacheInBytes` e o fallback de navegação vão na configuração, e no `sw.js` de origem entram `self.skipWaiting()` e `clientsClaim()` do `workbox-core`.

## Por que cada parte importa

1. **`maximumFileSizeToCacheInBytes: 10 MB`** — é a correção do bug. Sem subir o teto, o Workbox descarta o bundle grande em silêncio (ele avisa no log do build, mas ninguém lê).
2. **`navigateFallback`** — sem ele, recarregar o app offline numa rota interna dá erro de rede, mesmo com tudo precacheado.
3. **`skipWaiting` + `clientsClaim`** — sem eles, o service worker novo fica "esperando" e o usuário continua na versão velha até fechar tudo. Com eles, a versão nova assume na próxima abertura.
4. **Gerar a lista depois do build** — o Expo gera JS com nome que muda a cada build (hash). A lista de precache tem que ser montada varrendo o `dist/` já pronto, nunca escrita à mão.

## Checklist antes de publicar um app novo

- [ ] Build web feito e `sw.js` gerado a partir do `dist/` final
- [ ] Abrir o `dist/sw.js` e procurar o bundle comum (`__common`) na lista de precache — se não estiver lá, o teto de tamanho está barrando
- [ ] Conferir se o `index.html` também está na lista
- [ ] Publicar, abrir o app **uma vez online** (para o SW novo instalar e assumir)
- [ ] Ligar o modo avião e abrir de novo: tem que abrir e navegar
- [ ] Se não abrir: DevTools → Application → Service Workers (ver se está ativo) e Cache Storage (ver o que foi guardado de verdade)

## O preço disso

Precachear um bundle de 2–3 MB significa que a primeira visita baixa esse tamanho todo para o aparelho. É o preço de abrir offline de verdade. Se um dia o bundle crescer muito, o caminho é quebrar o código em pedaços menores (code splitting), não voltar a excluir arquivo do precache.

Guia geral publicado: https://crcs.pro/docs/workbox-offline.html
