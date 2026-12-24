import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Relato do Caio (2026-12-23, iPhone PWA): por categoria so
// funcionava depois de abrir o statement e, ao voltar, a
// inicial ficava toda preta, tema invertido.
const index = readFileSync(
  new URL("../src/app/index.tsx", import.meta.url), "utf8");

function styleBody(name) {
  const block = index.slice(index.indexOf(`${name}: {`));
  return block.slice(0, block.indexOf("},"));
}

test("categorias aparecem na primeira abertura, sem visitar o extrato", () => {
  // A rolagem da inicial remonta ja com os dados carregados: a
  // primeira medicao nao pode ser com a lista vazia, que era o
  // que escondia as linhas ate visitar o extrato.
  assert.match(index, /key=\{loaded \? "home-loaded" : "home-loading"\}/);
  // Enquanto carrega mostra carregando, nunca cartao vazio; com
  // dados, linhas com valor e porcentagem de imediato.
  assert.match(index, /\{!loaded \? \(/);
  assert.match(index, /categoryShares\.get\(row\.category\)/);
  // Conteudo da rolagem centraliza pelos filhos, sem alignSelf
  // center no container cortando a altura no Safari.
  assert.doesNotMatch(styleBody("homeContent"), /alignSelf/);
  assert.match(styleBody("homeContent"), /alignItems: landscape \? "stretch" : "center"/);
  assert.match(styleBody("homeContent"), /flexGrow: 1/);
  assert.match(styleBody("homeCard"), /width: "100%"/);
  assert.match(styleBody("homeCard"), /maxWidth: landscape \? "100%" : contentMax/);
  assert.match(styleBody("categoryList"), /width: "100%"/);
  assert.match(styleBody("categoryRow"), /width: "100%"/);
});

test("voltar do extrato nao inverte o tema", () => {
  // Nada de history.back() ao fechar: no PWA do iOS isso pode
  // recarregar a pagina e reaplicar o tema do sistema.
  const close = index.slice(
    index.indexOf("const closeStatement"),
    index.indexOf("useEffect(() => {", index.indexOf("const closeStatement")));
  assert.doesNotMatch(close, /window\.history\.back\(\)/);
  assert.match(close, /history\.replaceState\(/);
  assert.match(close, /cashCommitScreen: "home"/);
  // Navegacao nunca mexe na preferencia de tema.
  const nav = index.slice(
    index.indexOf("const openStatement"),
    index.indexOf("// Formulario do commit"));
  assert.doesNotMatch(nav, /setThemePreference|toggleTheme/);
  // As duas telas pintam o fundo da mesma fonte de tema.
  assert.match(styleBody("home"), /backgroundColor: C\.background/);
  assert.match(styleBody("statementScreen"), /backgroundColor: C\.background/);
  assert.match(styleBody("safe"), /backgroundColor: C\.background/);
});
