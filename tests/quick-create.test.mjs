import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  accountBalances,
  categoryNameTaken,
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  DEFAULT_METHODS,
  makeAccount,
  makeCategory,
  makeMethod,
  makeTransaction,
  methodNameTaken,
  sanitizeCashData,
  totalCashBalanceCents,
  walletNameTaken,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

test("criar categoria no commit e salvar lancamento com ela", () => {
  const created = makeCategory("Pets");
  const tx = makeTransaction({
    amountCents: 700, type: "out", description: "racao",
    category: created.id, accountId: "bank", methodId: "pix", methodName: "Pix",
    now: new Date(2026, 11, 22),
  });
  const data = sanitizeCashData({
    version: 1, transactions: [tx],
    categories: [...DEFAULT_CATEGORIES, created],
    accounts: DEFAULT_ACCOUNTS, methods: DEFAULT_METHODS,
  });
  assert.equal(data.transactions[0].category, created.id);
  assert.equal(data.categories.at(-1).name, "Pets");
  // Nome repetido (sem diferenciar caixa) e recusado.
  assert.equal(categoryNameTaken(data.categories, "pets"), true);
  // Sync: ida e volta JSON preserva categoria nova e lancamento.
  const round = sanitizeCashData(JSON.parse(JSON.stringify(data)));
  assert.equal(round.categories.at(-1).name, "Pets");
  assert.equal(round.transactions[0].category, created.id);
});

test("criar forma ligada no commit e pagar descontando da conta", () => {
  const accounts = [
    { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
    { id: "bank", name: null, openingBalanceCents: 20000, archived: false },
  ];
  const created = makeMethod("Cartão novo", "bank");
  const tx = makeTransaction({
    amountCents: 200, type: "out", description: "estacionamento",
    category: "transport", accountId: created.accountId,
    methodId: created.id, methodName: created.name,
    now: new Date(2026, 11, 22),
  });
  const data = sanitizeCashData({
    version: 1, transactions: [tx], categories: DEFAULT_CATEGORIES,
    accounts, methods: [...DEFAULT_METHODS, created],
  });
  const rows = Object.fromEntries(
    accountBalances(data).map((r) => [r.account.id, r.balanceCents]));
  assert.deepEqual(rows, { cash: 10000, bank: 19800 });
  assert.equal(totalCashBalanceCents(data), 29800);
  assert.equal(methodNameTaken(data.methods, "cartão novo"), true);
  const round = sanitizeCashData(JSON.parse(JSON.stringify(data)));
  assert.equal(round.methods.at(-1).accountId, "bank");
  assert.equal(round.transactions[0].methodId, created.id);
});

test("conta nova dentro da criacao da forma vira a origem", () => {
  const account = makeAccount("Poupança", 5000);
  const method = makeMethod("Pix poupança", account.id);
  const data = sanitizeCashData({
    version: 1, transactions: [], categories: DEFAULT_CATEGORIES,
    accounts: [...DEFAULT_ACCOUNTS, account],
    methods: [...DEFAULT_METHODS, method],
  });
  assert.equal(data.methods.at(-1).accountId, account.id);
  assert.equal(walletNameTaken(data.accounts, "poupança"), true);
  assert.equal(totalCashBalanceCents(data), 5000);
});

test("tela: + centrado nos chips, painel inline, cancelar preserva o commit", () => {
  // Botao + ao lado das formas e das categorias, icone centrado
  // (iconBtnSmall 38x38 com align/justify center, regra do Caio).
  assert.match(index, /onPress=\{openQuickMethod\}/);
  assert.match(index, /onPress=\{openQuickCategory\}/);
  assert.match(index, /accessibilityLabel=\{t\.newMethod\}/);
  assert.match(index, /accessibilityLabel=\{t\.newCategory\}/);
  assert.match(index, /accessibilityLabel=\{t\.newAccount\}/);
  const small = index.slice(index.indexOf("iconBtnSmall: {"));
  const body = small.slice(0, small.indexOf("},"));
  assert.match(body, /alignItems: "center"/);
  assert.match(body, /justifyContent: "center"/);
  // Painel inline na mesma folha, sem empilhar Modal.
  assert.match(index, /quickCreate === "method"/);
  assert.match(index, /quickCreate === "category"/);
  assert.match(index, /styles\.quickCreateBox/);
  // Criou, ja fica selecionado no lancamento aberto.
  assert.match(index, /setCategory\(created\.id\)/);
  assert.match(index, /setSelectedMethod\(created\.id\)/);
  assert.match(index, /setQuickMethodAccount\(created\.id\)/);
  // Nome repetido avisa e nao cria.
  assert.match(index, /setQuickCategoryError\(t\.categoryExists\)/);
  assert.match(index, /setQuickMethodError\(t\.methodExists\)/);
  assert.match(index, /setQuickAccountError\(t\.accountExists\)/);
  // Cancelar so fecha o painel: nao limpa valor/descricao/data.
  const close = index.slice(index.indexOf("const closeQuickCreate"));
  const closeBody = close.slice(0, close.indexOf("};"));
  assert.doesNotMatch(closeBody, /setAmount|setDescription|setDateText|setTimeText|setCategory\(|setSelectedMethod\(/);
  // Salva e sincroniza pelo mesmo caminho (applyData).
  assert.match(index, /categories: \[\.\.\.categoriesRef\.current, created\]/);
  assert.match(index, /methods: \[\.\.\.methodsRef\.current, created\]/);
  assert.match(index, /accounts: \[\.\.\.walletsRef\.current, created\]/);
  // Textos reaproveitados existem nos 7 idiomas.
  for (const key of ["newCategory", "newMethod", "newAccount", "linkedAccount", "categoryExists", "methodExists"]) {
    const count = (i18n.match(new RegExp(`^\\s+${key}:`, "gm")) || []).length;
    assert.equal(count, 7, `${key} em ${count} idiomas`);
  }
});
