// Textos de <head> por idioma (SEO/i18n, 7 idiomas do
// HIDRATE.SE): fonte unica em head-text.json, usada pelo app
// (syncWebHead) e pelo pre-render de deploy
// (scripts/prerender-i18n.mjs gera /, /en/, /es/ ... com hreflang).
// Ver docs/SEO-I18N.md.
import headText from "./head-text.json";

export interface HeadText {
    title: string;
    description: string;
    ogDescription: string;
    locale: string; // <html lang>
    ogLocale: string;
    intro: string; // texto estatico (noscript/SEO) da pagina inicial
}

export const HEAD_TEXT = headText as Record<string, HeadText>;
export const SEO_SITE = "https://cash.crcs.pro";

// <html lang> de cada idioma (pt nasce pt-BR).
export const HTML_LANG: Record<string, string> = {
    pt: "pt-BR", en: "en", es: "es", de: "de", it: "it", ja: "ja", he: "he",
};

// Hebraico e RTL; os outros 6 sao LTR.
export const languageDir = (language: string): "rtl" | "ltr" =>
    language === "he" ? "rtl" : "ltr";

// Idioma da rota de SEO (/en/ /es/ ...), para a primeira visita
// sem preferencia salva. So o caminho manda: na raiz vale o
// idioma do navegador/aparelho, nao o lang pt-BR do HTML.
// Null fora da web ou fora das rotas de idioma.
export function pageLanguage(): string | null {
    try {
        if (typeof window === "undefined") return null;
        const segment = window.location.pathname.split("/")[1];
        if (segment && segment !== "pt" && HEAD_TEXT[segment]) return segment;
    } catch { /* sem window: segue o aparelho */ }
    return null;
}

const setMeta = (selector: string, content: string) =>
    document.querySelector(selector)?.setAttribute("content", content);

// Mantem <head> e URL da tela inicial no idioma escolhido (web):
// <html lang>, titulo, descricao, OG/Twitter, canonical/og:url e
// o caminho (/ <-> /en/) sem recarregar, para o link compartilhado
// abrir no idioma que a pessoa ve. A preferencia salva continua
// vencendo a URL na abertura (quem decide e o provedor de idioma).
export function syncWebHead(language: string) {
    try {
        if (typeof document === "undefined") return;
        const text = HEAD_TEXT[language] ?? HEAD_TEXT.en;
        const url = `${SEO_SITE}${language === "pt" ? "/" : `/${language}/`}`;
        document.documentElement.lang = text.locale;
        document.documentElement.dir = languageDir(language);
        document.title = text.title;
        setMeta('meta[name="description"]', text.description);
        setMeta('meta[property="og:title"]', text.title);
        setMeta('meta[property="og:description"]', text.ogDescription);
        setMeta('meta[property="og:locale"]', text.ogLocale);
        setMeta('meta[property="og:url"]', url);
        setMeta('meta[name="twitter:title"]', text.title);
        setMeta('meta[name="twitter:description"]', text.ogDescription);
        document
            .querySelector('link[rel="canonical"]')
            ?.setAttribute("href", url);
        if (typeof window !== "undefined") {
            const langs = Object.keys(HEAD_TEXT).filter((l) => l !== "pt");
            const home = new RegExp(`^/(${langs.join("|")})?/?$`);
            const path = window.location.pathname;
            if (home.test(path)) {
                const nextPath = language === "pt" ? "/" : `/${language}/`;
                if (path !== nextPath) {
                    window.history.replaceState(null, "", nextPath);
                }
            }
        }
    } catch { /* nativo/sem DOM: nada a fazer */ }
}
