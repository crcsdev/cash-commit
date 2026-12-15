import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatMoney,
  makeTransaction,
  monthTotals,
  parseAmountToCents,
  sanitizeTransactions,
} from "../src/lib/transactions.ts";

test("parseAmountToCents aceita virgula, ponto e milhar", () => {
  assert.equal(parseAmountToCents("10"), 1000);
  assert.equal(parseAmountToCents("10,50"), 1050);
  assert.equal(parseAmountToCents("10.50"), 1050);
  assert.equal(parseAmountToCents("1.234,56"), 123456);
  assert.equal(parseAmountToCents("1,234.56"), 123456);
  assert.equal(parseAmountToCents(" 0,99 "), 99);
});

test("parseAmountToCents rejeita invalido ou nao positivo", () => {
  assert.equal(parseAmountToCents(""), null);
  assert.equal(parseAmountToCents("abc"), null);
  assert.equal(parseAmountToCents("0"), null);
  assert.equal(parseAmountToCents("-5"), null);
  assert.equal(parseAmountToCents("1,2,3"), null);
});

test("monthTotals soma so o mes atual", () => {
  const now = new Date(2026, 11, 14);
  const txs = [
    makeTransaction({
      amountCents: 100000,
      type: "in",
      description: "salario",
      category: "salary",
      now: new Date(2026, 11, 5),
    }),
    makeTransaction({
      amountCents: 25050,
      type: "out",
      description: "mercado",
      category: "food",
      now: new Date(2026, 11, 10),
    }),
    makeTransaction({
      amountCents: 99900,
      type: "out",
      description: "mes passado",
      category: "other",
      now: new Date(2026, 10, 30),
    }),
  ];
  assert.deepEqual(monthTotals(txs, now), {
    inCents: 100000,
    outCents: 25050,
    balanceCents: 74950,
  });
});

test("sanitizeTransactions descarta lixo e normaliza categoria", () => {
  const clean = sanitizeTransactions([
    {
      id: "a",
      amountCents: 1234.6,
      type: "out",
      description: "x",
      category: "inexistente",
      createdAt: "2026-12-14T12:00:00.000Z",
    },
    { id: "b", amountCents: -1, type: "out", createdAt: "2026-12-14" },
    "lixo",
    null,
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].amountCents, 1235);
  assert.equal(clean[0].category, "other");
  assert.deepEqual(sanitizeTransactions("nada"), []);
});

test("formatMoney formata em BRL nos dois idiomas", () => {
  assert.match(formatMoney(123456, "pt"), /1\.234,56/);
  assert.match(formatMoney(123456, "en"), /1,234\.56/);
});

import {
  categoryTotals,
  monthlySeries,
  totalBalanceCents,
  transactionsInMonth,
} from "../src/lib/transactions.ts";

function sampleTxs() {
  return [
    makeTransaction({ amountCents: 100000, type: "in", description: "salario", category: "salary", now: new Date(2026, 11, 5) }),
    makeTransaction({ amountCents: 25050, type: "out", description: "mercado", category: "food", now: new Date(2026, 11, 10) }),
    makeTransaction({ amountCents: 10000, type: "out", description: "onibus", category: "transport", now: new Date(2026, 11, 11) }),
    makeTransaction({ amountCents: 50000, type: "in", description: "extra", category: "salary", now: new Date(2026, 10, 20) }),
  ];
}

test("totalBalanceCents soma todos os meses", () => {
  assert.equal(totalBalanceCents(sampleTxs()), 100000 - 25050 - 10000 + 50000);
  assert.equal(totalBalanceCents([]), 0);
});

test("transactionsInMonth e categoryTotals filtram o mes", () => {
  const dec = new Date(2026, 11, 1);
  assert.equal(transactionsInMonth(sampleTxs(), dec).length, 3);
  const rows = categoryTotals(sampleTxs(), dec);
  assert.deepEqual(rows.map((r) => r.category), ["salary", "food", "transport"]);
  assert.deepEqual(rows[1], { category: "food", inCents: 0, outCents: 25050, balanceCents: -25050 });
  assert.deepEqual(categoryTotals(sampleTxs(), new Date(2026, 0, 1)), []);
});

test("monthlySeries traz 6 meses terminando no mes pedido", () => {
  const series = monthlySeries(sampleTxs(), new Date(2026, 11, 14), 6);
  assert.equal(series.length, 6);
  assert.deepEqual(series[0], { year: 2026, month: 6, inCents: 0, outCents: 0, balanceCents: 0 });
  assert.equal(series[4].month, 10);
  assert.equal(series[4].inCents, 50000);
  assert.deepEqual(series[5], { year: 2026, month: 11, inCents: 100000, outCents: 35050, balanceCents: 64950 });
});
