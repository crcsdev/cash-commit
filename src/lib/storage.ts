// Persistencia local (AsyncStorage): sem login STOIC o app funciona
// inteiro so com isto. Com login, o mesmo conteudo sobe como
// data.json pelo sync JSON do stoic-kit (ver src/app/index.tsx).
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  sanitizeCashData,
  sanitizeCategories,
  sanitizeTransactions,
  type CashData,
  type Category,
  type Transaction,
} from "./transactions";

const TRANSACTIONS_KEY = "@cash-commit/transactions:v1";
const CATEGORIES_KEY = "@cash-commit/categories:v1";
const WALLETS_KEY = "@cash-commit/wallets:v1";
const TRANSFERS_KEY = "@cash-commit/transfers:v1";
const ACCOUNTS_KEY = "@cash-commit/accounts:v1";
const METHODS_KEY = "@cash-commit/methods:v1";
const RESET_KEY = "@cash-commit/reset-at:v1";
const CARDS_KEY = "@cash-commit/credit-cards:v1";
const CARD_MOVEMENTS_KEY = "@cash-commit/card-movements:v1";
const OBLIGATIONS_KEY = "@cash-commit/obligations:v1";
const OBLIGATION_MOVEMENTS_KEY = "@cash-commit/obligation-movements:v1";
const BOXES_KEY = "@cash-commit/boxes:v1";
const ACTIVE_BOX_KEY = "@cash-commit/active-box:v1";
const CROSS_MOVEMENTS_KEY = "@cash-commit/cross-movements:v1";
const DELETED_BOXES_KEY = "@cash-commit/deleted-boxes:v1";

export async function loadCashData(): Promise<Required<CashData>> {
  try {
    const [rawTx, rawCat, rawWallets, rawTransfers, rawAccounts, rawMethods, rawReset, rawCards, rawCardMovements, rawObligations, rawObligationMovements, rawBoxes, rawActiveBox, rawCross, rawDeletedBoxes] = await Promise.all([
      AsyncStorage.getItem(TRANSACTIONS_KEY),
      AsyncStorage.getItem(CATEGORIES_KEY),
      AsyncStorage.getItem(WALLETS_KEY),
      AsyncStorage.getItem(TRANSFERS_KEY),
      AsyncStorage.getItem(ACCOUNTS_KEY),
      AsyncStorage.getItem(METHODS_KEY),
      AsyncStorage.getItem(RESET_KEY),
      AsyncStorage.getItem(CARDS_KEY),
      AsyncStorage.getItem(CARD_MOVEMENTS_KEY),
      AsyncStorage.getItem(OBLIGATIONS_KEY),
      AsyncStorage.getItem(OBLIGATION_MOVEMENTS_KEY),
      AsyncStorage.getItem(BOXES_KEY),
      AsyncStorage.getItem(ACTIVE_BOX_KEY),
      AsyncStorage.getItem(CROSS_MOVEMENTS_KEY),
      AsyncStorage.getItem(DELETED_BOXES_KEY),
    ]);
    return sanitizeCashData({
      version: 1,
      transactions: rawTx ? JSON.parse(rawTx) : [],
      categories: rawCat ? JSON.parse(rawCat) : undefined,
      wallets: rawWallets ? JSON.parse(rawWallets) : undefined,
      transfers: rawTransfers ? JSON.parse(rawTransfers) : undefined,
      accounts: rawAccounts ? JSON.parse(rawAccounts) : undefined,
      methods: rawMethods ? JSON.parse(rawMethods) : undefined,
      resetAt: rawReset ? JSON.parse(rawReset) : undefined,
      creditCards: rawCards ? JSON.parse(rawCards) : undefined,
      cardMovements: rawCardMovements ? JSON.parse(rawCardMovements) : undefined,
      obligations: rawObligations ? JSON.parse(rawObligations) : undefined,
      obligationMovements: rawObligationMovements ? JSON.parse(rawObligationMovements) : undefined,
      boxes: rawBoxes ? JSON.parse(rawBoxes) : undefined,
      activeBoxId: rawActiveBox ? JSON.parse(rawActiveBox) : undefined,
      crossMovements: rawCross ? JSON.parse(rawCross) : undefined,
      deletedBoxes: rawDeletedBoxes ? JSON.parse(rawDeletedBoxes) : undefined,
    });
  } catch {
    return sanitizeCashData(null);
  }
}

export async function saveCashData(data: Required<CashData>): Promise<void> {
  const clean = sanitizeCashData(data);
  await AsyncStorage.multiSet([
    [TRANSACTIONS_KEY, JSON.stringify(clean.transactions)],
    [CATEGORIES_KEY, JSON.stringify(clean.categories)],
    [WALLETS_KEY, JSON.stringify(clean.wallets)],
    [TRANSFERS_KEY, JSON.stringify(clean.transfers)],
    [ACCOUNTS_KEY, JSON.stringify(clean.accounts)],
    [METHODS_KEY, JSON.stringify(clean.methods)],
    [RESET_KEY, JSON.stringify(clean.resetAt)],
    [CARDS_KEY, JSON.stringify(clean.creditCards)],
    [CARD_MOVEMENTS_KEY, JSON.stringify(clean.cardMovements)],
    [OBLIGATIONS_KEY, JSON.stringify(clean.obligations)],
    [OBLIGATION_MOVEMENTS_KEY, JSON.stringify(clean.obligationMovements)],
    [BOXES_KEY, JSON.stringify(clean.boxes)],
    [ACTIVE_BOX_KEY, JSON.stringify(clean.activeBoxId)],
    [CROSS_MOVEMENTS_KEY, JSON.stringify(clean.crossMovements)],
    [DELETED_BOXES_KEY, JSON.stringify(clean.deletedBoxes)],
  ]).catch(() => {});
}

export async function loadTransactions(): Promise<Transaction[]> {
  return (await loadCashData()).transactions;
}

export async function saveTransactions(
  transactions: readonly Transaction[],
): Promise<void> {
  await AsyncStorage.setItem(
    TRANSACTIONS_KEY,
    JSON.stringify(sanitizeTransactions(transactions)),
  ).catch(() => {});
}

export async function loadCategories(): Promise<Category[]> {
  try {
    const raw = await AsyncStorage.getItem(CATEGORIES_KEY);
    return sanitizeCategories(raw ? JSON.parse(raw) : undefined);
  } catch {
    return sanitizeCategories(undefined);
  }
}
