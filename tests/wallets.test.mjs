import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  accountBalances, deleteAccount, deleteMethod, makeTransaction, makeTransfer,
  monthTotals, parseSignedAmountToCents, resetCashData, sanitizeCashData,
  totalCashBalanceCents,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");

function exampleData() {
  return sanitizeCashData({ version: 1, transactions: [], transfers: [],
    accounts: [
      { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
      { id: "bank", name: null, openingBalanceCents: 20000, archived: false },
    ],
    methods: [
      { id: "cash", name: null, accountId: "cash", archived: false },
      { id: "pix", name: null, accountId: "bank", archived: false },
      { id: "card", name: null, accountId: "bank", archived: false },
    ] });
}
const rows = (d) => Object.fromEntries(accountBalances(d).map((r) => [r.account.id, r.balanceCents]));

test("exemplo do Caio: 300 total, banco 200, dinheiro 100, Pix 2 sai do banco", () => {
  const data = exampleData();
  assert.equal(totalCashBalanceCents(data), 30000);
  const parking = makeTransaction({ amountCents: 200, type: "out", description: "estacionamento", category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix", now: new Date(2026, 11, 22) });
  const card = makeTransaction({ amountCents: 500, type: "out", description: "mercado", category: "food", accountId: "bank", methodId: "card", methodName: "cartão", now: new Date(2026, 11, 22) });
  const next = sanitizeCashData({ ...data, transactions: [parking, card] });
  assert.deepEqual(rows(next), { cash: 10000, bank: 19300 });
  assert.equal(totalCashBalanceCents(next), 29300);
});

test("migração do desenho anterior: Pix/cartão com saldo viram forma ligada ao banco", () => {
  const legacy = { version: 1, transfers: [{ id: "tr", amountCents: 1000, fromWallet: "bank", toWallet: "pix", description: "", createdAt: "2026-12-22T12:00:00.000Z" }],
    wallets: [
      { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
      { id: "bank", name: null, openingBalanceCents: 20000, archived: false },
      { id: "pix", name: null, openingBalanceCents: 0, archived: false },
      { id: "card", name: null, openingBalanceCents: 0, archived: false },
    ],
    transactions: [{ id: "old", amountCents: 200, type: "out", description: "estacionamento", category: "transport", wallet: "pix", createdAt: "2026-12-22T12:00:00.000Z" }] };
  const data = sanitizeCashData(legacy);
  assert.deepEqual(data.accounts.map((a) => a.id), ["cash", "bank"]);
  assert.equal(data.methods.find((m) => m.id === "pix").accountId, "bank");
  assert.equal(data.methods.find((m) => m.id === "card").accountId, "bank");
  assert.equal(data.methods.find((m) => m.id === "cash").accountId, "cash");
  assert.equal(data.transactions[0].accountId, "bank");
  assert.equal(data.transactions[0].methodId, "pix");
  assert.equal(rows(data).bank, 19800);
  assert.equal(totalCashBalanceCents(data), 29800);
});

test("transferência entre contas não muda total nem vira gasto", () => {
  const data = exampleData();
  const tr = makeTransfer({ amountCents: 5000, fromAccountId: "bank", toAccountId: "cash", now: new Date(2026, 11, 22) });
  const next = sanitizeCashData({ ...data, transfers: [tr] });
  assert.deepEqual(rows(next), { cash: 15000, bank: 15000 });
  assert.equal(totalCashBalanceCents(next), 30000);
  assert.deepEqual(monthTotals(next.transactions, new Date(2026, 11, 1)), { inCents: 0, outCents: 0, balanceCents: 0 });
});

test("apagar forma preserva histórico com nome registrado", () => {
  const data = exampleData();
  const tx = makeTransaction({ amountCents: 200, type: "out", description: "estacionamento", category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix" });
  const withTx = sanitizeCashData({ ...data, transactions: [tx] });
  const next = deleteMethod(withTx, "pix", "Pix");
  assert.equal(next.methods.some((m) => m.id === "pix"), false);
  assert.equal(next.transactions.length, 1);
  assert.equal(next.transactions[0].methodName, "Pix");
  assert.equal(totalCashBalanceCents(next), 29800);
  const round = sanitizeCashData(JSON.parse(JSON.stringify(next)));
  assert.equal(round.transactions[0].methodName, "Pix");
});

test("apagar Banco religando formas: fica só Dinheiro, total e histórico intactos", () => {
  const data = exampleData();
  const tx = makeTransaction({ amountCents: 200, type: "out", description: "estacionamento", category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix" });
  const withTx = sanitizeCashData({ ...data, transactions: [tx] });
  const next = deleteAccount(withTx, "bank", "cash", "relink", (m) => m.name ?? m.id);
  assert.deepEqual(next.accounts.map((a) => a.id), ["cash"]);
  assert.equal(next.methods.find((m) => m.id === "pix").accountId, "cash");
  assert.equal(next.transactions[0].accountId, "cash");
  assert.equal(totalCashBalanceCents(next), 29800);
});

test("apagar Banco apagando formas junto preserva nome no histórico", () => {
  const data = exampleData();
  const tx = makeTransaction({ amountCents: 200, type: "out", description: "estacionamento", category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix" });
  const withTx = sanitizeCashData({ ...data, transactions: [tx] });
  const next = deleteAccount(withTx, "bank", "cash", "delete", (m) => m.id === "pix" ? "Pix" : m.id);
  assert.deepEqual(next.methods.map((m) => m.id), ["cash"]);
  assert.equal(next.transactions[0].methodName, "Pix");
  assert.equal(totalCashBalanceCents(next), 29800);
  // Última conta não apaga sem destino.
  assert.equal(deleteAccount(next, "cash", "cash"), next);
});

test("reset limpa, marca resetAt e volta a começo editável", () => {
  const clean = resetCashData(new Date("2026-12-22T20:00:00.000Z"));
  assert.equal(clean.transactions.length, 0);
  assert.equal(clean.transfers.length, 0);
  assert.equal(clean.resetAt, "2026-12-22T20:00:00.000Z");
  assert.deepEqual(clean.accounts.map((a) => a.id), ["cash", "bank"]);
  assert.equal(clean.methods.find((m) => m.id === "pix").accountId, "bank");
  const round = sanitizeCashData(JSON.parse(JSON.stringify(clean)));
  assert.equal(round.resetAt, clean.resetAt);
  assert.equal(totalCashBalanceCents(round), 0);
});

test("saldo inicial aceita zero/negativo e não conta como entrada", () => {
  assert.equal(parseSignedAmountToCents(""), 0);
  assert.equal(parseSignedAmountToCents("-50,25"), -5025);
  assert.equal(parseSignedAmountToCents("abc"), null);
});

test("tela separa contas de formas, apaga, religa e reseta com backup", () => {
  assert.match(index, /t\.accountsHint/);
  assert.match(index, /t\.methodsHint/);
  assert.match(index, /handleDeleteAccount/);
  assert.match(index, /handleDeleteMethod/);
  assert.match(index, /handleExportBackup/);
  assert.match(index, /handleReset/);
  assert.match(index, /remoteReset/);
  assert.match(storage, /accounts:v1/);
  assert.match(storage, /methods:v1/);
  assert.match(storage, /reset-at:v1/);
  assert.equal((i18n.match(/accountsHint:/g) ?? []).length, 7);
  assert.equal((i18n.match(/methodsHint:/g) ?? []).length, 7);
  assert.equal((i18n.match(/resetBody:/g) ?? []).length, 7);
});
