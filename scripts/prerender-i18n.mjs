// Pre-render de SEO/i18n: depois do `expo export`, gera uma entrada
// HTML estatica por idioma a partir do dist/index.html:
//   /    -> portugues (padrao, x-default)
//   /en/ -> ingles
// Cada uma ja nasce com <html lang>, titulo, descricao, canonical
// proprio, Open Graph/Twitter, JSON-LD (inLanguage), hreflang
// reciproco completo e texto real no <noscript> — o robo de busca
// le o idioma certo sem executar o JavaScript do app.
//
// A troca de idioma DENTRO do app continua igual: quem abre /en/ sem
// preferencia salva comeca em ingles (o app le o caminho/lang do
// HTML); ao trocar no menu, a escolha e salva e passa a valer em
// qualquer URL, e a URL da tela inicial acompanha (/ <-> /en/) sem
// recarregar, junto com canonical/og:url (ver seo-head).
//
// Fonte dos textos: src/lib/head-text.json (mesma do app). Ver docs/SEO-I18N.md.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const HEAD_TEXT = JSON.parse(
    readFileSync(join(root, "src/lib/head-text.json"), "utf8"),
);
export const LANGS = ["pt", "en", "es", "de", "it", "ja", "he"].filter(
    (l) => HEAD_TEXT[l],
);
export const SITE = "https://cash.crcs.pro";
const APP_NAME = "Cash Commit";
// Paginas legais/documentacao que tambem entram no sitemap. Entradas
// com pt/en sao pares de traducao e ganham alternates hreflang.
export const EXTRA_URLS = [];
// crcs.pro: o sitemap vem de scripts/build-docs.mjs (docs PT/EN);
// aqui ele e apenas completado com /en/ e os alternates, sem
// apagar nenhuma URL ja listada.
const PRESERVE_SITEMAP = false;

export const langPath = (lang) => (lang === "pt" ? "/" : `/${lang}/`);
export const langUrl = (lang) => `${SITE}${langPath(lang)}`;
export const langDir = (lang) => (lang === "he" ? "rtl" : "ltr");

const esc = (s) =>
    s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

const hreflangLinks = () =>
    [
        ...LANGS.map(
            (l) =>
                `  <link rel="alternate" hreflang="${HEAD_TEXT[l].locale}" href="${langUrl(l)}">`,
        ),
        `  <link rel="alternate" hreflang="x-default" href="${langUrl("pt")}">`,
    ].join("\n");

const setMeta = (html, selector, content) => {
    const re = new RegExp(
        `(<meta[^>]*${selector}[^>]*content=")[^"]*(")`,
        "i",
    );
    if (re.test(html)) return html.replace(re, `$1${esc(content)}$2`);
    const attr = selector.startsWith("property=")
        ? `property=${selector.slice("property=".length)}`
        : `name=${selector.slice("name=".length)}`;
    return html.replace(
        "</head>",
        `  <meta ${attr} content="${esc(content)}">\n</head>`,
    );
};

export function renderHtml(source, lang) {
    const text = HEAD_TEXT[lang];
    const url = langUrl(lang);
    let html = source;

    html = html.replace(/<html lang="[^"]*"( dir="[^"]*")?/, `<html lang="${text.locale}" dir="${langDir(lang)}"`);
    if (/<title>[^<]*<\/title>/.test(html)) {
        html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(text.title)}</title>`);
    } else {
        html = html.replace("</head>", `  <title>${esc(text.title)}</title>\n</head>`);
    }
    html = setMeta(html, 'name="description"', text.description);
    html = setMeta(html, 'name="author"', "crcs.dev");
    html = setMeta(html, 'property="og:title"', text.title);
    html = setMeta(html, 'property="og:description"', text.ogDescription);
    html = setMeta(html, 'property="og:url"', url);
    html = setMeta(html, 'property="og:locale"', text.ogLocale);
    html = setMeta(html, 'name="twitter:title"', text.title);
    html = setMeta(html, 'name="twitter:description"', text.ogDescription);

    // canonical proprio + hreflang de todas as versoes (sem duplicar)
    html = html.replace(/\s*<link rel="alternate" hreflang="[^"]*"[^>]*>/gi, "");
    html = html.replace(/\s*<meta property="og:locale:alternate"[^>]*>/g, "");
    if (/<link rel="canonical" href="[^"]*"\s*\/?>/.test(html)) {
        html = html.replace(
            /<link rel="canonical" href="[^"]*"\s*\/?>/,
            `<link rel="canonical" href="${url}">\n${hreflangLinks()}`,
        );
    } else {
        html = html.replace(
            "</head>",
            `  <link rel="canonical" href="${url}">\n${hreflangLinks()}\n</head>`,
        );
    }
    const alternates = LANGS.filter((l) => l !== lang)
        .map(
            (l) =>
                `  <meta property="og:locale:alternate" content="${HEAD_TEXT[l].ogLocale}">`,
        )
        .join("\n");
    html = html.replace(
        /(<meta property="og:locale" content="[^"]*"\s*\/?>)/,
        `$1\n${alternates}`,
    );

    // JSON-LD no idioma da pagina, autor Organization crcs.dev
    const ld = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: APP_NAME,
        url,
        description: text.description,
        inLanguage: text.locale,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web, Android, iOS",
        image: "https://cash.crcs.pro/og-image.png",
        offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
        author: { "@type": "Organization", name: "crcs.dev", url: "https://crcs.pro/" },
    };
    const ldTag = `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n  </script>`;
    if (/<script type="application\/ld\+json">[\s\S]*?<\/script>/.test(html)) {
        html = html.replace(
            /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
            ldTag,
        );
    } else {
        html = html.replace("</head>", `  ${ldTag}\n</head>`);
    }

    // Texto real no HTML (sem JavaScript): titulo, descricao e links
    // para as outras versoes. Com JS, quem aparece e o app.
    const links = LANGS.filter((l) => l !== lang)
        .map((l) => `<a href="${langPath(l)}">${HEAD_TEXT[l].locale}</a>`)
        .join(" · ");
    const noscript =
        `<noscript><main><h1>${esc(text.title)}</h1>` +
        `<p>${esc(text.intro)}</p><p>${esc(text.description)}</p>` +
        `<nav>${links}</nav></main></noscript>`;
    if (/<noscript>[\s\S]*?<\/noscript>/.test(html)) {
        html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, noscript);
    } else if (html.includes("</body>")) {
        html = html.replace("</body>", `${noscript}\n</body>`);
    } else {
        html += noscript;
    }

    return html;
}

const alternatesXml = (pt, en) =>
    [
        `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${pt}"/>`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${en}"/>`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${pt}"/>`,
    ].join("\n");

export function renderSitemap(sourceXml) {
    if (PRESERVE_SITEMAP && sourceXml) {
        // Completa o sitemap existente (docs PT/EN): garante /en/ e
        // alternates em cada par de traducao, sem remover URLs.
        const locs = [...sourceXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
            (m) => m[1],
        );
        if (!locs.includes(langUrl("en"))) locs.splice(1, 0, langUrl("en"));
        const pairOf = (loc) => {
            if (loc === langUrl("pt") || loc === langUrl("en"))
                return [langUrl("pt"), langUrl("en")];
            if (loc === `${SITE}/docs/` || loc === `${SITE}/docs/index.en.html`)
                return [`${SITE}/docs/`, `${SITE}/docs/index.en.html`];
            if (loc.endsWith(".en.html")) {
                const pt = loc.replace(/\.en\.html$/, ".html");
                if (locs.includes(pt)) return [pt, loc];
            } else if (loc.endsWith(".html")) {
                const en = loc.replace(/\.html$/, ".en.html");
                if (locs.includes(en)) return [loc, en];
            }
            return null;
        };
        const urls = locs.map((loc) => {
            const pair = pairOf(loc);
            return pair
                ? `  <url>\n    <loc>${loc}</loc>\n${alternatesXml(pair[0], pair[1])}\n  </url>`
                : `  <url><loc>${loc}</loc></url>`;
        });
        return (
            '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
            'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
            urls.join("\n") +
            "\n</urlset>\n"
        );
    }
    const alternates = [
        ...LANGS.map(
            (l) =>
                `    <xhtml:link rel="alternate" hreflang="${HEAD_TEXT[l].locale}" href="${langUrl(l)}"/>`,
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${langUrl("pt")}"/>`,
    ].join("\n");
    const urls = LANGS.map(
        (l) => `  <url>\n    <loc>${langUrl(l)}</loc>\n${alternates}\n  </url>`,
    );
    for (const extra of EXTRA_URLS) {
        urls.push(
            extra.pt && extra.en
                ? `  <url>\n    <loc>${extra.loc}</loc>\n${alternatesXml(extra.pt, extra.en)}\n  </url>`
                : `  <url><loc>${extra.loc}</loc></url>`,
        );
    }
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
        'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
        urls.join("\n") +
        "\n</urlset>\n"
    );
}

const isMain =
    process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
    const dist = join(root, "dist");
    const source = readFileSync(join(dist, "index.html"), "utf8");
    for (const lang of LANGS) {
        const dir = lang === "pt" ? dist : join(dist, lang);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, "index.html"), renderHtml(source, lang));
        // Rota estatica do Expo pode gerar dist/en.html com o head
        // padrao; a entrada canonica e /en/ (dist/en/index.html).
        if (lang !== "pt") rmSync(join(dist, `${lang}.html`), { force: true });
        rmSync(join(dist, "[lang].html"), { force: true });
        console.log(`prerender: ${langPath(lang)} (${HEAD_TEXT[lang].locale})`);
    }
    let sourceXml = null;
    try {
        sourceXml = readFileSync(join(dist, "sitemap.xml"), "utf8");
    } catch { /* sem sitemap previo: gera do zero */ }
    writeFileSync(join(dist, "sitemap.xml"), renderSitemap(sourceXml));
    console.log("prerender: sitemap.xml com hreflang");
}
