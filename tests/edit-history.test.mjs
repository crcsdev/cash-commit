import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  accountBalances,
  editTransaction,
  editTransfer,
  makeTransaction,
  makeTransfer,
  mergeRevisionHistories,
  monthTotals,
  sanitizeCashData,
  totalCashBalanceCents,
  transactionsInMonth,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

function baseData() {
  return sanitizeCashData({
    version: 1,
    transactions: [],
    transfers: [],
    accounts: [
      { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
      { id: "bank", name: null, openingBalanceCents: 20000, archived: false },
    ],
    methods: [
      { id: "cash", name: null, accountId: "cash", archived: false },
      { id: "pix", name: null, accountId: "bank", archived: false },
      { id: "card", name: null, accountId: "bank", archived: false },
    ],
  });
}
const rows = (d) =>
  Object.fromEntries(accountBalances(d).map((r) => [r.account.id, r.balanceCents]));

test("editar valor/categoria/forma/data/hora recalcula saldo e guarda antes/depois", () => {
  const parking = makeTransaction({
    amountCents: 200, type: "out", description: "estacionamento",
    category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix",
    now: new Date(2026, 11, 22, 9, 30),
  });
  let data = sanitizeCashData({ ...baseData(), transactions: [parking] });
  assert.deepEqual(rows(data), { cash: 10000, bank: 19800 });

  data = editTransaction(data, parking.id, {
    amountCents: 350, type: "out", description: "estacionamento shopping",
    category: "leisure", categoryName: "lazer",
    accountId: "cash", accountName: "dinheiro",
    methodId: "cash", methodName: "dinheiro",
    createdAt: new Date(2026, 11, 21, 18, 5).toISOString(), hasTime: true,
  }, new Date(2026, 11, 22, 17, 55), { categoryName: "transporte", accountName: "banco" });

  // Saldo recalcula na hora: saiu do banco, entrou no dinheiro, valor novo.
  assert.deepEqual(rows(data), { cash: 9650, bank: 20000 });
  assert.equal(totalCashBalanceCents(data), 29650);
  const tx = data.transactions[0];
  assert.equal(tx.revisions.length, 1);
  const [revision] = tx.revisions;
  assert.equal(revision.editedAt, new Date(2026, 11, 22, 17, 55).toISOString());
  assert.equal(revision.before.amountCents, 200);
  assert.equal(revision.after.amountCents, 350);
  assert.equal(revision.before.category, "transport");
  assert.equal(revision.before.categoryName, "transporte");
  assert.equal(revision.after.category, "leisure");
  assert.equal(revision.before.methodId, "pix");
  assert.equal(revision.after.methodId, "cash");
  assert.equal(revision.before.accountId, "bank");
  assert.equal(revision.after.accountId, "cash");
  assert.equal(new Date(revision.before.createdAt).getHours(), 9);
  assert.equal(new Date(revision.after.createdAt).getHours(), 18);
  assert.equal(tx.updatedAt, revision.editedAt);
  // Mês segue a data editada.
  assert.equal(monthTotals(data.transactions, new Date(2026, 11, 1)).outCents, 350);
});

test("múltiplas edições ficam em ordem; salvar sem mudar não cria revisão", () => {
  const tx = makeTransaction({
    amountCents: 1000, type: "in", description: "salario", category: "salary",
    accountId: "bank", methodId: null, methodName: null,
    now: new Date(2026, 11, 5, 8, 0),
  });
  let data = sanitizeCashData({ ...baseData(), transactions: [tx] });
  const patch = (amountCents) => ({
    amountCents, type: "in", description: "salario", category: "salary",
    accountId: "bank", methodId: null, methodName: null,
    createdAt: tx.createdAt, hasTime: true,
  });
  data = editTransaction(data, tx.id, patch(1100), new Date(2026, 11, 6, 10, 0));
  data = editTransaction(data, tx.id, patch(1200), new Date(2026, 11, 7, 11, 0));
  const same = editTransaction(data, tx.id, patch(1200), new Date(2026, 11, 8, 12, 0));
  assert.equal(same, data);
  const saved = data.transactions[0];
  assert.equal(saved.revisions.length, 2);
  assert.deepEqual(saved.revisions.map((r) => r.after.amountCents), [1100, 1200]);
  assert.deepEqual(saved.revisions.map((r) => r.before.amountCents), [1000, 1100]);
  assert.ok(saved.revisions[0].editedAt < saved.revisions[1].editedAt);
  // Histórico sobrevive ao sanitize (storage + sync data.json).
  const roundTrip = sanitizeCashData(JSON.parse(JSON.stringify(data)));
  assert.equal(roundTrip.transactions[0].revisions.length, 2);
  assert.equal(roundTrip.transactions[0].hasTime, true);
});

test("transferência editável com registro, sem virar receita/despesa", () => {
  const tr = makeTransfer({
    amountCents: 5000, fromAccountId: "bank", toAccountId: "cash",
    description: "saque", now: new Date(2026, 11, 22, 10, 0),
  });
  let data = sanitizeCashData({ ...baseData(), transfers: [tr] });
  assert.deepEqual(rows(data), { cash: 15000, bank: 15000 });
  data = editTransfer(data, tr.id, {
    amountCents: 3000, fromAccountId: "bank", fromAccountName: "banco",
    toAccountId: "cash", toAccountName: "dinheiro",
    description: "saque menor",
    createdAt: new Date(2026, 11, 22, 10, 40).toISOString(), hasTime: true,
  }, new Date(2026, 11, 22, 18, 0), { fromAccountName: "banco", toAccountName: "dinheiro" });
  assert.deepEqual(rows(data), { cash: 13000, bank: 17000 });
  assert.equal(totalCashBalanceCents(data), 30000);
  assert.equal(monthTotals(data.transactions, new Date(2026, 11, 1)).balanceCents, 0);
  const saved = data.transfers[0];
  assert.equal(saved.revisions.length, 1);
  assert.equal(saved.revisions[0].before.amountCents, 5000);
  assert.equal(saved.revisions[0].after.amountCents, 3000);
  assert.equal(new Date(saved.revisions[0].after.createdAt).getMinutes(), 40);
});

test("conflito de sync: edição mais nova vence e nenhuma revisão se perde", () => {
  const tx = makeTransaction({
    amountCents: 200, type: "out", description: "estacionamento",
    category: "transport", accountId: "bank", methodId: "pix", methodName: "Pix",
    now: new Date(2026, 11, 22, 9, 30),
  });
  const base = sanitizeCashData({ ...baseData(), transactions: [tx] });
  const patch = (amountCents) => ({
    amountCents, type: "out", description: "estacionamento", category: "transport",
    accountId: "bank", methodId: "pix", methodName: "Pix",
    createdAt: tx.createdAt, hasTime: true,
  });
  // Aparelho A edita às 18h; aparelho B, atrasado, edita às 17h.
  const a = editTransaction(base, tx.id, patch(500), new Date(2026, 11, 22, 18, 0));
  const b = editTransaction(base, tx.id, patch(300), new Date(2026, 11, 22, 17, 0));
  for (const merged of [mergeRevisionHistories(a, b), mergeRevisionHistories(b, a)]) {
    const saved = merged.transactions[0];
    assert.equal(saved.amountCents, 500); // versão antiga não ressuscita
    assert.equal(saved.revisions.length, 2); // as duas revisões ficam
    assert.deepEqual(saved.revisions.map((r) => r.after.amountCents), [300, 500]);
  }
});

test("hora: padrão agora, sem hora marcada e ordenação do dia por hora", () => {
  const morning = makeTransaction({
    amountCents: 100, type: "out", description: "cafe", category: "food",
    accountId: "cash", methodId: "cash", methodName: "dinheiro",
    now: new Date(2026, 11, 22, 8, 15),
  });
  const noTime = makeTransaction({
    amountCents: 100, type: "out", description: "antigo", category: "food",
    accountId: "cash", methodId: "cash", methodName: "dinheiro",
    now: new Date(2026, 11, 22, 12, 0), hasTime: false,
  });
  const evening = makeTransaction({
    amountCents: 100, type: "out", description: "jantar", category: "food",
    accountId: "cash", methodId: "cash", methodName: "dinheiro",
    now: new Date(2026, 11, 22, 20, 0),
  });
  const data = sanitizeCashData({ ...baseData(), transactions: [morning, evening, noTime] });
  const ordered = transactionsInMonth(data.transactions, new Date(2026, 11, 1));
  assert.deepEqual(ordered.map((tx) => tx.description), ["jantar", "antigo", "cafe"]);
  assert.equal(ordered[1].hasTime, false);
  // Antigo sem o campo: hora real do commit; meia-noite UTC cravada = sem hora.
  const legacy = sanitizeCashData({
    ...baseData(),
    transactions: [
      { id: "a", amountCents: 100, type: "out", description: "x", category: "food", accountId: "cash", methodId: "cash", methodName: null, wallet: "cash", createdAt: "2026-12-22T14:30:00.000Z" },
      { id: "b", amountCents: 100, type: "out", description: "y", category: "food", accountId: "cash", methodId: "cash", methodName: null, wallet: "cash", createdAt: "2026-12-22T00:00:00.000Z" },
    ],
  });
  assert.equal(legacy.transactions.find((tx) => tx.id === "a").hasTime, true);
  assert.equal(legacy.transactions.find((tx) => tx.id === "b").hasTime, false);
  assert.deepEqual(legacy.transactions.find((tx) => tx.id === "a").revisions, []);
});

test("tela: editar, marca editado, histórico, data/hora e mescla no conflito", () => {
  assert.match(index, /openEditTransaction/);
  assert.match(index, /openEditTransfer/);
  assert.match(index, /t\.edited/);
  assert.match(index, /t\.editHistory/);
  assert.match(index, /txRevisionLines/);
  assert.match(index, /type: "date"/);
  assert.match(index, /type: "time"/);
  assert.match(index, /formatWhen\(item\.tx\.createdAt, item\.tx\.hasTime\)/);
  assert.match(index, /mergeRevisionHistories/);
  assert.match(i18n, /editHistory:/);
  assert.match(i18n, /noTime:/);
});
