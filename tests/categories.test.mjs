import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  categoryNameTaken,
  categoryTotals,
  DEFAULT_CATEGORIES,
  deleteCategory,
  makeCategory,
  makeTransaction,
  moveCategory,
  renameCategory,
  sanitizeCashData,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

test("dados antigos ganham categorias padrao sem perder lancamento", () => {
  const data = sanitizeCashData({
    version: 1,
    transactions: [
      { id: "a", amountCents: 100, type: "out", description: "x", category: "food", createdAt: "2026-12-01T12:00:00.000Z" },
    ],
  });
  assert.deepEqual(data.categories, DEFAULT_CATEGORIES);
  assert.equal(data.transactions[0].category, "food");
});

test("criar, renomear e reordenar categoria", () => {
  const created = makeCategory("  Academia  ");
  assert.equal(created.name, "Academia");
  assert.match(created.id, /^cat-/);
  const list = [...DEFAULT_CATEGORIES, created];
  assert.equal(categoryNameTaken(list, "academia"), true);
  const renamed = renameCategory(list, "food", "Mercado");
  assert.equal(renamed.find((c) => c.id === "food").name, "Mercado");
  const moved = moveCategory(list, created.id, -1);
  assert.equal(moved[moved.length - 2].id, created.id);
  assert.deepEqual(moveCategory(list, "salary", -1), list);
});

test("excluir categoria move lancamentos e nunca apaga", () => {
  const tx = makeTransaction({ amountCents: 500, type: "out", description: "x", category: "food", now: new Date(2026, 11, 2) });
  const data = { version: 1, transactions: [tx], categories: DEFAULT_CATEGORIES };
  const next = deleteCategory(data, "food", "shopping");
  assert.equal(next.transactions.length, 1);
  assert.equal(next.transactions[0].category, "shopping");
  assert.equal(next.categories.some((c) => c.id === "food"), false);
  const rows = categoryTotals(next.transactions, new Date(2026, 11, 1));
  assert.deepEqual(rows.map((r) => r.category), ["shopping"]);
  // destino invalido cai em "other"; "other" e protegida
  assert.equal(deleteCategory(data, "food", "food").transactions[0].category, "other");
  assert.equal(deleteCategory(data, "other"), data);
});

test("sync preserva categoria criada e lancamento nela", () => {
  const created = makeCategory("Pets");
  const tx = makeTransaction({ amountCents: 700, type: "out", description: "racao", category: created.id, now: new Date(2026, 11, 3) });
  const round = sanitizeCashData(JSON.parse(JSON.stringify({
    version: 1,
    transactions: [tx],
    categories: [...DEFAULT_CATEGORIES, created],
  })));
  assert.equal(round.transactions[0].category, created.id);
  assert.equal(round.categories.at(-1).name, "Pets");
  // categoria excluida em outro aparelho: lancamento orfao vai p/ other
  const orphan = sanitizeCashData({ version: 1, transactions: [tx], categories: DEFAULT_CATEGORIES });
  assert.equal(orphan.transactions[0].category, "other");
});

test("header fixo fora da rolagem e perfil na ordem HIDRATE/CALC", () => {
  const headerAt = index.indexOf("styles.headerWrap");
  const scrollAt = index.indexOf("<ScrollView", headerAt);
  assert.ok(headerAt > 0 && scrollAt > headerAt);
  // Inicial fixa: area segura inferior tambem, botoes acima do indicador.
  assert.match(index, /edges=\{\["top", "left", "right", "bottom"\]\}/);
  assert.doesNotMatch(index, /StoicWindow/);
  const profileAt = index.indexOf("STOIC Profile");
  const balanceAt = index.indexOf("t.balanceLssrt", profileAt);
  const kitProfileAt = index.indexOf("<StoicProfile />", profileAt);
  const syncAt = index.indexOf("t.syncNow", kitProfileAt);
  const signOutAt = index.indexOf("t.signOut", syncAt);
  const feedbackAt = index.indexOf("<StoicFeedback />", signOutAt);
  assert.ok(balanceAt > profileAt && kitProfileAt > balanceAt);
  assert.ok(syncAt > kitProfileAt && signOutAt > syncAt && feedbackAt > signOutAt);
  assert.match(index, /sections=\{\["conta", "feedback"\]\}/);
  assert.equal((i18n.match(/categoriesManage:/g) ?? []).length, 7);
});
