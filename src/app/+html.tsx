import { ScrollViewStyleReset, useServerDocumentContext } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Web-only: HTML raiz de cada pagina no render estatico (padrao do CALC).
// Liga o manifest do PWA, registra o service worker do Workbox
// (dist/sw.js, gerado no build) e pinta o tema salvo antes do app
// carregar, para nao piscar branco/preto errado ao abrir.
export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } =
    useServerDocumentContext();

  return (
    <html lang="pt-BR" dir="ltr" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#FAFAFA" />
        {/* Barra de status solida na cor do tema (nunca
            black-translucent, que poe blur por cima do app). */}
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="default"
        />
                {/* Idioma salvo antes da pintura: sem isso o HTML nasce pt-BR e o
            Chrome oferece traduzir pagina ja em portugues (lang divergente). */}
        <script dangerouslySetInnerHTML={{ __html: langBoot }} />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
        <link rel="manifest" href="/manifest.json" />
        <script dangerouslySetInnerHTML={{ __html: sw }} />
        <title>{"Cash Commit | Controle financeiro pessoal"}</title>
        <meta
          name="description"
          content="Controle financeiro pessoal inspirado em commits: movimentações, saldos, gráficos e sincronização opcional com a conta STOIC."
        />
        <meta name="keywords" content="finance, money, PWA" />
        <meta name="author" content="crcs.dev" />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href="https://cash.crcs.pro/" />
                <link rel="alternate" hrefLang="pt-BR" href="https://cash.crcs.pro/" />
                <link rel="alternate" hrefLang="en" href="https://cash.crcs.pro/en/" />
                <link rel="alternate" hrefLang="es" href="https://cash.crcs.pro/es/" />
                <link rel="alternate" hrefLang="de" href="https://cash.crcs.pro/de/" />
                <link rel="alternate" hrefLang="it" href="https://cash.crcs.pro/it/" />
                <link rel="alternate" hrefLang="ja" href="https://cash.crcs.pro/ja/" />
                <link rel="alternate" hrefLang="he" href="https://cash.crcs.pro/he/" />
                <link rel="alternate" hrefLang="x-default" href="https://cash.crcs.pro/" />
        <link rel="apple-touch-icon" href="/apple-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Cash Commit" />
        <meta property="og:title" content="Cash Commit | Controle financeiro pessoal" />
        <meta
          property="og:description"
          content="Controle financeiro pessoal inspirado em commits, com saldos e gráficos."
        />
        <meta property="og:url" content="https://cash.crcs.pro/" />
        <meta property="og:image" content="https://cash.crcs.pro/og-image.png" />
        <meta property="og:locale" content="pt_BR" />
        <meta property="og:locale:alternate" content="en_US" />
        <meta property="og:locale:alternate" content="es_ES" />
        <meta property="og:locale:alternate" content="de_DE" />
        <meta property="og:locale:alternate" content="it_IT" />
        <meta property="og:locale:alternate" content="ja_JP" />
        <meta property="og:locale:alternate" content="he_IL" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Cash Commit | Controle financeiro pessoal" />
        <meta
          name="twitter:description"
          content="Controle financeiro pessoal inspirado em commits, com saldos e gráficos."
        />
        <meta name="twitter:image" content="https://cash.crcs.pro/og-image.png" />
                <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: "{\"@context\": \"https://schema.org\", \"@type\": \"WebApplication\", \"name\": \"Cash Commit\", \"url\": \"https://cash.crcs.pro/\", \"description\": \"Controle financeiro pessoal inspirado em commits: um botao + para cada movimentacao, saldos, graficos e sync STOIC.\", \"applicationCategory\": \"UtilitiesApplication\", \"operatingSystem\": \"Web, Android, iOS\", \"offers\": {\"@type\": \"Offer\", \"price\": \"0\", \"priceCurrency\": \"BRL\"}, \"author\": {\"@type\": \"Organization\", \"name\": \"crcs.dev\", \"url\": \"https://crcs.pro/\"}}" }}
        />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {/* Texto real sem JavaScript (SEO); o pre-render troca pelo idioma de cada rota. */}
        <noscript><main><h1>Cash Commit | Controle financeiro pessoal</h1><p>Controle financeiro pessoal inspirado em commits: cada movimentação é registrada com um toque, com saldos, categorias e gráficos. Os dados ficam no aparelho, com sincronização opcional pela conta STOIC.</p></main></noscript>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

const sw = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(registration => {
      console.log('Service Worker registered with scope:', registration.scope);
    }).catch(error => {
      console.error('Service Worker registration failed:', error);
    });
  });
}
`;

// A chave e a mesma do tema do stoic-kit (storageKeys.themePreference
// em src/lib/stoic.ts); no web o AsyncStorage mora no localStorage.
const themeBoot = `
(function () {
  try {
    var pref = window.localStorage.getItem('@cash-commit/theme_preference');
    var dark = pref === 'dark' ||
      ((pref === 'system' || !pref) &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    var color = dark ? '#1B1B1B' : '#FAFAFA';
    document.documentElement.style.backgroundColor = color;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
    var bar = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (bar) bar.setAttribute('content', dark ? 'black' : 'default');
    document.addEventListener('DOMContentLoaded', function () {
      document.body.style.backgroundColor = color;
    });
  } catch (e) { /* modo privado etc.: o app aplica o tema ao carregar */ }
})();
`;

// Idioma salvo antes da pintura (padrao CALC): o HTML nasce pt-BR e
// este script ajusta <html lang> ao idioma escolhido/sistema antes de
// pintar, para o Chrome nao oferecer traduzir pagina ja em portugues.
const langBoot = `(function(){try{var map={pt:'pt-BR',en:'en',es:'es',de:'de',it:'it',ja:'ja',he:'he'};var saved=localStorage.getItem('@cash-commit/language_preference');var route=(location.pathname.match(/^\/(en|es|de|it|ja|he)\/?$/)||[])[1];var nav=(navigator.language||'en').toLowerCase().split('-')[0];var lang=map[saved]?saved:(route||(map[nav]?nav:'en'));document.documentElement.lang=map[lang];document.documentElement.dir=lang==='he'?'rtl':'ltr';}catch(e){}})();`;
