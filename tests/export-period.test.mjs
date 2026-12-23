import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildPeriodExportCsv,
  categorySpendShares,
  categoryTotals,
  makeTransaction,
  makeTransfer,
  DEFAULT_ACCOUNTS,
} from "../src/lib/transactions.ts";

// Pedido do Caio (2026-12-22, captura do iPhone): data/hora
// estourando o popup, porcentagem gasta por categoria e
// exportar o caixa de um periodo.
const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

test("porcentagem por categoria soma 100 e so conta gasto", () => {
  const txs = [
    makeTransaction({ amountCents: 30000, type: "out", description: "mercado", category: "food", now: new Date(2026, 11, 3) }),
    makeTransaction({ amountCents: 10000, type: "out", description: "onibus", category: "transport", now: new Date(2026, 11, 4) }),
    makeTransaction({ amountCents: 100000, type: "in", description: "salario", category: "salary", now: new Date(2026, 11, 5) }),
  ];
  const shares = categorySpendShares(categoryTotals(txs, new Date(2026, 11, 1)));
  assert.equal(shares.get("food"), 75);
  assert.equal(shares.get("transport"), 25);
  assert.equal(shares.has("salary"), false);
  // Maior resto: tres gastos iguais fecham 100, nao 99.
  const thirds = categorySpendShares([
    { category: "a", inCents: 0, outCents: 100, balanceCents: -100 },
    { category: "b", inCents: 0, outCents: 100, balanceCents: -100 },
    { category: "c", inCents: 0, outCents: 100, balanceCents: -100 },
  ]);
  assert.equal([...thirds.values()].reduce((s, v) => s + v, 0), 100);
  assert.equal(categorySpendShares([]).size, 0);
  // Tela mostra a porcentagem ao lado do gasto.
  assert.match(index, /categoryShares\.get\(row\.category\)/);
});

test("exportacao do periodo com totais, saldos e porcentagem certos", () => {
  const accounts = DEFAULT_ACCOUNTS.map((a) =>
    a.id === "bank" ? { ...a, openingBalanceCents: 20000 } : { ...a, openingBalanceCents: 10000 });
  const data = {
    accounts,
    transactions: [
      makeTransaction({ amountCents: 100000, type: "in", description: "salario", category: "salary", accountId: "bank", methodId: "pix", now: new Date(2026, 11, 5, 9, 0) }),
      makeTransaction({ amountCents: 200, type: "out", description: "estacionamento", category: "transport", accountId: "bank", methodId: "pix", now: new Date(2026, 11, 6, 10, 30) }),
      makeTransaction({ amountCents: 99900, type: "out", description: "fora do periodo", category: "food", accountId: "cash", now: new Date(2026, 10, 30) }),
    ],
    transfers: [
      makeTransfer({ amountCents: 5000, fromAccountId: "bank", toAccountId: "cash", description: "saque", now: new Date(2026, 11, 7, 8, 0) }),
    ],
  };
  const csv = buildPeriodExportCsv(
    data, new Date(2026, 11, 1), new Date(2027, 0, 1),
    {
      period: "periodo", monthIn: "entradas", monthOut: "saidas", balance: "saldo",
      totalCash: "caixa total", accounts: "contas", account: "conta",
      category: "categoria", spent: "gasto", percent: "porcentagem",
      date: "data", time: "hora", type: "tipo", description: "descricao",
      method: "forma", transfer: "transferencia", from: "de", to: "para",
      amount: "valor", noTime: "sem hora",
      categoryLabel: (id) => id, accountLabel: (id) => id,
      methodLabel: (tx) => tx.methodId ?? "",
    },
  );
  assert.match(csv, /entradas;1000,00/);
  assert.match(csv, /saidas;2,00/);
  assert.match(csv, /saldo;998,00/);
  // Saldo no fim do periodo: banco 200+1000-2-50=1148, dinheiro 100-999+50=-849.
  assert.match(csv, /bank;1148,00/);
  assert.match(csv, /cash;-849,00/);
  assert.match(csv, /caixa total;299,00/);
  // Porcentagem: transporte foi o unico gasto do periodo.
  assert.match(csv, /transport;0,00;2,00;100%/);
  // Lancamentos e transferencia do periodo; fora do periodo nao entra.
  assert.match(csv, /estacionamento/);
  assert.match(csv, /transferencia;saque/);
  assert.doesNotMatch(csv, /fora do periodo/);
  // Nome do arquivo com o periodo e entrada no menu.
  assert.match(index, /cash-commit-\$\{exportStart\}_\$\{exportEnd\}\.csv/);
  assert.match(index, /t\.exportCash/);
  assert.match(index, /t\.customPeriod/);
  assert.equal((i18n.match(/^\s+exportCash:/gm) || []).length, 7);
});

test("data e hora cabem no popup sem estourar a largura", () => {
  // Linha propria com proporcao: data mais larga, hora menor,
  // os dois encolhem e cortam o excesso do input nativo.
  assert.match(index, /styles\.dateTimeRow/);
  assert.match(index, /dateField: \{ flex: 1\.35/);
  assert.match(index, /timeField: \{ flex: 1,/);
  for (const field of ["dateField", "timeField"]) {
    const body = index.slice(index.indexOf(`${field}: {`));
    assert.match(body.slice(0, body.indexOf("},")), /minWidth: 0/);
    assert.match(body.slice(0, body.indexOf("},")), /overflow: "hidden"/);
  }
  // Input nativo do Safari sem largura minima propria, texto centrado.
  assert.ok((index.match(/appearance: "none"/g) || []).length >= 2);
  assert.ok((index.match(/textAlign: "center"/g) || []).length >= 2);
  assert.match(index, /dateTimeInput: \{ textAlign: "center"/);
  // Seletor nativo continua: type date/time no web.
  assert.match(index, /type: "date"/);
  assert.match(index, /type: "time"/);
});
