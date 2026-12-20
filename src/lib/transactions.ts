// Logica pura das movimentacoes do Cash Commit (sem React Native,
// para poder testar com `node --test`). Valores sempre em centavos
// (inteiro), para nao brigar com float de dinheiro.

export type TransactionType = "in" | "out";

export const CATEGORIES = [
  "salary",
  "food",
  "transport",
  "housing",
  "health",
  "leisure",
  "shopping",
  "other",
] as const;

export type CategoryId = (typeof CATEGORIES)[number];

export type Transaction = {
  id: string;
  /** Valor positivo, em centavos. O sinal vem do `type`. */
  amountCents: number;
  type: TransactionType;
  description: string;
  category: CategoryId;
  /** ISO 8601 do momento do commit. */
  createdAt: string;
};

/** O que sobe para a conta STOIC como data.json (users/<id>/cash-commit/). */
export type CashData = {
  version: 1;
  transactions: Transaction[];
};

export function isCategoryId(value: unknown): value is CategoryId {
  return (
    typeof value === "string" &&
    (CATEGORIES as readonly string[]).includes(value)
  );
}

/**
 * Converte o texto digitado em centavos. Aceita "10", "10,50",
 * "10.50", "1.234,56" e "1,234.56" (o ultimo separador e o decimal).
 * Devolve null para texto invalido ou valor nao positivo.
 */
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.replace(/[R$\s]/g, "");
  if (!cleaned || !/^[0-9.,]+$/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized: string;
  if (lastComma >= 0 && lastDot >= 0) {
    // Os dois separadores: o ultimo e o decimal, o outro e milhar.
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
    if ((cleaned.match(/,/g) ?? []).length > 1) return null;
  } else {
    normalized = cleaned;
    if ((cleaned.match(/\./g) ?? []).length > 1) {
      // "1.234.567": so milhar, sem centavos.
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  const cents = Math.round(value * 100);
  return cents > 0 ? cents : null;
}

const MONEY_LOCALES: Record<string, string> = {
  pt: "pt-BR", en: "en-US", es: "es", de: "de", it: "it", ja: "ja", he: "he",
};

export function formatMoney(cents: number, language: string): string {
  return new Intl.NumberFormat(MONEY_LOCALES[language] ?? "en-US", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function makeTransaction(input: {
  amountCents: number;
  type: TransactionType;
  description: string;
  category: CategoryId;
  now?: Date;
}): Transaction {
  const now = input.now ?? new Date();
  return {
    id: `tx-${now.getTime().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`,
    amountCents: input.amountCents,
    type: input.type,
    description: input.description.trim(),
    category: input.category,
    createdAt: now.toISOString(),
  };
}

/** Mais recentes primeiro; empates pelo id (estavel entre aparelhos). */
export function sortTransactions(
  transactions: readonly Transaction[],
): Transaction[] {
  return [...transactions].sort((a, b) =>
    a.createdAt === b.createdAt
      ? b.id.localeCompare(a.id)
      : b.createdAt.localeCompare(a.createdAt),
  );
}

export type MonthTotals = {
  inCents: number;
  outCents: number;
  balanceCents: number;
};

/** Totais do mes de `now` (fuso do aparelho). */
export function monthTotals(
  transactions: readonly Transaction[],
  now: Date = new Date(),
): MonthTotals {
  let inCents = 0;
  let outCents = 0;
  for (const tx of transactions) {
    const date = new Date(tx.createdAt);
    if (
      date.getFullYear() !== now.getFullYear() ||
      date.getMonth() !== now.getMonth()
    ) {
      continue;
    }
    if (tx.type === "in") inCents += tx.amountCents;
    else outCents += tx.amountCents;
  }
  return { inCents, outCents, balanceCents: inCents - outCents };
}

/** Saldo atual: todas as movimentacoes, de todos os meses. */
export function totalBalanceCents(
  transactions: readonly Transaction[],
): number {
  let balance = 0;
  for (const tx of transactions) {
    balance += tx.type === "in" ? tx.amountCents : -tx.amountCents;
  }
  return balance;
}

/** Movimentacoes do mes de `month` (fuso do aparelho), recentes primeiro. */
export function transactionsInMonth(
  transactions: readonly Transaction[],
  month: Date,
): Transaction[] {
  return sortTransactions(
    transactions.filter((tx) => {
      const date = new Date(tx.createdAt);
      return (
        date.getFullYear() === month.getFullYear() &&
        date.getMonth() === month.getMonth()
      );
    }),
  );
}

export type CategoryTotals = MonthTotals & { category: CategoryId };

/**
 * Balanco por categoria no mes de `month`: so categorias com
 * movimento, maior volume (entradas + saidas) primeiro.
 */
export function categoryTotals(
  transactions: readonly Transaction[],
  month: Date,
): CategoryTotals[] {
  const byCategory = new Map<CategoryId, CategoryTotals>();
  for (const tx of transactionsInMonth(transactions, month)) {
    const row =
      byCategory.get(tx.category) ??
      ({ category: tx.category, inCents: 0, outCents: 0, balanceCents: 0 } as CategoryTotals);
    if (tx.type === "in") row.inCents += tx.amountCents;
    else row.outCents += tx.amountCents;
    row.balanceCents = row.inCents - row.outCents;
    byCategory.set(tx.category, row);
  }
  return [...byCategory.values()].sort(
    (a, b) => b.inCents + b.outCents - (a.inCents + a.outCents),
  );
}

export type MonthPoint = MonthTotals & { year: number; month: number };

/**
 * Serie dos ultimos `count` meses terminando no mes de `end`
 * (mais antigo primeiro), para o grafico de barras.
 */
export function monthlySeries(
  transactions: readonly Transaction[],
  end: Date,
  count = 6,
): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(end.getFullYear(), end.getMonth() - offset, 1);
    points.push({
      year: date.getFullYear(),
      month: date.getMonth(),
      ...monthTotals(transactions, date),
    });
  }
  return points;
}

/**
 * Limpa dados vindos do AsyncStorage ou do sync (outro aparelho pode
 * ter uma versao mais nova do app): descarta o que nao presta em vez
 * de quebrar a tela.
 */
export function sanitizeTransactions(value: unknown): Transaction[] {
  if (!Array.isArray(value)) return [];
  const result: Transaction[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const tx = item as Partial<Transaction>;
    if (
      typeof tx.id !== "string" ||
      !tx.id ||
      typeof tx.amountCents !== "number" ||
      !Number.isFinite(tx.amountCents) ||
      tx.amountCents <= 0 ||
      (tx.type !== "in" && tx.type !== "out") ||
      typeof tx.createdAt !== "string" ||
      Number.isNaN(Date.parse(tx.createdAt))
    ) {
      continue;
    }
    result.push({
      id: tx.id,
      amountCents: Math.round(tx.amountCents),
      type: tx.type,
      description: typeof tx.description === "string" ? tx.description : "",
      category: isCategoryId(tx.category) ? tx.category : "other",
      createdAt: tx.createdAt,
    });
  }
  return sortTransactions(result);
}

export function sanitizeCashData(value: unknown): CashData {
  const data = (value ?? {}) as Partial<CashData>;
  return { version: 1, transactions: sanitizeTransactions(data.transactions) };
}
