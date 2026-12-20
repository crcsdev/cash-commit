import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../src/app/+html.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
test("html lang acompanha idioma do app (Chrome nao oferece traduzir PT)", () => {
  // nasce pt-BR, nunca lang fixo divergente, sem notranslate
  assert.match(html, /<html lang="pt-BR"/);
  assert.doesNotMatch(html, /<html lang="en"/);
  assert.doesNotMatch(html + i18n, /notranslate/);
  // boot antes da pintura le a preferencia salva (AsyncStorage web = localStorage)
  assert.match(html, /langBoot/);
  assert.ok(html.includes("localStorage.getItem('@cash-commit/language_preference')"));
  assert.match(html, /document\.documentElement\.lang='pt-BR'/);
  assert.match(html, /document\.documentElement\.lang='en'/);
  // provider sincroniza ao trocar, so apos resolver o salvo
  assert.match(i18n, /document\.documentElement\.lang = language === "pt" \? "pt-BR" : "en"/);
  assert.match(i18n, /langResolved/);
  // vizinhos: manifest, tema e controle de idioma continuam
  assert.match(html, /rel="manifest"/);
  assert.match(html, /themeBoot/);
  assert.match(index, /languageOptions/);
  assert.match(index, /setPreference/);
});
