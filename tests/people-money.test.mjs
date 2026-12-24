import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  addObligationMovement, buildPeriodExportCsv, cashSummary, categorySpendShares,
  categoryTotals, deleteAccount, deleteObligation, deleteObligationMovement,
  editObligation, editObligationMovement, makeObligation, makeTransaction,
  mergeRevisionHistories, monthTotals, monthlySeries, obligationSummary,
  resetCashData, sanitizeCashData,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");
const NOW = new Date(2026, 11, 24, 12);

// Caixa dele: abertura 100 + salario 200 - comida 30 = 270 livres.
function base() {
  return sanitizeCashData({ version: 1, transfers: [],
    accounts: [
      { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
      { id: "bank", name: null, openingBalanceCents: 0, archived: false },
    ],
    methods: [{ id: "cash", name: null, accountId: "cash", archived: false }],
    transactions: [
      makeTransaction({ amountCents: 20000, type: "in", description: "salario", category: "salary", accountId: "cash", now: new Date(2026, 11, 5, 12) }),
      makeTransaction({ amountCents: 3000, type: "out", description: "mercado", category: "food", accountId: "cash", now: new Date(2026, 11, 6, 12) }),
    ] });
}
const held200 = (data) => sanitizeCashData({ ...data, obligations: [
  { ...makeObligation({ kind: "held", person: "Ana", principalCents: 20000, accountId: "cash", now: new Date(2026, 11, 10, 12) }), id: "held1" },
] });
const summaryOf = (data, id) => obligationSummary(data, data.obligations.find((o) => o.id === id), NOW);

test("guardar 200 de terceiros: total sobe, livre e receita nao; devolver volta", () => {
  let data = held200(base());
  let s = cashSummary(data, NOW);
  assert.equal(s.totalCents, 47000);
  assert.equal(s.heldCents, 20000);
  assert.equal(s.reservedCents, 20000);
  assert.equal(s.freeCents, 27000);
  assert.equal(monthTotals(data.transactions, NOW).inCents, 20000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
  const cats = categoryTotals(data.transactions, NOW);
  assert.equal(categorySpendShares(cats).get("food"), 100);
  assert.equal(monthlySeries(data.transactions, NOW).at(-1).inCents, 20000);
  data = addObligationMovement(data, { obligationId: "held1", kind: "decrease", accountId: "cash", amountCents: 20000, now: new Date(2026, 11, 20, 12) });
  s = cashSummary(data, NOW);
  assert.equal(s.totalCents, 27000);
  assert.equal(s.heldCents, 0);
  assert.equal(s.freeCents, 27000);
  assert.equal(summaryOf(data, "held1").settled, true);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
});

test("gastar 50 dos terceiros mostra 50 a repor; repor e devolver fecha", () => {
  let data = held200(base());
  data = addObligationMovement(data, { obligationId: "held1", kind: "spend", accountId: "cash", amountCents: 5000, now: new Date(2026, 11, 11, 12) });
  let s = cashSummary(data, NOW);
  assert.equal(s.totalCents, 42000);
  assert.equal(s.heldCents, 20000);
  assert.equal(s.toReplaceCents, 5000);
  assert.equal(summaryOf(data, "held1").presentCents, 15000);
  assert.equal(s.freeCents, 22000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
  // Nao da para gastar mais do que esta presente nem repor mais que o usado.
  assert.equal(addObligationMovement(data, { obligationId: "held1", kind: "spend", accountId: "cash", amountCents: 15001 }), data);
  assert.equal(addObligationMovement(data, { obligationId: "held1", kind: "replace", accountId: "cash", amountCents: 5001 }), data);
  data = addObligationMovement(data, { obligationId: "held1", kind: "replace", accountId: "cash", amountCents: 5000, now: new Date(2026, 11, 12, 12) });
  s = cashSummary(data, NOW);
  assert.equal(s.totalCents, 42000);
  assert.equal(s.toReplaceCents, 0);
  assert.equal(summaryOf(data, "held1").presentCents, 20000);
  assert.equal(s.freeCents, 22000);
  data = addObligationMovement(data, { obligationId: "held1", kind: "decrease", accountId: "cash", amountCents: 20000, now: new Date(2026, 11, 13, 12) });
  assert.equal(cashSummary(data, NOW).totalCents, 22000);
  assert.equal(cashSummary(data, NOW).freeCents, 22000);
});

test("pegar 1000 emprestado: caixa sobe, receita nao, divida 1000; pagar 250 baixa sem despesa", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "debt", person: "Banco X", principalCents: 100000, accountId: "bank", dueDate: "2027-01-10", installments: 4, now: new Date(2026, 11, 10, 12) }), id: "debt1" },
  ] });
  let s = cashSummary(data, NOW);
  assert.equal(s.totalCents, 127000);
  assert.equal(s.debtCents, 100000);
  assert.equal(s.freeCents, 127000);
  assert.equal(monthTotals(data.transactions, NOW).inCents, 20000);
  assert.equal(summaryOf(data, "debt1").installmentCents, 25000);
  assert.equal(summaryOf(data, "debt1").overdue, false);
  data = addObligationMovement(data, { obligationId: "debt1", kind: "decrease", accountId: "bank", amountCents: 25000, now: new Date(2026, 11, 20, 12) });
  s = cashSummary(data, NOW);
  assert.equal(s.debtCents, 75000);
  assert.equal(s.totalCents, 102000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
  assert.equal(categoryTotals(data.transactions, NOW).find((c) => c.category === "food").outCents, 3000);
  // Parcial maior que a divida nao entra.
  assert.equal(addObligationMovement(data, { obligationId: "debt1", kind: "decrease", accountId: "bank", amountCents: 75001 }), data);
});

test("juros de 20 ao pagar divida viram despesa; editar/apagar movimento leva os juros junto", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "debt", person: "Banco X", principalCents: 100000, accountId: "bank", now: new Date(2026, 11, 10, 12) }), id: "debt1" },
  ] });
  data = addObligationMovement(data, { obligationId: "debt1", kind: "decrease", accountId: "bank", amountCents: 25000, interestCents: 2000, interestLabel: "juros", now: new Date(2026, 11, 20, 12) });
  assert.equal(cashSummary(data, NOW).debtCents, 75000);
  assert.equal(cashSummary(data, NOW).totalCents, 100000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 5000);
  const shares = categorySpendShares(categoryTotals(data.transactions, NOW));
  assert.equal(shares.get("food"), 60);
  assert.equal(shares.get("other"), 40);
  const mv = data.obligationMovements[0];
  assert.ok(mv.linkedTransactionId);
  data = editObligationMovement(data, mv.id, { accountId: "bank", amountCents: 25000, interestCents: 1000, description: "", createdAt: mv.createdAt, hasTime: true }, new Date(2026, 11, 21));
  assert.equal(monthTotals(data.transactions, NOW).outCents, 4000);
  assert.equal(data.obligationMovements[0].revisions.length, 1);
  assert.equal(data.obligationMovements[0].revisions[0].before.interestCents, 2000);
  data = deleteObligationMovement(data, mv.id);
  assert.equal(cashSummary(data, NOW).debtCents, 100000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
  assert.equal(data.transactions.length, 2);
});

test("emprestar 300: caixa cai, despesa nao, a receber 300; receber 100 parcial sem receita", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "receivable", person: "Beto", principalCents: 30000, accountId: "cash", dueDate: "2026-12-01", now: new Date(2026, 11, 10, 12) }), id: "rec1" },
  ] });
  let s = cashSummary(data, NOW);
  assert.equal(s.totalCents, -3000);
  assert.equal(s.receivableCents, 30000);
  assert.equal(s.freeCents, -3000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 3000);
  assert.equal(summaryOf(data, "rec1").overdue, true);
  data = addObligationMovement(data, { obligationId: "rec1", kind: "decrease", accountId: "cash", amountCents: 10000, now: new Date(2026, 11, 20, 12) });
  s = cashSummary(data, NOW);
  assert.equal(s.receivableCents, 20000);
  assert.equal(s.totalCents, 7000);
  assert.equal(monthTotals(data.transactions, NOW).inCents, 20000);
  // Juros recebidos opcionais viram receita.
  data = addObligationMovement(data, { obligationId: "rec1", kind: "decrease", accountId: "cash", amountCents: 20000, interestCents: 1000, interestLabel: "juros", now: new Date(2026, 11, 21, 12) });
  s = cashSummary(data, NOW);
  assert.equal(s.receivableCents, 0);
  assert.equal(s.totalCents, 28000);
  assert.equal(monthTotals(data.transactions, NOW).inCents, 21000);
});

test("varios registros somam separados e nao contaminam grafico/categorias", () => {
  let data = held200(base());
  data = sanitizeCashData({ ...data, obligations: [...data.obligations,
    { ...makeObligation({ kind: "held", person: "Cida", principalCents: 5000, accountId: "bank", now: new Date(2026, 11, 10, 12) }), id: "held2" },
    { ...makeObligation({ kind: "debt", person: "Davi", principalCents: 40000, accountId: "bank", now: new Date(2026, 11, 10, 12) }), id: "debt1" },
    { ...makeObligation({ kind: "receivable", person: "Eva", principalCents: 15000, accountId: "cash", now: new Date(2026, 11, 10, 12) }), id: "rec1" },
  ] });
  const s = cashSummary(data, NOW);
  assert.equal(s.heldCents, 25000);
  assert.equal(s.debtCents, 40000);
  assert.equal(s.receivableCents, 15000);
  assert.equal(s.totalCents, 27000 + 20000 + 5000 + 40000 - 15000);
  assert.equal(s.freeCents, s.totalCents - 25000);
  assert.deepEqual(monthlySeries(data.transactions, NOW).at(-1), { year: 2026, month: 11, inCents: 20000, outCents: 3000, balanceCents: 17000 });
});

test("editar obrigacao grava historico; apagar leva movimentos e juros", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "debt", person: "Banco X", principalCents: 100000, accountId: "bank", now: new Date(2026, 11, 10, 12) }), id: "debt1" },
  ] });
  data = addObligationMovement(data, { obligationId: "debt1", kind: "decrease", accountId: "bank", amountCents: 25000, interestCents: 2000, now: new Date(2026, 11, 20, 12) });
  const ob = data.obligations[0];
  data = editObligation(data, "debt1", { person: "Banco Y", principalCents: 110000, accountId: "bank", description: "", dueDate: "2027-02-01", installments: 5, createdAt: ob.createdAt, hasTime: true }, new Date(2026, 11, 22));
  assert.equal(data.obligations[0].revisions.length, 1);
  assert.equal(data.obligations[0].revisions[0].before.person, "Banco X");
  assert.equal(cashSummary(data, NOW).debtCents, 85000);
  data = deleteObligation(data, "debt1");
  assert.equal(data.obligations.length, 0);
  assert.equal(data.obligationMovements.length, 0);
  assert.equal(data.transactions.length, 2);
  assert.equal(cashSummary(data, NOW).totalCents, 27000);
});

test("migracao: dados antigos sem os campos novos ficam intactos", () => {
  const old = sanitizeCashData({ version: 1, transactions: base().transactions,
    accounts: base().accounts, methods: base().methods, transfers: [] });
  assert.deepEqual(old.obligations, []);
  assert.deepEqual(old.obligationMovements, []);
  assert.equal(cashSummary(old, NOW).totalCents, 27000);
  assert.equal(cashSummary(old, NOW).freeCents, 27000);
  // Lixo e movimento orfao sao descartados, sem quebrar.
  const dirty = sanitizeCashData({ ...base(), obligations: [{ id: "x", kind: "held", person: "", principalCents: -5 }],
    obligationMovements: [{ id: "m1", obligationId: "sumiu", kind: "decrease", accountId: "cash", amountCents: 100, createdAt: NOW.toISOString() }] });
  assert.equal(dirty.obligations.length, 0);
  assert.equal(dirty.obligationMovements.length, 0);
  assert.equal(resetCashData(NOW).obligations.length, 0);
});

test("sync: conflito nao ressuscita apagado e une revisoes", () => {
  let data = held200(base());
  const ob = data.obligations[0];
  const edited = editObligation(data, "held1", { person: "Ana Maria", principalCents: 21000, accountId: "cash", description: "", dueDate: null, installments: 1, createdAt: ob.createdAt, hasTime: true }, new Date(2026, 11, 22));
  const deletedSide = deleteObligation(edited, "held1");
  const merged = mergeRevisionHistories(deletedSide, edited);
  assert.equal(merged.obligations.length, 0);
  const merged2 = mergeRevisionHistories(data, edited);
  assert.equal(merged2.obligations[0].person, "Ana Maria");
  assert.equal(merged2.obligations[0].revisions.length, 1);
});

test("apagar conta move obrigacoes e movimentos para o destino", () => {
  const data = held200(base());
  const next = deleteAccount(data, "cash", "bank");
  assert.equal(next.obligations[0].accountId, "bank");
  assert.equal(cashSummary(next, NOW).totalCents, 47000);
  assert.equal(cashSummary(next, NOW).freeCents, 27000);
});

test("CSV inclui terceiros, dividas, a receber, a repor e os lancamentos", () => {
  let data = held200(base());
  data = addObligationMovement(data, { obligationId: "held1", kind: "spend", accountId: "cash", amountCents: 5000, now: new Date(2026, 11, 11, 12) });
  data = sanitizeCashData({ ...data, obligations: [...data.obligations,
    { ...makeObligation({ kind: "debt", person: "Davi", principalCents: 40000, accountId: "bank", dueDate: "2027-01-05", now: new Date(2026, 11, 10, 12) }), id: "debt1" },
    { ...makeObligation({ kind: "receivable", person: "Eva", principalCents: 15000, accountId: "cash", now: new Date(2026, 11, 10, 12) }), id: "rec1" },
  ] });
  const labels = { period: "periodo", monthIn: "entradas", monthOut: "saidas", balance: "saldo", totalCash: "caixa total", accounts: "contas", account: "conta", category: "categoria", spent: "gasto", percent: "porcentagem", date: "data", time: "hora", type: "tipo", description: "descricao", method: "forma", transfer: "transferencia", from: "de", to: "para", amount: "valor", noTime: "sem hora",
    people: "pessoas", heldMoney: "guardado de terceiros", debts: "dividas", receivables: "a receber", toReplace: "a repor", person: "pessoa", dueDate: "vencimento",
    obligationLabel: (kind, action) => `${kind}:${action}`,
    categoryLabel: (id) => id, accountLabel: (id) => id, methodLabel: () => "" };
  const csv = buildPeriodExportCsv(data, new Date(2026, 11, 1), new Date(2027, 0, 1), labels);
  assert.match(csv, /guardado de terceiros;200,00/);
  assert.match(csv, /dividas;400,00/);
  assert.match(csv, /a receber;150,00/);
  assert.match(csv, /a repor;50,00/);
  assert.match(csv, /held:create/);
  assert.match(csv, /held:spend/);
  assert.match(csv, /debt:create/);
  assert.match(csv, /receivable:create/);
  assert.match(csv, /Ana/);
  // Entradas/saidas do periodo nao incluem os tres casos.
  assert.match(csv, /entradas;200,00/);
  assert.match(csv, /saidas;30,00/);
});

test("tela e idiomas tem os tres casos, filtro de tipo e persistencia", () => {
  for (const key of ["peopleMoney", "heldMoney", "debts", "receivables", "toReplace",
    "holdForSomeone", "borrowMoney", "lendMoney", "returnHeld", "spendHeld",
    "replaceHeld", "payDebt", "receiveBack", "interest", "dueDate", "overdue",
    "person", "settle", "peopleFilter"]) {
    assert.ok(index.includes(`t.${key}`), key);
    assert.ok(i18n.includes(`${key}:`), key);
  }
  assert.match(storage, /obligations:v1/);
  assert.match(storage, /obligation-movements:v1/);
  assert.match(storage, /clean\.obligations/);
  assert.match(storage, /clean\.obligationMovements/);
});
