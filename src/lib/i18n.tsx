// 7 idiomas do HIDRATE.SE (pt/en/es/de/it/ja/he) seguindo o
// aparelho, com troca manual salva no aparelho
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
import type { BuiltinCategoryId } from "./transactions";

export type Language = "pt" | "en" | "es" | "de" | "it" | "ja" | "he";

export const LANGUAGES: Language[] = [
  "pt", "en", "es", "de", "it", "ja", "he",
];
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
  categoriesManage: "categorias",
  newCategory: "nova categoria",
  categoryName: "nome da categoria",
  create: "criar",
  edit: "editar",
  saveCategory: "salvar",
  moveUp: "subir",
  moveDown: "descer",
  deleteCategory: "excluir categoria",
  deleteCategoryBody: "{count} movimentacoes vao para a categoria escolhida. nenhuma movimentacao e apagada.",
  moveTo: "mover para",
  confirmDelete: "excluir",
  protectedCategory: "categoria padrao, nao pode ser excluida",
  categoryExists: "ja existe uma categoria com esse nome.",
  invalidCategory: "digite um nome para a categoria.",
  categoryCount: "{count} movimentacoes",
  balanceLssrt: "saldo LSSRT",
  balanceLoading: "carregando...",
  balanceError: "nao deu para carregar",
  signOut: "sair da conta",
  feedback: "feedback",
  categories: {
    salary: "salario",
    food: "comida",
    transport: "transporte",
    housing: "moradia",
    health: "saude",
    leisure: "lazer",
    shopping: "compras",
    other: "outro",
  } satisfies Record<BuiltinCategoryId, string>,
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
  categoriesManage: "categories",
  newCategory: "new category",
  categoryName: "category name",
  create: "create",
  edit: "edit",
  saveCategory: "save",
  moveUp: "move up",
  moveDown: "move down",
  deleteCategory: "delete category",
  deleteCategoryBody: "{count} transactions move to the chosen category. no transaction is deleted.",
  moveTo: "move to",
  confirmDelete: "delete",
  protectedCategory: "default category, cannot be deleted",
  categoryExists: "a category with that name already exists.",
  invalidCategory: "enter a category name.",
  categoryCount: "{count} transactions",
  balanceLssrt: "LSSRT balance",
  balanceLoading: "loading...",
  balanceError: "could not load",
  signOut: "sign out",
  feedback: "feedback",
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

const es: Strings = {
  subtitle: "haz commit de cada movimiento",
  menu: "menú",
  close: "cerrar",
  currentBalance: "saldo actual",
  monthBalance: "saldo del mes",
  previousMonth: "mes anterior",
  nextMonth: "mes siguiente",
  chartTitle: "últimos 6 meses",
  byCategory: "por categoría",
  monthTransactions: "movimientos del mes",
  emptyMonth: "ningún movimiento este mes.",
  monthIn: "entradas",
  monthOut: "salidas",
  recent: "movimientos recientes",
  empty: "aún no hay movimientos. toca + para hacer commit del primero.",
  newTransaction: "nuevo movimiento",
  amount: "valor",
  amountPlaceholder: "0,00",
  typeIn: "entrada",
  typeOut: "salida",
  description: "descripción",
  descriptionPlaceholder: "ej.: mercado, salario...",
  category: "categoría",
  save: "commit",
  cancel: "cancelar",
  invalidAmount: "escribe un valor válido, mayor que cero.",
  delete: "borrar",
  theme: "tema",
  themeLight: "claro",
  themeDark: "oscuro",
  language: "idioma",
  languageSystem: "dispositivo",
  chatUnread: "{count} mensajes no leídos",
  syncNow: "sincronizar ahora",
  syncSignedOut: "sin sesión: todo queda solo en este dispositivo",
  syncSynced: "sincronizado con STOIC",
  syncPending: "pendiente de sincronizar",
  syncSaving: "sincronizando...",
  syncError: "no se pudo sincronizar ahora (se reintentará después)",
  conflictTitle: "datos más nuevos de otro dispositivo",
  conflictBody:
    "el servidor tiene movimientos más nuevos, guardados desde otro dispositivo. ¿cargarlos (reemplaza los de este dispositivo) o mantener los de aquí?",
  conflictLoad: "cargar del servidor",
  conflictKeep: "mantener los míos",
  stoicDescription:
    "con la cuenta STOIC, tus movimientos se sincronizan entre dispositivos (data.json en la carpeta cash-commit de tu cuenta). sin sesión, todo funciona solo en este dispositivo.",
  categoriesManage: "categorías",
  newCategory: "nueva categoría",
  categoryName: "nombre de la categoría",
  create: "crear",
  edit: "editar",
  saveCategory: "guardar",
  moveUp: "subir",
  moveDown: "bajar",
  deleteCategory: "eliminar categoría",
  deleteCategoryBody: "{count} movimientos pasan a la categoría elegida. ningún movimiento se borra.",
  moveTo: "mover a",
  confirmDelete: "eliminar",
  protectedCategory: "categoría predeterminada, no se puede eliminar",
  categoryExists: "ya existe una categoría con ese nombre.",
  invalidCategory: "escribe un nombre para la categoría.",
  categoryCount: "{count} movimientos",
  balanceLssrt: "saldo LSSRT",
  balanceLoading: "cargando...",
  balanceError: "no se pudo cargar",
  signOut: "cerrar sesión",
  feedback: "feedback",
  categories: {
    salary: "salario",
    food: "comida",
    transport: "transporte",
    housing: "vivienda",
    health: "salud",
    leisure: "ocio",
    shopping: "compras",
    other: "otro",
  },
};

const de: Strings = {
  subtitle: "committe jede Transaktion",
  menu: "Menü",
  close: "schließen",
  currentBalance: "aktueller Saldo",
  monthBalance: "Monatssaldo",
  previousMonth: "vorheriger Monat",
  nextMonth: "nächster Monat",
  chartTitle: "letzte 6 Monate",
  byCategory: "nach Kategorie",
  monthTransactions: "Transaktionen dieses Monats",
  emptyMonth: "keine Transaktionen in diesem Monat.",
  monthIn: "Einnahmen",
  monthOut: "Ausgaben",
  recent: "letzte Transaktionen",
  empty: "noch keine Transaktionen. tippe auf +, um die erste zu committen.",
  newTransaction: "neue Transaktion",
  amount: "Betrag",
  amountPlaceholder: "0,00",
  typeIn: "Einnahme",
  typeOut: "Ausgabe",
  description: "Beschreibung",
  descriptionPlaceholder: "z. B. Markt, Gehalt...",
  category: "Kategorie",
  save: "committen",
  cancel: "abbrechen",
  invalidAmount: "gib einen gültigen Betrag über null ein.",
  delete: "löschen",
  theme: "Design",
  themeLight: "hell",
  themeDark: "dunkel",
  language: "Sprache",
  languageSystem: "Gerät",
  chatUnread: "{count} ungelesene Nachrichten",
  syncNow: "jetzt synchronisieren",
  syncSignedOut: "nicht angemeldet: alles bleibt auf diesem Gerät",
  syncSynced: "mit STOIC synchronisiert",
  syncPending: "warten auf Synchronisierung",
  syncSaving: "synchronisieren...",
  syncError: "jetzt keine Synchronisierung möglich (später erneut)",
  conflictTitle: "neuere Daten von einem anderen Gerät",
  conflictBody:
    "der Server hat neuere Transaktionen von einem anderen Gerät. laden (ersetzt die dieses Geräts) oder diese behalten?",
  conflictLoad: "vom Server laden",
  conflictKeep: "meine behalten",
  stoicDescription:
    "mit einem STOIC-Konto synchronisieren sich deine Transaktionen zwischen Geräten (data.json im Ordner cash-commit deines Kontos). ohne Anmeldung funktioniert alles nur auf diesem Gerät.",
  categoriesManage: "Kategorien",
  newCategory: "neue Kategorie",
  categoryName: "Name der Kategorie",
  create: "erstellen",
  edit: "bearbeiten",
  saveCategory: "speichern",
  moveUp: "nach oben",
  moveDown: "nach unten",
  deleteCategory: "Kategorie löschen",
  deleteCategoryBody: "{count} Buchungen wechseln in die gewählte Kategorie. Keine Buchung wird gelöscht.",
  moveTo: "verschieben nach",
  confirmDelete: "löschen",
  protectedCategory: "Standardkategorie, kann nicht gelöscht werden",
  categoryExists: "Eine Kategorie mit diesem Namen gibt es schon.",
  invalidCategory: "Gib einen Namen für die Kategorie ein.",
  categoryCount: "{count} Buchungen",
  balanceLssrt: "LSSRT-Guthaben",
  balanceLoading: "lädt...",
  balanceError: "konnte nicht laden",
  signOut: "abmelden",
  feedback: "Feedback",
  categories: {
    salary: "Gehalt",
    food: "Essen",
    transport: "Transport",
    housing: "Wohnen",
    health: "Gesundheit",
    leisure: "Freizeit",
    shopping: "Einkäufe",
    other: "sonstiges",
  },
};

const it: Strings = {
  subtitle: "fai commit di ogni movimento",
  menu: "menu",
  close: "chiudi",
  currentBalance: "saldo attuale",
  monthBalance: "saldo del mese",
  previousMonth: "mese precedente",
  nextMonth: "mese successivo",
  chartTitle: "ultimi 6 mesi",
  byCategory: "per categoria",
  monthTransactions: "movimenti del mese",
  emptyMonth: "nessun movimento questo mese.",
  monthIn: "entrate",
  monthOut: "uscite",
  recent: "movimenti recenti",
  empty: "nessun movimento ancora. tocca + per fare commit del primo.",
  newTransaction: "nuovo movimento",
  amount: "importo",
  amountPlaceholder: "0,00",
  typeIn: "entrata",
  typeOut: "uscita",
  description: "descrizione",
  descriptionPlaceholder: "es.: mercato, stipendio...",
  category: "categoria",
  save: "commit",
  cancel: "annulla",
  invalidAmount: "inserisci un importo valido, maggiore di zero.",
  delete: "elimina",
  theme: "tema",
  themeLight: "chiaro",
  themeDark: "scuro",
  language: "lingua",
  languageSystem: "dispositivo",
  chatUnread: "{count} messaggi non letti",
  syncNow: "sincronizza ora",
  syncSignedOut: "senza accesso: tutto resta solo su questo dispositivo",
  syncSynced: "sincronizzato con STOIC",
  syncPending: "in attesa di sincronizzazione",
  syncSaving: "sincronizzazione...",
  syncError: "impossibile sincronizzare ora (riproverà dopo)",
  conflictTitle: "dati più nuovi da un altro dispositivo",
  conflictBody:
    "il server ha movimenti più nuovi, salvati da un altro dispositivo. caricarli (sostituisce quelli di questo dispositivo) o tenere questi?",
  conflictLoad: "carica dal server",
  conflictKeep: "tieni i miei",
  stoicDescription:
    "con l'account STOIC, i tuoi movimenti si sincronizzano tra dispositivi (data.json nella cartella cash-commit del tuo account). senza accesso, tutto funziona solo su questo dispositivo.",
  categoriesManage: "categorie",
  newCategory: "nuova categoria",
  categoryName: "nome della categoria",
  create: "crea",
  edit: "modifica",
  saveCategory: "salva",
  moveUp: "sposta su",
  moveDown: "sposta giù",
  deleteCategory: "elimina categoria",
  deleteCategoryBody: "{count} movimenti passano alla categoria scelta. nessun movimento viene cancellato.",
  moveTo: "sposta in",
  confirmDelete: "elimina",
  protectedCategory: "categoria predefinita, non si può eliminare",
  categoryExists: "esiste già una categoria con quel nome.",
  invalidCategory: "scrivi un nome per la categoria.",
  categoryCount: "{count} movimenti",
  balanceLssrt: "saldo LSSRT",
  balanceLoading: "caricamento...",
  balanceError: "impossibile caricare",
  signOut: "esci",
  feedback: "feedback",
  categories: {
    salary: "stipendio",
    food: "cibo",
    transport: "trasporti",
    housing: "casa",
    health: "salute",
    leisure: "tempo libero",
    shopping: "acquisti",
    other: "altro",
  },
};

const ja: Strings = {
  subtitle: "すべての取引をコミット",
  menu: "メニュー",
  close: "閉じる",
  currentBalance: "現在の残高",
  monthBalance: "今月の残高",
  previousMonth: "前月",
  nextMonth: "翌月",
  chartTitle: "過去6か月",
  byCategory: "カテゴリ別",
  monthTransactions: "今月の取引",
  emptyMonth: "今月の取引はありません。",
  monthIn: "収入",
  monthOut: "支出",
  recent: "最近の取引",
  empty: "まだ取引がありません。+をタップして最初のものをコミットしてください。",
  newTransaction: "新しい取引",
  amount: "金額",
  amountPlaceholder: "0.00",
  typeIn: "収入",
  typeOut: "支出",
  description: "説明",
  descriptionPlaceholder: "例：市場、給料...",
  category: "カテゴリ",
  save: "コミット",
  cancel: "キャンセル",
  invalidAmount: "0より大きい有効な金額を入力してください。",
  delete: "削除",
  theme: "テーマ",
  themeLight: "ライト",
  themeDark: "ダーク",
  language: "言語",
  languageSystem: "デバイス",
  chatUnread: "未読メッセージ{count}件",
  syncNow: "今すぐ同期",
  syncSignedOut: "ログアウト中：すべてこのデバイスのみ",
  syncSynced: "STOICと同期済み",
  syncPending: "同期待ち",
  syncSaving: "同期中...",
  syncError: "今は同期できません（後で再試行します）",
  conflictTitle: "別のデバイスに新しいデータがあります",
  conflictBody:
    "サーバーには別のデバイスから保存された新しい取引があります。読み込みますか（このデバイスのものを置き換えます）、それともこちらを保持しますか？",
  conflictLoad: "サーバーから読み込む",
  conflictKeep: "自分のものを保持",
  stoicDescription:
    "STOICアカウントを使うと、取引がデバイス間で同期されます（アカウントのcash-commitフォルダのdata.json）。ログアウト時はこのデバイスのみで動作します。",
  categoriesManage: "カテゴリ",
  newCategory: "新しいカテゴリ",
  categoryName: "カテゴリ名",
  create: "作成",
  edit: "編集",
  saveCategory: "保存",
  moveUp: "上へ",
  moveDown: "下へ",
  deleteCategory: "カテゴリを削除",
  deleteCategoryBody: "{count}件の取引は選んだカテゴリへ移動します。取引は削除されません。",
  moveTo: "移動先",
  confirmDelete: "削除",
  protectedCategory: "既定のカテゴリのため削除できません",
  categoryExists: "その名前のカテゴリはすでにあります。",
  invalidCategory: "カテゴリ名を入力してください。",
  categoryCount: "{count}件の取引",
  balanceLssrt: "LSSRT残高",
  balanceLoading: "読み込み中...",
  balanceError: "読み込めませんでした",
  signOut: "ログアウト",
  feedback: "フィードバック",
  categories: {
    salary: "給料",
    food: "食事",
    transport: "交通",
    housing: "住居",
    health: "健康",
    leisure: "レジャー",
    shopping: "買い物",
    other: "その他",
  },
};

const he: Strings = {
  subtitle: "עשה קומיט לכל תנועה",
  menu: "תפריט",
  close: "סגור",
  currentBalance: "יתרה נוכחית",
  monthBalance: "יתרת החודש",
  previousMonth: "חודש קודם",
  nextMonth: "חודש הבא",
  chartTitle: "6 החודשים האחרונים",
  byCategory: "לפי קטגוריה",
  monthTransactions: "תנועות החודש",
  emptyMonth: "אין תנועות החודש.",
  monthIn: "הכנסות",
  monthOut: "הוצאות",
  recent: "תנועות אחרונות",
  empty: "אין תנועות עדיין. הקש על + כדי לעשות קומיט לראשונה.",
  newTransaction: "תנועה חדשה",
  amount: "סכום",
  amountPlaceholder: "0.00",
  typeIn: "הכנסה",
  typeOut: "הוצאה",
  description: "תיאור",
  descriptionPlaceholder: "למשל: שוק, משכורת...",
  category: "קטגוריה",
  save: "קומיט",
  cancel: "ביטול",
  invalidAmount: "הזן סכום תקין, גדול מאפס.",
  delete: "מחק",
  theme: "ערכת נושא",
  themeLight: "בהיר",
  themeDark: "כהה",
  language: "שפה",
  languageSystem: "מכשיר",
  chatUnread: "{count} הודעות שלא נקראו",
  syncNow: "סנכרן עכשיו",
  syncSignedOut: "מנותק: הכול נשאר רק במכשיר הזה",
  syncSynced: "מסונכרן עם STOIC",
  syncPending: "ממתין לסנכרון",
  syncSaving: "מסנכרן...",
  syncError: "לא ניתן לסנכרן כעת (ינסה שוב אחר כך)",
  conflictTitle: "נתונים חדשים יותר ממכשיר אחר",
  conflictBody:
    "בשרת יש תנועות חדשות יותר, שנשמרו ממכשיר אחר. לטעון אותן (מחליף את של המכשיר הזה) או לשמור את אלה?",
  conflictLoad: "טען מהשרת",
  conflictKeep: "שמור את שלי",
  stoicDescription:
    "עם חשבון STOIC, התנועות שלך מסתנכרנות בין מכשירים (data.json בתיקיית cash-commit של החשבון שלך). בלי התחברות, הכול עובד רק במכשיר הזה.",
  categoriesManage: "קטגוריות",
  newCategory: "קטגוריה חדשה",
  categoryName: "שם הקטגוריה",
  create: "יצירה",
  edit: "עריכה",
  saveCategory: "שמירה",
  moveUp: "העברה למעלה",
  moveDown: "העברה למטה",
  deleteCategory: "מחיקת קטגוריה",
  deleteCategoryBody: "{count} תנועות יעברו לקטגוריה שנבחרה. שום תנועה לא נמחקת.",
  moveTo: "העברה אל",
  confirmDelete: "מחיקה",
  protectedCategory: "קטגוריית ברירת מחדל, אי אפשר למחוק",
  categoryExists: "כבר קיימת קטגוריה בשם הזה.",
  invalidCategory: "יש להזין שם לקטגוריה.",
  categoryCount: "{count} תנועות",
  balanceLssrt: "יתרת LSSRT",
  balanceLoading: "טוען...",
  balanceError: "לא ניתן לטעון",
  signOut: "יציאה מהחשבון",
  feedback: "משוב",
  categories: {
    salary: "משכורת",
    food: "אוכל",
    transport: "תחבורה",
    housing: "דיור",
    health: "בריאות",
    leisure: "פנאי",
    shopping: "קניות",
    other: "אחר",
  },
};

export const STRINGS: Record<Language, Strings> = { pt, en, es, de, it, ja, he };

function deviceLanguage(): Language {
  try {
    const locale =
      typeof navigator !== "undefined" && navigator.language
        ? navigator.language
        : Intl.DateTimeFormat().resolvedOptions().locale;
    const base = locale.toLowerCase().split("-")[0] as Language;
    return LANGUAGES.includes(base) ? base : "en";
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
        if (
          saved === "system" ||
          (saved !== null && LANGUAGES.includes(saved as Language))
        ) {
          // Preferencia salva vence a URL (system segue o aparelho).
          setPreferenceState(saved as LanguagePreference);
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
      t: STRINGS[language],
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
