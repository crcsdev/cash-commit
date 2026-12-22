import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DEFAULT_WALLETS,
  makeTransaction,
  makeTransfer,
  monthTotals,
  parseSignedAmountToCents,
  sanitizeCashData,
  setWalletArchived,
  totalCashBalanceCents,
  walletBalances,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");

function exampleData() {
  const wallets = DEFAULT_WALLETS.map((w) =>
    w.id === "bank"
      ? { ...w, openingBalanceCents: 20000 }
      : w.id === "cash"
        ? { ...w, openingBalanceCents: 10000 }
        : w,
  );
  return sanitizeCashData({ version: 1, transactions: [], wallets, transfers: [] });
}

test("exemplo do Caio: caixa 300, banco 200, dinheiro 100, Pix 2 desconta da forma", () => {
  const data = exampleData();
  assert.equal(totalCashBalanceCents(data), 30000);
  const parking = makeTransaction({
    amountCents: 200,
    type: "out",
    description: "estacionamento",
    category: "transport",
    wallet: "pix",
    now: new Date(2026, 11, 22),
  });
  const next = sanitizeCashData({ ...data, transactions: [parking] });
  const rows = Object.fromEntries(walletBalances(next).map((r) => [r.wallet.id, r.balanceCents]));
  assert.equal(rows.pix, -200);
  assert.equal(rows.bank, 20000);
  assert.equal(rows.cash, 10000);
  assert.equal(totalCashBalanceCents(next), 29800);
});

test("transferencia banco -> dinheiro nao muda total nem vira gasto", () => {
  const data = exampleData();
  const tr = makeTransfer({ amountCents: 5000, fromWallet: "bank", toWallet: "cash", now: new Date(2026, 11, 22) });
  const next = sanitizeCashData({ ...data, transfers: [tr] });
  const rows = Object.fromEntries(walletBalances(next).map((r) => [r.wallet.id, r.balanceCents]));
  assert.equal(rows.bank, 15000);
  assert.equal(rows.cash, 15000);
  assert.equal(totalCashBalanceCents(next), 30000);
  assert.deepEqual(monthTotals(next.transactions, new Date(2026, 11, 1)), {
    inCents: 0,
    outCents: 0,
    balanceCents: 0,
  });
});

test("saldo inicial aceita zero/negativo e nao conta como entrada", () => {
  assert.equal(parseSignedAmountToCents(""), 0);
  assert.equal(parseSignedAmountToCents("0,00"), 0);
  assert.equal(parseSignedAmountToCents("200"), 20000);
  assert.equal(parseSignedAmountToCents("-50,25"), -5025);
  assert.equal(parseSignedAmountToCents("abc"), null);
  const data = exampleData();
  assert.equal(monthTotals(data.transactions, new Date()).inCents, 0);
});

test("migracao antiga: lancamento sem forma cai em dinheiro e nada some", () => {
  const data = sanitizeCashData({
    version: 1,
    transactions: [
      { id: "old", amountCents: 30000, type: "in", description: "caixa", category: "salary", createdAt: "2026-12-01T12:00:00.000Z" },
    ],
  });
  assert.equal(data.transactions[0].wallet, "cash");
  assert.deepEqual(data.wallets.map((w) => w.id), ["cash", "bank", "pix", "card"]);
  assert.equal(totalCashBalanceCents(data), 30000);
});

test("sync roundtrip preserva formas, saldo inicial, arquivo e transferencia", () => {
  const data = exampleData();
  data.wallets = setWalletArchived(data.wallets, "card", true);
  data.transfers = [makeTransfer({ amountCents: 1000, fromWallet: "bank", toWallet: "pix" })];
  const round = sanitizeCashData(JSON.parse(JSON.stringify(data)));
  assert.equal(round.wallets.find((w) => w.id === "bank").openingBalanceCents, 20000);
  assert.equal(round.wallets.find((w) => w.id === "card").archived, true);
  assert.equal(round.transfers[0].toWallet, "pix");
  assert.match(storage, /wallets:v1/);
  assert.match(storage, /transfers:v1/);
});

test("tela tem saldo por forma, escolha no commit, transferencia e gerenciar", () => {
  assert.match(index, /t\.walletsManage/);
  assert.match(index, /t\.byWallet/);
  assert.match(index, /"transfer"/);
  assert.match(index, /fromWallet/);
  assert.match(index, /handleDeleteTransfer/);
  assert.match(index, /walletLabel\(item\.tx\.wallet\)/);
  assert.equal((i18n.match(/walletsManage:/g) ?? []).length, 7);
  assert.equal((i18n.match(/openingBalance:/g) ?? []).length, 7);
});
