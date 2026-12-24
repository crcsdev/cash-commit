import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Relato do Caio (2026-12-23, iPhone PWA): ao voltar do
// statement, so a barra do rodape (statement/+) ficava preta.
// E pedido dele: diminuir o contraste, cinza mais claro no
// tema claro e cinza suave no tema escuro, sem preto puro
// sobre branco puro nos blocos principais.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const index = read("../src/app/index.tsx");
const layout = read("../src/app/_layout.tsx");
const html = read("../src/app/+html.tsx");
const palette = read("../src/lib/theme-colors.ts");

function styleBody(name) {
  const start = index.indexOf("\n    " + name + ":");
  const block = index.slice(start);
  // Estilo ternario (landscape/retrato) tem dois blocos.
  const ternary = /^\n    \w+: landscape/.test(block);
  const end = ternary ? block.indexOf("\n    },") : block.indexOf("},");
  return block.slice(0, end);
}

test("rodape pinta da mesma fonte de tema ao voltar do statement", () => {
  // Fundo explicito inline da fonte atual do tema, nao so da
  // folha de estilos: o Safari do PWA repinta o no remontado
  // com a cor certa em claro, escuro e aparelho.
  assert.match(index, /key=\{"home-actions-" \+ themeMode\}/);
  assert.match(index, /styles\.homeActions, \{ backgroundColor: colors\.background \}/);
  assert.match(index, /styles\.statementBtn, \{ backgroundColor: colors\.surface, borderColor: colors\.border \}/);
  assert.match(index, /styles\.plusBtn,\s*\{ backgroundColor: colors\.primary, borderColor: colors\.border \}/);
  assert.match(styleBody("homeActions"), /backgroundColor: C\.background/);
  assert.match(styleBody("statementBtn"), /backgroundColor: C\.surface/);
  assert.match(styleBody("plusBtn"), /backgroundColor: C\.primary/);
  // Icones do rodape centrados nos dois eixos.
  assert.match(styleBody("statementBtn"), /alignItems: "center"/);
  assert.match(styleBody("statementBtn"), /justifyContent: "center"/);
  assert.match(styleBody("plusBtn"), /alignItems: "center"/);
  assert.match(styleBody("plusBtn"), /justifyContent: "center"/);
});

test("contraste suave: cinzas, sem preto/branco puros nos blocos", () => {
  assert.match(layout, /themeColors=\{cashThemeColors\}/);
  for (const hex of ["#FAFAFA", "#F1F1F1", "#6E6E6E", "#1B1B1B", "#262626", "#B5B5B5"]) {
    assert.ok(palette.includes(hex), hex);
  }
  // Nenhum bloco principal em preto puro ou branco puro: fundo,
  // superficie, texto, borda e primario fora dos extremos.
  for (const key of ["background", "surface", "surfaceSecondary", "text", "border", "primary"]) {
    const values = [...palette.matchAll(new RegExp(key + ": \"(#[0-9A-Fa-f]{6})\"", "g"))].map((m) => m[1].toUpperCase());
    assert.equal(values.length, 2, key);
    for (const value of values) {
      assert.notEqual(value, "#000000", key);
      assert.notEqual(value, "#FFFFFF", key);
    }
  }
  // Boot e barra do navegador acompanham a paleta suave.
  assert.ok(html.includes("#1B1B1B"));
  assert.ok(html.includes("#FAFAFA"));
  assert.doesNotMatch(html, /dark \? '#000000' : '#FFFFFF'/);
  assert.match(layout, /const color = colors\.background/);
});
