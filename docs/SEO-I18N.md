# SEO/i18n — HTML estatico por idioma

O app e uma SPA: sem isto, o robo de busca so via a pagina principal
em portugues, e a traducao so existia depois do JavaScript rodar.

## Como fica

No deploy (`npm run build`), depois do `expo export`,
`scripts/prerender-i18n.mjs` gera uma entrada HTML por idioma:

| URL | Idioma |
|---|---|
| `/` | portugues (padrao, `x-default`) |
| `/en/` `/es/` `/de/` `/it/` `/ja/` `/he/` | os outros 6 idiomas do app |

Cada entrada ja nasce com `<html lang>` (hebraico tambem
`dir="rtl"`), titulo, descricao,
canonical proprio, Open Graph/Twitter, JSON-LD (`inLanguage`, autor
Organization crcs.dev), `hreflang` ligando todas as versoes e um
texto real no `<noscript>`. O `sitemap.xml` e gerado junto, com os
alternates `hreflang` e as paginas legais existentes. Os textos vem
de `src/lib/head-text.json`, a mesma fonte que o app usa
(`syncWebHead`) — mudou la, muda nos dois.

A rota `src/app/[lang].tsx` abre a mesma tela inicial em
`/en/` (idioma invalido volta para `/`). Offline, as entradas por idioma estao no precache do Workbox e sao
servidas dele (denylist no `navigateFallback` para `/en`, senao tudo
cairia no index em portugues).
## Troca de idioma dentro do app

Continua funcionando igual, sem recarregar:

1. Primeira visita por `/en/` (sem preferencia salva): o app comeca
   em ingles, lendo o caminho/lang do HTML pre-renderizado.
2. Trocar o idioma no menu salva a preferencia — ela passa a valer
   em qualquer URL, inclusive voltando por `/en/`.
3. Na tela inicial web, a URL acompanha a troca sem recarregar
   (`/` <-> `/en/`), e titulo/descricao/canonical/`og:url`
   acompanham junto, para o link compartilhado abrir no idioma que
   a pessoa ve.
