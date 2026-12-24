import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Pedidos do Caio (2026-12-22): extrato fora da inicial (nao
// tumultuar), formulario sem estourar a largura, e depois scroll
// liberado na inicial para cada bloco ter o tamanho necessario.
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
  const block = index.slice(index.indexOf(`\n    ${name}:`));
  const ternary = /^\n    \w+: landscape/.test(block);
  const end = ternary ? block.indexOf("\n    },") : block.indexOf("},");
  return block.slice(0, end);
}

test("inicial sem extrato, com rolagem natural e rodape fixo", () => {
  assert.ok(homeStart > 0 && statementStart > homeStart);
  // Nada de lista de movimentacoes nem titulo do extrato na inicial.
  assert.doesNotMatch(home, /statementItems|monthTransactions|txRow/);
  // Inicial rola naturalmente; header e rodape ficam fora da
  // rolagem. Categorias todas visiveis, sem rolagem interna.
  // Chips de conta quebram de linha sem corte.
  assert.match(home, /styles\.homeScroll/);
  assert.match(home, /styles\.homeContent/);
  assert.match(styleBody("homeScroll"), /flex: 1/);
  assert.match(home, /styles\.categoryList/);
  assert.doesNotMatch(home, /categoryScroll|nestedScrollEnabled/);
  assert.ok(home.indexOf("styles.homeActions") > home.indexOf("</ScrollView>"));
  assert.doesNotMatch(index, /homeChipsScroll/);
  // O que ja existia continua: caixa total, saldos por conta,
  // grafico, resumo por categoria e botao adicionar.
  for (const kept of [
    "t.totalCash", "t.byAccount", "balances.map", "t.chartTitle",
    "t.byCategory", "openNewCommit", "t.monthBalance",
  ]) {
    assert.ok(home.includes(kept), `sumiu da inicial: ${kept}`);
  }
  // Grafico em altura natural; area segura inferior respeitada.
  assert.match(index, /chartHeight = landscape \? 72 : 96/);
  assert.doesNotMatch(index, /compactHome|homeCompact|chartHidden/);
  assert.match(index, /edges=\{\["top", "left", "right", "bottom"\]\}/);
  // Botoes de acao nao encolhem para fora da tela.
  assert.match(styleBody("homeActions"), /flexShrink: 0/);
  assert.doesNotMatch(styleBody("categoryCard"), /flex: 1|minHeight/);
  assert.match(styleBody("homeCard"), /padding: 16/);
});

test("extrato acessivel e completo, com filtros", () => {
  // Botao Extrato na inicial: icone de lista centrado nos dois
  // eixos, rotulo acessivel/dica no idioma da tela.
  assert.match(home, /onPress=\{openStatement\}/);
  assert.match(home, /accessibilityLabel=\{t\.statement\}/);
  assert.match(home, /<ActionIcon name="statement"/);
  assert.match(styleBody("statementBtn"), /alignItems: "center"/);
  assert.match(styleBody("statementBtn"), /justifyContent: "center"/);
  // Voltar para a inicial e adicionar direto do extrato.
  assert.match(statement, /onPress=\{closeStatement\}/);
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
  // Lancamento, transferencia e movimento de cartao (fatura/aplicacao).
  assert.equal((statement.match(/<ActionIcon name="edit"/g) || []).length, 6); // tx, cartao, registro, movimento, entre caixas, transferencia
  assert.equal((statement.match(/<ActionIcon name="trash"/g) || []).length, 5); // registro apaga na folha de edicao, com confirmacao
  assert.equal((statement.match(/<ActionIcon name="history"/g) || []).length, 6);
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
    assert.match(body, /maxWidth: "100%"|maxWidth: (sheetMax|contentMax)/, style);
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
  assert.ok((index.match(/maxWidth: "100%", minWidth: 0, boxSizing/g) || []).length >= 2);
  // Filhos flexiveis podem encolher (sem min-width automatico
  // empurrando para fora no web).
  assert.doesNotMatch(index, /style=\{\{ flex: 1 \}\}/);
  // Icones nao encolhem nem cortam.
  assert.match(styleBody("iconBtn"), /flexShrink: 0/);
  assert.match(styleBody("iconBtnSmall"), /flexShrink: 0/);
});

test("voltar do extrato retorna a inicial com porcentagens", () => {
  // Primeira tela ao abrir: inicial, nunca extrato/menu.
  assert.match(index, /useState<"home" \| "statement">\("home"\)/);
  // Porcentagens moram na inicial e o cartao de categorias nao
  // some quando o mes/filtro nao tem gasto.
  assert.ok(home.includes("categoryShares.get(row.category)"));
  assert.ok(home.includes("t.byCategory"));
  assert.doesNotMatch(home, /categories\.length > 0 \?/);
  assert.ok(home.includes("t.emptyMonth"));
  // Abrir o extrato guarda mes e filtros da inicial; voltar
  // restaura todos, para filtro do extrato nao esvaziar a
  // inicial (forma/categoria so existem no extrato).
  assert.match(index, /homeReturnRef\.current = \{\s*monthOffset,\s*walletFilter,\s*methodFilter,\s*categoryFilter,\s*dayFilter,\s*typeFilter,\s*\}/);
  for (const restore of [
    "setMonthOffset(saved.monthOffset)",
    "setWalletFilter(saved.walletFilter)",
    "setMethodFilter(saved.methodFilter)",
    "setCategoryFilter(saved.categoryFilter)",
    'setScreen("home")',
  ]) {
    assert.ok(index.includes(restore), `voltar nao restaura: ${restore}`);
  }
  // Voltar do navegador/PWA e do Android tambem cai na inicial.
  assert.match(index, /history\.pushState\(\s*\{ cashCommitScreen: "statement" \}/);
  assert.match(index, /addEventListener\("popstate", onPopState\)/);
  assert.match(index, /screenRef\.current === "statement"[\s\S]*?restoreHome\(\)/);
  assert.match(index, /BackHandler\.addEventListener\(\s*"hardwareBackPress"/);
  // Editar pelo extrato e salvar, ou fechar o formulario, nao
  // troca de tela: continua no extrato. Menu/configuracoes
  // voltar tambem nao perde a tela de origem.
  const commitHandler = index.slice(
    index.indexOf("const handleCommit"),
    index.indexOf("const handleDelete ="));
  assert.doesNotMatch(commitHandler, /setScreen/);
  assert.match(commitHandler, /setModal\(null\)/);
  assert.match(index, /onPress=\{\(\) => \{ closeQuickCreate\(\); setEditingItem\(null\); setModal\(null\); \}\}/);
  assert.match(index, /onPress=\{\(\) => setMenuView\("main"\)\}/);
});
