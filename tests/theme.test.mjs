import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  parseThemePreference,
  resolveThemeMode,
} from "../packages/stoic-kit/src/themeLogic.ts";

const theme = readFileSync(
  new URL("../packages/stoic-kit/src/theme.tsx", import.meta.url), "utf8");
const html = readFileSync(new URL("../src/app/+html.tsx", import.meta.url), "utf8");
const stoic = readFileSync(new URL("../src/lib/stoic.ts", import.meta.url), "utf8");
const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");
const transactions = readFileSync(
  new URL("../src/lib/transactions.ts", import.meta.url), "utf8");

test("escolha manual vence sempre, sistema so sem escolha", () => {
  // Entrar varias vezes com o sistema mudando nao alterna o tema.
  for (const system of ["light", "dark", null, undefined]) {
    assert.equal(resolveThemeMode("dark", system), "dark");
    assert.equal(resolveThemeMode("light", system), "light");
  }
  assert.equal(resolveThemeMode("system", "dark"), "dark");
  assert.equal(resolveThemeMode("system", "light"), "light");
  assert.equal(resolveThemeMode("system", null), "light");
  assert.equal(parseThemePreference("dark"), "dark");
  assert.equal(parseThemePreference("light"), "light");
  assert.equal(parseThemePreference("system"), "system");
  assert.equal(parseThemePreference(null), null);
  assert.equal(parseThemePreference("lixo"), null);
});

test("app ja nasce na escolha salva, abrir nao vira o tema", () => {
  // Leitura sincrona do localStorage na criacao do estado (web/PWA),
  // nao nasce em system para virar depois da pintura.
  assert.match(theme, /readSavedPreferenceSync\(storageKey\) \?\? "system"/);
  assert.match(theme, /window\.localStorage\.getItem\(storageKey\)/);
  // No web nao rele assincrono depois; no nativo, troca manual feita
  // no caminho nao e desfeita pela leitura que chega depois.
  assert.match(theme, /if \(Platform\.OS === "web"\) return;/);
  assert.match(theme, /!manualChangeRef\.current/);
  assert.match(theme, /manualChangeRef\.current = true;/);
  // Boot antes da pintura usa a mesma chave da preferencia.
  assert.ok(stoic.includes("themePreference: \"@cash-commit/theme_preference\""));
});

  assert.ok(html.includes("@cash-commit/theme_preference"));
test("tema e local do aparelho, sync STOIC nao sobrescreve", () => {
  assert.doesNotMatch(storage, /theme/i);
  assert.doesNotMatch(transactions, /themePreference|theme_preference/);
});
