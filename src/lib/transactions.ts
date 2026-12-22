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

export type BuiltinCategoryId = (typeof CATEGORIES)[number];
/** Id livre: builtin conhecido ou `cat-...` criado pela pessoa. */
export type CategoryId = string;

/**
 * Categoria gerenciavel. `name: null` em builtin = nome traduzido
 * pelo i18n; renomear grava o nome escolhido (vale em todo idioma).
 */
export type Category = { id: CategoryId; name: string | null };

export const DEFAULT_CATEGORY_ID: BuiltinCategoryId = "other";

export const DEFAULT_CATEGORIES: Category[] = CATEGORIES.map((id) => ({
  id,
  name: null,
}));

export type Transaction = {
  id: string;
  /** Valor positivo, em centavos. O sinal vem do `type`. */
  amountCents: number;
  type: TransactionType;
  description: string;
  category: CategoryId;
  /** Forma de pagamento/carteira. Ausente em dados antigos = dinheiro. */
  wallet: WalletId;
  /** ISO 8601 do momento do commit. */
  createdAt: string;
};

export const WALLETS = ["cash", "bank", "pix", "card"] as const;
export type BuiltinWalletId = (typeof WALLETS)[number];
export type WalletId = string;
export type Wallet = {
  id: WalletId;
  /** null em builtin = nome traduzido; renomear grava o escolhido. */
  name: string | null;
  /** Saldo inicial em centavos; nao e receita nem despesa. */
  openingBalanceCents: number;
  archived: boolean;
};
export const DEFAULT_WALLET_ID: BuiltinWalletId = "cash";
export const DEFAULT_WALLETS: Wallet[] = WALLETS.map((id) => ({
  id,
  name: null,
  openingBalanceCents: 0,
  archived: false,
}));

export type Transfer = {
  id: string;
  amountCents: number;
  fromWallet: WalletId;
  toWallet: WalletId;
  description: string;
  createdAt: string;
};

/** O que sobe para a conta STOIC como data.json (users/<id>/cash-commit/). */
export type CashData = {
  version: 1;
  transactions: Transaction[];
  /** Ausente em dados antigos = categorias padrao. */
  categories?: Category[];
  wallets?: Wallet[];
  transfers?: Transfer[];
};

export type NormalizedCashData = Required<CashData>;

export function isBuiltinCategoryId(
  value: unknown,
): value is BuiltinCategoryId {
  return (
    typeof value === "string" &&
    (CATEGORIES as readonly string[]).includes(value)
  );
}

const CATEGORY_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === "string" && CATEGORY_ID_RE.test(value);
}

/**
 * Limpa a lista de categorias vinda do storage/sync. Sem lista
 * (dados antigos) devolve as padrao; com lista, respeita criadas,
 * renomeadas, reordenadas e excluidas, mas "other" sempre existe:
 * e o destino seguro de lancamento orfao e nao pode ser excluido.
 */
export function sanitizeCategories(value: unknown): Category[] {
  if (!Array.isArray(value)) return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const seen = new Set<string>();
  const result: Category[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<Category>;
    if (!isCategoryId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    const name =
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim().slice(0, 40)
        : null;
    result.push({ id: raw.id, name });
  }
  if (!seen.has(DEFAULT_CATEGORY_ID)) {
    result.push({ id: DEFAULT_CATEGORY_ID, name: null });
  }
  return result;
}

export function makeCategory(name: string): Category {
  return {
    id: `cat-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`,
    name: name.trim().slice(0, 40),
  };
}

/** Nome repetido (sem caixa) entre as categorias, ignorando `exceptId`. */
export function categoryNameTaken(
  categories: readonly Category[],
  name: string,
  exceptId?: string,
  labelOf: (category: Category) => string = (c) => c.name ?? c.id,
): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return categories.some(
    (c) => c.id !== exceptId && labelOf(c).trim().toLocaleLowerCase() === wanted,
  );
}

export function renameCategory(
  categories: readonly Category[],
  id: string,
  name: string,
): Category[] {
  const clean = name.trim().slice(0, 40);
  if (!clean) return [...categories];
  return categories.map((c) => (c.id === id ? { ...c, name: clean } : c));
}

export function moveCategory(
  categories: readonly Category[],
  id: string,
  direction: -1 | 1,
): Category[] {
  const index = categories.findIndex((c) => c.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= categories.length) {
    return [...categories];
  }
  const next = [...categories];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Exclui a categoria movendo os lancamentos dela para `moveToId`
 * (padrao "other"). Lancamento nunca some junto. "other" e
 * protegida: excluir ela devolve os dados intactos.
 */
export function deleteCategory(
  data: NormalizedCashData,
  id: string,
  moveToId: string = DEFAULT_CATEGORY_ID,
): NormalizedCashData {
  if (id === DEFAULT_CATEGORY_ID) return data;
  const destination = data.categories.some((c) => c.id === moveToId && c.id !== id)
    ? moveToId
    : DEFAULT_CATEGORY_ID;
  return {
    ...data,
    categories: data.categories.filter((c) => c.id !== id),
    transactions: data.transactions.map((tx) =>
      tx.category === id ? { ...tx, category: destination } : tx,
    ),
  };
}


const WALLET_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export function isBuiltinWalletId(value: unknown): value is BuiltinWalletId {
  return typeof value === "string" && (WALLETS as readonly string[]).includes(value);
}
export function isWalletId(value: unknown): value is WalletId {
  return typeof value === "string" && WALLET_ID_RE.test(value);
}
export function sanitizeWallets(value: unknown): Wallet[] {
  if (!Array.isArray(value)) return DEFAULT_WALLETS.map((w) => ({ ...w }));
  const seen = new Set<string>(); const result: Wallet[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<Wallet>;
    if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({
      id: raw.id,
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 40) : null,
      openingBalanceCents: typeof raw.openingBalanceCents === "number" && Number.isFinite(raw.openingBalanceCents) ? Math.round(raw.openingBalanceCents) : 0,
      archived: raw.archived === true,
    });
  }
  if (!seen.has(DEFAULT_WALLET_ID)) result.unshift({ ...DEFAULT_WALLETS[0] });
  // Pelo menos uma forma ativa para comitar.
  if (result.every((w) => w.archived)) result[0].archived = false;
  return result;
}
export function makeWallet(name: string, openingBalanceCents = 0): Wallet {
  return { id: `wallet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, name: name.trim().slice(0, 40), openingBalanceCents: Math.round(openingBalanceCents), archived: false };
}
export function walletNameTaken(wallets: readonly Wallet[], name: string, exceptId?: string, labelOf: (w: Wallet) => string = (w) => w.name ?? w.id): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return wallets.some((w) => w.id !== exceptId && labelOf(w).trim().toLocaleLowerCase() === wanted);
}
export function renameWallet(wallets: readonly Wallet[], id: string, name: string): Wallet[] {
  const clean = name.trim().slice(0, 40);
  return clean ? wallets.map((w) => w.id === id ? { ...w, name: clean } : w) : [...wallets];
}
export function moveWallet(wallets: readonly Wallet[], id: string, direction: -1 | 1): Wallet[] {
  const i = wallets.findIndex((w) => w.id === id); const j = i + direction;
  if (i < 0 || j < 0 || j >= wallets.length) return [...wallets];
  const next = [...wallets]; [next[i], next[j]] = [next[j], next[i]]; return next;
}
export function setWalletOpeningBalance(wallets: readonly Wallet[], id: string, cents: number): Wallet[] {
  return wallets.map((w) => w.id === id ? { ...w, openingBalanceCents: Math.round(cents) } : w);
}
export function setWalletArchived(wallets: readonly Wallet[], id: string, archived: boolean): Wallet[] {
  if (archived && wallets.filter((w) => !w.archived).length <= 1) return [...wallets];
  return wallets.map((w) => w.id === id ? { ...w, archived } : w);
}
export function makeTransfer(input: { amountCents: number; fromWallet: WalletId; toWallet: WalletId; description?: string; now?: Date }): Transfer {
  const now = input.now ?? new Date();
  return { id: `transfer-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, amountCents: Math.round(input.amountCents), fromWallet: input.fromWallet, toWallet: input.toWallet, description: (input.description ?? "").trim(), createdAt: now.toISOString() };
}
export function sanitizeTransfers(value: unknown, validWalletIds?: ReadonlySet<string>): Transfer[] {
  if (!Array.isArray(value)) return [];
  const result: Transfer[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const tr = item as Partial<Transfer>;
    if (typeof tr.id !== "string" || !tr.id || typeof tr.amountCents !== "number" || !Number.isFinite(tr.amountCents) || tr.amountCents <= 0 || !isWalletId(tr.fromWallet) || !isWalletId(tr.toWallet) || tr.fromWallet === tr.toWallet || typeof tr.createdAt !== "string" || Number.isNaN(Date.parse(tr.createdAt))) continue;
    if (validWalletIds && (!validWalletIds.has(tr.fromWallet) || !validWalletIds.has(tr.toWallet))) continue;
    result.push({ id: tr.id, amountCents: Math.round(tr.amountCents), fromWallet: tr.fromWallet, toWallet: tr.toWallet, description: typeof tr.description === "string" ? tr.description : "", createdAt: tr.createdAt });
  }
  return result.sort((a,b)=>a.createdAt===b.createdAt?b.id.localeCompare(a.id):b.createdAt.localeCompare(a.createdAt));
}
export function walletBalanceCents(wallet: Wallet, transactions: readonly Transaction[], transfers: readonly Transfer[] = []): number {
  let balance = wallet.openingBalanceCents;
  for (const tx of transactions) if ((tx.wallet ?? DEFAULT_WALLET_ID) === wallet.id) balance += tx.type === "in" ? tx.amountCents : -tx.amountCents;
  for (const tr of transfers) { if (tr.fromWallet === wallet.id) balance -= tr.amountCents; if (tr.toWallet === wallet.id) balance += tr.amountCents; }
  return balance;
}
export function walletBalances(data: Pick<NormalizedCashData,"wallets"|"transactions"|"transfers">): { wallet: Wallet; balanceCents: number }[] {
  return data.wallets.map((wallet) => ({ wallet, balanceCents: walletBalanceCents(wallet, data.transactions, data.transfers) }));
}
export function transfersInMonth(transfers: readonly Transfer[], month: Date): Transfer[] {
  return transfers.filter((tr) => { const d = new Date(tr.createdAt); return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth(); });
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

/** Saldo inicial: aceita zero e negativo, sem virar receita. */
export function parseSignedAmountToCents(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  const negative = trimmed.startsWith("-");
  const body = negative ? trimmed.slice(1) : trimmed.replace(/^\+/, "");
  if (!body || /^0([.,]0{1,2})?$/.test(body.replace(/[R$\s]/g, ""))) return 0;
  const cents = parseAmountToCents(body);
  return cents === null ? null : negative ? -cents : cents;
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
  wallet?: WalletId;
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
    wallet: input.wallet ?? DEFAULT_WALLET_ID,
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

/** Caixa total: saldos iniciais + entradas - saidas (transferencia nao muda). */
export function totalCashBalanceCents(data: Pick<NormalizedCashData,"wallets"|"transactions"|"transfers">): number {
  return walletBalances(data).reduce((sum, row) => sum + row.balanceCents, 0);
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
export function sanitizeTransactions(
  value: unknown,
  validCategoryIds?: ReadonlySet<string>,
  validWalletIds?: ReadonlySet<string>,
): Transaction[] {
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
      category:
        isCategoryId(tx.category) &&
        (validCategoryIds
          ? validCategoryIds.has(tx.category)
          : isBuiltinCategoryId(tx.category))
          ? tx.category
          : DEFAULT_CATEGORY_ID,
      wallet:
        isWalletId(tx.wallet) && (!validWalletIds || validWalletIds.has(tx.wallet))
          ? tx.wallet
          : DEFAULT_WALLET_ID,
      createdAt: tx.createdAt,
    });
  }
  return sortTransactions(result);
}

export function sanitizeCashData(value: unknown): NormalizedCashData {
  const data = (value ?? {}) as Partial<CashData>;
  const categories = sanitizeCategories(data.categories);
  const wallets = sanitizeWallets(data.wallets);
  const walletIds = new Set(wallets.map((w) => w.id));
  return {
    version: 1,
    categories,
    wallets,
    transfers: sanitizeTransfers(data.transfers, walletIds),
    transactions: sanitizeTransactions(
      data.transactions,
      new Set(categories.map((c) => c.id)),
      walletIds,
    ),
  };
}
