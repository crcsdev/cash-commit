import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  addCrossMovement, addObligationMovement, allBoxesSummary, boxSummaries,
  buildCashPdf, buildPeriodExportCsv, cashSummary, createBox,
  crossLoanOutstandingCents, deleteBox, editCrossMovement, makeCrossMovement,
  makeObligation, makeTransaction, mergeRevisionHistories, monthTotals,
  sanitizeCashData, setBoxArchived, switchBox,
} from "../src/lib/transactions.ts";

const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
const storage = readFileSync(new URL("../src/lib/storage.ts", import.meta.url), "utf8");
const NOW = new Date(2026, 11, 24, 12);

function base() {
  return sanitizeCashData({ version: 1, transfers: [],
    accounts: [
      { id: "cash", name: null, openingBalanceCents: 10000, archived: false },
      { id: "bank", name: null, openingBalanceCents: 50000, archived: false },
    ],
    methods: [{ id: "cash", name: null, accountId: "cash", archived: false }],
    transactions: [
      makeTransaction({ amountCents: 200000, type: "in", description: "salario", category: "salary", accountId: "bank", now: new Date(2026, 11, 5, 12) }),
      makeTransaction({ amountCents: 30000, type: "out", description: "mercado", category: "food", accountId: "cash", now: new Date(2026, 11, 6, 12) }),
    ] });
}

test("migracao: dados antigos viram caixa principal sem perder nada", () => {
  const data = base();
  assert.equal(data.activeBoxId, "box-main");
  assert.equal(data.boxes.length, 1);
  assert.equal(data.boxes[0].name, null);
  assert.equal(cashSummary(data, NOW).totalCents, 230000);
  assert.equal(data.transactions.length, 2);
});

test("criar caixa troca para ele vazio e voltar restaura o principal", () => {
  let data = createBox(base(), "Empresa", new Date(2026, 11, 8, 12));
  const empresa = data.activeBoxId;
  assert.notEqual(empresa, "box-main");
  assert.equal(data.transactions.length, 0);
  assert.equal(cashSummary(data, NOW).totalCents, 0);
  data = switchBox(data, "box-main", new Date(2026, 11, 8, 13));
  assert.equal(data.transactions.length, 2);
  assert.equal(cashSummary(data, NOW).totalCents, 230000);
  const rows = boxSummaries(data, NOW);
  assert.equal(rows.length, 2);
  assert.equal(allBoxesSummary(data, NOW).totalCents, 230000);
});

test("transferencia entre caixas nao e receita nem despesa e aparece nos dois", () => {
  let data = createBox(base(), "Empresa", new Date(2026, 11, 8, 12));
  const empresa = data.activeBoxId;
  data = switchBox(data, "box-main", new Date(2026, 11, 8, 13));
  data = addCrossMovement(data, makeCrossMovement({
    kind: "transfer", fromBoxId: "box-main", fromBoxName: "Caixa principal",
    fromAccountId: "bank", toBoxId: empresa, toBoxName: "Empresa",
    toAccountId: "cash", amountCents: 50000, description: "aporte",
    now: new Date(2026, 11, 9, 12),
  }));
  assert.equal(cashSummary(data, NOW).totalCents, 180000);
  assert.equal(monthTotals(data.transactions, NOW).inCents, 200000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 30000);
  const empresaData = switchBox(data, empresa, new Date(2026, 11, 9, 13));
  assert.equal(cashSummary(empresaData, NOW).totalCents, 50000);
  assert.equal(allBoxesSummary(data, NOW).totalCents, 230000);
});

test("emprestimo entre caixas vira divida/a receber e devolucao baixa", () => {
  let data = createBox(base(), "Empresa", new Date(2026, 11, 8, 12));
  const empresa = data.activeBoxId;
  data = switchBox(data, "box-main", new Date(2026, 11, 8, 13));
  data = addCrossMovement(data, makeCrossMovement({
    kind: "transfer", fromBoxId: "box-main", fromAccountId: "bank",
    toBoxId: empresa, toAccountId: "cash", amountCents: 50000,
    now: new Date(2026, 11, 9, 12),
  }));
  const loan = makeCrossMovement({
    kind: "loan", fromBoxId: empresa, fromBoxName: "Empresa", fromAccountId: "cash",
    toBoxId: "box-main", toBoxName: "Caixa principal", toAccountId: "cash",
    amountCents: 20000, dueDate: "2027-02-01", installments: 2,
    now: new Date(2026, 11, 10, 12),
  });
  data = addCrossMovement(data, loan);
  let summary = cashSummary(data, NOW);
  assert.equal(summary.totalCents, 200000);
  assert.equal(summary.debtCents, 20000);
  assert.equal(crossLoanOutstandingCents(data.crossMovements, loan.id), 20000);
  // Devolver mais que o devido e recusado.
  const tooMuch = addCrossMovement(data, makeCrossMovement({
    kind: "loanReturn", loanId: loan.id, fromBoxId: "box-main", fromAccountId: "cash",
    toBoxId: empresa, toAccountId: "cash", amountCents: 20001, now: new Date(2026, 11, 11, 12),
  }));
  assert.equal(tooMuch, data);
  data = addCrossMovement(data, makeCrossMovement({
    kind: "loanReturn", loanId: loan.id, fromBoxId: "box-main", fromAccountId: "cash",
    toBoxId: empresa, toAccountId: "cash", amountCents: 12000, now: new Date(2026, 11, 11, 12),
  }));
  summary = cashSummary(data, NOW);
  assert.equal(summary.debtCents, 8000);
  assert.equal(summary.totalCents, 188000);
  const empresaData = switchBox(data, empresa, new Date(2026, 11, 11, 13));
  assert.equal(cashSummary(empresaData, NOW).receivableCents, 8000);
  assert.equal(cashSummary(empresaData, NOW).totalCents, 42000);
  // Editar o emprestimo guarda historico e nao fica menor que o devolvido.
  const edited = editCrossMovement(data, loan.id, {
    fromBoxId: empresa, fromAccountId: "cash", toBoxId: "box-main", toAccountId: "cash",
    amountCents: 25000, description: "emprestimo maior", dueDate: "2027-02-01",
    installments: 2, createdAt: loan.createdAt, hasTime: true,
  }, new Date(2026, 11, 12, 12));
  assert.equal(edited.crossMovements.find((m) => m.id === loan.id).revisions.length, 1);
  assert.equal(crossLoanOutstandingCents(edited.crossMovements, loan.id), 13000);
  const refused = editCrossMovement(data, loan.id, {
    fromBoxId: empresa, fromAccountId: "cash", toBoxId: "box-main", toAccountId: "cash",
    amountCents: 10000, description: "", dueDate: null, installments: 1,
    createdAt: loan.createdAt, hasTime: true,
  }, new Date(2026, 11, 12, 12));
  assert.equal(refused, data);
});

test("apagar caixa nao ressuscita no merge e arquivar troca o ativo", () => {
  let data = createBox(base(), "Empresa", new Date(2026, 11, 8, 12));
  const empresa = data.activeBoxId;
  const otherSide = data;
  data = deleteBox(data, empresa, new Date(2026, 11, 9, 12));
  assert.equal(data.activeBoxId, "box-main");
  assert.equal(data.boxes.length, 1);
  const merged = mergeRevisionHistories(data, otherSide);
  assert.equal(merged.boxes.some((b) => b.id === empresa), false);
  let two = createBox(base(), "Casa", new Date(2026, 11, 8, 12));
  const casa = two.activeBoxId;
  two = setBoxArchived(two, casa, true, new Date(2026, 11, 9, 12));
  assert.equal(two.activeBoxId, "box-main");
  assert.equal(two.boxes.find((b) => b.id === casa).archived, true);
});

test("emprestimo de instituicao: parcelas, vencimento, juros e nome no CSV", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "debt", person: "Banco Exemplo", counterpartyKind: "institution",
      principalCents: 100000, accountId: "bank", installments: 4, dueDate: "2027-01-10",
      now: new Date(2026, 11, 7, 12) }), id: "debt-bank" },
  ] });
  assert.equal(data.obligations[0].counterpartyKind, "institution");
  assert.equal(cashSummary(data, NOW).debtCents, 100000);
  data = addObligationMovement(data, { obligationId: "debt-bank", kind: "decrease",
    accountId: "bank", amountCents: 25000, interestCents: 2000,
    now: new Date(2026, 11, 20, 12), interestLabel: "juros" });
  assert.equal(cashSummary(data, NOW).debtCents, 75000);
  assert.equal(monthTotals(data.transactions, NOW).outCents, 32000);
  const csv = buildPeriodExportCsv(data, new Date(2026, 11, 1), new Date(2027, 0, 1), {
    period: "periodo", monthIn: "entradas", monthOut: "saidas", balance: "saldo",
    totalCash: "total", accounts: "contas", account: "conta", category: "categoria",
    spent: "gasto", percent: "%", date: "data", time: "hora", type: "tipo",
    description: "descricao", method: "forma", transfer: "transferencia",
    from: "de", to: "para", amount: "valor", noTime: "sem hora",
    institution: "instituicao", person: "pessoa ou instituicao",
    categoryLabel: (id) => id, accountLabel: (id) => id, methodLabel: () => "dinheiro",
  });
  assert.match(csv, /Banco Exemplo \(instituicao\)/);
  // Dado antigo sem counterpartyKind continua pessoa.
  const legacy = sanitizeCashData({ ...base(), obligations: [
    { id: "old", kind: "debt", person: "Ana", principalCents: 1000, accountId: "cash",
      description: "", dueDate: null, installments: 1, createdAt: "2026-12-01T12:00:00.000Z",
      updatedAt: "2026-12-01T12:00:00.000Z", hasTime: true, revisions: [] },
  ] });
  assert.equal(legacy.obligations[0].counterpartyKind, "person");
});

const pdfLabels = {
  title: "Resumo do caixa", period: "Periodo", monthIn: "Entradas", monthOut: "Saidas",
  balance: "Saldo do periodo", totalCash: "Caixa total", reserved: "Reservado",
  free: "Livre de verdade", invested: "Limite investido", heldMoney: "Guardado de terceiros",
  debts: "Dividas", receivables: "A receber", toReplace: "A repor", accounts: "Contas",
  account: "Conta", chartTitle: "Ultimos 6 meses", byCategory: "Por categoria",
  category: "Categoria", spent: "Gasto", percent: "%", creditCards: "Cartoes",
  limit: "Limite", available: "Disponivel", invoice: "Fatura",
  people: "Pessoas e instituicoes", person: "Pessoa ou instituicao", institution: "instituicao",
  dueDate: "Vencimento", settled: "Quitado", statement: "Extrato do periodo",
  date: "Data", type: "Tipo", description: "Descricao", method: "Forma", amount: "Valor",
  noTime: "sem hora", transfer: "Transferencia", boxes: "Entre caixas",
  boxTransfer: "Transferencia entre caixas", boxLoan: "Emprestimo entre caixas",
  boxLoanReturn: "Devolucao entre caixas", page: "Pagina", futureCommitted: "Parcelas futuras",
  invoicePayment: "Pagamento de fatura", applyLimit: "Aplicar no limite", redeemLimit: "Resgatar limite",
  categoryLabel: (id) => id, accountLabel: (id) => id, methodLabel: () => "dinheiro",
  cardLabel: (id, snapshot) => snapshot ?? id, boxLabel: (id, snapshot) => snapshot ?? id,
  obligationLabel: (kind, action) => `${kind} ${action}`,
  monthLabel: (year, month) => ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][month],
};

test("PDF A4 com numeros da tela, instituicao e movimentos entre caixas", () => {
  let data = sanitizeCashData({ ...base(), obligations: [
    { ...makeObligation({ kind: "debt", person: "Banco Exemplo", counterpartyKind: "institution",
      principalCents: 100000, accountId: "bank", installments: 4, dueDate: "2027-01-10",
      now: new Date(2026, 11, 7, 12) }), id: "debt-bank" },
  ] });
  data = createBox(data, "Empresa", new Date(2026, 11, 8, 12));
  const empresa = data.activeBoxId;
  data = switchBox(data, "box-main", new Date(2026, 11, 8, 13));
  data = addCrossMovement(data, makeCrossMovement({
    kind: "transfer", fromBoxId: "box-main", fromBoxName: "Caixa principal",
    fromAccountId: "bank", toBoxId: empresa, toBoxName: "Empresa",
    toAccountId: "cash", amountCents: 50000, description: "aporte",
    now: new Date(2026, 11, 9, 12),
  }));
  const bytes = buildCashPdf(data, new Date(2026, 11, 1), new Date(2027, 0, 1),
    "Caixa principal", "pt", pdfLabels);
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(text, /Cash Commit - Caixa principal/);
  assert.match(text, /Banco Exemplo/);
  assert.match(text, /Transferencia entre caixas/);
  assert.match(text, /aporte/);
  // Total do caixa principal: 2300 + 1000 emprestimo - 500 aporte = 2800.
  assert.match(text, /2\.800,00/);
  assert.match(text, /100%/);
  assert.ok(bytes.length > 3000);
});

test("tela: seletor de caixa, gerenciador, instituicao e PDF nos 7 idiomas", () => {
  assert.match(index, /boxSelector/);
  assert.match(index, /modal === "boxes"/);
  assert.match(index, /modal === "cross"/);
  assert.match(index, /counterpartyKind/);
  assert.match(index, /handleExportPdf/);
  assert.match(index, /buildCashPdf/);
  assert.match(storage, /boxes:v1/);
  assert.match(storage, /cross-movements:v1/);
  for (const key of ["boxes", "mainBox", "transferBetweenBoxes", "loanBetweenBoxes",
    "exportPdf", "institution", "personOrInstitution", "personKind"]) {
    assert.equal(i18n.split(`${key}:`).length - 1, 7, key);
  }
});
