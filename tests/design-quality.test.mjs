import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Capturas do Caio (2026-12-22 noite): categoria vazia com gasto,
// chips cortados, barra do grafico estourando o cartao, extrato
// com bloco gigante de filtros e cartao de lancamento gigante.
const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
function styleBody(name) {
  const block = index.slice(index.indexOf(`${name}: {`));
  return block.slice(0, block.indexOf("},"));
}

test("categoria com gasto lista valor e porcentagem com espaco reservado", () => {
  assert.match(styleBody("categoryCard"), /minHeight: 128/);
  assert.match(index, /categoryShares\.get\(row\.category\)/);
  assert.match(index, /styles\.categoryScrollContent/);
  assert.doesNotMatch(index, /contentContainerStyle=\{styles\.sheetContent\}\n\s+nestedScrollEnabled\n\s+keyboardShouldPersistTaps="handled"\n\s+>\n\s+\{categories/);
});

test("chips de conta quebram linha sem corte", () => {
  assert.doesNotMatch(index, /homeChipsScroll|maxHeight: 92|maxHeight: 46/);
  assert.match(styleBody("chips"), /flexWrap: "wrap"/);
});

test("grafico com teto e respiro, barra nao sai do cartao", () => {
  assert.match(index, /chartHeight \* 0\.82/);
  assert.match(styleBody("chartBars"), /overflow: "hidden"/);
  assert.match(styleBody("chartCard"), /overflow: "hidden"/);
  assert.match(index, /Math\.min\(52/);
});

test("extrato com filtros recolhiveis e limpar facil", () => {
  assert.match(index, /const \[filtersOpen, setFiltersOpen\] = useState\(false\)/);
  assert.match(index, /\{filtersOpen \? \(/);
  assert.match(index, /t\.clearFilters/);
  assert.match(index, /styles\.activeFilters/);
  assert.equal((i18n.match(/^\s+filters:/gm) || []).length, 7);
  assert.equal((i18n.match(/^\s+clearFilters:/gm) || []).length, 7);
});

test("lancamento compacto, icones em linha centrados", () => {
  assert.match(styleBody("txActions"), /flexDirection: "row"/);
  assert.match(styleBody("txActions"), /alignItems: "center"/);
  assert.match(styleBody("txActions"), /justifyContent: "center"/);
  assert.match(styleBody("iconBtnSmall"), /alignItems: "center"/);
  assert.match(styleBody("iconBtnSmall"), /justifyContent: "center"/);
  assert.match(index, /styles\.txSide/);
});
