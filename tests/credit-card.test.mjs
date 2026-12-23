import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildPeriodExportCsv, cashSummary, categoryTotals, convertMethodToCreditCard,
  creditCardSummary, deleteCreditCard, editCardMovement, editTransaction,
  makeCardMovement, makeCreditCard, makeTransaction, monthTotals,
  sanitizeCashData,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

function base(reserveMode = "reserve") {
  const card = { ...makeCreditCard({ name: "Cartão", bankLimitCents: 50000, closingDay: 1, dueDay: 10, reserveMode, paymentAccountId: "bank" }), id: "cc1" };
  return sanitizeCashData({ version: 1, transactions: [], transfers: [],
    accounts: [{ id: "bank", name: null, openingBalanceCents: 10000, archived: false }],
    methods: [{ id: "card", name: null, accountId: "bank", cardId: "cc1", archived: false }],
    creditCards: [card], cardMovements: [] });
}
const buy = (amountCents, extra = {}) => makeTransaction({
  amountCents, type: "out", description: "compra", category: "food",
  accountId: "bank", methodId: "card", methodName: "cartão",
  cardId: "cc1", cardName: "Cartão", now: new Date(2026, 11, 23, 12), ...extra,
});

test("exemplo do Caio: tinha 100, gastou 30 no cartão, livre 70 reservado 30", () => {
  const data = sanitizeCashData({ ...base(), transactions: [buy(3000)] });
  const s = cashSummary(data, new Date(2026, 11, 23, 13));
  assert.equal(s.totalCents, 10000);
  assert.equal(s.reservedCents, 3000);
  assert.equal(s.freeCents, 7000);
  const cs = creditCardSummary(data, data.creditCards[0], new Date(2026, 11, 23, 13));
  assert.equal(cs.nextInvoiceCents, 3000);
  assert.equal(cs.availableCents, 47000);
  // Categoria conta no mês da compra.
  assert.equal(categoryTotals(data.transactions, new Date(2026, 11, 1))[0].outCents, 3000);
});

test("pagar fatura sai da conta, limpa reserva e não conta gasto duas vezes", () => {
  let data = sanitizeCashData({ ...base(), transactions: [buy(3000)] });
  const pay = makeCardMovement({ kind: "payment", cardId: "cc1", cardName: "Cartão", accountId: "bank", amountCents: 3000, now: new Date(2027, 0, 10, 12) });
  data = sanitizeCashData({ ...data, cardMovements: [pay] });
  const s = cashSummary(data, new Date(2027, 0, 10, 13));
  assert.equal(s.accountsCents, 7000);
  assert.equal(s.reservedCents, 0);
  assert.equal(s.freeCents, 7000);
  assert.equal(monthTotals(data.transactions, new Date(2027, 0, 1)).outCents, 0);
});

test("limite aplicado é investimento: aplicar sobe limite, resgatar volta", () => {
  let data = base();
  const apply = makeCardMovement({ kind: "apply", cardId: "cc1", accountId: "bank", amountCents: 4000, now: new Date(2026, 11, 23, 12) });
  data = sanitizeCashData({ ...data, cardMovements: [apply] });
  let cs = creditCardSummary(data, data.creditCards[0], new Date(2026, 11, 23, 13));
  assert.equal(cs.investedCents, 4000);
  assert.equal(cs.totalLimitCents, 54000);
  let s = cashSummary(data, new Date(2026, 11, 23, 13));
  assert.equal(s.accountsCents, 6000);
  assert.equal(s.investedCents, 4000);
  assert.equal(s.totalCents, 10000);
  assert.equal(s.freeCents, 6000);
  const redeem = makeCardMovement({ kind: "redeem", cardId: "cc1", accountId: "bank", amountCents: 1500, now: new Date(2026, 11, 24, 12) });
  data = sanitizeCashData({ ...data, cardMovements: [apply, redeem] });
  cs = creditCardSummary(data, data.creditCards[0], new Date(2026, 11, 24, 13));
  assert.equal(cs.investedCents, 2500);
  assert.equal(cs.totalLimitCents, 52500);
  assert.equal(cashSummary(data, new Date(2026, 11, 24, 13)).freeCents, 7500);
});

test("parcelamento: parcela do mês reserva, futuras comprometidas visíveis", () => {
  const data = sanitizeCashData({ ...base(), transactions: [buy(9000, { installments: 3 })] });
  const cs = creditCardSummary(data, data.creditCards[0], new Date(2026, 11, 23, 13));
  assert.equal(cs.reservedCents, 3000);
  assert.equal(cs.futureCommittedCents, 6000);
  assert.equal(cs.usedCents, 9000);
  assert.equal(cs.availableCents, 41000);
  const later = creditCardSummary(data, data.creditCards[0], new Date(2027, 1, 23, 13));
  assert.equal(later.reservedCents, 9000);
  assert.equal(later.futureCommittedCents, 0);
});

test("modo alternativo: só abate ao pagar a fatura", () => {
  const data = sanitizeCashData({ ...base("pay"), transactions: [buy(3000)] });
  const s = cashSummary(data, new Date(2026, 11, 23, 13));
  assert.equal(s.reservedCents, 0);
  assert.equal(s.freeCents, 10000);
  assert.equal(creditCardSummary(data, data.creditCards[0], new Date(2026, 11, 23, 13)).nextInvoiceCents, 3000);
});

test("forma cartão atual vira cartão de crédito sem perder lançamentos", () => {
  const old = sanitizeCashData({ version: 1, transfers: [],
    accounts: [{ id: "bank", name: null, openingBalanceCents: 10000, archived: false }],
    methods: [{ id: "card", name: null, accountId: "bank", archived: false }],
    transactions: [makeTransaction({ amountCents: 2000, type: "out", description: "antiga", category: "food", accountId: "bank", methodId: "card", now: new Date(2026, 10, 5, 12) })] });
  const converted = convertMethodToCreditCard(old, "card", { name: "Meu cartão", bankLimitCents: 30000, closingDay: 5, dueDay: 12 });
  assert.equal(converted.creditCards.length, 1);
  assert.equal(converted.methods[0].cardId, converted.creditCards[0].id);
  assert.equal(converted.transactions.length, 1);
  assert.equal(cashSummary(converted, new Date(2026, 11, 1)).accountsCents, 8000);
});

test("editar compra e pagamento mantém histórico; apagar cartão preserva nome", () => {
  let data = sanitizeCashData({ ...base(), transactions: [buy(3000)] });
  const tx = data.transactions[0];
  data = editTransaction(data, tx.id, { amountCents: 3600, type: "out", description: "compra", category: "food", accountId: "bank", methodId: "card", methodName: "cartão", cardId: "cc1", cardName: "Cartão", installments: 2, createdAt: tx.createdAt, hasTime: true }, new Date(2026, 11, 24));
  assert.equal(data.transactions[0].revisions.length, 1);
  assert.equal(data.transactions[0].revisions[0].before.amountCents, 3000);
  const pay = makeCardMovement({ kind: "payment", cardId: "cc1", accountId: "bank", amountCents: 1800, now: new Date(2027, 0, 10, 12) });
  data = sanitizeCashData({ ...data, cardMovements: [pay] });
  data = editCardMovement(data, pay.id, { amountCents: 2000, accountId: "bank", description: "", createdAt: pay.createdAt, hasTime: true }, new Date(2027, 0, 11));
  assert.equal(data.cardMovements[0].revisions.length, 1);
  const deleted = deleteCreditCard(data, "cc1", "Cartão");
  assert.equal(deleted.creditCards.length, 0);
  assert.equal(deleted.transactions[0].cardName, "Cartão");
  assert.equal(deleted.methods[0].cardId, null);
});

test("exportação CSV inclui cartão, reserva, livre e pagamento", () => {
  let data = sanitizeCashData({ ...base(), transactions: [buy(3000)] });
  const pay = makeCardMovement({ kind: "payment", cardId: "cc1", cardName: "Cartão", accountId: "bank", amountCents: 3000, now: new Date(2026, 11, 28, 12) });
  data = sanitizeCashData({ ...data, cardMovements: [pay] });
  const labels = { period: "período", monthIn: "entradas", monthOut: "saídas", balance: "saldo", totalCash: "caixa total", accounts: "contas", account: "conta", category: "categoria", spent: "gasto", percent: "porcentagem", date: "data", time: "hora", type: "tipo", description: "descrição", method: "forma", transfer: "transferência", from: "de", to: "para", amount: "valor", noTime: "sem hora", reserved: "reservado", free: "livre", invested: "investido", creditCards: "cartões de crédito", card: "cartão", invoicePayment: "pagamento de fatura", applyLimit: "aplicar no limite", redeemLimit: "resgatar limite", limit: "limite", available: "disponível", invoice: "fatura",
    categoryLabel: (id) => id, accountLabel: (id) => id, methodLabel: () => "cartão", cardLabel: () => "Cartão" };
  const csv = buildPeriodExportCsv(data, new Date(2026, 11, 1), new Date(2027, 0, 1), labels);
  assert.match(csv, /reservado/);
  assert.match(csv, /livre/);
  assert.match(csv, /pagamento de fatura/);
  assert.match(csv, /cartões de crédito/);
});

test("tela tem cartão, reserva, livre, fatura, limite aplicado e parcelas", () => {
  for (const key of ["creditCards", "reservedCash", "freeCash", "payInvoice", "applyLimit", "redeemLimit", "installments", "reserveOnPurchase", "deductOnPayment", "convertToCreditCard"]) {
    assert.ok(index.includes(`t.${key}`), key);
    assert.ok(i18n.includes(`${key}:`), key);
  }
});

test("cartões e movimentos persistem no aparelho", () => {
  const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");
  assert.match(storage, /credit-cards:v1/);
  assert.match(storage, /card-movements:v1/);
  assert.match(storage, /clean\.creditCards/);
  assert.match(storage, /clean\.cardMovements/);
});
