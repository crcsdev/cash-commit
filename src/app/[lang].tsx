import { Redirect, useLocalSearchParams } from "expo-router";
import Index from "./index";

const LANGS = ["en", "es", "de", "it", "ja", "he"];

// Entradas de SEO por idioma (/en/): o deploy gera um index.html
// estatico para cada uma (scripts/prerender-i18n.mjs) e esta rota
// abre a mesma tela inicial. O idioma inicial vem do caminho/lang
// do HTML pre-renderizado, se nao houver preferencia salva; trocar
// no menu salva a escolha e ela vale em qualquer URL.
export function generateStaticParams() {
    return LANGS.map((lang) => ({ lang }));
}

export default function LangIndex() {
    const { lang } = useLocalSearchParams<{ lang?: string }>();
    if (!lang || !LANGS.includes(lang)) return <Redirect href="/" />;
    return <Index />;
}
