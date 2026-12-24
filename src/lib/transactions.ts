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
  /** Conta onde o dinheiro fica (dinheiro, banco...). */
  accountId: AccountId;
  /** Forma de pagamento usada (Pix, cartão...), ligada a uma conta. */
  methodId: PaymentMethodId | null;
  /** Nome da forma no momento do lançamento: apagar a forma não apaga o histórico. */
  methodName: string | null;
  /** Cartão de crédito da compra; null = sai direto da conta. */
  cardId: string | null;
  cardName: string | null;
  /** Número de parcelas da compra no cartão (1 = à vista). */
  installments: number;
  /** Espelho legado da conta, para versão antiga do app não quebrar. */
  wallet: WalletId;
  /** ISO 8601 do momento do commit (editável: é a data do lançamento). */
  createdAt: string;
  /** ISO 8601 da última edição (ou da criação). Decide conflito de sync. */
  updatedAt: string;
  /**
   * A hora em createdAt é a hora real do lançamento. Lançamento antigo
   * sem hora registrada: false, createdAt fica em hora neutra (meio-dia
   * local ao editar) e a tela mostra "sem hora", sem inventar horário.
   */
  hasTime: boolean;
  /** Histórico de revisões: cada edição guarda antes e depois. */
  revisions: TransactionRevision[];
};

/** Foto dos campos editáveis de um lançamento, para o histórico. */
export type TransactionSnapshot = {
  amountCents: number;
  type: TransactionType;
  description: string;
  category: CategoryId;
  /** Nome da categoria na época (categoria pode ser excluída depois). */
  categoryName: string | null;
  accountId: AccountId;
  /** Nome da conta na época (conta pode ser excluída depois). */
  accountName: string | null;
  methodId: PaymentMethodId | null;
  methodName: string | null;
  cardId: string | null;
  cardName: string | null;
  installments: number;
  createdAt: string;
  hasTime: boolean;
};

export type TransactionRevision = {
  /** ISO 8601 de quando a edição foi feita. */
  editedAt: string;
  before: TransactionSnapshot;
  after: TransactionSnapshot;
};

export const WALLETS = ["cash", "bank", "pix", "card"] as const;
export type BuiltinWalletId = (typeof WALLETS)[number];
export type WalletId = string;
/** Conta onde o dinheiro fica. Nenhuma é obrigatória. */
export type Account = {
  id: string;
  name: string | null;
  openingBalanceCents: number;
  archived: boolean;
};
export type AccountId = string;
export type Wallet = Account;
export const DEFAULT_ACCOUNT_ID = "cash";
export const DEFAULT_WALLET_ID: BuiltinWalletId = "cash";
export const DEFAULT_ACCOUNTS: Account[] = [
  { id: "cash", name: null, openingBalanceCents: 0, archived: false },
  { id: "bank", name: null, openingBalanceCents: 0, archived: false },
];
export const DEFAULT_WALLETS: Wallet[] = DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
/** Forma de pagamento: não guarda dinheiro, sai de uma conta ligada. */
export type PaymentMethod = {
  id: string;
  name: string | null;
  accountId: AccountId;
  /** Ligada a um cartão de crédito: compra reserva, não sai da conta. */
  cardId?: string | null;
  archived: boolean;
};

/** Como a compra no cartão mexe no caixa livre. */
export type CardReserveMode = "reserve" | "pay";
/**
 * Cartão de crédito: conta especial com limite, fatura, fechamento
 * e vencimento. Limite total = limite do banco + limite construído
 * aplicando dinheiro (investimento da pessoa, separado do livre).
 */
export type CreditCard = {
  id: string;
  name: string | null;
  /** Limite dado pelo banco, sem aplicação. */
  bankLimitCents: number;
  closingDay: number;
  dueDay: number;
  reserveMode: CardReserveMode;
  /** Conta padrão para pagar a fatura e aplicar/resgatar. */
  paymentAccountId: AccountId;
  archived: boolean;
};
export type CardMovementKind = "payment" | "apply" | "redeem";
/** Pagamento de fatura, aplicação no limite ou resgate. Nunca é despesa nova. */
export type CardMovement = {
  id: string;
  kind: CardMovementKind;
  cardId: string;
  cardName: string | null;
  accountId: AccountId;
  amountCents: number;
  description: string;
  createdAt: string;
  updatedAt: string;
  hasTime: boolean;
  revisions: CardMovementRevision[];
};
export type CardMovementSnapshot = {
  kind: CardMovementKind;
  cardId: string;
  cardName: string | null;
  accountId: AccountId;
  accountName: string | null;
  amountCents: number;
  description: string;
  createdAt: string;
  hasTime: boolean;
};
export type CardMovementRevision = { editedAt: string; before: CardMovementSnapshot; after: CardMovementSnapshot };
/**
 * Dinheiro com outra pessoa envolvida, fora de receita/despesa:
 * - held: dinheiro de outra pessoa guardado aqui (entra no caixa
 *   total, fora do livre; receber/devolver nao e movimentacao dele);
 * - debt: emprestimo que a pessoa pegou (entra na conta, nasce
 *   divida; pagar nao e despesa de categoria, juros sao);
 * - receivable: emprestimo que a pessoa fez (sai do caixa, vira
 *   valor a receber; receber de volta nao e receita, juros sao).
 */
export type ObligationKind = "held" | "debt" | "receivable";
/** Quem esta do outro lado: pessoa ou instituicao (banco, empresa...). */
export type CounterpartyKind = "person" | "institution";
export type Obligation = {
  id: string;
  kind: ObligationKind;
  /** Nome da pessoa ou da instituicao. */
  person: string;
  counterpartyKind: CounterpartyKind;
  /** Valor inicial (principal), em centavos. Mexe na conta na criacao. */
  principalCents: number;
  accountId: AccountId;
  description: string;
  /** Vencimento AAAA-MM-DD, ou null sem prazo. */
  dueDate: string | null;
  /** Numero de parcelas combinadas (1 = sem parcelar). */
  installments: number;
  createdAt: string;
  updatedAt: string;
  hasTime: boolean;
  revisions: ObligationRevision[];
};
export type ObligationSnapshot = {
  kind: ObligationKind; person: string; counterpartyKind: CounterpartyKind; principalCents: number;
  accountId: AccountId; accountName: string | null; description: string;
  dueDate: string | null; installments: number; createdAt: string; hasTime: boolean;
};
export type ObligationRevision = { editedAt: string; before: ObligationSnapshot; after: ObligationSnapshot };
/**
 * Movimento de uma obrigacao. increase/decrease seguem o tipo:
 * held/debt increase entra na conta e aumenta o devido, decrease
 * (devolver/pagar) sai e baixa; receivable increase (emprestar
 * mais) sai e aumenta o a receber, decrease (receber) entra e
 * baixa. spend/replace so existem em held: gastar o dinheiro
 * guardado sai da conta sem baixar o devido (nasce o a repor);
 * repor nao mexe na conta, so volta a separar o dinheiro da pessoa
 * dentro do caixa (o livre ja tinha caido ao gastar).
 */
export type ObligationMovementKind = "increase" | "decrease" | "spend" | "replace";
export type ObligationMovement = {
  id: string;
  obligationId: string;
  kind: ObligationMovementKind;
  accountId: AccountId;
  amountCents: number;
  /** Juros opcionais: despesa (debt) ou receita (receivable), via lancamento ligado. */
  interestCents: number;
  linkedTransactionId: string | null;
  description: string;
  createdAt: string;
  updatedAt: string;
  hasTime: boolean;
  revisions: ObligationMovementRevision[];
};
export type ObligationMovementSnapshot = {
  kind: ObligationMovementKind; accountId: AccountId; accountName: string | null;
  amountCents: number; interestCents: number; description: string;
  createdAt: string; hasTime: boolean;
};
export type ObligationMovementRevision = { editedAt: string; before: ObligationMovementSnapshot; after: ObligationMovementSnapshot };
export type PaymentMethodId = string;
export const DEFAULT_METHODS: PaymentMethod[] = [
  { id: "cash", name: null, accountId: "cash", archived: false },
  { id: "pix", name: null, accountId: "bank", archived: false },
  { id: "card", name: null, accountId: "bank", archived: false },
];

export type Transfer = {
  id: string;
  amountCents: number;
  fromAccountId: AccountId;
  toAccountId: AccountId;
  fromWallet: WalletId;
  toWallet: WalletId;
  description: string;
  createdAt: string;
  /** ISO 8601 da última edição (ou da criação). */
  updatedAt: string;
  /** Igual ao lançamento: false = sem hora registrada. */
  hasTime: boolean;
  /** Histórico de revisões, igual ao dos lançamentos. */
  revisions: TransferRevision[];
};

export type TransferSnapshot = {
  amountCents: number;
  fromAccountId: AccountId;
  fromAccountName: string | null;
  toAccountId: AccountId;
  toAccountName: string | null;
  description: string;
  createdAt: string;
  hasTime: boolean;
};

export type TransferRevision = {
  editedAt: string;
  before: TransferSnapshot;
  after: TransferSnapshot;
};

/**
 * Conteudo de um caixa (repositorio): contas, formas, categorias,
 * cartao e pessoas proprios. O caixa ativo mora nos campos do topo
 * do CashData; os outros caixas guardam o conteudo em `boxes`.
 */
export type BoxContent = {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
  wallets: Wallet[];
  transfers: Transfer[];
  creditCards: CreditCard[];
  cardMovements: CardMovement[];
  obligations: Obligation[];
  obligationMovements: ObligationMovement[];
  resetAt: string | null;
};
export type CashBox = {
  id: string;
  /** null = caixa principal (nome traduzido na tela). */
  name: string | null;
  archived: boolean;
  updatedAt: string;
  /** Conteudo guardado; null no caixa ativo (esta no topo). */
  data: BoxContent | null;
};
export const MAIN_BOX_ID = "box-main";
/**
 * Comunicacao entre caixas. transfer: saiu de um, entrou no outro,
 * sem virar despesa nem receita. loan: um caixa empresta ao outro
 * (nasce divida do que recebeu, a receber do que emprestou);
 * loanReturn devolve, ligado ao emprestimo por `loanId`.
 */
export type CrossBoxKind = "transfer" | "loan" | "loanReturn";
export type CrossBoxMovement = {
  id: string;
  kind: CrossBoxKind;
  loanId: string | null;
  fromBoxId: string;
  fromBoxName: string | null;
  fromAccountId: AccountId;
  fromAccountName: string | null;
  toBoxId: string;
  toBoxName: string | null;
  toAccountId: AccountId;
  toAccountName: string | null;
  amountCents: number;
  description: string;
  dueDate: string | null;
  installments: number;
  createdAt: string;
  updatedAt: string;
  hasTime: boolean;
  revisions: CrossBoxRevision[];
};
export type CrossBoxSnapshot = Omit<CrossBoxMovement, "id" | "updatedAt" | "revisions">;
export type CrossBoxRevision = { editedAt: string; before: CrossBoxSnapshot; after: CrossBoxSnapshot };
/** Caixa apagado: lapide para o sync nao ressuscitar. */
export type DeletedBox = { id: string; deletedAt: string };

/** O que sobe para a conta STOIC como data.json (users/<id>/cash-commit/). */
export type CashData = {
  version: 1;
  transactions: Transaction[];
  /** Ausente em dados antigos = categorias padrao. */
  categories?: Category[];
  accounts?: Account[];
  methods?: PaymentMethod[];
  /** Legado: formas com saldo da versão anterior. */
  wallets?: Wallet[];
  transfers?: Transfer[];
  creditCards?: CreditCard[];
  cardMovements?: CardMovement[];
  obligations?: Obligation[];
  obligationMovements?: ObligationMovement[];
  /** Momento do último reset: versão resetada vence dados antigos. */
  resetAt?: string | null;
  /** Todos os caixas; ausente em dados antigos = um caixa so. */
  boxes?: CashBox[];
  activeBoxId?: string;
  crossMovements?: CrossBoxMovement[];
  deletedBoxes?: DeletedBox[];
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
function cleanName(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null;
}
function cleanCents(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0;
}
export function sanitizeAccounts(value: unknown): Account[] {
  if (!Array.isArray(value)) return DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
  const seen = new Set<string>(); const result: Account[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<Account>;
    if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, name: cleanName(raw.name), openingBalanceCents: cleanCents(raw.openingBalanceCents), archived: raw.archived === true });
  }
  if (!result.length) return DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
  if (result.every((a) => a.archived)) result[0].archived = false;
  return result;
}
/** Legado: pix/card com saldo viram forma ligada ao banco; saldo inicial deles vai para o banco. */
export function accountsFromLegacyWallets(value: unknown): { accounts: Account[]; methods: PaymentMethod[] } {
  if (!Array.isArray(value)) return { accounts: sanitizeAccounts(undefined), methods: DEFAULT_METHODS.map(m=>({...m})) };
  const accounts: Account[] = []; const seen = new Set<string>();
  let pixCardOpening = 0; const archivedMethods = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<Wallet>;
    if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    if (raw.id === "pix" || raw.id === "card") {
      pixCardOpening += cleanCents(raw.openingBalanceCents);
      if (raw.archived) archivedMethods.add(raw.id);
      continue;
    }
    accounts.push({ id: raw.id, name: cleanName(raw.name), openingBalanceCents: cleanCents(raw.openingBalanceCents), archived: raw.archived === true });
  }
  if (!accounts.length) accounts.push({ ...DEFAULT_ACCOUNTS[0] });
  let bank = accounts.find((a) => a.id === "bank");
  if (pixCardOpening !== 0 && !bank) { bank = { id: "bank", name: null, openingBalanceCents: 0, archived: false }; accounts.push(bank); }
  if (bank) bank.openingBalanceCents += pixCardOpening;
  if (accounts.every((a) => a.archived)) accounts[0].archived = false;
  const cashId = accounts.find((a) => a.id === "cash")?.id ?? accounts[0].id;
  const bankId = bank?.id ?? accounts[0].id;
  const methods = DEFAULT_METHODS.map((m) => ({ ...m, accountId: m.id === "cash" ? cashId : bankId, archived: archivedMethods.has(m.id) }));
  return { accounts, methods };
}
export function sanitizeMethods(value: unknown, accounts: readonly Account[]): PaymentMethod[] {
  const fallback = accounts.find((a) => !a.archived)?.id ?? accounts[0]?.id ?? DEFAULT_ACCOUNT_ID;
  if (!Array.isArray(value)) {
    return DEFAULT_METHODS.map((m) => ({ ...m, accountId: accounts.some((a) => a.id === m.accountId) ? m.accountId : fallback }));
  }
  const seen = new Set<string>(); const result: PaymentMethod[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<PaymentMethod>;
    if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, name: cleanName(raw.name), accountId: accounts.some((a) => a.id === raw.accountId) ? (raw.accountId as string) : fallback, cardId: isWalletId(raw.cardId) ? raw.cardId : null, archived: raw.archived === true });
  }
  return result;
}
export function sanitizeWallets(value: unknown): Wallet[] { return sanitizeAccounts(value); }
export function makeAccount(name: string, openingBalanceCents = 0): Account {
  return { id: `account-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, name: name.trim().slice(0, 40), openingBalanceCents: Math.round(openingBalanceCents), archived: false };
}
export function makeWallet(name: string, openingBalanceCents = 0): Wallet { return makeAccount(name, openingBalanceCents); }
export function makeMethod(name: string, accountId: AccountId): PaymentMethod {
  return { id: `method-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, name: name.trim().slice(0, 40), accountId, archived: false };
}
export function walletNameTaken(wallets: readonly Wallet[], name: string, exceptId?: string, labelOf: (w: Wallet) => string = (w) => w.name ?? w.id): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return wallets.some((w) => w.id !== exceptId && labelOf(w).trim().toLocaleLowerCase() === wanted);
}
export function methodNameTaken(methods: readonly PaymentMethod[], name: string, exceptId?: string, labelOf: (m: PaymentMethod) => string = (m) => m.name ?? m.id): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return methods.some((m) => m.id !== exceptId && labelOf(m).trim().toLocaleLowerCase() === wanted);
}
export function renameWallet(wallets: readonly Wallet[], id: string, name: string): Wallet[] {
  const clean = name.trim().slice(0, 40);
  return clean ? wallets.map((w) => w.id === id ? { ...w, name: clean } : w) : [...wallets];
}
export function renameMethod(methods: readonly PaymentMethod[], id: string, name: string): PaymentMethod[] {
  const clean = name.trim().slice(0, 40);
  return clean ? methods.map((m) => m.id === id ? { ...m, name: clean } : m) : [...methods];
}
export function setMethodAccount(methods: readonly PaymentMethod[], id: string, accountId: AccountId): PaymentMethod[] {
  return methods.map((m) => m.id === id ? { ...m, accountId } : m);
}
function moveItem<T extends { id: string }>(items: readonly T[], id: string, direction: -1 | 1): T[] {
  const i = items.findIndex((x) => x.id === id); const j = i + direction;
  if (i < 0 || j < 0 || j >= items.length) return [...items];
  const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; return next;
}
export function moveWallet(wallets: readonly Wallet[], id: string, direction: -1 | 1): Wallet[] { return moveItem(wallets, id, direction); }
export function moveMethod(methods: readonly PaymentMethod[], id: string, direction: -1 | 1): PaymentMethod[] { return moveItem(methods, id, direction); }
export function setWalletOpeningBalance(wallets: readonly Wallet[], id: string, cents: number): Wallet[] {
  return wallets.map((w) => w.id === id ? { ...w, openingBalanceCents: Math.round(cents) } : w);
}
export function setWalletArchived(wallets: readonly Wallet[], id: string, archived: boolean): Wallet[] {
  if (archived && wallets.filter((w) => !w.archived).length <= 1) return [...wallets];
  return wallets.map((w) => w.id === id ? { ...w, archived } : w);
}
export function setMethodArchived(methods: readonly PaymentMethod[], id: string, archived: boolean): PaymentMethod[] {
  return methods.map((m) => m.id === id ? { ...m, archived } : m);
}
/** Apaga a forma preservando histórico: lançamentos guardam o nome registrado. */
export function deleteMethod(data: NormalizedCashData, id: string, nameSnapshot: string): NormalizedCashData {
  return {
    ...data,
    methods: data.methods.filter((m) => m.id !== id),
    transactions: data.transactions.map((tx) => tx.methodId === id ? { ...tx, methodName: tx.methodName ?? nameSnapshot } : tx),
  };
}
/**
 * Apaga uma conta movendo saldo inicial, lançamentos e transferências
 * para a conta de destino. Formas ligadas são religadas ao destino ou
 * apagadas (histórico preservado), conforme `linkedMethods`.
 * Sem destino válido (última conta) devolve os dados intactos.
 */
export function deleteAccount(
  data: NormalizedCashData,
  id: string,
  destinationId: string,
  linkedMethods: "relink" | "delete" = "relink",
  methodNameOf: (m: PaymentMethod) => string = (m) => m.name ?? m.id,
): NormalizedCashData {
  const account = data.accounts.find((a) => a.id === id);
  const destination = data.accounts.find((a) => a.id === destinationId && a.id !== id);
  if (!account || !destination) return data;
  const linked = data.methods.filter((m) => m.accountId === id);
  let next: NormalizedCashData = {
    ...data,
    accounts: data.accounts.filter((a) => a.id !== id).map((a) =>
      a.id === destinationId ? { ...a, openingBalanceCents: a.openingBalanceCents + account.openingBalanceCents } : a),
    transactions: data.transactions.map((tx) =>
      tx.accountId === id ? { ...tx, accountId: destinationId, wallet: destinationId } : tx),
    transfers: data.transfers
      .map((tr) => ({
        ...tr,
        fromAccountId: tr.fromAccountId === id ? destinationId : tr.fromAccountId,
        toAccountId: tr.toAccountId === id ? destinationId : tr.toAccountId,
        fromWallet: tr.fromAccountId === id ? destinationId : tr.fromAccountId,
        toWallet: tr.toAccountId === id ? destinationId : tr.toAccountId,
      }))
      .filter((tr) => tr.fromAccountId !== tr.toAccountId),
    cardMovements: (data.cardMovements ?? []).map((mv) => mv.accountId === id ? { ...mv, accountId: destinationId } : mv),
    obligations: (data.obligations ?? []).map((ob) => ob.accountId === id ? { ...ob, accountId: destinationId } : ob),
    obligationMovements: (data.obligationMovements ?? []).map((mv) => mv.accountId === id ? { ...mv, accountId: destinationId } : mv),
    creditCards: (data.creditCards ?? []).map((c) => c.paymentAccountId === id ? { ...c, paymentAccountId: destinationId } : c),
    methods: linkedMethods === "relink"
      ? data.methods.map((m) => m.accountId === id ? { ...m, accountId: destinationId } : m)
      : data.methods,
  };
  if (linkedMethods === "delete") {
    for (const m of linked) next = deleteMethod(next, m.id, methodNameOf(m));
  }
  return next;
}
/** Começo limpo e editável: sem lançamentos, padrões só como sugestão. */
export function resetCashData(now: Date = new Date()): NormalizedCashData {
  return {
    version: 1,
    transactions: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    methods: DEFAULT_METHODS.map((m) => ({ ...m })),
    wallets: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    transfers: [],
    creditCards: [],
    cardMovements: [],
    obligations: [],
    obligationMovements: [],
    resetAt: now.toISOString(),
    boxes: [{ id: MAIN_BOX_ID, name: null, archived: false, updatedAt: now.toISOString(), data: null }],
    activeBoxId: MAIN_BOX_ID,
    crossMovements: [],
    deletedBoxes: [],
  };
}
export function makeTransfer(input: { amountCents: number; fromWallet?: WalletId; toWallet?: WalletId; fromAccountId?: AccountId; toAccountId?: AccountId; description?: string; now?: Date; hasTime?: boolean }): Transfer {
  const now = input.now ?? new Date();
  const from = input.fromAccountId ?? input.fromWallet ?? DEFAULT_ACCOUNT_ID;
  const to = input.toAccountId ?? input.toWallet ?? DEFAULT_ACCOUNT_ID;
  return { id: `transfer-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, amountCents: Math.round(input.amountCents), fromAccountId: from, toAccountId: to, fromWallet: from, toWallet: to, description: (input.description ?? "").trim(), createdAt: now.toISOString(), updatedAt: now.toISOString(), hasTime: input.hasTime ?? true, revisions: [] };
}
export function sanitizeTransfers(value: unknown, validAccountIds?: ReadonlySet<string>): Transfer[] {
  if (!Array.isArray(value)) return [];
  const result: Transfer[] = [];
  const mapId = (v: unknown): string | null => {
    if (!isWalletId(v)) return null;
    if (validAccountIds?.has(v)) return v;
    if (v === "pix" || v === "card") return validAccountIds?.has("bank") ? "bank" : null;
    return validAccountIds ? null : v;
  };
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const tr = item as Partial<Transfer>;
    const from = mapId(tr.fromAccountId ?? tr.fromWallet);
    const to = mapId(tr.toAccountId ?? tr.toWallet);
    if (typeof tr.id !== "string" || !tr.id || typeof tr.amountCents !== "number" || !Number.isFinite(tr.amountCents) || tr.amountCents <= 0 || !from || !to || from === to || typeof tr.createdAt !== "string" || Number.isNaN(Date.parse(tr.createdAt))) continue;
    result.push({ id: tr.id, amountCents: Math.round(tr.amountCents), fromAccountId: from, toAccountId: to, fromWallet: from, toWallet: to, description: typeof tr.description === "string" ? tr.description : "", createdAt: tr.createdAt, updatedAt: cleanIso(tr.updatedAt) ?? tr.createdAt, hasTime: cleanHasTime(tr.hasTime, tr.createdAt), revisions: sanitizeTransferRevisions(tr.revisions) });
  }
  return result.sort((a,b)=>a.createdAt===b.createdAt?b.id.localeCompare(a.id):b.createdAt.localeCompare(a.createdAt));
}
export function accountBalanceCents(account: Account, transactions: readonly Transaction[], transfers: readonly Transfer[] = [], cardMovements: readonly CardMovement[] = [], obligations: readonly Obligation[] = [], obligationMovements: readonly ObligationMovement[] = [], crossMovements: readonly CrossBoxMovement[] = [], boxId: string | null = null): number {
  let balance = account.openingBalanceCents;
  // Compra no cartão não sai da conta na compra: reserva no caixa
  // livre e só sai quando a fatura é paga (CardMovement payment).
  for (const tx of transactions) if (!tx.cardId && tx.accountId === account.id) balance += tx.type === "in" ? tx.amountCents : -tx.amountCents;
  for (const tr of transfers) { if (tr.fromAccountId === account.id) balance -= tr.amountCents; if (tr.toAccountId === account.id) balance += tr.amountCents; }
  for (const mv of cardMovements) if (mv.accountId === account.id) balance += mv.kind === "redeem" ? mv.amountCents : -mv.amountCents;
  // Terceiros/emprestimos mexem na conta sem virar receita/despesa.
  const kindOf = new Map(obligations.map((ob) => [ob.id, ob.kind]));
  for (const ob of obligations) if (ob.accountId === account.id) balance += obligationPrincipalEffectCents(ob);
  for (const mv of obligationMovements) {
    const kind = kindOf.get(mv.obligationId);
    if (kind && mv.accountId === account.id) balance += obligationMovementEffectCents(kind, mv);
  }
  // Entre caixas: saiu da conta de origem, entrou na de destino.
  if (boxId) for (const mv of crossMovements) {
    if (mv.fromBoxId === boxId && mv.fromAccountId === account.id) balance -= mv.amountCents;
    if (mv.toBoxId === boxId && mv.toAccountId === account.id) balance += mv.amountCents;
  }
  return balance;
}
export function walletBalanceCents(wallet: Wallet, transactions: readonly Transaction[], transfers: readonly Transfer[] = []): number {
  return accountBalanceCents(wallet, transactions, transfers);
}
export function accountBalances(data: Pick<NormalizedCashData,"accounts"|"transactions"|"transfers"> & Partial<Pick<NormalizedCashData,"cardMovements"|"obligations"|"obligationMovements"|"crossMovements"|"activeBoxId">>): { account: Account; balanceCents: number }[] {
  return data.accounts.map((account) => ({ account, balanceCents: accountBalanceCents(account, data.transactions, data.transfers, data.cardMovements ?? [], data.obligations ?? [], data.obligationMovements ?? [], data.crossMovements ?? [], data.activeBoxId ?? null) }));
}
export function walletBalances(data: Pick<NormalizedCashData,"wallets"|"transactions"|"transfers"> & Partial<Pick<NormalizedCashData,"accounts">>): { wallet: Wallet; balanceCents: number }[] {
  return (data.accounts ?? data.wallets).map((wallet) => ({ wallet, balanceCents: accountBalanceCents(wallet, data.transactions, data.transfers) }));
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
  accountId?: AccountId;
  methodId?: PaymentMethodId | null;
  methodName?: string | null;
  cardId?: string | null;
  cardName?: string | null;
  installments?: number;
  now?: Date;
  hasTime?: boolean;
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
    accountId: input.accountId ?? input.wallet ?? DEFAULT_ACCOUNT_ID,
    methodId: input.methodId ?? null,
    methodName: input.methodName ?? null,
    cardId: input.cardId ?? null,
    cardName: input.cardName ?? null,
    installments: Math.max(1, Math.min(48, Math.round(input.installments ?? 1))),
    wallet: input.accountId ?? input.wallet ?? DEFAULT_WALLET_ID,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    hasTime: input.hasTime ?? true,
    revisions: [],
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
export function totalCashBalanceCents(data: Pick<NormalizedCashData,"accounts"|"transactions"|"transfers"> & Partial<Pick<NormalizedCashData,"creditCards"|"cardMovements"|"obligations"|"obligationMovements"|"crossMovements"|"activeBoxId">>): number {
  return cashSummary(data).totalCents;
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

/**
 * Porcentagem de cada categoria no total gasto (so saidas).
 * Inteiros pelo maior resto: a soma fecha 100 sempre que houve
 * gasto, sem categoria com gasto ficar sem porcentagem.
 */
export function categorySpendShares(
  rows: readonly CategoryTotals[],
): Map<CategoryId, number> {
  const spent = rows.filter((row) => row.outCents > 0);
  const total = spent.reduce((sum, row) => sum + row.outCents, 0);
  const shares = new Map<CategoryId, number>();
  if (total <= 0) return shares;
  const parts = spent.map((row) => {
    const exact = (row.outCents / total) * 100;
    return { category: row.category, floor: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let assigned = 0;
  for (const part of parts) { shares.set(part.category, part.floor); assigned += part.floor; }
  parts.sort((a, b) => b.rest - a.rest);
  for (let i = 0; assigned < 100 && i < parts.length; i += 1, assigned += 1) {
    shares.set(parts[i].category, (shares.get(parts[i].category) ?? 0) + 1);
  }
  return shares;
}

export type PeriodExportLabels = {
  period: string; monthIn: string; monthOut: string; balance: string;
  totalCash: string; accounts: string; account: string; category: string;
  spent: string; percent: string; date: string; time: string; type: string;
  description: string; method: string; transfer: string; from: string;
  to: string; amount: string; noTime: string;
  reserved?: string; free?: string; invested?: string; creditCards?: string;
  card?: string; invoicePayment?: string; applyLimit?: string; redeemLimit?: string;
  limit?: string; available?: string; invoice?: string; installments?: string;
  cardLabel?: (id: string, snapshot?: string | null) => string;
  people?: string; heldMoney?: string; debts?: string; receivables?: string;
  toReplace?: string; person?: string; dueDate?: string; settled?: string;
  institution?: string; boxes?: string; boxTransfer?: string; boxLoan?: string;
  boxLoanReturn?: string; boxLabel?: (id: string, snapshot?: string | null) => string;
  obligationLabel?: (kind: ObligationKind, action: "create" | ObligationMovementKind) => string;
  categoryLabel: (id: CategoryId) => string;
  accountLabel: (id: AccountId) => string;
  methodLabel: (tx: Transaction) => string;
};

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csvMoney = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const csvRow = (cells: (string | number)[]) => cells.map(csvCell).join(";");

/**
 * CSV do caixa num periodo [start, endExclusive): resumo com
 * entradas, saidas e saldo, saldo de cada conta no fim do
 * periodo, porcentagem gasta por categoria e todos os
 * lancamentos e transferencias do periodo. Separador ";" e
 * decimal com virgula, pronto para planilha. Gerado no aparelho:
 * nada sai daqui alem do arquivo que a pessoa baixar.
 */
export function buildPeriodExportCsv(
  data: Pick<NormalizedCashData, "accounts" | "transactions" | "transfers"> & Partial<Pick<NormalizedCashData,"creditCards"|"cardMovements"|"obligations"|"obligationMovements"|"crossMovements"|"activeBoxId"|"boxes">>,
  start: Date,
  endExclusive: Date,
  labels: PeriodExportLabels,
): string {
  const inPeriod = (iso: string) => {
    const time = Date.parse(iso);
    return time >= start.getTime() && time < endExclusive.getTime();
  };
  const txs = data.transactions.filter((tx) => inPeriod(tx.createdAt));
  const transfers = data.transfers.filter((tr) => inPeriod(tr.createdAt));
  const inCents = txs.filter((tx) => tx.type === "in").reduce((s, tx) => s + tx.amountCents, 0);
  const outCents = txs.filter((tx) => tx.type === "out").reduce((s, tx) => s + tx.amountCents, 0);
  const beforeEndTxs = data.transactions.filter((tx) => Date.parse(tx.createdAt) < endExclusive.getTime());
  const beforeEndTransfers = data.transfers.filter((tr) => Date.parse(tr.createdAt) < endExclusive.getTime());
  const allMovements = data.cardMovements ?? [];
  const beforeEndMovements = allMovements.filter((m) => Date.parse(m.createdAt) < endExclusive.getTime());
  const allObligations = data.obligations ?? [];
  const allObligationMovements = data.obligationMovements ?? [];
  const beforeEndObligations = allObligations.filter((ob) => Date.parse(ob.createdAt) < endExclusive.getTime());
  const beforeEndObligationMovements = allObligationMovements.filter((m) => Date.parse(m.createdAt) < endExclusive.getTime());
  const allCross = data.crossMovements ?? [];
  const beforeEndCross = allCross.filter((m) => Date.parse(m.createdAt) < endExclusive.getTime());
  const endBalances = data.accounts.map((account) => ({
    account,
    balanceCents: accountBalanceCents(account, beforeEndTxs, beforeEndTransfers, beforeEndMovements, beforeEndObligations, beforeEndObligationMovements, beforeEndCross, data.activeBoxId ?? null),
  }));
  const summary = cashSummary({ accounts: data.accounts, transactions: beforeEndTxs, transfers: beforeEndTransfers, creditCards: data.creditCards ?? [], cardMovements: beforeEndMovements, obligations: beforeEndObligations, obligationMovements: beforeEndObligationMovements, crossMovements: beforeEndCross, activeBoxId: data.activeBoxId }, new Date(endExclusive.getTime()-1));
  const byCategory = new Map<CategoryId, CategoryTotals>();
  for (const tx of txs) {
    const row = byCategory.get(tx.category) ?? { category: tx.category, inCents: 0, outCents: 0, balanceCents: 0 };
    if (tx.type === "in") row.inCents += tx.amountCents; else row.outCents += tx.amountCents;
    row.balanceCents = row.inCents - row.outCents;
    byCategory.set(tx.category, row);
  }
  const categoryRows = [...byCategory.values()].sort((a, b) => b.outCents - a.outCents);
  const shares = categorySpendShares(categoryRows);
  const local = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  };
  const lines: string[] = [
    csvRow([labels.period, `${local(start.toISOString()).date} - ${local(new Date(endExclusive.getTime() - 1).toISOString()).date}`]),
    csvRow([labels.monthIn, csvMoney(inCents)]),
    csvRow([labels.monthOut, csvMoney(outCents)]),
    csvRow([labels.balance, csvMoney(inCents - outCents)]),
    csvRow([labels.totalCash, csvMoney(summary.totalCents)]),
    csvRow([labels.reserved ?? "reserved", csvMoney(summary.reservedCents)]),
    csvRow([labels.free ?? "free", csvMoney(summary.freeCents)]),
    csvRow([labels.invested ?? "invested", csvMoney(summary.investedCents)]),
    csvRow([labels.heldMoney ?? "held for others", csvMoney(summary.heldCents)]),
    csvRow([labels.debts ?? "debts", csvMoney(summary.debtCents)]),
    csvRow([labels.receivables ?? "receivable", csvMoney(summary.receivableCents)]),
    csvRow([labels.toReplace ?? "to replace", csvMoney(summary.toReplaceCents)]),
    "",
    csvRow([labels.accounts, labels.balance]),
    ...endBalances.map((row) => csvRow([labels.accountLabel(row.account.id), csvMoney(row.balanceCents)])),
    "",
    csvRow([labels.creditCards ?? "credit cards", labels.limit ?? "limit", labels.invested ?? "invested", labels.invoice ?? "invoice", labels.reserved ?? "reserved", labels.available ?? "available"]),
    ...(data.creditCards ?? []).map((card) => { const cs = creditCardSummary({ transactions: beforeEndTxs, cardMovements: beforeEndMovements }, card, new Date(endExclusive.getTime()-1));
      return csvRow([labels.cardLabel ? labels.cardLabel(card.id, card.name) : (card.name ?? card.id), csvMoney(cs.totalLimitCents), csvMoney(cs.investedCents), csvMoney(cs.nextInvoiceCents), csvMoney(cs.reservedCents), csvMoney(cs.availableCents)]); }),
    "",
    csvRow([labels.people ?? "people", labels.person ?? "person", labels.balance, labels.dueDate ?? "due date", labels.toReplace ?? "to replace"]),
    ...beforeEndObligations.map((ob) => { const os = obligationSummary({ obligationMovements: beforeEndObligationMovements }, ob, new Date(endExclusive.getTime()-1));
      return csvRow([labels.obligationLabel ? labels.obligationLabel(ob.kind, "create") : ob.kind, ob.counterpartyKind === "institution" ? `${ob.person} (${labels.institution ?? "institution"})` : ob.person, csvMoney(os.balanceCents), ob.dueDate ?? "", os.toReplaceCents > 0 ? csvMoney(os.toReplaceCents) : ""]); }),
    "",
    csvRow([labels.category, labels.monthIn, labels.spent, labels.percent]),
    ...categoryRows.map((row) => csvRow([
      labels.categoryLabel(row.category), csvMoney(row.inCents), csvMoney(row.outCents),
      row.outCents > 0 ? `${shares.get(row.category) ?? 0}%` : "",
    ])),
    "",
    csvRow([labels.date, labels.time, labels.type, labels.description, labels.category, labels.method, labels.account, labels.amount]),
  ];
  const movements = allMovements.filter((m) => inPeriod(m.createdAt));
  const obligationById = new Map(allObligations.map((ob) => [ob.id, ob]));
  const items = [
    ...txs.map((tx) => ({ createdAt: tx.createdAt, id: tx.id, tx, tr: null as Transfer | null, mv: null as CardMovement | null, ob: null as Obligation | null, om: null as ObligationMovement | null, cross: null as CrossBoxMovement | null })),
    ...transfers.map((tr) => ({ createdAt: tr.createdAt, id: tr.id, tx: null as Transaction | null, tr, mv: null as CardMovement | null, ob: null as Obligation | null, om: null as ObligationMovement | null, cross: null as CrossBoxMovement | null })),
    ...movements.map((mv) => ({ createdAt: mv.createdAt, id: mv.id, tx: null as Transaction | null, tr: null as Transfer | null, mv, ob: null as Obligation | null, om: null as ObligationMovement | null, cross: null as CrossBoxMovement | null })),
    ...allObligations.filter((ob) => inPeriod(ob.createdAt)).map((ob) => ({ createdAt: ob.createdAt, id: ob.id, tx: null as Transaction | null, tr: null as Transfer | null, mv: null as CardMovement | null, ob, om: null as ObligationMovement | null, cross: null as CrossBoxMovement | null })),
    ...allObligationMovements.filter((om) => inPeriod(om.createdAt) && obligationById.has(om.obligationId)).map((om) => ({ createdAt: om.createdAt, id: om.id, tx: null as Transaction | null, tr: null as Transfer | null, mv: null as CardMovement | null, ob: null as Obligation | null, om, cross: null as CrossBoxMovement | null })),
    ...allCross.filter((cm) => inPeriod(cm.createdAt) && (cm.fromBoxId === data.activeBoxId || cm.toBoxId === data.activeBoxId)).map((cross) => ({ createdAt: cross.createdAt, id: cross.id, tx: null as Transaction | null, tr: null as Transfer | null, mv: null as CardMovement | null, ob: null as Obligation | null, om: null as ObligationMovement | null, cross })),
  ].sort((a, b) => a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt));
  for (const item of items) {
    const when = local(item.createdAt);
    if (item.tx) {
      const tx = item.tx;
      lines.push(csvRow([
        when.date, tx.hasTime ? when.time : labels.noTime,
        tx.type === "in" ? labels.monthIn : labels.monthOut,
        tx.description, labels.categoryLabel(tx.category),
        labels.methodLabel(tx) + (tx.cardId ? ` · ${labels.card ?? "card"}: ${labels.cardLabel ? labels.cardLabel(tx.cardId, tx.cardName) : (tx.cardName ?? tx.cardId)}${(tx.installments ?? 1) > 1 ? ` · ${tx.installments}x` : ""}` : ""), labels.accountLabel(tx.accountId),
        csvMoney(tx.type === "in" ? tx.amountCents : -tx.amountCents),
      ]));
    } else if (item.mv) {
      const mv = item.mv;
      lines.push(csvRow([
        when.date, mv.hasTime ? when.time : labels.noTime,
        mv.kind === "payment" ? (labels.invoicePayment ?? "invoice payment") : mv.kind === "apply" ? (labels.applyLimit ?? "apply to limit") : (labels.redeemLimit ?? "redeem limit"),
        mv.description, "", labels.cardLabel ? labels.cardLabel(mv.cardId, mv.cardName) : (mv.cardName ?? mv.cardId),
        labels.accountLabel(mv.accountId), csvMoney(mv.kind === "redeem" ? mv.amountCents : -mv.amountCents),
      ]));
    } else if (item.ob) {
      const ob = item.ob;
      lines.push(csvRow([
        when.date, ob.hasTime ? when.time : labels.noTime,
        labels.obligationLabel ? labels.obligationLabel(ob.kind, "create") : ob.kind,
        ob.description, ob.counterpartyKind === "institution" ? `${ob.person} (${labels.institution ?? "institution"})` : ob.person, "", labels.accountLabel(ob.accountId),
        csvMoney(obligationPrincipalEffectCents(ob)),
      ]));
    } else if (item.om) {
      const om = item.om;
      const ob = obligationById.get(om.obligationId) as Obligation;
      lines.push(csvRow([
        when.date, om.hasTime ? when.time : labels.noTime,
        labels.obligationLabel ? labels.obligationLabel(ob.kind, om.kind) : om.kind,
        om.description, ob.counterpartyKind === "institution" ? `${ob.person} (${labels.institution ?? "institution"})` : ob.person, om.interestCents > 0 ? `${labels.amount}: ${csvMoney(om.interestCents)}` : "",
        labels.accountLabel(om.accountId), csvMoney(obligationMovementEffectCents(ob.kind, om)),
      ]));
    } else if (item.cross) {
      const cm = item.cross;
      const boxName = (id: string, snap: string | null) => labels.boxLabel ? labels.boxLabel(id, snap) : (snap ?? id);
      const outgoing = cm.fromBoxId === data.activeBoxId;
      lines.push(csvRow([
        when.date, cm.hasTime ? when.time : labels.noTime,
        cm.kind === "transfer" ? (labels.boxTransfer ?? "transfer between boxes") : cm.kind === "loan" ? (labels.boxLoan ?? "loan between boxes") : (labels.boxLoanReturn ?? "box loan return"),
        cm.description, `${boxName(cm.fromBoxId, cm.fromBoxName)} -> ${boxName(cm.toBoxId, cm.toBoxName)}`,
        outgoing ? (cm.fromAccountName ?? labels.accountLabel(cm.fromAccountId)) : (cm.toAccountName ?? labels.accountLabel(cm.toAccountId)),
        outgoing ? boxName(cm.toBoxId, cm.toBoxName) : boxName(cm.fromBoxId, cm.fromBoxName),
        csvMoney(outgoing ? -cm.amountCents : cm.amountCents),
      ]));
    } else if (item.tr) {
      const tr = item.tr;
      lines.push(csvRow([
        when.date, tr.hasTime ? when.time : labels.noTime, labels.transfer,
        tr.description, "", `${labels.from} ${labels.accountLabel(tr.fromAccountId)}`,
        `${labels.to} ${labels.accountLabel(tr.toAccountId)}`, csvMoney(tr.amountCents),
      ]));
    }
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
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
  accounts: readonly Account[] = DEFAULT_ACCOUNTS,
  methods: readonly PaymentMethod[] = DEFAULT_METHODS,
): Transaction[] {
  if (!Array.isArray(value)) return [];
  const fallback = accounts.find((a) => !a.archived)?.id ?? accounts[0]?.id ?? DEFAULT_ACCOUNT_ID;
  const accountIds = new Set(accounts.map((a) => a.id));
  const result: Transaction[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const tx = item as Partial<Transaction>;
    if (
      typeof tx.id !== "string" || !tx.id ||
      typeof tx.amountCents !== "number" || !Number.isFinite(tx.amountCents) || tx.amountCents <= 0 ||
      (tx.type !== "in" && tx.type !== "out") ||
      typeof tx.createdAt !== "string" || Number.isNaN(Date.parse(tx.createdAt))
    ) continue;
    // Legado: wallet pix/card era forma com saldo; o dinheiro sai do banco.
    const legacy = isWalletId(tx.wallet) ? tx.wallet : null;
    let accountId = isWalletId(tx.accountId) && accountIds.has(tx.accountId) ? tx.accountId : null;
    if (!accountId && legacy) {
      accountId = accountIds.has(legacy) ? legacy
        : (legacy === "pix" || legacy === "card") && accountIds.has("bank") ? "bank"
        : fallback;
    }
    if (!accountId) accountId = fallback;
    let methodId: string | null = isWalletId(tx.methodId) ? tx.methodId : null;
    if (!methodId && legacy && (legacy === "pix" || legacy === "card" || legacy === "cash")) methodId = legacy;
    const method = methodId ? methods.find((m) => m.id === methodId) : undefined;
    result.push({
      id: tx.id,
      amountCents: Math.round(tx.amountCents),
      type: tx.type,
      description: typeof tx.description === "string" ? tx.description : "",
      category:
        isCategoryId(tx.category) &&
        (validCategoryIds ? validCategoryIds.has(tx.category) : isBuiltinCategoryId(tx.category))
          ? tx.category : DEFAULT_CATEGORY_ID,
      accountId,
      methodId,
      methodName: cleanName(tx.methodName) ?? (method && method.name ? method.name : null),
      cardId: isWalletId(tx.cardId) ? tx.cardId : null,
      cardName: cleanName(tx.cardName),
      installments: typeof tx.installments === "number" && Number.isFinite(tx.installments) ? Math.max(1, Math.min(48, Math.round(tx.installments))) : 1,
      wallet: accountId,
      createdAt: tx.createdAt,
      updatedAt: cleanIso(tx.updatedAt) ?? tx.createdAt,
      hasTime: cleanHasTime(tx.hasTime, tx.createdAt),
      revisions: sanitizeTransactionRevisions(tx.revisions),
    });
  }
  return sortTransactions(result);
}

export function sanitizeBoxContent(value: unknown): BoxContent {
  const data = (value ?? {}) as Partial<CashData>;
  const categories = sanitizeCategories(data.categories);
  let accounts: Account[]; let methods: PaymentMethod[];
  if (Array.isArray(data.accounts)) {
    accounts = sanitizeAccounts(data.accounts);
    methods = sanitizeMethods(data.methods, accounts);
  } else {
    const migrated = accountsFromLegacyWallets(data.wallets);
    accounts = migrated.accounts;
    methods = Array.isArray(data.methods) ? sanitizeMethods(data.methods, accounts) : migrated.methods;
  }
  const accountIds = new Set(accounts.map((a) => a.id));
  const creditCards = sanitizeCreditCards(data.creditCards, accounts);
  const cardIds = new Set(creditCards.map((c) => c.id));
  const cleanMethods = methods.map((m) => ({ ...m, cardId: m.cardId && cardIds.has(m.cardId) ? m.cardId : null }));
  const obligations = sanitizeObligations(data.obligations, accounts);
  return {
    categories,
    accounts,
    methods: cleanMethods,
    wallets: accounts.map((a) => ({ ...a })),
    transfers: sanitizeTransfers(data.transfers, accountIds),
    creditCards,
    cardMovements: sanitizeCardMovements(data.cardMovements),
    obligations,
    obligationMovements: sanitizeObligationMovements(data.obligationMovements, obligations),
    transactions: sanitizeTransactions(data.transactions, new Set(categories.map((c) => c.id)), accounts, cleanMethods),
    resetAt: typeof data.resetAt === "string" && !Number.isNaN(Date.parse(data.resetAt)) ? data.resetAt : null,
  };
}
export function emptyBoxContent(): BoxContent {
  return sanitizeBoxContent({ version: 1, transactions: [] });
}
export function boxContentOf(data: NormalizedCashData): BoxContent {
  return {
    transactions: data.transactions, categories: data.categories,
    accounts: data.accounts, methods: data.methods, wallets: data.wallets,
    transfers: data.transfers, creditCards: data.creditCards,
    cardMovements: data.cardMovements, obligations: data.obligations,
    obligationMovements: data.obligationMovements, resetAt: data.resetAt,
  };
}
function sanitizeDeletedBoxes(value: unknown): DeletedBox[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>(); const result: DeletedBox[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<DeletedBox>;
    if (!isWalletId(raw.id) || seen.has(raw.id) || !cleanIso(raw.deletedAt)) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, deletedAt: raw.deletedAt as string });
  }
  return result;
}
function sanitizeBoxes(value: unknown, activeBoxId: string, deleted: readonly DeletedBox[]): CashBox[] {
  const deletedIds = new Set(deleted.map((d) => d.id));
  const seen = new Set<string>(); const result: CashBox[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const raw = item as Partial<CashBox>;
      if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
      if (deletedIds.has(raw.id) && raw.id !== activeBoxId) continue;
      seen.add(raw.id);
      result.push({
        id: raw.id, name: cleanName(raw.name), archived: raw.archived === true,
        updatedAt: cleanIso(raw.updatedAt) ?? new Date(0).toISOString(),
        data: raw.id === activeBoxId ? null
          : raw.data && typeof raw.data === "object" ? sanitizeBoxContent(raw.data)
          : emptyBoxContent(),
      });
    }
  }
  if (!seen.has(activeBoxId)) {
    result.unshift({ id: activeBoxId, name: activeBoxId === MAIN_BOX_ID ? null : activeBoxId, archived: false, updatedAt: new Date(0).toISOString(), data: null });
  }
  if (result.every((b) => b.archived)) {
    const active = result.find((b) => b.id === activeBoxId);
    if (active) active.archived = false;
  }
  return result;
}
function sanitizeCrossSnapshot(value: unknown): CrossBoxSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<CrossBoxMovement>;
  if ((raw.kind !== "transfer" && raw.kind !== "loan" && raw.kind !== "loanReturn") ||
    !isWalletId(raw.fromBoxId) || !isWalletId(raw.toBoxId) || raw.fromBoxId === raw.toBoxId ||
    !isWalletId(raw.fromAccountId) || !isWalletId(raw.toAccountId) ||
    typeof raw.amountCents !== "number" || !Number.isFinite(raw.amountCents) || raw.amountCents <= 0 ||
    !cleanIso(raw.createdAt)) return null;
  return {
    kind: raw.kind, loanId: typeof raw.loanId === "string" && raw.loanId ? raw.loanId : null,
    fromBoxId: raw.fromBoxId, fromBoxName: cleanSnapshotName(raw.fromBoxName),
    fromAccountId: raw.fromAccountId, fromAccountName: cleanSnapshotName(raw.fromAccountName),
    toBoxId: raw.toBoxId, toBoxName: cleanSnapshotName(raw.toBoxName),
    toAccountId: raw.toAccountId, toAccountName: cleanSnapshotName(raw.toAccountName),
    amountCents: Math.round(raw.amountCents),
    description: typeof raw.description === "string" ? raw.description : "",
    dueDate: cleanDueDate(raw.dueDate), installments: clampInstallments(raw.installments),
    createdAt: raw.createdAt as string, hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string),
  };
}
export function sanitizeCrossMovements(value: unknown): CrossBoxMovement[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>(); const result: CrossBoxMovement[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<CrossBoxMovement>;
    const snap = sanitizeCrossSnapshot(raw);
    if (!snap || typeof raw.id !== "string" || !raw.id || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, ...snap, updatedAt: cleanIso(raw.updatedAt) ?? snap.createdAt,
      revisions: sanitizeRevisions(raw.revisions, sanitizeCrossSnapshot) });
  }
  return result.sort((a, b) => a.createdAt === b.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt));
}
export function sanitizeCashData(value: unknown): NormalizedCashData {
  const data = (value ?? {}) as Partial<CashData>;
  const content = sanitizeBoxContent(data);
  const deletedBoxes = sanitizeDeletedBoxes(data.deletedBoxes);
  const activeBoxId = isWalletId(data.activeBoxId) ? data.activeBoxId : MAIN_BOX_ID;
  return {
    version: 1,
    ...content,
    boxes: sanitizeBoxes(data.boxes, activeBoxId, deletedBoxes),
    activeBoxId,
    crossMovements: sanitizeCrossMovements(data.crossMovements),
    deletedBoxes: deletedBoxes.filter((d) => d.id !== activeBoxId),
  };
}

/* ── Edição com registro: histórico de revisões ─────────────────────
 * Editar um commit nunca apaga a versão anterior: cada edição grava
 * uma revisão com antes e depois de todos os campos editáveis.
 * O histórico viaja junto no data.json do sync STOIC e, em conflito
 * entre aparelhos, as revisões dos dois lados são unidas e vale a
 * versão editada por último (updatedAt), sem ressuscitar a antiga.
 */

/**
 * Hora registrada? Campo novo manda; dado antigo sem o campo assume
 * hora real do commit (createdAt era o momento de comitar), exceto
 * meia-noite UTC cravada, marca típica de data sem hora.
 */
export function cleanHasTime(value: unknown, createdAt: string): boolean {
  if (typeof value === "boolean") return value;
  const date = new Date(createdAt);
  return !(
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

export function cleanIso(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : null;
}

function cleanSnapshotName(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 80)
    : null;
}

function sanitizeTransactionSnapshot(
  value: unknown,
): TransactionSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<TransactionSnapshot>;
  if (
    typeof raw.amountCents !== "number" ||
    !Number.isFinite(raw.amountCents) ||
    raw.amountCents <= 0 ||
    (raw.type !== "in" && raw.type !== "out") ||
    !cleanIso(raw.createdAt)
  ) {
    return null;
  }
  return {
    amountCents: Math.round(raw.amountCents),
    type: raw.type,
    description: typeof raw.description === "string" ? raw.description : "",
    category: isCategoryId(raw.category) ? raw.category : DEFAULT_CATEGORY_ID,
    categoryName: cleanSnapshotName(raw.categoryName),
    accountId: isWalletId(raw.accountId) ? raw.accountId : DEFAULT_ACCOUNT_ID,
    accountName: cleanSnapshotName(raw.accountName),
    methodId: isWalletId(raw.methodId) ? raw.methodId : null,
    methodName: cleanSnapshotName(raw.methodName),
    cardId: isWalletId(raw.cardId) ? raw.cardId : null,
    cardName: cleanSnapshotName(raw.cardName),
    installments: typeof raw.installments === "number" && Number.isFinite(raw.installments) ? Math.max(1, Math.min(48, Math.round(raw.installments))) : 1,
    createdAt: raw.createdAt as string,
    hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string),
  };
}

function sanitizeTransferSnapshot(value: unknown): TransferSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<TransferSnapshot>;
  if (
    typeof raw.amountCents !== "number" ||
    !Number.isFinite(raw.amountCents) ||
    raw.amountCents <= 0 ||
    !isWalletId(raw.fromAccountId) ||
    !isWalletId(raw.toAccountId) ||
    !cleanIso(raw.createdAt)
  ) {
    return null;
  }
  return {
    amountCents: Math.round(raw.amountCents),
    fromAccountId: raw.fromAccountId,
    fromAccountName: cleanSnapshotName(raw.fromAccountName),
    toAccountId: raw.toAccountId,
    toAccountName: cleanSnapshotName(raw.toAccountName),
    description: typeof raw.description === "string" ? raw.description : "",
    createdAt: raw.createdAt as string,
    hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string),
  };
}

function sanitizeRevisions<T>(
  value: unknown,
  cleanSnapshot: (v: unknown) => T | null,
): { editedAt: string; before: T; after: T }[] {
  if (!Array.isArray(value)) return [];
  const result: { editedAt: string; before: T; after: T }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { editedAt?: unknown; before?: unknown; after?: unknown };
    const editedAt = cleanIso(raw.editedAt);
    const before = cleanSnapshot(raw.before);
    const after = cleanSnapshot(raw.after);
    if (!editedAt || !before || !after) continue;
    result.push({ editedAt, before, after });
  }
  // Ordem cronológica da edição; empate mantém a ordem gravada.
  return result
    .map((revision, index) => ({ revision, index }))
    .sort((a, b) =>
      a.revision.editedAt === b.revision.editedAt
        ? a.index - b.index
        : a.revision.editedAt.localeCompare(b.revision.editedAt),
    )
    .map(({ revision }) => revision)
    .slice(-200);
}

export function sanitizeTransactionRevisions(
  value: unknown,
): TransactionRevision[] {
  return sanitizeRevisions(value, sanitizeTransactionSnapshot);
}

export function sanitizeTransferRevisions(
  value: unknown,
): TransferRevision[] {
  return sanitizeRevisions(value, sanitizeTransferSnapshot);
}

export function transactionSnapshot(
  tx: Transaction,
  names: { categoryName?: string | null; accountName?: string | null } = {},
): TransactionSnapshot {
  return {
    amountCents: tx.amountCents,
    type: tx.type,
    description: tx.description,
    category: tx.category,
    categoryName: names.categoryName ?? null,
    accountId: tx.accountId,
    accountName: names.accountName ?? null,
    methodId: tx.methodId,
    methodName: tx.methodName,
    cardId: tx.cardId ?? null,
    cardName: tx.cardName ?? null,
    installments: tx.installments ?? 1,
    createdAt: tx.createdAt,
    hasTime: tx.hasTime,
  };
}

export function transferSnapshot(
  tr: Transfer,
  names: {
    fromAccountName?: string | null;
    toAccountName?: string | null;
  } = {},
): TransferSnapshot {
  return {
    amountCents: tr.amountCents,
    fromAccountId: tr.fromAccountId,
    fromAccountName: names.fromAccountName ?? null,
    toAccountId: tr.toAccountId,
    toAccountName: names.toAccountName ?? null,
    description: tr.description,
    createdAt: tr.createdAt,
    hasTime: tr.hasTime,
  };
}

export type TransactionPatch = {
  amountCents: number;
  type: TransactionType;
  description: string;
  category: CategoryId;
  categoryName?: string | null;
  accountId: AccountId;
  accountName?: string | null;
  methodId: PaymentMethodId | null;
  methodName: string | null;
  cardId?: string | null;
  cardName?: string | null;
  installments?: number;
  createdAt: string;
  hasTime: boolean;
};

/**
 * Edita um lançamento gravando a revisão (antes/depois). Sem mudança
 * nenhuma, devolve os dados intactos e nenhuma revisão nova nasce.
 * `beforeNames` são os nomes exibidos hoje (categoria/conta), para o
 * histórico continuar legível se forem excluídas depois.
 */
export function editTransaction(
  data: NormalizedCashData,
  id: string,
  patch: TransactionPatch,
  editedAt: Date = new Date(),
  beforeNames: { categoryName?: string | null; accountName?: string | null } = {},
): NormalizedCashData {
  const current = data.transactions.find((tx) => tx.id === id);
  if (!current) return data;
  const before = transactionSnapshot(current, beforeNames);
  const after: TransactionSnapshot = {
    amountCents: Math.round(patch.amountCents),
    type: patch.type,
    description: patch.description.trim(),
    category: patch.category,
    categoryName: patch.categoryName ?? null,
    accountId: patch.accountId,
    accountName: patch.accountName ?? null,
    methodId: patch.methodId,
    methodName: patch.methodName,
    cardId: patch.cardId ?? null,
    cardName: patch.cardName ?? null,
    installments: Math.max(1, Math.min(48, Math.round(patch.installments ?? 1))),
    createdAt: patch.createdAt,
    hasTime: patch.hasTime,
  };
  const changed =
    before.amountCents !== after.amountCents ||
    before.type !== after.type ||
    before.description !== after.description ||
    before.category !== after.category ||
    before.accountId !== after.accountId ||
    before.methodId !== after.methodId ||
    before.cardId !== after.cardId ||
    before.installments !== after.installments ||
    before.createdAt !== after.createdAt ||
    before.hasTime !== after.hasTime;
  if (!changed) return data;
  const editedIso = editedAt.toISOString();
  const next: Transaction = {
    ...current,
    amountCents: after.amountCents,
    type: after.type,
    description: after.description,
    category: after.category,
    accountId: after.accountId,
    methodId: after.methodId,
    methodName: after.methodName,
    cardId: after.cardId,
    cardName: after.cardName,
    installments: after.installments,
    wallet: after.accountId,
    createdAt: after.createdAt,
    updatedAt: editedIso,
    hasTime: after.hasTime,
    revisions: [...current.revisions, { editedAt: editedIso, before, after }],
  };
  return {
    ...data,
    transactions: sortTransactions(
      data.transactions.map((tx) => (tx.id === id ? next : tx)),
    ),
  };
}

export type TransferPatch = {
  amountCents: number;
  fromAccountId: AccountId;
  fromAccountName?: string | null;
  toAccountId: AccountId;
  toAccountName?: string | null;
  description: string;
  createdAt: string;
  hasTime: boolean;
};

/** Edita uma transferência com o mesmo registro; nunca vira receita/despesa. */
export function editTransfer(
  data: NormalizedCashData,
  id: string,
  patch: TransferPatch,
  editedAt: Date = new Date(),
  beforeNames: {
    fromAccountName?: string | null;
    toAccountName?: string | null;
  } = {},
): NormalizedCashData {
  const current = data.transfers.find((tr) => tr.id === id);
  if (!current || patch.fromAccountId === patch.toAccountId) return data;
  const before = transferSnapshot(current, beforeNames);
  const after: TransferSnapshot = {
    amountCents: Math.round(patch.amountCents),
    fromAccountId: patch.fromAccountId,
    fromAccountName: patch.fromAccountName ?? null,
    toAccountId: patch.toAccountId,
    toAccountName: patch.toAccountName ?? null,
    description: patch.description.trim(),
    createdAt: patch.createdAt,
    hasTime: patch.hasTime,
  };
  const changed =
    before.amountCents !== after.amountCents ||
    before.fromAccountId !== after.fromAccountId ||
    before.toAccountId !== after.toAccountId ||
    before.description !== after.description ||
    before.createdAt !== after.createdAt ||
    before.hasTime !== after.hasTime;
  if (!changed) return data;
  const editedIso = editedAt.toISOString();
  const next: Transfer = {
    ...current,
    amountCents: after.amountCents,
    fromAccountId: after.fromAccountId,
    toAccountId: after.toAccountId,
    fromWallet: after.fromAccountId,
    toWallet: after.toAccountId,
    description: after.description,
    createdAt: after.createdAt,
    updatedAt: editedIso,
    hasTime: after.hasTime,
    revisions: [...current.revisions, { editedAt: editedIso, before, after }],
  };
  return {
    ...data,
    transfers: data.transfers
      .map((tr) => (tr.id === id ? next : tr))
      .sort((a, b) =>
        a.createdAt === b.createdAt
          ? b.id.localeCompare(a.id)
          : b.createdAt.localeCompare(a.createdAt),
      ),
  };
}

function mergeRevisionLists<T extends { editedAt: string; before: unknown; after: unknown }>(
  a: readonly T[],
  b: readonly T[],
): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const revision of [...a, ...b]) {
    const key = JSON.stringify(revision);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(revision);
  }
  return merged.sort((x, y) => x.editedAt.localeCompare(y.editedAt));
}

/**
 * Conflito de sync entre aparelhos: a existência de cada lançamento
 * segue o lado escolhido (`chosen`), mas nenhuma revisão se perde e
 * a versão editada por último vence — aparelho atrasado não
 * ressuscita valor antigo por cima de uma edição mais nova.
 */
export function mergeRevisionHistories(
  chosen: NormalizedCashData,
  other: NormalizedCashData,
): NormalizedCashData {
  const otherTx = new Map(other.transactions.map((tx) => [tx.id, tx]));
  const transactions = chosen.transactions.map((tx) => {
    const rival = otherTx.get(tx.id);
    if (!rival) return tx;
    const winner = rival.updatedAt > tx.updatedAt ? rival : tx;
    return {
      ...winner,
      updatedAt: winner.updatedAt,
      revisions: mergeRevisionLists(tx.revisions, rival.revisions),
    };
  });
  const otherTr = new Map(other.transfers.map((tr) => [tr.id, tr]));
  const transfers = chosen.transfers.map((tr) => {
    const rival = otherTr.get(tr.id);
    if (!rival) return tr;
    const winner = rival.updatedAt > tr.updatedAt ? rival : tr;
    return {
      ...winner,
      updatedAt: winner.updatedAt,
      revisions: mergeRevisionLists(tr.revisions, rival.revisions),
    };
  });
  const otherMv = new Map((other.cardMovements ?? []).map((mv) => [mv.id, mv]));
  const cardMovements = (chosen.cardMovements ?? []).map((mv) => {
    const rival = otherMv.get(mv.id);
    if (!rival) return mv;
    const winner = rival.updatedAt > mv.updatedAt ? rival : mv;
    return { ...winner, revisions: mergeRevisionLists(mv.revisions, rival.revisions) };
  });
  const mergeById = <T extends { id: string; updatedAt: string; revisions: { editedAt: string; before: unknown; after: unknown }[] }>(chosenList: readonly T[], otherList: readonly T[]): T[] => {
    const rivalById = new Map(otherList.map((item) => [item.id, item]));
    return chosenList.map((item) => {
      const rival = rivalById.get(item.id);
      if (!rival) return item;
      const winner = rival.updatedAt > item.updatedAt ? rival : item;
      return { ...winner, revisions: mergeRevisionLists(item.revisions, rival.revisions) } as T;
    });
  };
  // Caixas: lapides dos dois lados vencem (apagado nao ressuscita);
  // caixa que so existe no outro lado entra, salvo se apagado aqui.
  const deletedById = new Map<string, DeletedBox>();
  for (const d of [...(chosen.deletedBoxes ?? []), ...(other.deletedBoxes ?? [])]) {
    const prev = deletedById.get(d.id);
    if (!prev || d.deletedAt > prev.deletedAt) deletedById.set(d.id, d);
  }
  const chosenBoxIds = new Set((chosen.boxes ?? []).map((b) => b.id));
  const otherBoxById = new Map((other.boxes ?? []).map((b) => [b.id, b]));
  const boxes = (chosen.boxes ?? []).map((box) => {
    const rival = otherBoxById.get(box.id);
    if (!rival || box.id === chosen.activeBoxId) return box;
    return rival.updatedAt > box.updatedAt ? rival : box;
  });
  for (const box of other.boxes ?? []) {
    if (chosenBoxIds.has(box.id) || deletedById.has(box.id)) continue;
    boxes.push(box.id === other.activeBoxId
      ? { ...box, data: boxContentOf(other) }
      : box);
  }
  return {
    ...chosen,
    transactions: sortTransactions(transactions),
    transfers,
    cardMovements,
    boxes,
    deletedBoxes: [...deletedById.values()].filter((d) => d.id !== chosen.activeBoxId),
    crossMovements: mergeById(chosen.crossMovements ?? [], other.crossMovements ?? []),
    // Existencia segue o lado escolhido: apagado nao ressuscita;
    // edicao mais nova vence e revisoes dos dois lados se unem.
    obligations: mergeById(chosen.obligations ?? [], other.obligations ?? []),
    obligationMovements: mergeById(chosen.obligationMovements ?? [], other.obligationMovements ?? []),
  };
}

/* ── Cartão de crédito ─────────────────────────────────────────────
 * Compra entra na categoria no mês da compra. No modo padrão
 * (reservar na compra) o caixa livre cai na hora: tinha 100,
 * gastou 30 no cartão, livre 70 e reservado para a fatura 30.
 * Pagar a fatura sai da conta e limpa a reserva, sem despesa nova.
 * Limite aplicado é investimento da pessoa ligado ao cartão.
 */
const clampDay = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(1, Math.min(31, Math.round(v))) : fallback;
export function sanitizeCreditCards(value: unknown, accounts: readonly Account[] = DEFAULT_ACCOUNTS): CreditCard[] {
  if (!Array.isArray(value)) return [];
  const fallback = accounts.find((a) => !a.archived)?.id ?? accounts[0]?.id ?? DEFAULT_ACCOUNT_ID;
  const seen = new Set<string>(); const result: CreditCard[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<CreditCard>;
    if (!isWalletId(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({
      id: raw.id, name: cleanName(raw.name),
      bankLimitCents: Math.max(0, cleanCents(raw.bankLimitCents)),
      closingDay: clampDay(raw.closingDay, 1), dueDay: clampDay(raw.dueDay, 10),
      reserveMode: raw.reserveMode === "pay" ? "pay" : "reserve",
      paymentAccountId: accounts.some((a) => a.id === raw.paymentAccountId) ? (raw.paymentAccountId as string) : fallback,
      archived: raw.archived === true,
    });
  }
  return result;
}
function sanitizeCardMovementSnapshot(value: unknown): CardMovementSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<CardMovementSnapshot>;
  if ((raw.kind !== "payment" && raw.kind !== "apply" && raw.kind !== "redeem") ||
    !isWalletId(raw.cardId) || !isWalletId(raw.accountId) ||
    typeof raw.amountCents !== "number" || !Number.isFinite(raw.amountCents) || raw.amountCents <= 0 ||
    !cleanIso(raw.createdAt)) return null;
  return { kind: raw.kind, cardId: raw.cardId, cardName: cleanSnapshotName(raw.cardName),
    accountId: raw.accountId, accountName: cleanSnapshotName(raw.accountName),
    amountCents: Math.round(raw.amountCents), description: typeof raw.description === "string" ? raw.description : "",
    createdAt: raw.createdAt as string, hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string) };
}
export function sanitizeCardMovements(value: unknown): CardMovement[] {
  if (!Array.isArray(value)) return [];
  const result: CardMovement[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<CardMovement>;
    const snap = sanitizeCardMovementSnapshot(raw);
    if (!snap || typeof raw.id !== "string" || !raw.id) continue;
    result.push({ id: raw.id, ...snap, updatedAt: cleanIso(raw.updatedAt) ?? snap.createdAt,
      revisions: sanitizeRevisions(raw.revisions, sanitizeCardMovementSnapshot) });
  }
  return result.sort((a,b)=>a.createdAt===b.createdAt?b.id.localeCompare(a.id):b.createdAt.localeCompare(a.createdAt));
}
export function makeCreditCard(input: { name: string; bankLimitCents?: number; closingDay?: number; dueDay?: number; reserveMode?: CardReserveMode; paymentAccountId: AccountId }): CreditCard {
  return { id: `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,
    name: input.name.trim().slice(0,40) || null, bankLimitCents: Math.max(0, Math.round(input.bankLimitCents ?? 0)),
    closingDay: clampDay(input.closingDay,1), dueDay: clampDay(input.dueDay,10),
    reserveMode: input.reserveMode ?? "reserve", paymentAccountId: input.paymentAccountId, archived: false };
}
export function makeCardMovement(input: { kind: CardMovementKind; cardId: string; cardName?: string|null; accountId: AccountId; amountCents: number; description?: string; now?: Date; hasTime?: boolean }): CardMovement {
  const now = input.now ?? new Date();
  return { id: `cardmv-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2,10)}`,
    kind: input.kind, cardId: input.cardId, cardName: input.cardName ?? null, accountId: input.accountId,
    amountCents: Math.round(input.amountCents), description: (input.description ?? "").trim(),
    createdAt: now.toISOString(), updatedAt: now.toISOString(), hasTime: input.hasTime ?? true, revisions: [] };
}
export function cardNameTaken(cards: readonly CreditCard[], name: string, exceptId?: string, labelOf: (c: CreditCard)=>string=(c)=>c.name??c.id): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return cards.some((c)=>c.id!==exceptId && labelOf(c).trim().toLocaleLowerCase()===wanted);
}
export function updateCreditCard(cards: readonly CreditCard[], id: string, patch: Partial<CreditCard>): CreditCard[] {
  return cards.map((c)=>c.id===id?{...c,...patch,id:c.id,
    name: patch.name===undefined?c.name:cleanName(patch.name),
    bankLimitCents: Math.max(0,Math.round(patch.bankLimitCents??c.bankLimitCents)),
    closingDay: clampDay(patch.closingDay,c.closingDay), dueDay: clampDay(patch.dueDay,c.dueDay)}:c);
}
export function moveCreditCard(cards: readonly CreditCard[], id: string, direction: -1|1): CreditCard[] { return moveItem(cards,id,direction); }
/** Apaga o cartão preservando histórico: compras e movimentos guardam o nome. */
export function deleteCreditCard(data: NormalizedCashData, id: string, nameSnapshot: string): NormalizedCashData {
  return { ...data, creditCards: data.creditCards.filter((c)=>c.id!==id),
    methods: data.methods.map((m)=>m.cardId===id?{...m,cardId:null}:m),
    transactions: data.transactions.map((tx)=>tx.cardId===id?{...tx,cardName:tx.cardName??nameSnapshot}:tx),
    cardMovements: data.cardMovements.map((mv)=>mv.cardId===id?{...mv,cardName:mv.cardName??nameSnapshot}:mv) };
}
/**
 * Forma cartão atual vira cartão de crédito: cria o cartão, liga a
 * forma a ele e compras futuras reservam. Lançamentos antigos ficam
 * como estavam (já saíram da conta), sem perder nada.
 */
export function convertMethodToCreditCard(data: NormalizedCashData, methodId: string, input: { name: string; bankLimitCents?: number; closingDay?: number; dueDay?: number; reserveMode?: CardReserveMode }): NormalizedCashData {
  const method = data.methods.find((m)=>m.id===methodId);
  if (!method || method.cardId) return data;
  const card = makeCreditCard({ ...input, paymentAccountId: method.accountId });
  return { ...data, creditCards: [...data.creditCards, card],
    methods: data.methods.map((m)=>m.id===methodId?{...m,cardId:card.id}:m) };
}
const daysInMonth = (y:number,m:number)=>new Date(y,m+1,0).getDate();
function dateOnDay(y:number,m:number,day:number,hour=12): Date { return new Date(y,m,Math.min(day,daysInMonth(y,m)),hour,0,0,0); }
function addMonthsClamped(d:Date, months:number): Date {
  const y=d.getFullYear(), m=d.getMonth()+months;
  return dateOnDay(y,m,d.getDate(),d.getHours());
}
/** Vencimento da fatura que contém a compra. */
export function invoiceDueDate(card: CreditCard, purchase: Date): Date {
  const closesThisMonth = purchase.getDate() <= Math.min(card.closingDay, daysInMonth(purchase.getFullYear(),purchase.getMonth()));
  const close = dateOnDay(purchase.getFullYear(), purchase.getMonth()+(closesThisMonth?0:1), card.closingDay);
  const dueSameMonth = card.dueDay > card.closingDay;
  return dateOnDay(close.getFullYear(), close.getMonth()+(dueSameMonth?0:1), card.dueDay);
}
export type InstallmentPart = { txId:string; index:number; count:number; amountCents:number; reserveAt:Date; dueAt:Date; paidCents:number; unpaidCents:number };
export function cardInstallments(data: Pick<NormalizedCashData,"transactions"|"cardMovements">, card: CreditCard): InstallmentPart[] {
  const parts: InstallmentPart[] = [];
  for (const tx of data.transactions) {
    if (tx.cardId!==card.id || tx.type!=="out") continue;
    const count = Math.max(1, tx.installments ?? 1);
    const base = Math.floor(tx.amountCents/count); const rest = tx.amountCents-base*count;
    const purchase = new Date(tx.createdAt); const firstDue = invoiceDueDate(card,purchase);
    for (let i=0;i<count;i++) parts.push({ txId:tx.id,index:i+1,count,
      amountCents: base+(i<rest?1:0), reserveAt: addMonthsClamped(purchase,i),
      dueAt: addMonthsClamped(firstDue,i), paidCents:0, unpaidCents:0 });
  }
  parts.sort((a,b)=>a.dueAt.getTime()-b.dueAt.getTime()||a.reserveAt.getTime()-b.reserveAt.getTime()||a.txId.localeCompare(b.txId)||a.index-b.index);
  let paidPool = data.cardMovements.filter((m)=>m.cardId===card.id&&m.kind==="payment").reduce((s,m)=>s+m.amountCents,0);
  for (const part of parts) { part.paidCents=Math.min(part.amountCents,paidPool); paidPool-=part.paidCents; part.unpaidCents=part.amountCents-part.paidCents; }
  return parts;
}
export type CreditCardSummary = { card:CreditCard; investedCents:number; totalLimitCents:number; usedCents:number; availableCents:number;
  unpaidCents:number; reservedCents:number; futureCommittedCents:number; nextInvoiceCents:number; nextDueAt:Date|null };
export function creditCardSummary(data: Pick<NormalizedCashData,"transactions"|"cardMovements">, card: CreditCard, now: Date = new Date()): CreditCardSummary {
  const investedCents = data.cardMovements.filter((m)=>m.cardId===card.id)
    .reduce((s,m)=>s+(m.kind==="apply"?m.amountCents:m.kind==="redeem"?-m.amountCents:0),0);
  const parts = cardInstallments(data,card);
  const unpaidCents = parts.reduce((s,p)=>s+p.unpaidCents,0);
  const reservedCents = card.reserveMode==="reserve" ? parts.filter((p)=>p.reserveAt<=now).reduce((s,p)=>s+p.unpaidCents,0) : 0;
  const futureCommittedCents = parts.filter((p)=>p.reserveAt>now).reduce((s,p)=>s+p.unpaidCents,0);
  const unpaidParts = parts.filter((p)=>p.unpaidCents>0);
  const nextDueAt = unpaidParts.length?unpaidParts[0].dueAt:null;
  const nextInvoiceCents = nextDueAt?unpaidParts.filter((p)=>p.dueAt.getFullYear()===nextDueAt.getFullYear()&&p.dueAt.getMonth()===nextDueAt.getMonth()).reduce((s,p)=>s+p.unpaidCents,0):0;
  const totalLimitCents = card.bankLimitCents+Math.max(0,investedCents);
  return { card, investedCents, totalLimitCents, usedCents:unpaidCents,
    availableCents: totalLimitCents-unpaidCents, unpaidCents, reservedCents, futureCommittedCents, nextInvoiceCents, nextDueAt };
}
export type CashSummary = { accountsCents:number; investedCents:number; totalCents:number; reservedCents:number; cardReservedCents:number; heldCents:number; debtCents:number; receivableCents:number; toReplaceCents:number; freeCents:number; futureCommittedCents:number };
export function cashSummary(data: Pick<NormalizedCashData,"accounts"|"transactions"|"transfers"> & Partial<Pick<NormalizedCashData,"creditCards"|"cardMovements"|"obligations"|"obligationMovements"|"crossMovements"|"activeBoxId">>, now: Date = new Date()): CashSummary {
  const movements = data.cardMovements ?? [];
  const obligations = data.obligations ?? [];
  const obligationMovements = data.obligationMovements ?? [];
  const crossMovements = data.crossMovements ?? [];
  const boxId = data.activeBoxId ?? null;
  const accountsCents = data.accounts.reduce((s,a)=>s+accountBalanceCents(a,data.transactions,data.transfers,movements,obligations,obligationMovements,crossMovements,boxId),0);
  const summaries = (data.creditCards??[]).map((c)=>creditCardSummary({transactions:data.transactions,cardMovements:movements},c,now));
  const investedCents = summaries.reduce((s,c)=>s+c.investedCents,0);
  const cardReservedCents = summaries.reduce((s,c)=>s+c.reservedCents,0);
  const people = obligations.map((ob)=>obligationSummary({obligationMovements},ob,now));
  const heldCents = people.filter((o)=>o.obligation.kind==="held").reduce((s,o)=>s+o.balanceCents,0);
  let debtCents = people.filter((o)=>o.obligation.kind==="debt").reduce((s,o)=>s+o.balanceCents,0);
  let receivableCents = people.filter((o)=>o.obligation.kind==="receivable").reduce((s,o)=>s+o.balanceCents,0);
  // Emprestimo entre caixas: divida de quem recebeu, a receber de quem emprestou.
  if (boxId) for (const loan of crossMovements) {
    if (loan.kind !== "loan") continue;
    const outstanding = crossLoanOutstandingCents(crossMovements, loan.id);
    if (loan.toBoxId === boxId) debtCents += outstanding;
    if (loan.fromBoxId === boxId) receivableCents += outstanding;
  }
  const toReplaceCents = people.reduce((s,o)=>s+o.toReplaceCents,0);
  // Reservado = fatura do cartao + dinheiro guardado de terceiros
  // (esta no caixa, mas nao e livre). Divida fica separada: o
  // dinheiro emprestado pode ser usado, mas o devido aparece.
  const reservedCents = cardReservedCents + heldCents;
  return { accountsCents, investedCents, totalCents: accountsCents+investedCents,
    reservedCents, cardReservedCents, heldCents, debtCents, receivableCents, toReplaceCents,
    freeCents: accountsCents-reservedCents,
    futureCommittedCents: summaries.reduce((s,c)=>s+c.futureCommittedCents,0) };
}
export function editCardMovement(data: NormalizedCashData, id: string,
  patch: { amountCents:number; accountId:AccountId; accountName?:string|null; description:string; createdAt:string; hasTime:boolean },
  editedAt: Date = new Date(), beforeAccountName: string|null = null): NormalizedCashData {
  const current = data.cardMovements.find((m)=>m.id===id); if(!current) return data;
  const before: CardMovementSnapshot = { kind:current.kind,cardId:current.cardId,cardName:current.cardName,accountId:current.accountId,accountName:beforeAccountName,amountCents:current.amountCents,description:current.description,createdAt:current.createdAt,hasTime:current.hasTime };
  const after: CardMovementSnapshot = { ...before, accountId:patch.accountId, accountName:patch.accountName??null, amountCents:Math.round(patch.amountCents), description:patch.description.trim(), createdAt:patch.createdAt, hasTime:patch.hasTime };
  if (before.amountCents===after.amountCents&&before.accountId===after.accountId&&before.description===after.description&&before.createdAt===after.createdAt&&before.hasTime===after.hasTime) return data;
  const iso=editedAt.toISOString();
  return { ...data, cardMovements: data.cardMovements.map((m)=>m.id===id?{...m,accountId:after.accountId,amountCents:after.amountCents,description:after.description,createdAt:after.createdAt,hasTime:after.hasTime,updatedAt:iso,revisions:[...m.revisions,{editedAt:iso,before,after}]}:m) };
}

/* ── Dinheiro de terceiros e empréstimos ───────────────────────────
 * Guardado de outra pessoa (held), dívida (debt) e a receber
 * (receivable) mexem na conta sem virar receita, despesa de
 * categoria, porcentagem ou gráfico: esses continuam olhando só
 * para `transactions`. Só juros viram lançamento (despesa ao pagar
 * dívida, receita ao receber), ligados ao movimento para editar/
 * apagar junto, sem órfão nem contagem dupla.
 */
export function obligationPrincipalEffectCents(ob: Pick<Obligation, "kind" | "principalCents">): number {
  return ob.kind === "receivable" ? -ob.principalCents : ob.principalCents;
}
export function obligationMovementEffectCents(kind: ObligationKind, mv: Pick<ObligationMovement, "kind" | "amountCents">): number {
  if (mv.kind === "replace") return 0;
  if (mv.kind === "spend") return -mv.amountCents;
  if (kind === "receivable") return mv.kind === "increase" ? -mv.amountCents : mv.amountCents;
  return mv.kind === "increase" ? mv.amountCents : -mv.amountCents;
}
const cleanDueDate = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? v.trim() : null;
};
const clampInstallments = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(1, Math.min(48, Math.round(v))) : 1;
function sanitizeObligationSnapshot(value: unknown): ObligationSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ObligationSnapshot>;
  if ((raw.kind !== "held" && raw.kind !== "debt" && raw.kind !== "receivable") ||
    typeof raw.person !== "string" || !raw.person.trim() ||
    typeof raw.principalCents !== "number" || !Number.isFinite(raw.principalCents) || raw.principalCents <= 0 ||
    !isWalletId(raw.accountId) || !cleanIso(raw.createdAt)) return null;
  return { kind: raw.kind, person: raw.person.trim().slice(0, 60),
    counterpartyKind: raw.counterpartyKind === "institution" ? "institution" : "person",
    principalCents: Math.round(raw.principalCents), accountId: raw.accountId,
    accountName: cleanSnapshotName(raw.accountName),
    description: typeof raw.description === "string" ? raw.description : "",
    dueDate: cleanDueDate(raw.dueDate), installments: clampInstallments(raw.installments),
    createdAt: raw.createdAt as string, hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string) };
}
function sanitizeObligationMovementSnapshot(value: unknown): ObligationMovementSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ObligationMovementSnapshot>;
  if ((raw.kind !== "increase" && raw.kind !== "decrease" && raw.kind !== "spend" && raw.kind !== "replace") ||
    !isWalletId(raw.accountId) ||
    typeof raw.amountCents !== "number" || !Number.isFinite(raw.amountCents) || raw.amountCents <= 0 ||
    !cleanIso(raw.createdAt)) return null;
  return { kind: raw.kind, accountId: raw.accountId, accountName: cleanSnapshotName(raw.accountName),
    amountCents: Math.round(raw.amountCents),
    interestCents: typeof raw.interestCents === "number" && Number.isFinite(raw.interestCents) ? Math.max(0, Math.round(raw.interestCents)) : 0,
    description: typeof raw.description === "string" ? raw.description : "",
    createdAt: raw.createdAt as string, hasTime: cleanHasTime(raw.hasTime, raw.createdAt as string) };
}
export function sanitizeObligations(value: unknown, accounts: readonly Account[] = DEFAULT_ACCOUNTS): Obligation[] {
  if (!Array.isArray(value)) return [];
  const fallback = accounts.find((a) => !a.archived)?.id ?? accounts[0]?.id ?? DEFAULT_ACCOUNT_ID;
  const accountIds = new Set(accounts.map((a) => a.id));
  const seen = new Set<string>(); const result: Obligation[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<Obligation>;
    const snap = sanitizeObligationSnapshot(raw);
    if (!snap || typeof raw.id !== "string" || !raw.id || seen.has(raw.id)) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, kind: snap.kind, person: snap.person, counterpartyKind: snap.counterpartyKind,
      principalCents: snap.principalCents,
      accountId: accountIds.has(snap.accountId) ? snap.accountId : fallback,
      description: snap.description, dueDate: snap.dueDate, installments: snap.installments,
      createdAt: snap.createdAt, updatedAt: cleanIso(raw.updatedAt) ?? snap.createdAt,
      hasTime: snap.hasTime, revisions: sanitizeRevisions(raw.revisions, sanitizeObligationSnapshot) });
  }
  return result.sort((a, b) => a.createdAt === b.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt));
}
export function sanitizeObligationMovements(value: unknown, obligations: readonly Obligation[] = []): ObligationMovement[] {
  if (!Array.isArray(value)) return [];
  const kindOf = new Map(obligations.map((ob) => [ob.id, ob.kind]));
  const seen = new Set<string>(); const result: ObligationMovement[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<ObligationMovement>;
    const snap = sanitizeObligationMovementSnapshot(raw);
    // Movimento sem obrigacao (apagada do outro lado) nao ressuscita.
    if (!snap || typeof raw.id !== "string" || !raw.id || seen.has(raw.id) ||
      typeof raw.obligationId !== "string" || !kindOf.has(raw.obligationId)) continue;
    const obKind = kindOf.get(raw.obligationId) as ObligationKind;
    if ((snap.kind === "spend" || snap.kind === "replace") && obKind !== "held") continue;
    seen.add(raw.id);
    const interestCents = snap.kind === "decrease" && obKind !== "held" ? snap.interestCents : 0;
    result.push({ id: raw.id, obligationId: raw.obligationId, kind: snap.kind,
      accountId: snap.accountId, amountCents: snap.amountCents, interestCents,
      linkedTransactionId: interestCents > 0 && typeof raw.linkedTransactionId === "string" && raw.linkedTransactionId ? raw.linkedTransactionId : null,
      description: snap.description, createdAt: snap.createdAt,
      updatedAt: cleanIso(raw.updatedAt) ?? snap.createdAt, hasTime: snap.hasTime,
      revisions: sanitizeRevisions(raw.revisions, sanitizeObligationMovementSnapshot) });
  }
  return result.sort((a, b) => a.createdAt === b.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt));
}
export function makeObligation(input: { kind: ObligationKind; person: string; counterpartyKind?: CounterpartyKind; principalCents: number; accountId: AccountId; description?: string; dueDate?: string | null; installments?: number; now?: Date; hasTime?: boolean }): Obligation {
  const now = input.now ?? new Date();
  return { id: `obligation-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    kind: input.kind, person: input.person.trim().slice(0, 60),
    counterpartyKind: input.counterpartyKind === "institution" ? "institution" : "person",
    principalCents: Math.round(input.principalCents), accountId: input.accountId,
    description: (input.description ?? "").trim(), dueDate: cleanDueDate(input.dueDate),
    installments: clampInstallments(input.installments),
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    hasTime: input.hasTime ?? true, revisions: [] };
}
export type ObligationSummary = {
  obligation: Obligation; balanceCents: number; settledCents: number;
  interestCents: number; toReplaceCents: number; presentCents: number;
  installmentCents: number; overdue: boolean; settled: boolean;
};
export function obligationSummary(data: Pick<NormalizedCashData, "obligationMovements">, obligation: Obligation, now: Date = new Date()): ObligationSummary {
  let balance = obligation.principalCents;
  let settledCents = 0; let interestCents = 0; let spent = 0; let replaced = 0;
  for (const mv of data.obligationMovements) {
    if (mv.obligationId !== obligation.id) continue;
    if (mv.kind === "increase") balance += mv.amountCents;
    else if (mv.kind === "decrease") { balance -= mv.amountCents; settledCents += mv.amountCents; interestCents += mv.interestCents; }
    else if (mv.kind === "spend") spent += mv.amountCents;
    else if (mv.kind === "replace") replaced += mv.amountCents;
  }
  const balanceCents = Math.max(0, balance);
  const toReplaceCents = obligation.kind === "held" ? Math.min(balanceCents, Math.max(0, spent - replaced)) : 0;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { obligation, balanceCents, settledCents, interestCents, toReplaceCents,
    presentCents: Math.max(0, balanceCents - toReplaceCents),
    installmentCents: Math.ceil(obligation.principalCents / Math.max(1, obligation.installments)),
    overdue: balanceCents > 0 && !!obligation.dueDate && obligation.dueDate < today,
    settled: balanceCents <= 0 };
}
export function obligationSummaries(data: Pick<NormalizedCashData, "obligations" | "obligationMovements">, now: Date = new Date()): ObligationSummary[] {
  return data.obligations.map((ob) => obligationSummary(data, ob, now));
}
/** Movimento valido para o saldo atual? (parcial, quitacao, usar, repor) */
export function obligationMovementFits(summary: ObligationSummary, kind: ObligationMovementKind, amountCents: number): boolean {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return false;
  if (kind === "decrease") return amountCents <= summary.balanceCents;
  if (kind === "spend") return summary.obligation.kind === "held" && amountCents <= summary.presentCents;
  if (kind === "replace") return summary.obligation.kind === "held" && amountCents <= summary.toReplaceCents;
  return true;
}
function interestTransaction(ob: Obligation, mv: ObligationMovement, label: string): Transaction {
  const tx = makeTransaction({ amountCents: mv.interestCents,
    type: ob.kind === "debt" ? "out" : "in",
    description: `${label} · ${ob.person}`, category: DEFAULT_CATEGORY_ID,
    accountId: mv.accountId, methodId: null, methodName: null,
    now: new Date(mv.createdAt), hasTime: mv.hasTime });
  return tx;
}
export function addObligationMovement(data: NormalizedCashData, input: {
  obligationId: string; kind: ObligationMovementKind; accountId: AccountId;
  amountCents: number; interestCents?: number; description?: string;
  now?: Date; hasTime?: boolean; interestLabel?: string;
}): NormalizedCashData {
  const ob = data.obligations.find((o) => o.id === input.obligationId);
  if (!ob) return data;
  const amountCents = Math.round(input.amountCents);
  const summary = obligationSummary(data, ob);
  if (!obligationMovementFits(summary, input.kind, amountCents)) return data;
  const interestCents = input.kind === "decrease" && ob.kind !== "held"
    ? Math.max(0, Math.round(input.interestCents ?? 0)) : 0;
  const now = input.now ?? new Date();
  const mv: ObligationMovement = {
    id: `obmv-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    obligationId: ob.id, kind: input.kind, accountId: input.accountId,
    amountCents, interestCents, linkedTransactionId: null,
    description: (input.description ?? "").trim(), createdAt: now.toISOString(),
    updatedAt: now.toISOString(), hasTime: input.hasTime ?? true, revisions: [] };
  let transactions = data.transactions;
  if (interestCents > 0) {
    const tx = interestTransaction(ob, mv, input.interestLabel ?? "juros");
    mv.linkedTransactionId = tx.id;
    transactions = sortTransactions([tx, ...transactions]);
  }
  return { ...data, transactions, obligationMovements: [mv, ...data.obligationMovements] };
}
export function editObligation(data: NormalizedCashData, id: string, patch: {
  person: string; counterpartyKind?: CounterpartyKind; principalCents: number; accountId: AccountId; accountName?: string | null;
  description: string; dueDate: string | null; installments: number;
  createdAt: string; hasTime: boolean;
}, editedAt: Date = new Date(), beforeAccountName: string | null = null): NormalizedCashData {
  const current = data.obligations.find((ob) => ob.id === id);
  if (!current || !patch.person.trim() || patch.principalCents <= 0) return data;
  const candidate: Obligation = { ...current, principalCents: Math.round(patch.principalCents) };
  const summary = obligationSummary(data, candidate);
  // Principal menor que o ja baixado deixaria saldo negativo.
  const rawBalance = candidate.principalCents + data.obligationMovements
    .filter((mv) => mv.obligationId === id)
    .reduce((s, mv) => s + (mv.kind === "increase" ? mv.amountCents : mv.kind === "decrease" ? -mv.amountCents : 0), 0);
  if (rawBalance < 0 || summary.toReplaceCents > summary.balanceCents) return data;
  const before: ObligationSnapshot = { kind: current.kind, person: current.person, counterpartyKind: current.counterpartyKind ?? "person",
    principalCents: current.principalCents, accountId: current.accountId,
    accountName: beforeAccountName, description: current.description,
    dueDate: current.dueDate, installments: current.installments,
    createdAt: current.createdAt, hasTime: current.hasTime };
  const after: ObligationSnapshot = { ...before, person: patch.person.trim().slice(0, 60),
    counterpartyKind: patch.counterpartyKind === "institution" ? "institution" : patch.counterpartyKind === "person" ? "person" : before.counterpartyKind,
    principalCents: Math.round(patch.principalCents), accountId: patch.accountId,
    accountName: patch.accountName ?? null, description: patch.description.trim(),
    dueDate: cleanDueDate(patch.dueDate), installments: clampInstallments(patch.installments),
    createdAt: patch.createdAt, hasTime: patch.hasTime };
  const changed = JSON.stringify({ ...before, accountName: null }) !== JSON.stringify({ ...after, accountName: null });
  if (!changed) return data;
  const iso = editedAt.toISOString();
  return { ...data, obligations: data.obligations.map((ob) => ob.id === id
    ? { ...ob, person: after.person, counterpartyKind: after.counterpartyKind, principalCents: after.principalCents,
        accountId: after.accountId, description: after.description, dueDate: after.dueDate,
        installments: after.installments, createdAt: after.createdAt, hasTime: after.hasTime,
        updatedAt: iso, revisions: [...ob.revisions, { editedAt: iso, before, after }] }
    : ob) };
}
export function editObligationMovement(data: NormalizedCashData, id: string, patch: {
  accountId: AccountId; accountName?: string | null; amountCents: number;
  interestCents?: number; description: string; createdAt: string; hasTime: boolean;
  interestLabel?: string;
}, editedAt: Date = new Date(), beforeAccountName: string | null = null): NormalizedCashData {
  const current = data.obligationMovements.find((mv) => mv.id === id);
  if (!current) return data;
  const ob = data.obligations.find((o) => o.id === current.obligationId);
  if (!ob) return data;
  const amountCents = Math.round(patch.amountCents);
  // Saldo sem este movimento: o novo valor precisa caber nele.
  const without: NormalizedCashData = { ...data, obligationMovements: data.obligationMovements.filter((mv) => mv.id !== id) };
  if (!obligationMovementFits(obligationSummary(without, ob), current.kind, amountCents)) return data;
  const interestCents = current.kind === "decrease" && ob.kind !== "held"
    ? Math.max(0, Math.round(patch.interestCents ?? 0)) : 0;
  const before: ObligationMovementSnapshot = { kind: current.kind, accountId: current.accountId,
    accountName: beforeAccountName, amountCents: current.amountCents,
    interestCents: current.interestCents, description: current.description,
    createdAt: current.createdAt, hasTime: current.hasTime };
  const after: ObligationMovementSnapshot = { ...before, accountId: patch.accountId,
    accountName: patch.accountName ?? null, amountCents, interestCents,
    description: patch.description.trim(), createdAt: patch.createdAt, hasTime: patch.hasTime };
  if (JSON.stringify({ ...before, accountName: null }) === JSON.stringify({ ...after, accountName: null })) return data;
  const iso = editedAt.toISOString();
  const next: ObligationMovement = { ...current, accountId: after.accountId, amountCents,
    interestCents, description: after.description, createdAt: after.createdAt,
    hasTime: after.hasTime, updatedAt: iso,
    revisions: [...current.revisions, { editedAt: iso, before, after }] };
  let transactions = data.transactions;
  if (current.linkedTransactionId) {
    transactions = interestCents > 0
      ? transactions.map((tx) => tx.id === current.linkedTransactionId
          ? { ...tx, amountCents: interestCents, accountId: after.accountId, wallet: after.accountId,
              createdAt: after.createdAt, hasTime: after.hasTime, updatedAt: iso }
          : tx)
      : transactions.filter((tx) => tx.id !== current.linkedTransactionId);
    if (interestCents <= 0) next.linkedTransactionId = null;
  } else if (interestCents > 0) {
    const tx = interestTransaction(ob, next, patch.interestLabel ?? "juros");
    next.linkedTransactionId = tx.id;
    transactions = [tx, ...transactions];
  }
  return { ...data, transactions: sortTransactions(transactions),
    obligationMovements: data.obligationMovements.map((mv) => mv.id === id ? next : mv) };
}
/** Apaga o movimento e o lancamento de juros ligado, sem orfao. */
export function deleteObligationMovement(data: NormalizedCashData, id: string): NormalizedCashData {
  const mv = data.obligationMovements.find((m) => m.id === id);
  if (!mv) return data;
  return { ...data,
    obligationMovements: data.obligationMovements.filter((m) => m.id !== id),
    transactions: mv.linkedTransactionId
      ? data.transactions.filter((tx) => tx.id !== mv.linkedTransactionId)
      : data.transactions };
}
/** Apaga a obrigacao com movimentos e juros ligados. */
export function deleteObligation(data: NormalizedCashData, id: string): NormalizedCashData {
  const linked = new Set(data.obligationMovements
    .filter((mv) => mv.obligationId === id && mv.linkedTransactionId)
    .map((mv) => mv.linkedTransactionId as string));
  return { ...data,
    obligations: data.obligations.filter((ob) => ob.id !== id),
    obligationMovements: data.obligationMovements.filter((mv) => mv.obligationId !== id),
    transactions: data.transactions.filter((tx) => !linked.has(tx.id)) };
}

/* ── Varios caixas que se comunicam ────────────────────────────────
 * Cada caixa tem contas, formas, categorias, cartao e pessoas
 * proprios. O ativo mora no topo; trocar guarda o conteudo atual
 * em `boxes` e carrega o do destino. Transferencia e emprestimo
 * entre caixas moram em `crossMovements` (globais), mexem nas
 * contas dos dois lados e nunca viram receita nem despesa.
 */
export function activeBox(data: NormalizedCashData): CashBox {
  return data.boxes.find((b) => b.id === data.activeBoxId) ?? data.boxes[0];
}
export function boxContentFor(data: NormalizedCashData, boxId: string): BoxContent {
  if (boxId === data.activeBoxId) return boxContentOf(data);
  return data.boxes.find((b) => b.id === boxId)?.data ?? emptyBoxContent();
}
export function boxNameTaken(boxes: readonly CashBox[], name: string, exceptId?: string, labelOf: (b: CashBox) => string = (b) => b.name ?? b.id): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return boxes.some((b) => b.id !== exceptId && labelOf(b).trim().toLocaleLowerCase() === wanted);
}
function withActiveStored(data: NormalizedCashData, now: Date): CashBox[] {
  return data.boxes.map((b) => b.id === data.activeBoxId
    ? { ...b, data: boxContentOf(data), updatedAt: now.toISOString() }
    : b);
}
export function switchBox(data: NormalizedCashData, boxId: string, now: Date = new Date()): NormalizedCashData {
  if (boxId === data.activeBoxId) return data;
  const target = data.boxes.find((b) => b.id === boxId);
  if (!target) return data;
  const boxes = withActiveStored(data, now).map((b) =>
    b.id === boxId ? { ...b, data: null } : b);
  return sanitizeCashData({
    version: 1, ...(target.data ?? emptyBoxContent()),
    boxes, activeBoxId: boxId,
    crossMovements: data.crossMovements, deletedBoxes: data.deletedBoxes,
  });
}
export function createBox(data: NormalizedCashData, name: string, now: Date = new Date()): NormalizedCashData {
  const clean = name.trim().slice(0, 40);
  if (!clean) return data;
  const box: CashBox = {
    id: `box-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    name: clean, archived: false, updatedAt: now.toISOString(), data: emptyBoxContent(),
  };
  const withBox: NormalizedCashData = { ...data, boxes: [...data.boxes, box] };
  return switchBox(withBox, box.id, now);
}
export function renameBox(data: NormalizedCashData, boxId: string, name: string, now: Date = new Date()): NormalizedCashData {
  const clean = name.trim().slice(0, 40);
  if (!clean) return data;
  return { ...data, boxes: data.boxes.map((b) => b.id === boxId ? { ...b, name: clean, updatedAt: now.toISOString() } : b) };
}
export function setBoxArchived(data: NormalizedCashData, boxId: string, archived: boolean, now: Date = new Date()): NormalizedCashData {
  if (archived && data.boxes.filter((b) => !b.archived).length <= 1) return data;
  let next: NormalizedCashData = { ...data, boxes: data.boxes.map((b) => b.id === boxId ? { ...b, archived, updatedAt: now.toISOString() } : b) };
  if (archived && boxId === data.activeBoxId) {
    const other = next.boxes.find((b) => !b.archived && b.id !== boxId);
    if (other) next = switchBox(next, other.id, now);
  }
  return next;
}
/** Apaga o caixa e os registros dele; o historico entre caixas fica nos outros. */
export function deleteBox(data: NormalizedCashData, boxId: string, now: Date = new Date()): NormalizedCashData {
  if (data.boxes.length <= 1 || !data.boxes.some((b) => b.id === boxId)) return data;
  let next = data;
  if (boxId === data.activeBoxId) {
    const other = data.boxes.find((b) => b.id !== boxId && !b.archived) ?? data.boxes.find((b) => b.id !== boxId);
    if (!other) return data;
    next = switchBox(data, other.id, now);
  }
  return {
    ...next,
    boxes: next.boxes.filter((b) => b.id !== boxId),
    deletedBoxes: [...next.deletedBoxes.filter((d) => d.id !== boxId), { id: boxId, deletedAt: now.toISOString() }],
  };
}
export function crossLoanOutstandingCents(crossMovements: readonly CrossBoxMovement[], loanId: string): number {
  const loan = crossMovements.find((m) => m.id === loanId && m.kind === "loan");
  if (!loan) return 0;
  const returned = crossMovements
    .filter((m) => m.kind === "loanReturn" && m.loanId === loanId)
    .reduce((sum, m) => sum + m.amountCents, 0);
  return Math.max(0, loan.amountCents - returned);
}
export function makeCrossMovement(input: {
  kind: CrossBoxKind; loanId?: string | null;
  fromBoxId: string; fromBoxName?: string | null; fromAccountId: AccountId; fromAccountName?: string | null;
  toBoxId: string; toBoxName?: string | null; toAccountId: AccountId; toAccountName?: string | null;
  amountCents: number; description?: string; dueDate?: string | null; installments?: number;
  now?: Date; hasTime?: boolean;
}): CrossBoxMovement {
  const now = input.now ?? new Date();
  return {
    id: `cross-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    kind: input.kind, loanId: input.loanId ?? null,
    fromBoxId: input.fromBoxId, fromBoxName: input.fromBoxName ?? null,
    fromAccountId: input.fromAccountId, fromAccountName: input.fromAccountName ?? null,
    toBoxId: input.toBoxId, toBoxName: input.toBoxName ?? null,
    toAccountId: input.toAccountId, toAccountName: input.toAccountName ?? null,
    amountCents: Math.round(input.amountCents), description: (input.description ?? "").trim(),
    dueDate: cleanDueDate(input.dueDate), installments: clampInstallments(input.installments),
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    hasTime: input.hasTime ?? true, revisions: [],
  };
}
export function addCrossMovement(data: NormalizedCashData, movement: CrossBoxMovement): NormalizedCashData {
  if (movement.fromBoxId === movement.toBoxId || movement.amountCents <= 0) return data;
  if (movement.kind === "loanReturn") {
    if (!movement.loanId || movement.amountCents > crossLoanOutstandingCents(data.crossMovements, movement.loanId)) return data;
  }
  return { ...data, crossMovements: [movement, ...data.crossMovements] };
}
export function editCrossMovement(data: NormalizedCashData, id: string, patch: {
  fromBoxId: string; fromBoxName?: string | null; fromAccountId: AccountId; fromAccountName?: string | null;
  toBoxId: string; toBoxName?: string | null; toAccountId: AccountId; toAccountName?: string | null;
  amountCents: number; description: string; dueDate: string | null; installments: number;
  createdAt: string; hasTime: boolean;
}, editedAt: Date = new Date()): NormalizedCashData {
  const current = data.crossMovements.find((m) => m.id === id);
  if (!current || patch.fromBoxId === patch.toBoxId || patch.amountCents <= 0) return data;
  const before: CrossBoxSnapshot = {
    kind: current.kind, loanId: current.loanId,
    fromBoxId: current.fromBoxId, fromBoxName: current.fromBoxName,
    fromAccountId: current.fromAccountId, fromAccountName: current.fromAccountName,
    toBoxId: current.toBoxId, toBoxName: current.toBoxName,
    toAccountId: current.toAccountId, toAccountName: current.toAccountName,
    amountCents: current.amountCents, description: current.description,
    dueDate: current.dueDate, installments: current.installments,
    createdAt: current.createdAt, hasTime: current.hasTime,
  };
  const after: CrossBoxSnapshot = {
    ...before,
    fromBoxId: patch.fromBoxId, fromBoxName: patch.fromBoxName ?? null,
    fromAccountId: patch.fromAccountId, fromAccountName: patch.fromAccountName ?? null,
    toBoxId: patch.toBoxId, toBoxName: patch.toBoxName ?? null,
    toAccountId: patch.toAccountId, toAccountName: patch.toAccountName ?? null,
    amountCents: Math.round(patch.amountCents), description: patch.description.trim(),
    dueDate: cleanDueDate(patch.dueDate), installments: clampInstallments(patch.installments),
    createdAt: patch.createdAt, hasTime: patch.hasTime,
  };
  const strip = (snap: CrossBoxSnapshot) => JSON.stringify({ ...snap, fromBoxName: null, toBoxName: null, fromAccountName: null, toAccountName: null });
  if (strip(before) === strip(after)) return data;
  // Devolucao editada nao pode passar do emprestimo; emprestimo
  // editado nao pode ficar menor que o ja devolvido.
  if (current.kind === "loanReturn" && current.loanId) {
    const others = data.crossMovements.filter((m) => m.id !== id);
    if (after.amountCents > crossLoanOutstandingCents(others, current.loanId)) return data;
  }
  if (current.kind === "loan") {
    const returned = data.crossMovements
      .filter((m) => m.kind === "loanReturn" && m.loanId === id)
      .reduce((sum, m) => sum + m.amountCents, 0);
    if (after.amountCents < returned) return data;
  }
  const iso = editedAt.toISOString();
  return { ...data, crossMovements: data.crossMovements.map((m) => m.id === id
    ? { ...m, ...after, updatedAt: iso, revisions: [...m.revisions, { editedAt: iso, before, after }] }
    : m) };
}
export function deleteCrossMovement(data: NormalizedCashData, id: string): NormalizedCashData {
  // Apagar o emprestimo apaga as devolucoes ligadas, sem orfao.
  return { ...data, crossMovements: data.crossMovements.filter((m) => m.id !== id && m.loanId !== id) };
}
export type BoxSummary = { box: CashBox; summary: CashSummary };
export function boxSummaries(data: NormalizedCashData, now: Date = new Date()): BoxSummary[] {
  return data.boxes.map((box) => {
    const content = boxContentFor(data, box.id);
    return { box, summary: cashSummary({ ...content, crossMovements: data.crossMovements, activeBoxId: box.id }, now) };
  });
}
/** Visao geral: soma todos os caixas sem misturar os registros. */
export function allBoxesSummary(data: NormalizedCashData, now: Date = new Date()): CashSummary {
  const rows = boxSummaries(data, now).map((row) => row.summary);
  const sum = (pick: (s: CashSummary) => number) => rows.reduce((total, s) => total + pick(s), 0);
  return {
    accountsCents: sum((s) => s.accountsCents), investedCents: sum((s) => s.investedCents),
    totalCents: sum((s) => s.totalCents), reservedCents: sum((s) => s.reservedCents),
    cardReservedCents: sum((s) => s.cardReservedCents), heldCents: sum((s) => s.heldCents),
    debtCents: sum((s) => s.debtCents), receivableCents: sum((s) => s.receivableCents),
    toReplaceCents: sum((s) => s.toReplaceCents), freeCents: sum((s) => s.freeCents),
    futureCommittedCents: sum((s) => s.futureCommittedCents),
  };
}


/* ── PDF A4 do caixa ───────────────────────────────────────────────
 * Gerado no aparelho, sem enviar dados para servidor. Gerador
 * proprio pequeno (Helvetica, WinAnsi): folha A4 com margens,
 * cabecalho com caixa e periodo, resumo, contas, grafico de 6
 * meses, categorias com porcentagem, cartao, pessoas e
 * instituicoes, movimentos entre caixas e extrato do periodo.
 * Numeros vem das mesmas funcoes da tela, para conferir.
 */
export type PdfLabels = {
  title: string; period: string; monthIn: string; monthOut: string;
  balance: string; totalCash: string; reserved: string; free: string;
  invested: string; heldMoney: string; debts: string; receivables: string;
  toReplace: string; accounts: string; account: string; chartTitle: string;
  byCategory: string; category: string; spent: string; percent: string;
  creditCards: string; limit: string; available: string; invoice: string;
  people: string; person: string; institution: string; dueDate: string;
  settled: string; statement: string; date: string; type: string;
  description: string; method: string; amount: string; noTime: string;
  transfer: string; boxes: string; boxTransfer: string; boxLoan: string;
  boxLoanReturn: string; page: string; futureCommitted: string;
  invoicePayment: string; applyLimit: string; redeemLimit: string;
  categoryLabel: (id: string) => string;
  accountLabel: (id: string) => string;
  methodLabel: (tx: Transaction) => string;
  cardLabel: (id: string, snapshot?: string | null) => string;
  boxLabel: (id: string, snapshot?: string | null) => string;
  obligationLabel: (kind: ObligationKind, action: "create" | ObligationMovementKind) => string;
  monthLabel: (year: number, month: number) => string;
};

const PAGE_W = 595.28; // A4 em pontos
const PAGE_H = 841.89;
const MARGIN = 42;
const CONTENT_W = PAGE_W - MARGIN * 2;

// WinAnsi: acentos latinos direto; simbolos comuns viram ASCII.
const REPLACEMENTS: Record<string, string> = {
  "–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"',
  "…": "...", "→": "->", "−": "-", "·": "-", "■": "#", "□": "o",
  "✓": "v", "×": "x", "€": "EUR",
};
function winAnsiBytes(text: string): number[] {
  const bytes: number[] = [];
  for (const ch of text) {
    const mapped = REPLACEMENTS[ch] ?? ch;
    for (const c of mapped) {
      const code = c.codePointAt(0) ?? 63;
      bytes.push(code >= 32 && code <= 255 ? code : 63);
    }
  }
  return bytes;
}
function pdfString(text: string): string {
  return "(" + winAnsiBytes(text).map((b) =>
    b === 40 ? "\\(" : b === 41 ? "\\)" : b === 92 ? "\\\\"
    : b < 32 || b > 126 ? "\\" + b.toString(8).padStart(3, "0")
    : String.fromCharCode(b)).join("") + ")";
}
// Largura aproximada Helvetica (unidades de 1000).
function textWidth(text: string, size: number, bold = false): number {
  let units = 0;
  for (const ch of text) {
    if ("ilj.,:;'|! ".includes(ch)) units += 278;
    else if ("ftr-()[]".includes(ch)) units += 333;
    else if ("mwMW".includes(ch)) units += 889;
    else if (ch >= "0" && ch <= "9") units += 556;
    else if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) units += 667;
    else units += 556;
  }
  return (units / 1000) * size * (bold ? 1.04 : 1);
}
function truncate(text: string, maxWidth: number, size: number, bold = false): string {
  if (textWidth(text, size, bold) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && textWidth(out + "...", size, bold) > maxWidth) out = out.slice(0, -1);
  return out + "...";
}

type Op = string;
class PdfDoc {
  pages: Op[][] = [[]];
  y = PAGE_H - MARGIN - 34;
  header: string; period: string; pageLabel: string;
  constructor(header: string, period: string, pageLabel: string) {
    this.header = header; this.period = period; this.pageLabel = pageLabel;
  }
  private ops() { return this.pages[this.pages.length - 1]; }
  newPage() { this.pages.push([]); this.y = PAGE_H - MARGIN - 34; }
  ensure(height: number) { if (this.y - height < MARGIN + 18) this.newPage(); }
  text(x: number, y: number, value: string, size = 10, bold = false, gray = 0.12) {
    this.ops().push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${gray} g 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm ${pdfString(value)} Tj ET`);
  }
  textRight(xRight: number, y: number, value: string, size = 10, bold = false, gray = 0.12) {
    this.text(xRight - textWidth(value, size, bold), y, value, size, bold, gray);
  }
  line(x1: number, x2: number, y: number, gray = 0.78, width = 0.7) {
    this.ops().push(`${gray} G ${width} w ${x1.toFixed(1)} ${y.toFixed(1)} m ${x2.toFixed(1)} ${y.toFixed(1)} l S`);
  }
  rect(x: number, y: number, w: number, h: number, gray: number) {
    this.ops().push(`${gray} g ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  }
  heading(value: string) {
    this.ensure(30);
    this.y -= 14;
    this.text(MARGIN, this.y, truncate(value, CONTENT_W, 13, true), 13, true, 0.08);
    this.y -= 6;
    this.line(MARGIN, PAGE_W - MARGIN, this.y, 0.55, 1);
    this.y -= 14;
  }
  row(cells: { text: string; width: number; right?: boolean; bold?: boolean }[], size = 9.5) {
    this.ensure(15);
    let x = MARGIN;
    for (const cell of cells) {
      const value = truncate(cell.text, cell.width - 6, size, cell.bold);
      if (cell.right) this.textRight(x + cell.width - 2, this.y, value, size, cell.bold);
      else this.text(x + 2, this.y, value, size, cell.bold);
      x += cell.width;
    }
    this.y -= 14;
  }
  finish(): Uint8Array {
    const total = this.pages.length;
    const objects: string[] = [];
    const add = (body: string) => { objects.push(body); return objects.length; };
    // 1 catalogo, 2 paginas, 3/4 fontes; paginas e conteudos depois.
    const pageIds: number[] = [];
    const contentIds: number[] = [];
    for (let i = 0; i < total; i += 1) { pageIds.push(5 + i * 2); contentIds.push(6 + i * 2); }
    add(`<< /Type /Catalog /Pages 2 0 R >>`);
    add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${total} >>`);
    add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
    add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);
    this.pages.forEach((ops, index) => {
      const headerOps: Op[] = [];
      const push = (op: string) => headerOps.push(op);
      push(`BT /F2 15 Tf 0.08 g 1 0 0 1 ${MARGIN} ${(PAGE_H - MARGIN).toFixed(1)} Tm ${pdfString(truncate(this.header, CONTENT_W - 120, 15, true))} Tj ET`);
      const period = truncate(this.period, 170, 9);
      push(`BT /F1 9 Tf 0.35 g 1 0 0 1 ${(PAGE_W - MARGIN - textWidth(period, 9)).toFixed(1)} ${(PAGE_H - MARGIN).toFixed(1)} Tm ${pdfString(period)} Tj ET`);
      push(`0.55 G 1 w ${MARGIN} ${(PAGE_H - MARGIN - 10).toFixed(1)} m ${PAGE_W - MARGIN} ${(PAGE_H - MARGIN - 10).toFixed(1)} l S`);
      const footer = `${this.pageLabel} ${index + 1}/${total}`;
      push(`BT /F1 8.5 Tf 0.45 g 1 0 0 1 ${(PAGE_W - MARGIN - textWidth(footer, 8.5)).toFixed(1)} ${(MARGIN - 16).toFixed(1)} Tm ${pdfString(footer)} Tj ET`);
      const stream = [...headerOps, ...ops].join("\n");
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentIds[index]} 0 R >>`);
      add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new Uint8Array([...pdf].map((c) => c.charCodeAt(0) & 0xff));
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateText = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const isoDate = (iso: string) => dateText(new Date(iso));
const isoTime = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function buildCashPdf(
  data: NormalizedCashData,
  start: Date,
  endExclusive: Date,
  boxName: string,
  language: string,
  labels: PdfLabels,
): Uint8Array {
  const money = (cents: number) => formatMoney(cents, language);
  const inPeriod = (iso: string) => { const t = Date.parse(iso); return t >= start.getTime() && t < endExclusive.getTime(); };
  const beforeEnd = (iso: string) => Date.parse(iso) < endExclusive.getTime();
  const periodEnd = new Date(endExclusive.getTime() - 1);
  const txs = data.transactions.filter((tx) => inPeriod(tx.createdAt));
  const inCents = txs.filter((tx) => tx.type === "in").reduce((s, tx) => s + tx.amountCents, 0);
  const outCents = txs.filter((tx) => tx.type === "out").reduce((s, tx) => s + tx.amountCents, 0);
  const endData = {
    ...data,
    transactions: data.transactions.filter((tx) => beforeEnd(tx.createdAt)),
    transfers: data.transfers.filter((tr) => beforeEnd(tr.createdAt)),
    cardMovements: data.cardMovements.filter((m) => beforeEnd(m.createdAt)),
    obligations: data.obligations.filter((o) => beforeEnd(o.createdAt)),
    obligationMovements: data.obligationMovements.filter((m) => beforeEnd(m.createdAt)),
    crossMovements: data.crossMovements.filter((m) => beforeEnd(m.createdAt)),
  };
  const summary = cashSummary(endData, periodEnd);
  const doc = new PdfDoc(
    `Cash Commit - ${boxName}`,
    `${labels.period}: ${dateText(start)} - ${dateText(periodEnd)}`,
    labels.page,
  );

  doc.heading(labels.title);
  const summaryRows: [string, number][] = [
    [labels.totalCash, summary.totalCents],
    [labels.reserved, summary.reservedCents],
    [labels.free, summary.freeCents],
    [labels.monthIn, inCents],
    [labels.monthOut, outCents],
    [labels.balance, inCents - outCents],
  ];
  if (summary.investedCents !== 0) summaryRows.push([labels.invested, summary.investedCents]);
  if (summary.heldCents > 0) summaryRows.push([labels.heldMoney, summary.heldCents]);
  if (summary.debtCents > 0) summaryRows.push([labels.debts, summary.debtCents]);
  if (summary.receivableCents > 0) summaryRows.push([labels.receivables, summary.receivableCents]);
  if (summary.toReplaceCents > 0) summaryRows.push([labels.toReplace, summary.toReplaceCents]);
  if (summary.futureCommittedCents > 0) summaryRows.push([labels.futureCommitted, summary.futureCommittedCents]);
  summaryRows.forEach(([label, cents], i) => {
    doc.row([
      { text: label, width: CONTENT_W * 0.62, bold: i < 3 },
      { text: money(cents), width: CONTENT_W * 0.38, right: true, bold: i < 3 },
    ], 10.5);
  });

  doc.heading(labels.accounts);
  for (const account of data.accounts) {
    const balance = accountBalanceCents(account, endData.transactions, endData.transfers,
      endData.cardMovements, endData.obligations, endData.obligationMovements,
      endData.crossMovements, data.activeBoxId);
    doc.row([
      { text: labels.accountLabel(account.id), width: CONTENT_W * 0.62 },
      { text: money(balance), width: CONTENT_W * 0.38, right: true },
    ]);
  }

  // Grafico dos ultimos 6 meses ate o fim do periodo.
  doc.heading(labels.chartTitle);
  const series = monthlySeries(data.transactions, periodEnd, 6);
  const chartMax = Math.max(1, ...series.flatMap((p) => [p.inCents, p.outCents]));
  doc.ensure(118);
  const chartTop = doc.y;
  const chartH = 72;
  const colW = CONTENT_W / series.length;
  series.forEach((point, i) => {
    const x = MARGIN + i * colW + colW / 2;
    const inH = Math.round((point.inCents / chartMax) * chartH);
    const outH = Math.round((point.outCents / chartMax) * chartH);
    if (inH > 0) doc.rect(x - 16, chartTop - chartH, 13, inH, 0.42);
    if (outH > 0) doc.rect(x + 3, chartTop - chartH, 13, outH, 0.78);
    const label = labels.monthLabel(point.year, point.month);
    doc.text(x - textWidth(label, 8.5) / 2, chartTop - chartH - 12, label, 8.5, false, 0.35);
  });
  doc.line(MARGIN, PAGE_W - MARGIN, chartTop - chartH, 0.6);
  doc.y = chartTop - chartH - 30;
  doc.text(MARGIN, doc.y, `# ${labels.monthIn}   o ${labels.monthOut}`, 8.5, false, 0.35);
  doc.y -= 10;
  for (const point of series) {
    doc.row([
      { text: `${labels.monthLabel(point.year, point.month)} ${point.year}`, width: CONTENT_W * 0.34 },
      { text: `+ ${money(point.inCents)}`, width: CONTENT_W * 0.33, right: true },
      { text: `- ${money(point.outCents)}`, width: CONTENT_W * 0.33, right: true },
    ], 9);
  }

  // Categorias do periodo com porcentagem do gasto.
  doc.heading(labels.byCategory);
  const byCategory = new Map<string, { inCents: number; outCents: number }>();
  for (const tx of txs) {
    const row = byCategory.get(tx.category) ?? { inCents: 0, outCents: 0 };
    if (tx.type === "in") row.inCents += tx.amountCents; else row.outCents += tx.amountCents;
    byCategory.set(tx.category, row);
  }
  const categoryRows = [...byCategory.entries()]
    .map(([category, v]) => ({ category, ...v, balanceCents: v.inCents - v.outCents }))
    .sort((a, b) => b.outCents - a.outCents);
  const shares = categorySpendShares(categoryRows);
  if (!categoryRows.length) doc.row([{ text: "-", width: CONTENT_W }]);
  for (const row of categoryRows) {
    doc.row([
      { text: labels.categoryLabel(row.category), width: CONTENT_W * 0.34 },
      { text: `+ ${money(row.inCents)}`, width: CONTENT_W * 0.24, right: true },
      { text: `- ${money(row.outCents)}`, width: CONTENT_W * 0.24, right: true },
      { text: row.outCents > 0 ? `${shares.get(row.category) ?? 0}%` : "", width: CONTENT_W * 0.18, right: true, bold: true },
    ], 9.5);
    if (row.outCents > 0) {
      doc.ensure(10);
      doc.rect(MARGIN + 2, doc.y + 5, Math.max(2, (CONTENT_W - 4) * ((shares.get(row.category) ?? 0) / 100)), 3.5, 0.62);
      doc.y -= 8;
    }
  }

  if (data.creditCards.length) {
    doc.heading(labels.creditCards);
    for (const card of data.creditCards) {
      const cs = creditCardSummary(endData, card, periodEnd);
      doc.row([
        { text: labels.cardLabel(card.id, card.name), width: CONTENT_W * 0.30, bold: true },
        { text: `${labels.limit}: ${money(cs.totalLimitCents)}`, width: CONTENT_W * 0.24, right: true },
        { text: `${labels.invoice}: ${money(cs.nextInvoiceCents)}`, width: CONTENT_W * 0.23, right: true },
        { text: `${labels.available}: ${money(cs.availableCents)}`, width: CONTENT_W * 0.23, right: true },
      ], 9);
      if (cs.investedCents !== 0 || cs.reservedCents > 0 || cs.futureCommittedCents > 0) {
        doc.row([{ text: [
          cs.investedCents !== 0 ? `${labels.invested}: ${money(cs.investedCents)}` : "",
          cs.reservedCents > 0 ? `${labels.reserved}: ${money(cs.reservedCents)}` : "",
          cs.futureCommittedCents > 0 ? `${labels.futureCommitted}: ${money(cs.futureCommittedCents)}` : "",
        ].filter(Boolean).join("  -  "), width: CONTENT_W }], 8.5);
      }
    }
  }

  if (data.obligations.length) {
    doc.heading(labels.people);
    for (const row of obligationSummaries(endData, periodEnd)) {
      const ob = row.obligation;
      const name = ob.counterpartyKind === "institution"
        ? `${ob.person} (${labels.institution})` : ob.person;
      doc.row([
        { text: `${labels.obligationLabel(ob.kind, "create")} - ${name}`, width: CONTENT_W * 0.46 },
        { text: row.settled ? labels.settled : money(row.balanceCents), width: CONTENT_W * 0.18, right: true, bold: true },
        { text: ob.dueDate ? `${labels.dueDate}: ${ob.dueDate.split("-").reverse().join("/")}` : "", width: CONTENT_W * 0.24, right: true },
        { text: ob.installments > 1 ? `${ob.installments}x` : "", width: CONTENT_W * 0.12, right: true },
      ], 9.5);
      if (row.toReplaceCents > 0) {
        doc.row([{ text: `${labels.toReplace}: ${money(row.toReplaceCents)}`, width: CONTENT_W }], 8.5);
      }
    }
  }

  const crossInPeriod = data.crossMovements.filter((m) => inPeriod(m.createdAt) &&
    (m.fromBoxId === data.activeBoxId || m.toBoxId === data.activeBoxId));
  const crossLoans = data.crossMovements.filter((m) => m.kind === "loan" &&
    (m.fromBoxId === data.activeBoxId || m.toBoxId === data.activeBoxId));
  if (crossInPeriod.length || crossLoans.length) {
    doc.heading(labels.boxes);
    for (const loan of crossLoans) {
      const outstanding = crossLoanOutstandingCents(endData.crossMovements, loan.id);
      doc.row([
        { text: `${labels.boxLoan}: ${labels.boxLabel(loan.fromBoxId, loan.fromBoxName)} -> ${labels.boxLabel(loan.toBoxId, loan.toBoxName)}`, width: CONTENT_W * 0.62 },
        { text: outstanding > 0 ? money(outstanding) : labels.settled, width: CONTENT_W * 0.38, right: true, bold: true },
      ], 9.5);
    }
  }

  // Extrato do periodo, ordem cronologica.
  doc.heading(labels.statement);
  type Item = { createdAt: string; id: string; date: string; type: string; desc: string; detail: string; amount: string };
  const items: Item[] = [];
  const when = (iso: string, hasTime: boolean) => `${isoDate(iso)}${hasTime ? ` ${isoTime(iso)}` : ` ${labels.noTime}`}`;
  for (const tx of txs) items.push({
    createdAt: tx.createdAt, id: tx.id, date: when(tx.createdAt, tx.hasTime),
    type: tx.type === "in" ? labels.monthIn : labels.monthOut,
    desc: tx.description || labels.categoryLabel(tx.category),
    detail: `${labels.categoryLabel(tx.category)} - ${labels.methodLabel(tx)} - ${labels.accountLabel(tx.accountId)}${tx.cardId ? ` - ${labels.cardLabel(tx.cardId, tx.cardName)}${tx.installments > 1 ? ` ${tx.installments}x` : ""}` : ""}`,
    amount: `${tx.type === "in" ? "+" : "-"} ${money(tx.amountCents)}`,
  });
  for (const tr of data.transfers.filter((t) => inPeriod(t.createdAt))) items.push({
    createdAt: tr.createdAt, id: tr.id, date: when(tr.createdAt, tr.hasTime),
    type: labels.transfer, desc: tr.description || labels.transfer,
    detail: `${labels.accountLabel(tr.fromAccountId)} -> ${labels.accountLabel(tr.toAccountId)}`,
    amount: money(tr.amountCents),
  });
  for (const mv of data.cardMovements.filter((m) => inPeriod(m.createdAt))) items.push({
    createdAt: mv.createdAt, id: mv.id, date: when(mv.createdAt, mv.hasTime),
    type: mv.kind === "payment" ? labels.invoicePayment : mv.kind === "apply" ? labels.applyLimit : labels.redeemLimit,
    desc: mv.description || labels.cardLabel(mv.cardId, mv.cardName),
    detail: `${labels.cardLabel(mv.cardId, mv.cardName)} - ${labels.accountLabel(mv.accountId)}`,
    amount: `${mv.kind === "redeem" ? "+" : "-"} ${money(mv.amountCents)}`,
  });
  const obligationById = new Map(data.obligations.map((o) => [o.id, o]));
  const personName = (ob: { person: string; counterpartyKind?: string }) =>
    ob.counterpartyKind === "institution" ? `${ob.person} (${labels.institution})` : ob.person;
  for (const ob of data.obligations.filter((o) => inPeriod(o.createdAt))) items.push({
    createdAt: ob.createdAt, id: ob.id, date: when(ob.createdAt, ob.hasTime),
    type: labels.obligationLabel(ob.kind, "create"), desc: personName(ob),
    detail: `${labels.accountLabel(ob.accountId)}${ob.dueDate ? ` - ${labels.dueDate}: ${ob.dueDate.split("-").reverse().join("/")}` : ""}${ob.installments > 1 ? ` - ${ob.installments}x` : ""}${ob.description ? ` - ${ob.description}` : ""}`,
    amount: `${obligationPrincipalEffectCents(ob) >= 0 ? "+" : "-"} ${money(ob.principalCents)}`,
  });
  for (const om of data.obligationMovements.filter((m) => inPeriod(m.createdAt) && obligationById.has(m.obligationId))) {
    const ob = obligationById.get(om.obligationId)!;
    const effect = obligationMovementEffectCents(ob.kind, om);
    items.push({
      createdAt: om.createdAt, id: om.id, date: when(om.createdAt, om.hasTime),
      type: labels.obligationLabel(ob.kind, om.kind), desc: personName(ob),
      detail: `${labels.accountLabel(om.accountId)}${om.description ? ` - ${om.description}` : ""}`,
      amount: om.kind === "replace" ? money(om.amountCents) : `${effect >= 0 ? "+" : "-"} ${money(om.amountCents)}`,
    });
  }
  for (const cm of crossInPeriod) {
    const outgoing = cm.fromBoxId === data.activeBoxId;
    items.push({
      createdAt: cm.createdAt, id: cm.id, date: when(cm.createdAt, cm.hasTime),
      type: cm.kind === "transfer" ? labels.boxTransfer : cm.kind === "loan" ? labels.boxLoan : labels.boxLoanReturn,
      desc: cm.description || `${labels.boxLabel(cm.fromBoxId, cm.fromBoxName)} -> ${labels.boxLabel(cm.toBoxId, cm.toBoxName)}`,
      detail: `${labels.boxLabel(cm.fromBoxId, cm.fromBoxName)} -> ${labels.boxLabel(cm.toBoxId, cm.toBoxName)}`,
      amount: `${outgoing ? "-" : "+"} ${money(cm.amountCents)}`,
    });
  }
  items.sort((a, b) => a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt));
  if (!items.length) doc.row([{ text: "-", width: CONTENT_W }]);
  for (const item of items) {
    doc.ensure(26);
    doc.row([
      { text: item.date, width: CONTENT_W * 0.20 },
      { text: item.type, width: CONTENT_W * 0.25 },
      { text: item.desc, width: CONTENT_W * 0.33 },
      { text: item.amount, width: CONTENT_W * 0.22, right: true, bold: true },
    ], 9);
    doc.row([
      { text: "", width: CONTENT_W * 0.20 },
      { text: item.detail, width: CONTENT_W * 0.80 },
    ], 8);
  }
  return doc.finish();
}

