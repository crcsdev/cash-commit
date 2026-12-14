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
