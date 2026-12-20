// PT/EN seguindo o aparelho, com troca manual salva no aparelho
// (padrao dos outros apps: sistema por padrao, manual vence).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { pageLanguage, syncWebHead } from "./seo-head";
import { Platform } from "react-native";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CategoryId } from "./transactions";

export type Language = "pt" | "en";
export type LanguagePreference = "system" | Language;

const PREF_KEY = "@cash-commit/language_preference";

const pt = {
  subtitle: "comite cada movimentacao",
  menu: "menu",
  close: "fechar",
  currentBalance: "saldo atual",
  monthBalance: "saldo do mes",
  previousMonth: "mes anterior",
  nextMonth: "mes seguinte",
  chartTitle: "ultimos 6 meses",
  byCategory: "por categoria",
  monthTransactions: "movimentacoes do mes",
  emptyMonth: "nenhuma movimentacao neste mes.",
  monthIn: "entradas",
  monthOut: "saidas",
  recent: "movimentacoes recentes",
  empty: "nenhuma movimentacao ainda. toque no + para comitar a primeira.",
  newTransaction: "nova movimentacao",
  amount: "valor",
  amountPlaceholder: "0,00",
  typeIn: "entrada",
  typeOut: "saida",
  description: "descricao",
  descriptionPlaceholder: "ex.: mercado, salario...",
  category: "categoria",
  save: "comitar",
  cancel: "cancelar",
  invalidAmount: "digite um valor valido, maior que zero.",
  delete: "apagar",
  theme: "tema",
  themeLight: "claro",
  themeDark: "escuro",
  language: "idioma",
  languageSystem: "aparelho",
  chatUnread: "{count} mensagens não lidas",
  syncNow: "sincronizar agora",
  syncSignedOut: "sem login: tudo fica so neste aparelho",
  syncSynced: "sincronizado com o STOIC",
  syncPending: "pendente de sincronizar",
  syncSaving: "sincronizando...",
  syncError: "nao deu para sincronizar agora (tenta de novo depois)",
  conflictTitle: "dados mais novos de outro aparelho",
  conflictBody:
    "o servidor tem movimentacoes mais novas, salvas de outro aparelho. carregar elas (substitui as deste aparelho) ou manter as daqui?",
  conflictLoad: "carregar do servidor",
  conflictKeep: "manter as minhas",
  stoicDescription:
    "com a conta STOIC, suas movimentacoes sincronizam entre aparelhos (data.json na pasta cash-commit da sua conta). sem login, tudo funciona so neste aparelho.",
  categories: {
    salary: "salario",
    food: "comida",
    transport: "transporte",
    housing: "moradia",
    health: "saude",
    leisure: "lazer",
    shopping: "compras",
    other: "outro",
  } satisfies Record<CategoryId, string>,
};

export type Strings = typeof pt;

const en: Strings = {
  subtitle: "commit every transaction",
  menu: "menu",
  close: "close",
  currentBalance: "current balance",
  monthBalance: "month balance",
  previousMonth: "previous month",
  nextMonth: "next month",
  chartTitle: "last 6 months",
  byCategory: "by category",
  monthTransactions: "transactions this month",
  emptyMonth: "no transactions this month.",
  monthIn: "in",
  monthOut: "out",
  recent: "recent transactions",
  empty: "no transactions yet. tap + to commit the first one.",
  newTransaction: "new transaction",
  amount: "amount",
  amountPlaceholder: "0.00",
  typeIn: "in",
  typeOut: "out",
  description: "description",
  descriptionPlaceholder: "e.g. groceries, salary...",
  category: "category",
  save: "commit",
  cancel: "cancel",
  invalidAmount: "enter a valid amount, greater than zero.",
  delete: "delete",
  theme: "theme",
  themeLight: "light",
  themeDark: "dark",
  language: "language",
  languageSystem: "device",
  chatUnread: "{count} unread messages",
  syncNow: "sync now",
  syncSignedOut: "signed out: everything stays on this device",
  syncSynced: "synced with STOIC",
  syncPending: "waiting to sync",
  syncSaving: "syncing...",
  syncError: "could not sync now (will retry later)",
  conflictTitle: "newer data from another device",
  conflictBody:
    "the server has newer transactions, saved from another device. load them (replaces this device's) or keep yours?",
  conflictLoad: "load from server",
  conflictKeep: "keep mine",
  stoicDescription:
    "with a STOIC account, your transactions sync between devices (data.json in the cash-commit folder of your account). signed out, everything works on this device only.",
  categories: {
    salary: "salary",
    food: "food",
    transport: "transport",
    housing: "housing",
    health: "health",
    leisure: "leisure",
    shopping: "shopping",
    other: "other",
  },
};

function deviceLanguage(): Language {
  try {
    const locale =
      typeof navigator !== "undefined" && navigator.language
        ? navigator.language
        : Intl.DateTimeFormat().resolvedOptions().locale;
    return locale.toLowerCase().startsWith("pt") ? "pt" : "en";
  } catch {
    return "en";
  }
}

type I18nValue = {
  language: Language;
  preference: LanguagePreference;
  t: Strings;
  setPreference: (pref: LanguagePreference) => void;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] =
    useState<LanguagePreference>("system");
  // Comeca em ingles (igual ao HTML estatico) e ajusta ao montar,
  // para nao brigar com a hidratacao da web.
  const [systemLanguage, setSystemLanguage] = useState<Language>("en");
  const [langResolved, setLangResolved] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(PREF_KEY)
      .then((saved) => {
        if (saved === "pt" || saved === "en" || saved === "system") {
          // Preferencia salva vence a URL (system segue o aparelho).
          setPreferenceState(saved);
          if (saved === "system") setSystemLanguage(deviceLanguage());
        } else {
          // Sem preferencia salva vale a pagina pre-renderizada
          // (/ pt, /en/ en); fora da web, o aparelho.
          setSystemLanguage((pageLanguage() as Language | null) ?? deviceLanguage());
        }
      })
      .catch(() => setSystemLanguage(deviceLanguage()))
      .finally(() => setLangResolved(true));
  }, []);

  const language: Language =
    preference === "system" ? systemLanguage : preference;

  // Mantem <html lang> igual ao idioma do app na web: com lang divergente
  // o Chrome oferece traduzir pagina ja no idioma do navegador. So apos
  // resolver a preferencia salva, para nao desfazer o langBoot da pintura.
  useEffect(() => {
    if (langResolved && Platform.OS === "web" && typeof document !== "undefined") {
      syncWebHead(language);
    }
  }, [language, langResolved]);

  const value = useMemo<I18nValue>(
    () => ({
      language,
      preference,
      t: language === "pt" ? pt : en,
      setPreference: (pref) => {
        setPreferenceState(pref);
        setLangResolved(true);
        AsyncStorage.setItem(PREF_KEY, pref).catch(() => {});
      },
    }),
    [language, preference],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n: envolva o app com <I18nProvider>.");
  return ctx;
}
