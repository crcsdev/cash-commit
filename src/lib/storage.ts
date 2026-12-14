// Persistencia local (AsyncStorage): sem login STOIC o app funciona
// inteiro so com isto. Com login, o mesmo conteudo sobe como
// data.json pelo sync JSON do stoic-kit (ver src/app/index.tsx).
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  sanitizeTransactions,
  type CashData,
  type Transaction,
} from "./transactions";

const TRANSACTIONS_KEY = "@cash-commit/transactions:v1";

export async function loadTransactions(): Promise<Transaction[]> {
  try {
    const raw = await AsyncStorage.getItem(TRANSACTIONS_KEY);
    if (!raw) return [];
    return sanitizeTransactions(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function saveTransactions(
  transactions: readonly Transaction[],
): Promise<void> {
  await AsyncStorage.setItem(
    TRANSACTIONS_KEY,
    JSON.stringify(transactions),
  ).catch(() => {});
}

export async function loadCashData(): Promise<CashData> {
  return { version: 1, transactions: await loadTransactions() };
}
