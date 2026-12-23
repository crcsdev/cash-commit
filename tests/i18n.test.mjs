import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const i18n = read("src/lib/i18n.tsx");
const LANGS = ["pt", "en", "es", "de", "it", "ja", "he"];

function dictionary(lang) {
  const start = i18n.indexOf(`const ${lang}`);
  assert.notEqual(start, -1, `dicionario ${lang}`);
  const rest = i18n.slice(start);
  const end = rest.search(/\nconst (pt|en|es|de|it|ja|he)[: ]|\nexport const STRINGS/);
  const block = end === -1 ? rest : rest.slice(0, end);
  // chaves de topo (2 espacos) + categorias (4 espacos)
  return [...block.matchAll(/\n  (\w+):|\n    (\w+):/g)]
    .map((m) => m[1] ?? m[2])
    .sort();
}

test("paridade de chaves (incl. categorias) entre os 7 idiomas", () => {
  const pt = dictionary("pt");
  assert.ok(pt.length >= 50, "dicionario completo");
  for (const lang of LANGS) {
    assert.deepEqual(dictionary(lang), pt, lang);
  }
  assert.match(i18n, /STRINGS: Record<Language, Strings>/);
  assert.match(i18n, /t: STRINGS\[language\]/);
});

test("seletor tem sistema + 7 idiomas, vizinhos intactos", () => {
  const index = read("src/app/index.tsx");
  assert.match(index, /languageOptions/);
  assert.match(index, /id: "system", label: t\.languageSystem/);
  for (const [code, label] of [
    ["pt", "Português"],
    ["en", "English"],
    ["es", "Español"],
    ["de", "Deutsch"],
    ["it", "Italiano"],
    ["ja", "日本語"],
    ["he", "עברית"],
  ]) {
    assert.ok(index.includes(`id: "${code}", label: "${label}"`), code);
  }
  assert.match(index, /setPreference\(option\.id\)/);
  assert.match(index, /t\.theme/);
  assert.match(index, /setThemePreference\(option\.id\)/);
  assert.match(index, /t\.close/);
  // idioma do app repassado ao kit STOIC (perfil nos 7 idiomas)
  const layout = read("src/app/_layout.tsx");
  assert.match(layout, /<StoicProvider config=\{stoicConfig\} language=\{language\} themeColors=\{cashThemeColors\}>/);
  // datas e moeda no locale do idioma
  assert.match(index, /HTML_LANG\[language\]/);
  const tx = read("src/lib/transactions.ts");
  assert.match(tx, /MONEY_LOCALES/);
});

test("boot: salvo vence, depois rota de SEO, depois aparelho", () => {
  assert.match(i18n, /LANGUAGES\.includes\(saved as Language\)/);
  assert.match(i18n, /pageLanguage\(\)/);
  assert.match(i18n, /deviceLanguage\(\)/);
  assert.match(i18n, /LANGUAGES\.includes\(base\) \? base : "en"/);
  const head = read("src/lib/seo-head.ts");
  assert.match(head, /language === "he" \? "rtl" : "ltr"/);
  assert.match(head, /document\.documentElement\.dir = languageDir\(language\)/);
});
