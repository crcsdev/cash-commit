import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Pedido do Caio (2026-12-22): extrato fora da inicial (nao
// tumultuar), inicial fixa sem rolagem com o que ja existia, e
// formulario de adicionar sem estourar a largura do iPhone.
const index = readFileSync(
  new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(
  new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

const homeStart = index.indexOf('screen === "home"');
const statementStart = index.indexOf('styles.statementScreen');
const modalStart = index.indexOf("Modal: comitar movimentacao");
const home = index.slice(homeStart, statementStart);
const statement = index.slice(statementStart, modalStart);

function styleBody(name) {
  const block = index.slice(index.indexOf(`${name}: {`));
  return block.slice(0, block.indexOf("},"));
}

test("inicial sem extrato e sem rolagem da pagina", () => {
  assert.ok(homeStart > 0 && statementStart > homeStart);
  // Nada de lista de movimentacoes nem titulo do extrato na inicial.
  assert.doesNotMatch(home, /statementItems|monthTransactions|txRow/);
  // Inicial e coluna fixa; rolagem so dentro de blocos (contas e
  // resumo por categoria), nunca a pagina inteira.
  assert.match(home, /styles\.home/);
  assert.match(styleBody("home"), /flex: 1/);
  assert.match(styleBody("home"), /minHeight: 0/);
  assert.match(home, /styles\.categoryScroll/);
  assert.match(home, /homeChipsScroll/);
  // O que ja existia continua: caixa total, saldos por conta,
  // grafico, resumo por categoria e botao adicionar.
  for (const kept of [
    "t.totalCash", "t.byAccount", "balances.map", "t.chartTitle",
    "t.byCategory", "openNewCommit", "t.monthBalance",
  ]) {
    assert.ok(home.includes(kept), `sumiu da inicial: ${kept}`);
  }
  // Grafico encolhe em tela baixa; area segura inferior respeitada.
  assert.match(index, /chartHeight = Math\.max\(36/);
  assert.match(index, /compactHome = windowHeight < 760/);
  assert.match(index, /edges=\{\["top", "left", "right", "bottom"\]\}/);
  // Botoes de acao nao encolhem para fora da tela.
  assert.match(styleBody("homeActions"), /flexShrink: 0/);
  assert.match(styleBody("categoryCard"), /flex: 1/);
  assert.match(styleBody("categoryCard"), /minHeight: 0/);
});

test("extrato acessivel e completo, com filtros", () => {
  // Botao Extrato na inicial: icone de lista centrado nos dois
  // eixos, rotulo acessivel/dica no idioma da tela.
  assert.match(home, /onPress=\{\(\) => setScreen\("statement"\)\}/);
  assert.match(home, /accessibilityLabel=\{t\.statement\}/);
  assert.match(home, /<ActionIcon name="statement"/);
  assert.match(styleBody("statementBtn"), /alignItems: "center"/);
  assert.match(styleBody("statementBtn"), /justifyContent: "center"/);
  // Voltar para a inicial e adicionar direto do extrato.
  assert.match(statement, /onPress=\{\(\) => setScreen\("home"\)\}/);
  assert.match(statement, /accessibilityLabel=\{t\.back\}/);
  assert.match(statement, /openNewCommit/);
  // Filtros: mes, conta, forma e categoria.
  for (const filter of [
    "setMonthOffset", "setWalletFilter", "setMethodFilter",
    "setCategoryFilter", "t.byAccount", "t.methods", "t.category",
  ]) {
    assert.ok(statement.includes(filter), `filtro ausente: ${filter}`);
  }
  assert.match(index, /item\.kind === "tx" && item\.tx\.category === categoryFilter/);
  // Historico completo: editar, excluir, marca de editado e
  // historico de edicoes, para lancamento e transferencia.
  for (const kept of [
    "openEditTransaction", "openEditTransfer", "handleDelete(",
    "handleDeleteTransfer", "t.edited", 'setModal("history")',
    "accessibilityLabel={t.edit}", "accessibilityLabel={t.delete}",
    "accessibilityLabel={t.history}",
  ]) {
    assert.ok(statement.includes(kept), `sumiu do extrato: ${kept}`);
  }
  assert.equal((statement.match(/<ActionIcon name="edit"/g) || []).length, 2);
  assert.equal((statement.match(/<ActionIcon name="trash"/g) || []).length, 2);
  assert.equal((statement.match(/<ActionIcon name="history"/g) || []).length, 2);
  // Extrato nos 7 idiomas.
  const count = (i18n.match(/^\s+statement:/gm) || []).length;
  assert.equal(count, 7, `statement em ${count} idiomas`);
});

test("formulario e paineis cabem na largura estreita", () => {
  // Chips quebram de linha dentro do bloco e nunca passam dele.
  assert.match(styleBody("chips"), /flexWrap: "wrap"/);
  assert.match(styleBody("chips"), /maxWidth: "100%"/);
  assert.match(styleBody("chip"), /maxWidth: "100%"/);
  assert.match(styleBody("chip"), /minWidth: 0/);
  assert.match(styleBody("chip"), /flexShrink: 1/);
  // Campos, botoes e paineis de criacao encolhem sem corte.
  for (const style of [
    "input", "btn", "flexBtn", "quickCreateBox", "categoryDeleteBox",
    "categoryEditBox", "sheet", "sheetContent", "row", "txRow",
  ]) {
    const body = styleBody(style);
    assert.match(body, /maxWidth: "100%"|maxWidth: 520/, style);
    assert.match(body, /minWidth: 0/, style);
  }
  assert.match(styleBody("input"), /width: "100%"/);
  assert.match(styleBody("flexBtn"), /flex: 1/);
  // Texto de chip/botao quebra dentro do botao, centrado.
  assert.match(styleBody("btnText"), /flexShrink: 1/);
  assert.match(styleBody("btnPrimaryText"), /flexShrink: 1/);
  // Folha do commit e das outras telas com conteudo limitado.
  assert.match(index, /styles\.sheet\} contentContainerStyle=\{styles\.sheetContent\}/);
  assert.ok((index.match(/contentContainerStyle=\{styles\.sheetContent\}/g) || []).length >= 5);
  // Data/hora no web limitadas a coluna.
  assert.equal((index.match(/maxWidth: "100%", minWidth: 0, boxSizing/g) || []).length, 2);
  // Filhos flexiveis podem encolher (sem min-width automatico
  // empurrando para fora no web).
  assert.doesNotMatch(index, /style=\{\{ flex: 1 \}\}/);
  // Icones nao encolhem nem cortam.
  assert.match(styleBody("iconBtn"), /flexShrink: 0/);
  assert.match(styleBody("iconBtnSmall"), /flexShrink: 0/);
});
