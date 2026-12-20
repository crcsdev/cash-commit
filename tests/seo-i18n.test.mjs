import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
    HEAD_TEXT,
    LANGS,
    langDir,
    langUrl,
    renderHtml,
    renderSitemap,
} from "../scripts/prerender-i18n.mjs";

// HTML de origem minimo com a mesma forma do dist/index.html do
// Expo (meta/canonical/OG/Twitter/JSON-LD), sem depender do build.
const source = `<!doctype html>
<html lang="pt-BR"><head>
<title>app</title>
<meta name="description" content="descricao antiga">
<meta name="author" content="crcs.dev">
<link rel="canonical" href="https://cash.crcs.pro/">
<meta property="og:title" content="app">
<meta property="og:description" content="descricao antiga">
<meta property="og:url" content="https://cash.crcs.pro/">
<meta property="og:locale" content="pt_BR">
<meta property="og:locale:alternate" content="en_US">
<meta name="twitter:title" content="app">
<meta name="twitter:description" content="descricao antiga">
<script type="application/ld+json">{"@type":"WebApplication","author":{"@type":"Person","name":"nome pessoal"}}</script>
</head><body><div id="root"></div></body></html>`;

test("cada idioma nasce com lang, titulo, descricao e canonical proprios", () => {
    assert.deepEqual(LANGS, ["pt", "en", "es", "de", "it", "ja", "he"]);
    for (const lang of LANGS) {
        const html = renderHtml(source, lang);
        const text = HEAD_TEXT[lang];
        assert.ok(html.includes(`<html lang="${text.locale}" dir="${langDir(lang)}">`), lang);
        assert.ok(html.includes(`<title>${text.title}</title>`), lang);
        assert.ok(html.includes(`content="${text.description}"`), lang);
        assert.ok(html.includes(`property="og:title" content="${text.title}"`), lang);
        assert.ok(html.includes(`property="og:url" content="${langUrl(lang)}"`), lang);
        assert.ok(html.includes(`property="og:locale" content="${text.ogLocale}"`), lang);
        assert.ok(html.includes(`name="twitter:title" content="${text.title}"`), lang);
        assert.ok(
            html.includes(`<link rel="canonical" href="${langUrl(lang)}">`),
            lang,
        );
        assert.ok(html.includes("<noscript>"), `${lang} noscript`);
        assert.ok(html.includes(text.intro), `${lang} texto no HTML`);
        assert.ok(html.includes(`"inLanguage": "${text.locale}"`), lang);
        // autor Organization crcs.dev, nunca Person/nome pessoal
        assert.ok(html.includes('"@type": "Organization"'), lang);
        assert.ok(!html.includes('"@type": "Person"'), lang);
        assert.ok(!html.includes("nome pessoal"), lang);
    }
});

test("hreflang liga todas as versoes, com x-default no portugues", () => {
    for (const from of LANGS) {
        const html = renderHtml(source, from);
        for (const lang of LANGS) {
            assert.ok(
                html.includes(
                    `hreflang="${HEAD_TEXT[lang].locale}" href="${langUrl(lang)}"`,
                ),
                `${from} -> ${lang}`,
            );
        }
        assert.ok(html.includes('hreflang="x-default" href="https://cash.crcs.pro/"'));
    }
    // sem duplicar ao re-renderizar uma pagina ja gerada
    const again = renderHtml(renderHtml(source, "en"), "en");
    assert.equal(again.match(/hreflang="en"/g).length, 1);
    assert.equal(again.match(/rel="canonical"/g).length, 1);
});

test("sitemap lista os idiomas com alternates e paginas legais", () => {
    const sitemap = renderSitemap();
    for (const lang of LANGS) assert.ok(sitemap.includes(langUrl(lang)), lang);
    assert.ok(sitemap.includes('hreflang="x-default"'));
    assert.ok(sitemap.includes("xmlns:xhtml"));
});

test("rota [lang] validada, idioma da pagina e vizinhos intactos", () => {
    const route = readFileSync(new URL("../src/app/[lang].tsx", import.meta.url), "utf8");
    assert.ok(route.includes('["en", "es", "de", "it", "ja", "he"]'), "rota so aceita idiomas existentes");
    assert.ok(route.includes("Redirect"), "idioma invalido volta para /");
    const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
    assert.ok(i18n.includes("pageLanguage"), "sem preferencia salva vale a pagina");
    assert.ok(i18n.includes("syncWebHead"), "troca sincroniza lang/URL/canonical");
    const helper = readFileSync(new URL("../src/lib/seo-head.ts", import.meta.url), "utf8");
    assert.ok(helper.includes("document.documentElement.lang"));
    assert.ok(helper.includes("window.history.replaceState"));
    assert.ok(helper.includes('link[rel="canonical"]'));
    const html = readFileSync(new URL("../src/app/+html.tsx", import.meta.url), "utf8");
    assert.ok(!html.includes('"@type": "Person"') && !html.includes("Person"), "sem autor Person");
    assert.ok(html.includes('hreflang="en"') || html.includes('hrefLang="en"'), "hreflang no +html");
    const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
    assert.ok(robots.includes("Sitemap: https://cash.crcs.pro/sitemap.xml"));
    const workbox = readFileSync(new URL("../workbox-config.js", import.meta.url), "utf8");
    assert.ok(workbox.includes("navigateFallbackDenylist"), "denylist");
    assert.ok(workbox.includes("(en|es|de|it|ja|he)"), "denylist /en");
    assert.ok(workbox.includes("html"), "precache html");
    const manifest = readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8");
    assert.ok(manifest.includes('"start_url"'), "manifest intacto");
});
