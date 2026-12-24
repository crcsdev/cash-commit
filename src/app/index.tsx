// Tela inicial do Cash Commit: saldo atual, balanco do mes com
// navegacao entre meses, grafico de barras dos ultimos 6 meses,
// balanco por categoria e botoes de extrato e "+" (comitar
// movimentacao: valor, entrada/saida, descricao, categoria).
// A inicial e fixa, sem rolagem da pagina; o extrato completo
// (movimentacoes do mes, filtros, editar/excluir/historico) mora
// em tela propria, aberta pelo botao Extrato.
//
// Dados: AsyncStorage sempre (sem login funciona local). Com login
// STOIC, o sync JSON do stoic-kit sobe o mesmo conteudo como
// data.json na conta; servidor mais novo de outro aparelho vira
// aviso de conflito aqui, nunca sobrescreve em silencio.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  StoicAccount,
  StoicFeedback,
  StoicProfile,
  useStoic,
  StoicName,
  useStoicData,
  useStoicTheme,
  type ThemeColors,
  type WalletSummary,
} from "stoic-kit";
import { STRINGS, useI18n, type LanguagePreference } from "../lib/i18n";
import { HTML_LANG } from "../lib/seo-head";
import { loadCashData, saveCashData } from "../lib/storage";
import {
  accountBalances,
  addCrossMovement,
  addObligationMovement,
  allBoxesSummary,
  boxContentFor,
  boxNameTaken,
  boxSummaries,
  buildCashPdf,
  buildPeriodExportCsv,
  createBox,
  crossLoanOutstandingCents,
  deleteBox,
  deleteCrossMovement,
  editCrossMovement,
  makeCrossMovement,
  renameBox,
  setBoxArchived,
  switchBox,
  cardNameTaken,
  cashSummary,
  convertMethodToCreditCard,
  creditCardSummary,
  deleteCreditCard,
  editCardMovement,
  categoryNameTaken,
  categorySpendShares,
  categoryTotals,
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORY_ID,
  DEFAULT_ACCOUNTS,
  DEFAULT_METHODS,
  DEFAULT_WALLETS,
  DEFAULT_WALLET_ID,
  deleteAccount,
  deleteCategory,
  deleteObligation,
  deleteObligationMovement,
  deleteMethod,
  editObligation,
  editObligationMovement,
  editTransaction,
  editTransfer,
  isBuiltinCategoryId,
  isBuiltinWalletId,
  makeAccount,
  makeCardMovement,
  makeCategory,
  makeCreditCard,
  makeMethod,
  makeObligation,
  makeTransfer,
  methodNameTaken,
  moveCategory,
  moveCreditCard,
  moveMethod,
  moveWallet,
  formatMoney,
  makeTransaction,
  mergeRevisionHistories,
  monthlySeries,
  obligationMovementEffectCents,
  obligationMovementFits,
  obligationPrincipalEffectCents,
  obligationSummaries,
  monthTotals,
  parseAmountToCents,
  parseSignedAmountToCents,
  renameCategory,
  renameMethod,
  renameWallet,
  resetCashData,
  sanitizeCashData,
  setMethodAccount,
  setMethodArchived,
  setWalletArchived,
  setWalletOpeningBalance,
  sortTransactions,
  totalCashBalanceCents,
  updateCreditCard,
  transactionsInMonth,
  transfersInMonth,
  walletNameTaken,
  type Account,
  type CashBox,
  type CashData,
  type CounterpartyKind,
  type CrossBoxKind,
  type CrossBoxMovement,
  type DeletedBox,
  type Category,
  type CardMovement,
  type CardReserveMode,
  type CategoryId,
  type CreditCard,
  type Obligation,
  type ObligationKind,
  type ObligationMovement,
  type ObligationMovementKind,
  type PaymentMethod,
  type Transaction,
  type TransactionType,
  type Transfer,
  type Wallet,
  type WalletId,
} from "../lib/transactions";

type OpenModal = "commit" | "menu" | "categories" | "wallets" | "reset" | "history" | "export" | "people" | "peopleMovement" | "boxes" | "cross" | null;
type EditingItem = { kind: "tx" | "transfer" | "cardmv" | "obligation" | "obmv" | "cross"; id: string } | null;

// Data/hora locais em texto AAAA-MM-DD e HH:MM (fuso do aparelho).
const pad2 = (n: number) => String(n).padStart(2, "0");
const localDateText = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const localTimeText = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
// Hora vazia = sem hora registrada: meio-dia local, neutro na ordenação do dia.
function parseDateTimeText(
  dateText: string,
  timeText: string,
): { iso: string; hasTime: boolean } | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  if (!dm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  let hour = 12;
  let minute = 0;
  let hasTime = false;
  const cleanTime = timeText.trim();
  if (cleanTime) {
    const tm = /^(\d{1,2}):(\d{2})$/.exec(cleanTime);
    if (!tm) return null;
    hour = Number(tm[1]);
    minute = Number(tm[2]);
    if (hour > 23 || minute > 59) return null;
    hasTime = true;
  }
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return { iso: date.toISOString(), hasTime };
}
type CommitMode = TransactionType | "transfer";

// Feedback de clique padrao da casa: hover simples com mouse e
// destaque momentaneo no toque/teclado, sem nada ficar marcado
// depois de soltar (o estado vem do proprio Pressable).
function FeedbackPressable({
  style,
  disabled,
  ...props
}: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      {...props}
      // Dica (tooltip) no web com o nome da funcao, igual ao rotulo
      // acessivel: icone sem texto continua se explicando.
      {...(props.accessibilityLabel
        ? ({ title: props.accessibilityLabel } as object)
        : {})}
      disabled={disabled}
      style={(state) => [
        style,
        !disabled &&
          (state.pressed ||
            (state as { hovered?: boolean }).hovered) && { opacity: 0.72 },
        disabled && { opacity: 0.35 },
      ]}
    />
  );
}

// Icones das funcoes no lugar dos nomes (regra do Caio): menu
// hamburguer, editar lapis, excluir lixeira e assim por diante.
// Desenhados com formas na identidade monocromatica do app, sem
// emoji e sem fonte de icones. Caixa fixa de 24x24 e o botao
// centra o icone horizontal e verticalmente (alignItems +
// justifyContent center nos estilos iconBtn/iconBtnSmall/
// iconBtnWide). O nome da funcao fica no rotulo acessivel e na
// dica (title) no web, no idioma da tela.
type ActionIconName =
  | "menu" | "edit" | "trash" | "history" | "plus" | "close"
  | "chevronLeft" | "chevronRight" | "chevronUp" | "chevronDown"
  | "archive" | "unarchive" | "sync" | "signOut" | "download"
  | "settings" | "check" | "statement" | "filter";

function ActionIcon({
  name,
  color,
  size = 22,
}: {
  name: ActionIconName;
  color: string;
  size?: number;
}) {
  const bar = (style: ViewStyle) => (
    <View style={[{ position: "absolute", backgroundColor: color }, style]} />
  );
  const frame = (style: ViewStyle) => (
    <View
      style={[
        { position: "absolute", borderWidth: 2, borderColor: color },
        style,
      ]}
    />
  );
  const shapes: Record<ActionIconName, React.ReactNode> = {
    menu: (<>
      {bar({ left: 3, top: 5, width: 18, height: 2 })}
      {bar({ left: 3, top: 11, width: 18, height: 2 })}
      {bar({ left: 3, top: 17, width: 18, height: 2 })}
    </>),
    close: (<>
      {bar({ left: 3, top: 11, width: 18, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 3, top: 11, width: 18, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    plus: (<>
      {bar({ left: 11, top: 4, width: 2, height: 16 })}
      {bar({ left: 4, top: 11, width: 16, height: 2 })}
    </>),
    chevronLeft: (<>
      {bar({ left: 6, top: 7, width: 12, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 6, top: 15, width: 12, height: 2, transform: [{ rotate: "45deg" }] })}
    </>),
    chevronRight: (<>
      {bar({ left: 6, top: 7, width: 12, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 6, top: 15, width: 12, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    chevronUp: (<>
      {bar({ left: 4, top: 11, width: 10, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 10, top: 11, width: 10, height: 2, transform: [{ rotate: "45deg" }] })}
    </>),
    chevronDown: (<>
      {bar({ left: 4, top: 11, width: 10, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 10, top: 11, width: 10, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    edit: (<>
      {frame({ left: 4, top: 9, width: 17, height: 6, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 2, top: 18, width: 5, height: 5, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 15, top: 2, width: 6, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    trash: (<>
      {bar({ left: 9, top: 2, width: 6, height: 2 })}
      {bar({ left: 3, top: 5, width: 18, height: 2 })}
      {frame({ left: 5, top: 8, width: 14, height: 14, borderTopWidth: 0 })}
      {bar({ left: 9, top: 11, width: 2, height: 8 })}
      {bar({ left: 13, top: 11, width: 2, height: 8 })}
    </>),
    history: (<>
      {frame({ left: 3, top: 3, width: 18, height: 18, borderRadius: 9 })}
      {bar({ left: 11, top: 7, width: 2, height: 6 })}
      {bar({ left: 11, top: 11, width: 6, height: 2 })}
      {bar({ left: 1, top: 4, width: 6, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    archive: (<>
      {frame({ left: 3, top: 5, width: 18, height: 5 })}
      {frame({ left: 5, top: 10, width: 14, height: 11, borderTopWidth: 0 })}
      {bar({ left: 9, top: 14, width: 6, height: 2 })}
    </>),
    unarchive: (<>
      {frame({ left: 3, top: 5, width: 18, height: 5 })}
      {frame({ left: 5, top: 10, width: 14, height: 11, borderTopWidth: 0 })}
      {bar({ left: 11, top: 12, width: 2, height: 7 })}
      {bar({ left: 7, top: 12, width: 7, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 10, top: 12, width: 7, height: 2, transform: [{ rotate: "45deg" }] })}
    </>),
    sync: (<>
      {frame({
        left: 4, top: 4, width: 16, height: 16, borderRadius: 8,
        borderTopColor: "transparent", transform: [{ rotate: "45deg" }],
      })}
      {bar({ left: 15, top: 2, width: 7, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 18, top: 5, width: 2, height: 7, transform: [{ rotate: "45deg" }] })}
    </>),
    signOut: (<>
      {frame({ left: 3, top: 3, width: 11, height: 18, borderRightWidth: 0 })}
      {bar({ left: 9, top: 11, width: 11, height: 2 })}
      {bar({ left: 15, top: 7, width: 8, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 15, top: 15, width: 8, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    settings: (<>
      {frame({ left: 7, top: 7, width: 10, height: 10, borderRadius: 5 })}
      {bar({ left: 11, top: 1, width: 2, height: 5 })}
      {bar({ left: 11, top: 18, width: 2, height: 5 })}
      {bar({ left: 1, top: 11, width: 5, height: 2 })}
      {bar({ left: 18, top: 11, width: 5, height: 2 })}
      {bar({ left: 4, top: 4, width: 5, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 15, top: 4, width: 5, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 4, top: 18, width: 5, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 15, top: 18, width: 5, height: 2, transform: [{ rotate: "45deg" }] })}
    </>),
    check: (<>
      {bar({ left: 2, top: 13, width: 8, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 8, top: 9, width: 13, height: 2, transform: [{ rotate: "-45deg" }] })}
    </>),
    statement: (<>
      {bar({ left: 3, top: 5, width: 3, height: 3 })}
      {bar({ left: 9, top: 6, width: 12, height: 2 })}
      {bar({ left: 3, top: 11, width: 3, height: 3 })}
      {bar({ left: 9, top: 12, width: 12, height: 2 })}
      {bar({ left: 3, top: 17, width: 3, height: 3 })}
      {bar({ left: 9, top: 18, width: 12, height: 2 })}
    </>),
    filter: (<>
      {bar({ left: 3, top: 4, width: 18, height: 2 })}
      {bar({ left: 5, top: 9, width: 14, height: 2 })}
      {bar({ left: 8, top: 14, width: 8, height: 2 })}
      {bar({ left: 11, top: 14, width: 2, height: 7 })}
    </>),
    download: (<>
      {bar({ left: 11, top: 3, width: 2, height: 12 })}
      {bar({ left: 6, top: 12, width: 8, height: 2, transform: [{ rotate: "45deg" }] })}
      {bar({ left: 10, top: 12, width: 8, height: 2, transform: [{ rotate: "-45deg" }] })}
      {bar({ left: 4, top: 20, width: 16, height: 2 })}
      {bar({ left: 4, top: 16, width: 2, height: 6 })}
      {bar({ left: 18, top: 16, width: 2, height: 6 })}
    </>),
  };
  return (
    <View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          transform: [{ scale: size / 24 }],
        }}
      >
        {shapes[name]}
      </View>
    </View>
  );
}

export default function Index() {
  const {
    colors,
    mode: themeMode,
    fontFamily,
    preference: themePreference,
    setPreference: setThemePreference,
  } = useStoicTheme();
  const { language, preference: languagePreference, setPreference, t } =
    useI18n();
  const { signedIn, username, profile, client, ready, logout, language: stoicLanguage } = useStoic();
  // Landscape (iPhone girado, 844x390): layout em colunas
  // aproveitando a largura; retrato continua como estava.
  const { width: windowWidth, height: windowHeight } =
    useWindowDimensions();
  const landscape = windowWidth > windowHeight;
  const styles = useMemo(
    () => makeStyles(colors, fontFamily, landscape),
    [colors, fontFamily, landscape],
  );

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categoriesList, setCategoriesList] =
    useState<Category[]>(DEFAULT_CATEGORIES);
  const [walletsList, setWalletsList] = useState<Account[]>(DEFAULT_ACCOUNTS);
  const [methodsList, setMethodsList] = useState<PaymentMethod[]>(DEFAULT_METHODS);
  const [resetAt, setResetAt] = useState<string | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [cardsList, setCardsList] = useState<CreditCard[]>([]);
  const [cardMovements, setCardMovements] = useState<CardMovement[]>([]);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [obligationMovements, setObligationMovements] = useState<ObligationMovement[]>([]);
  const [boxesList, setBoxesList] = useState<CashBox[]>([]);
  const [activeBoxId, setActiveBoxId] = useState<string>("box-main");
  const [crossMovements, setCrossMovements] = useState<CrossBoxMovement[]>([]);
  const [deletedBoxes, setDeletedBoxes] = useState<DeletedBox[]>([]);
  const [typeFilter, setTypeFilter] = useState<"all" | "tx" | "transfer" | "cardmv" | "people">("all");
  const [walletFilter, setWalletFilter] = useState<string | "all">("all");
  const [methodFilter, setMethodFilter] = useState<string | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | "all">("all");
  // Filtro por dia do extrato: "" = todos os dias do mes.
  const [dayFilter, setDayFilter] = useState("");
  const pickDayFilter = useCallback((value: string) => {
    setDayFilter(value);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) {
      const now = new Date();
      const offset =
        (Number(m[1]) - now.getFullYear()) * 12 +
        (Number(m[2]) - 1 - now.getMonth());
      if (offset <= 0) setMonthOffset(offset);
    }
  }, []);
  // Extrato em tela propria; a inicial rola naturalmente para
  // cada cartao ter o tamanho necessario, sem espremer.
  const [screen, setScreen] = useState<"home" | "statement">("home");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const chartHeight = landscape ? 72 : 96;
  const [loaded, setLoaded] = useState(false);
  // 0 = mes atual, -1 = mes passado... (nunca futuro)
  const [monthOffset, setMonthOffset] = useState(0);
  const [modal, setModal] = useState<OpenModal>(null);
  // Menu: principal ou aba Configuracoes dentro do mesmo popup.
  // Idioma abre popup proprio por cima, sem empilhar Modal nativo.
  const [menuView, setMenuView] = useState<"main" | "settings">("main");
  const [languageOpen, setLanguageOpen] = useState(false);
  // Pagina STOIC Profile de tela cheia, mesma do HIDRATE.SE e do
  // CALC: saldo no topo, perfil, sincronizar, sair e Feedback no
  // fim. Entrada unica no menu, fora de popup/cascata.
  const [stoicOpen, setStoicOpen] = useState(false);
  // Abrir o perfil fecha o menu antes: nativo nao empilha Modals,
  // entao espera o Modal do menu sair de cena.
  const openStoic = () => {
    setModal(null);
    if (Platform.OS === "web") setStoicOpen(true);
    else setTimeout(() => setStoicOpen(true), 350);
  };

  // Navegacao inicial <-> extrato. A primeira tela ao abrir e
  // sempre a inicial (caixa, saldos, grafico e porcentagens por
  // categoria). Ao abrir o extrato, guardamos mes e filtros da
  // inicial: filtros mexidos no extrato (conta/forma/categoria)
  // nao podem esvaziar as porcentagens ao voltar. Voltar pelo
  // botao, pelo historico do navegador/PWA ou pelo voltar do
  // Android restaura exatamente esse estado.
  const homeReturnRef = useRef<{
    monthOffset: number;
    walletFilter: string | "all";
    methodFilter: string | "all";
    categoryFilter: string | "all";
    dayFilter: string;
    typeFilter: "all" | "tx" | "transfer" | "cardmv" | "people";
  } | null>(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const restoreHome = useCallback(() => {
    const saved = homeReturnRef.current;
    if (saved) {
      setMonthOffset(saved.monthOffset);
      setWalletFilter(saved.walletFilter);
      setMethodFilter(saved.methodFilter);
      setCategoryFilter(saved.categoryFilter);
      setDayFilter(saved.dayFilter);
      setTypeFilter(saved.typeFilter);
    }
    homeReturnRef.current = null;
    setScreen("home");
  }, []);
  const openStatement = useCallback(() => {
    homeReturnRef.current = {
      monthOffset,
      walletFilter,
      methodFilter,
      categoryFilter,
      dayFilter,
      typeFilter,
    };
    setScreen("statement");
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.history.pushState(
        { cashCommitScreen: "statement" },
        "",
        window.location.href,
      );
    }
  }, [monthOffset, walletFilter, methodFilter, categoryFilter, dayFilter, typeFilter]);
  const closeStatement = useCallback(() => {
    restoreHome();
    if (Platform.OS === "web" && typeof window !== "undefined") {
      // Nunca history.back() aqui: no PWA do iOS voltar pelo
      // historico pode recarregar/restaurar a pagina inteira e
      // reaplicar o tema do sistema por cima da escolha manual
      // (inicial toda preta ao voltar do extrato, relato do Caio
      // em 2026-12-23). replaceState so limpa o marcador do
      // extrato, sem navegar e sem tocar no tema.
      window.history.replaceState(
        { cashCommitScreen: "home" },
        "",
        window.location.href,
      );
    }
  }, [restoreHome]);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onPopState = (event: PopStateEvent) => {
      if (screenRef.current === "statement") {
        restoreHome();
      } else if (event.state?.cashCommitScreen === "statement") {
        homeReturnRef.current = {
          monthOffset,
          walletFilter,
          methodFilter,
          categoryFilter,
          dayFilter,
          typeFilter,
        };
        setScreen("statement");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [restoreHome, monthOffset, walletFilter, methodFilter, categoryFilter, dayFilter, typeFilter]);
  useEffect(() => {
    if (screen !== "statement" || modal) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        closeStatement();
        return true;
      },
    );
    return () => subscription.remove();
  }, [screen, modal, closeStatement]);

  // Formulario do commit
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<CommitMode>("out");
  const [selectedMethod, setSelectedMethod] = useState<string | null>("cash");
  const [selectedAccount, setSelectedAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [fromWallet, setFromWallet] = useState<string>("bank");
  const [toWallet, setToWallet] = useState<string>(DEFAULT_WALLET_ID);
  const [description, setDescription] = useState("");
  const [dateText, setDateText] = useState(() => localDateText(new Date()));
  const [timeText, setTimeText] = useState(() => localTimeText(new Date()));
  const [editingItem, setEditingItem] = useState<EditingItem>(null);
  const [historyItem, setHistoryItem] = useState<EditingItem>(null);
  const [category, setCategory] = useState<CategoryId>("other");
  const [installmentsText, setInstallmentsText] = useState("1");
  const [formError, setFormError] = useState("");
  // Criacao rapida sem sair do commit: painel inline dentro da
  // mesma folha (sem empilhar Modal, que quebra no iPhone), para
  // nao perder valor/descricao/data/hora ja preenchidos.
  const [quickCreate, setQuickCreate] = useState<"category" | "method" | null>(null);
  const [quickCategoryName, setQuickCategoryName] = useState("");
  const [quickCategoryError, setQuickCategoryError] = useState("");
  const [quickMethodName, setQuickMethodName] = useState("");
  const [quickMethodAccount, setQuickMethodAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [quickMethodError, setQuickMethodError] = useState("");
  const [quickAccountOpen, setQuickAccountOpen] = useState(false);
  const [quickAccountName, setQuickAccountName] = useState("");
  const [quickAccountOpening, setQuickAccountOpening] = useState("");
  const [quickAccountError, setQuickAccountError] = useState("");
  // Gerenciar categorias
  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [moveToCategoryId, setMoveToCategoryId] =
    useState<CategoryId>(DEFAULT_CATEGORY_ID);
  const [categoryError, setCategoryError] = useState("");
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletOpening, setNewWalletOpening] = useState("");
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [editingWalletName, setEditingWalletName] = useState("");
  const [editingWalletOpening, setEditingWalletOpening] = useState("");
  const [walletFormError, setWalletFormError] = useState("");
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null);
  const [moveToAccountId, setMoveToAccountId] = useState<string>("");
  const [linkedChoice, setLinkedChoice] = useState<"relink" | "delete">("relink");
  const [deletingMethodId, setDeletingMethodId] = useState<string | null>(null);
  const [newMethodName, setNewMethodName] = useState("");
  const [newMethodAccount, setNewMethodAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [editingMethodId, setEditingMethodId] = useState<string | null>(null);
  const [editingMethodName, setEditingMethodName] = useState("");
  const [editingMethodAccount, setEditingMethodAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [newCardName, setNewCardName] = useState("");
  const [newCardLimit, setNewCardLimit] = useState("");
  const [newCardClosing, setNewCardClosing] = useState("1");
  const [newCardDue, setNewCardDue] = useState("10");
  const [newCardMode, setNewCardMode] = useState<CardReserveMode>("reserve");
  const [newCardAccount, setNewCardAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingCardName, setEditingCardName] = useState("");
  const [editingCardLimit, setEditingCardLimit] = useState("");
  const [editingCardClosing, setEditingCardClosing] = useState("1");
  const [editingCardDue, setEditingCardDue] = useState("10");
  const [editingCardMode, setEditingCardMode] = useState<CardReserveMode>("reserve");
  const [editingCardAccount, setEditingCardAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null);
  const [cardActionAmount, setCardActionAmount] = useState("");
  const [cardActionAccount, setCardActionAccount] = useState<string>(DEFAULT_WALLET_ID);
  // Dinheiro com pessoas: formulario do registro e do movimento
  // (devolver/pagar/receber/usar/repor), folhas proprias com
  // rolagem e teclado, sem empilhar Modal.
  const [peopleKind, setPeopleKind] = useState<ObligationKind>("held");
  const [editingObligationId, setEditingObligationId] = useState<string | null>(null);
  const [personName, setPersonName] = useState("");
  const [counterpartyKind, setCounterpartyKind] = useState<CounterpartyKind>("person");
  const [peopleAmount, setPeopleAmount] = useState("");
  const [peopleAccount, setPeopleAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [peopleDue, setPeopleDue] = useState("");
  const [peopleInstallments, setPeopleInstallments] = useState("1");
  const [peopleDescription, setPeopleDescription] = useState("");
  const [peopleDate, setPeopleDate] = useState(() => localDateText(new Date()));
  const [peopleTime, setPeopleTime] = useState(() => localTimeText(new Date()));
  const [peopleError, setPeopleError] = useState("");
  const [confirmDeleteObligation, setConfirmDeleteObligation] = useState(false);
  const [movementTarget, setMovementTarget] = useState<{ obligationId: string; kind: ObligationMovementKind; editingId: string | null } | null>(null);
  const [mvAmount, setMvAmount] = useState("");
  const [mvInterest, setMvInterest] = useState("");
  const [mvAccount, setMvAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [mvDescription, setMvDescription] = useState("");
  const [mvDate, setMvDate] = useState(() => localDateText(new Date()));
  const [mvTime, setMvTime] = useState(() => localTimeText(new Date()));
  const [mvError, setMvError] = useState("");
  // Exportar caixa de um periodo: mes selecionado ou intervalo.
  const [exportPreset, setExportPreset] = useState<"month" | "custom">("month");
  const [exportStart, setExportStart] = useState("");
  const [exportEnd, setExportEnd] = useState("");
  const [exportError, setExportError] = useState("");
  // Caixas: criar/renomear/apagar e movimento entre caixas.
  const [newBoxName, setNewBoxName] = useState("");
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [editingBoxName, setEditingBoxName] = useState("");
  const [deletingBoxId, setDeletingBoxId] = useState<string | null>(null);
  const [boxError, setBoxError] = useState("");
  const [crossKind, setCrossKind] = useState<CrossBoxKind>("transfer");
  const [crossEditingId, setCrossEditingId] = useState<string | null>(null);
  const [crossLoanId, setCrossLoanId] = useState<string | null>(null);
  const [crossFromBox, setCrossFromBox] = useState<string>("box-main");
  const [crossToBox, setCrossToBox] = useState<string>("");
  const [crossFromAccount, setCrossFromAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [crossToAccount, setCrossToAccount] = useState<string>(DEFAULT_WALLET_ID);
  const [crossAmount, setCrossAmount] = useState("");
  const [crossDescription, setCrossDescription] = useState("");
  const [crossDue, setCrossDue] = useState("");
  const [crossInstallments, setCrossInstallments] = useState("1");
  const [crossDate, setCrossDate] = useState(() => localDateText(new Date()));
  const [crossTime, setCrossTime] = useState(() => localTimeText(new Date()));
  const [crossError, setCrossError] = useState("");
  const [resetText, setResetText] = useState("");
  const [resetAck, setResetAck] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  // Saldo LSSRT do Perfil STOIC
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [walletError, setWalletError] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  const transactionsRef = useRef<Transaction[]>([]);
  transactionsRef.current = transactions;
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);
  categoriesRef.current = categoriesList;
  const walletsRef = useRef<Account[]>(DEFAULT_ACCOUNTS);
  walletsRef.current = walletsList;
  const transfersRef = useRef<Transfer[]>([]);
  transfersRef.current = transfers;
  const methodsRef = useRef<PaymentMethod[]>(DEFAULT_METHODS);
  methodsRef.current = methodsList;
  const cardsRef = useRef<CreditCard[]>([]);
  cardsRef.current = cardsList;
  const cardMovementsRef = useRef<CardMovement[]>([]);
  cardMovementsRef.current = cardMovements;
  const obligationsRef = useRef<Obligation[]>([]);
  obligationsRef.current = obligations;
  const obligationMovementsRef = useRef<ObligationMovement[]>([]);
  obligationMovementsRef.current = obligationMovements;
  const resetAtRef = useRef<string | null>(null);
  resetAtRef.current = resetAt;
  const boxesRef = useRef<CashBox[]>([]);
  boxesRef.current = boxesList;
  const activeBoxRef = useRef<string>("box-main");
  activeBoxRef.current = activeBoxId;
  const crossRef = useRef<CrossBoxMovement[]>([]);
  crossRef.current = crossMovements;
  const deletedBoxesRef = useRef<DeletedBox[]>([]);
  deletedBoxesRef.current = deletedBoxes;

  // Sync JSON (stoic.save/load): getData le do AsyncStorage na hora de
  // subir, entao o flush tardio (debounce, voltar ao app, logar)
  // sempre manda a versao mais fresca.
  const stoicData = useStoicData<CashData>({
    debounceMs: 3000,
    getData: loadCashData,
  });
  const { status: syncStatus, conflict } = stoicData;

  useEffect(() => {
    loadCashData().then((saved) => {
      setTransactions(saved.transactions);
      setCategoriesList(saved.categories);
      setWalletsList(saved.accounts);
      setMethodsList(saved.methods);
      setResetAt(saved.resetAt);
      setTransfers(saved.transfers);
      setCardsList(saved.creditCards);
      setCardMovements(saved.cardMovements);
      setObligations(saved.obligations);
      setObligationMovements(saved.obligationMovements);
      setBoxesList(saved.boxes);
      setActiveBoxId(saved.activeBoxId);
      setCrossMovements(saved.crossMovements);
      setDeletedBoxes(saved.deletedBoxes);
      setLoaded(true);
    });
  }, []);

  const applyData = useCallback(
    (next: Required<CashData>, sync = true) => {
      const stamped = {
        ...next,
        boxes: (next.boxes ?? []).map((b) => b.id === next.activeBoxId
          ? { ...b, updatedAt: new Date().toISOString() } : b),
      };
      const clean = sanitizeCashData(stamped);
      setTransactions(clean.transactions);
      setCategoriesList(clean.categories);
      setWalletsList(clean.accounts);
      setMethodsList(clean.methods);
      setResetAt(clean.resetAt);
      setTransfers(clean.transfers);
      setCardsList(clean.creditCards);
      setCardMovements(clean.cardMovements);
      setObligations(clean.obligations);
      setObligationMovements(clean.obligationMovements);
      setBoxesList(clean.boxes);
      setActiveBoxId(clean.activeBoxId);
      setCrossMovements(clean.crossMovements);
      setDeletedBoxes(clean.deletedBoxes);
      void saveCashData(clean);
      if (sync) {
        void stoicData.save(clean).catch(() => {});
      }
      return clean;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const applyTransactions = useCallback(
    (next: Transaction[], sync = true) => {
      applyData(
        {
          version: 1,
          transactions: sortTransactions(next),
          categories: categoriesRef.current,
          accounts: walletsRef.current,
          methods: methodsRef.current,
          wallets: walletsRef.current,
          transfers: transfersRef.current,
          creditCards: cardsRef.current,
          cardMovements: cardMovementsRef.current,
          obligations: obligationsRef.current,
          obligationMovements: obligationMovementsRef.current,
          resetAt: resetAtRef.current,
          boxes: boxesRef.current,
          activeBoxId: activeBoxRef.current,
          crossMovements: crossRef.current,
          deletedBoxes: deletedBoxesRef.current,
        },
        sync,
      );
    },
    // stoicData.save e estavel (instancia do kit); o objeto muda a
    // cada estado, por isso so ele entra na dependencia via ref abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const selectedMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);
  const filteredTransactions = useMemo(
    () => transactions.filter((tx) =>
      (walletFilter === "all" || tx.accountId === walletFilter) &&
      (methodFilter === "all" || tx.methodId === methodFilter)),
    [transactions, walletFilter, methodFilter],
  );
  const totals = useMemo(
    () => monthTotals(filteredTransactions, selectedMonth),
    [filteredTransactions, selectedMonth],
  );
  const balances = useMemo(
    () => accountBalances({ accounts: walletsList, transactions, transfers, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId }).map((row) => ({ wallet: row.account, balanceCents: row.balanceCents })),
    [walletsList, transactions, transfers, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId],
  );
  const currentBalance = useMemo(
    () => walletFilter === "all"
      ? totalCashBalanceCents({ accounts: walletsList, transactions, transfers, creditCards: cardsList, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId })
      : balances.find((row) => row.wallet.id === walletFilter)?.balanceCents ?? 0,
    [walletFilter, walletsList, transactions, transfers, balances, cardsList, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId],
  );
  const cash = useMemo(
    () => cashSummary({ accounts: walletsList, transactions, transfers, creditCards: cardsList, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId }),
    [walletsList, transactions, transfers, cardsList, cardMovements, obligations, obligationMovements, crossMovements, activeBoxId],
  );
  const cardSummaries = useMemo(
    () => cardsList.map((card) => creditCardSummary({ transactions, cardMovements }, card)),
    [cardsList, transactions, cardMovements],
  );
  const peopleSummaries = useMemo(
    () => obligationSummaries({ obligations, obligationMovements }),
    [obligations, obligationMovements],
  );
  const categories = useMemo(
    () => categoryTotals(filteredTransactions, selectedMonth),
    [filteredTransactions, selectedMonth],
  );
  // Porcentagem de cada categoria no total gasto do mes exibido
  // (respeita filtro de conta/forma; transferencia nao entra).
  const categoryShares = useMemo(
    () => categorySpendShares(categories),
    [categories],
  );
  const series = useMemo(
    () => monthlySeries(filteredTransactions, selectedMonth, 6),
    [filteredTransactions, selectedMonth],
  );
  const monthTransactions = useMemo(
    () => transactionsInMonth(filteredTransactions, selectedMonth),
    [filteredTransactions, selectedMonth],
  );
  const monthTransfers = useMemo(
    () => transfersInMonth(
      walletFilter === "all" ? transfers : transfers.filter((tr) => tr.fromWallet === walletFilter || tr.toWallet === walletFilter),
      selectedMonth,
    ),
    [transfers, selectedMonth, walletFilter],
  );
  const monthItems = useMemo(
    () => [
      ...monthTransactions.map((tx) => ({ kind: "tx" as const, createdAt: tx.createdAt, id: tx.id, tx })),
      ...monthTransfers.map((tr) => ({ kind: "transfer" as const, createdAt: tr.createdAt, id: tr.id, tr })),
    ].sort((a, b) => a.createdAt === b.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt)),
    [monthTransactions, monthTransfers],
  );
  const monthCardMovements = useMemo(
    () => cardMovements.filter((mv) => {
      const d = new Date(mv.createdAt);
      if (d.getFullYear() !== selectedMonth.getFullYear() || d.getMonth() !== selectedMonth.getMonth()) return false;
      if (walletFilter !== "all" && mv.accountId !== walletFilter) return false;
      if (methodFilter !== "all") {
        const method = methodsList.find((m) => m.id === methodFilter);
        if (!method?.cardId || method.cardId !== mv.cardId) return false;
      }
      return true;
    }),
    [cardMovements, selectedMonth, walletFilter, methodFilter, methodsList],
  );
  const monthPeopleItems = useMemo(() => {
    if (methodFilter !== "all") return [];
    const inMonth = (iso: string) => { const d = new Date(iso); return d.getFullYear() === selectedMonth.getFullYear() && d.getMonth() === selectedMonth.getMonth(); };
    const byId = new Map(obligations.map((ob) => [ob.id, ob]));
    return [
      ...obligations.filter((ob) => inMonth(ob.createdAt) && (walletFilter === "all" || ob.accountId === walletFilter))
        .map((ob) => ({ kind: "obligation" as const, createdAt: ob.createdAt, id: ob.id, ob })),
      ...obligationMovements.filter((om) => inMonth(om.createdAt) && byId.has(om.obligationId) && (walletFilter === "all" || om.accountId === walletFilter))
        .map((om) => ({ kind: "obmv" as const, createdAt: om.createdAt, id: om.id, om, ob: byId.get(om.obligationId) as Obligation })),
    ];
  }, [obligations, obligationMovements, selectedMonth, walletFilter, methodFilter]);
  const monthCrossItems = useMemo(() => {
    if (methodFilter !== "all") return [];
    const inMonth = (iso: string) => { const d = new Date(iso); return d.getFullYear() === selectedMonth.getFullYear() && d.getMonth() === selectedMonth.getMonth(); };
    return crossMovements
      .filter((cm) => inMonth(cm.createdAt) && (cm.fromBoxId === activeBoxId || cm.toBoxId === activeBoxId))
      .filter((cm) => walletFilter === "all" ||
        (cm.fromBoxId === activeBoxId && cm.fromAccountId === walletFilter) ||
        (cm.toBoxId === activeBoxId && cm.toAccountId === walletFilter))
      .map((cm) => ({ kind: "cross" as const, createdAt: cm.createdAt, id: cm.id, cm }));
  }, [crossMovements, selectedMonth, walletFilter, methodFilter, activeBoxId]);
  const statementItems = useMemo(
    () => {
      const all = [
        ...monthItems,
        ...monthCardMovements.map((mv) => ({ kind: "cardmv" as const, createdAt: mv.createdAt, id: mv.id, mv })),
        ...monthPeopleItems,
        ...monthCrossItems,
      ].sort((a, b) => a.createdAt === b.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt));
      const byType = typeFilter === "all" ? all : all.filter((item) =>
        typeFilter === "people" ? item.kind === "obligation" || item.kind === "obmv"
        : typeFilter === "transfer" ? item.kind === "transfer" || item.kind === "cross"
        : item.kind === typeFilter);
      const byCategory = categoryFilter === "all" ? byType : byType.filter((item) => item.kind === "tx" && item.tx.category === categoryFilter);
      // Filtro por dia combinado com mes/conta/forma/categoria/tipo:
      // so o dia escolhido, no fuso do aparelho.
      return /^\d{4}-\d{2}-\d{2}$/.test(dayFilter)
        ? byCategory.filter((item) => localDateText(new Date(item.createdAt)) === dayFilter)
        : byCategory;
    },
    [monthItems, monthCardMovements, monthPeopleItems, monthCrossItems, categoryFilter, dayFilter, typeFilter],
  );
  const activeWallets = walletsList.filter((w) => !w.archived);
  const activeMethods = methodsList.filter((m) => !m.archived && activeWallets.some((a) => a.id === m.accountId));
  const chartMax = Math.max(
    1,
    ...series.flatMap((point) => [point.inCents, point.outCents]),
  );
  const categoryMax = Math.max(
    1,
    ...categories.map((row) => row.inCents + row.outCents),
  );
  const monthName = useMemo(
    () =>
      new Intl.DateTimeFormat(HTML_LANG[language], {
        month: "long",
        year: "numeric",
      }).format(selectedMonth),
    [language, selectedMonth],
  );
  const shortMonth = (year: number, month: number) =>
    new Intl.DateTimeFormat(HTML_LANG[language], {
      month: "short",
    })
      .format(new Date(year, month, 1))
      .replace(".", "");

  const syncLabel = !signedIn
    ? t.syncSignedOut
    : syncStatus === "saving"
      ? t.syncSaving
      : syncStatus === "pending" || syncStatus === "idle"
        ? t.syncPending
        : syncStatus === "error"
          ? t.syncError
          : t.syncSynced;

  const categoryLabel = useCallback(
    (category: Category | CategoryId): string => {
      const found =
        typeof category === "string"
          ? categoriesList.find((c) => c.id === category)
          : category;
      if (found?.name) return found.name;
      const id = found?.id ?? (category as string);
      return isBuiltinCategoryId(id) ? t.categories[id] : t.categories.other;
    },
    [categoriesList, t],
  );

  const walletLabel = useCallback(
    (item: Wallet | WalletId): string => {
      const found = typeof item === "string" ? walletsList.find((w) => w.id === item) : item;
      if (found?.name) return found.name;
      const id = found?.id ?? (item as string);
      return isBuiltinWalletId(id) ? t.wallets[id] : id;
    },
    [walletsList, t],
  );

  const methodLabel = useCallback(
    (item: PaymentMethod | string | null, snapshot?: string | null): string => {
      if (snapshot) return snapshot;
      const found = typeof item === "string" ? methodsList.find((m) => m.id === item) : item;
      if (found?.name) return found.name;
      const id = found?.id ?? (item as string | null);
      return id && isBuiltinWalletId(id) ? t.wallets[id] : (id ?? "");
    },
    [methodsList, t],
  );

  const cardLabel = useCallback(
    (item: CreditCard | string | null, snapshot?: string | null): string => {
      if (snapshot) return snapshot;
      const found = typeof item === "string" ? cardsList.find((c) => c.id === item) : item;
      return found?.name ?? (typeof item === "string" ? item : "");
    },
    [cardsList],
  );
  const boxLabel = useCallback(
    (item: CashBox | string | null, snapshot?: string | null): string => {
      if (snapshot) return snapshot;
      const found = typeof item === "string" ? boxesList.find((b) => b.id === item) : item;
      if (found?.name) return found.name;
      const id = found?.id ?? (item as string | null);
      return id === "box-main" ? t.mainBox : (id ?? "");
    },
    [boxesList, t],
  );
  const activeBox = boxesList.find((b) => b.id === activeBoxId) ?? boxesList[0];
  const obligationKindLabel = useCallback((kind: ObligationKind): string =>
    kind === "held" ? t.heldMoney : kind === "debt" ? t.debts : t.receivables, [t]);
  const obligationActionLabel = useCallback((kind: ObligationKind, action: "create" | ObligationMovementKind): string => {
    if (action === "create") return kind === "held" ? t.holdForSomeone : kind === "debt" ? t.borrowMoney : t.lendMoney;
    if (action === "spend") return t.spendHeld;
    if (action === "replace") return t.replaceHeld;
    if (action === "increase") return kind === "held" ? t.receiveMoreHeld : kind === "debt" ? t.borrowMore : t.lendMore;
    return kind === "held" ? t.returnHeld : kind === "debt" ? t.payDebt : t.receiveBack;
  }, [t]);
  const currentData = (): Required<CashData> => ({
    version: 1,
    transactions: transactionsRef.current,
    categories: categoriesRef.current,
    accounts: walletsRef.current,
    methods: methodsRef.current,
    wallets: walletsRef.current,
    transfers: transfersRef.current,
    creditCards: cardsRef.current,
    cardMovements: cardMovementsRef.current,
    obligations: obligationsRef.current,
    obligationMovements: obligationMovementsRef.current,
    resetAt: resetAtRef.current,
    boxes: boxesRef.current,
    activeBoxId: activeBoxRef.current,
    crossMovements: crossRef.current,
    deletedBoxes: deletedBoxesRef.current,
  });

  const handleCreateCategory = () => {
    const name = newCategoryName.trim();
    if (!name) return setCategoryError(t.invalidCategory);
    if (categoryNameTaken(categoriesRef.current, name, undefined, categoryLabel)) {
      return setCategoryError(t.categoryExists);
    }
    const created = makeCategory(name);
    applyData({
      ...currentData(),
      categories: [...categoriesRef.current, created],
    });
    setNewCategoryName("");
    setCategoryError("");
    setCategory(created.id);
  };

  const handleRenameCategory = (id: string) => {
    const name = editingCategoryName.trim();
    if (!name) return setCategoryError(t.invalidCategory);
    if (categoryNameTaken(categoriesRef.current, name, id, categoryLabel)) {
      return setCategoryError(t.categoryExists);
    }
    applyData({
      ...currentData(),
      categories: renameCategory(categoriesRef.current, id, name),
    });
    setEditingCategoryId(null);
    setCategoryError("");
  };

  const handleMoveCategory = (id: string, direction: -1 | 1) => {
    applyData({
      ...currentData(),
      categories: moveCategory(categoriesRef.current, id, direction),
    });
  };

  const handleDeleteCategory = () => {
    if (!deletingCategoryId) return;
    const next = deleteCategory(
      currentData(),
      deletingCategoryId,
      moveToCategoryId,
    );
    applyData(next);
    if (category === deletingCategoryId) {
      setCategory(
        next.categories.some((c) => c.id === moveToCategoryId)
          ? moveToCategoryId
          : DEFAULT_CATEGORY_ID,
      );
    }
    setDeletingCategoryId(null);
    setEditingCategoryId(null);
    setCategoryError("");
  };

  const handleCreateWallet = () => {
    const name = newWalletName.trim();
    if (!name) return setWalletFormError(t.invalidWallet);
    if (walletNameTaken(walletsRef.current, name, undefined, walletLabel)) return setWalletFormError(t.accountExists);
    const opening = parseSignedAmountToCents(newWalletOpening);
    if (opening === null) return setWalletFormError(t.invalidOpening);
    const created = makeAccount(name, opening);
    applyData({ ...currentData(), accounts: [...walletsRef.current, created] });
    setNewWalletName(""); setNewWalletOpening(""); setWalletFormError(""); setSelectedAccount(created.id);
  };
  const handleSaveWallet = (id: string) => {
    const name = editingWalletName.trim();
    if (!name) return setWalletFormError(t.invalidWallet);
    if (walletNameTaken(walletsRef.current, name, id, walletLabel)) return setWalletFormError(t.accountExists);
    const opening = parseSignedAmountToCents(editingWalletOpening);
    if (opening === null) return setWalletFormError(t.invalidOpening);
    applyData({ ...currentData(), accounts: setWalletOpeningBalance(renameWallet(walletsRef.current, id, name), id, opening) });
    setEditingWalletId(null); setWalletFormError("");
  };
  const handleMoveWallet = (id: string, direction: -1 | 1) => {
    applyData({ ...currentData(), accounts: moveWallet(walletsRef.current, id, direction) });
  };
  const handleArchiveWallet = (item: Wallet) => {
    const next = setWalletArchived(walletsRef.current, item.id, !item.archived);
    applyData({ ...currentData(), accounts: next });
    if (!item.archived && selectedAccount === item.id) {
      const fallback = next.find((w) => !w.archived);
      if (fallback) setSelectedAccount(fallback.id);
    }
    if (!item.archived && walletFilter === item.id) setWalletFilter("all");
  };


  const handleDeleteAccount = () => {
    if (!deletingAccountId) return;
    if (walletsRef.current.length <= 1) { setWalletFormError(t.lastAccount); return; }
    const next = deleteAccount(currentData(), deletingAccountId, moveToAccountId, linkedChoice, methodLabel);
    applyData(next);
    if (walletFilter === deletingAccountId) setWalletFilter("all");
    if (selectedAccount === deletingAccountId) setSelectedAccount(moveToAccountId);
    if (fromWallet === deletingAccountId) setFromWallet(moveToAccountId);
    if (toWallet === deletingAccountId) setToWallet(moveToAccountId);
    setDeletingAccountId(null); setEditingWalletId(null); setWalletFormError("");
  };
  const handleCreateMethod = () => {
    const name = newMethodName.trim();
    if (!name) return setWalletFormError(t.invalidMethod);
    if (methodNameTaken(methodsRef.current, name, undefined, methodLabel)) return setWalletFormError(t.methodExists);
    const accountId = walletsRef.current.some((a) => a.id === newMethodAccount) ? newMethodAccount : walletsRef.current[0]?.id;
    if (!accountId) return setWalletFormError(t.invalidAccount);
    const created = makeMethod(name, accountId);
    applyData({ ...currentData(), methods: [...methodsRef.current, created] });
    setNewMethodName(""); setWalletFormError(""); setSelectedMethod(created.id);
  };
  // Criar categoria/forma direto do commit: salva, sincroniza
  // pelo applyData e ja deixa selecionado no lancamento aberto.
  // Cancelar so fecha o painel; o formulario fica como estava.
  const closeQuickCreate = () => {
    setQuickCreate(null);
    setQuickAccountOpen(false);
    setQuickCategoryError("");
    setQuickMethodError("");
    setQuickAccountError("");
  };
  const openQuickCategory = () => {
    setQuickCategoryName("");
    setQuickCategoryError("");
    setQuickAccountOpen(false);
    setQuickCreate("category");
  };
  const openQuickMethod = () => {
    const current = methodsRef.current.find((m) => m.id === selectedMethod);
    const fallback = walletsRef.current.find((a) => !a.archived)?.id ?? DEFAULT_WALLET_ID;
    setQuickMethodName("");
    setQuickMethodError("");
    setQuickAccountOpen(false);
    setQuickAccountName("");
    setQuickAccountOpening("");
    setQuickAccountError("");
    setQuickMethodAccount(
      current && walletsRef.current.some((a) => a.id === current.accountId && !a.archived)
        ? current.accountId
        : walletsRef.current.some((a) => a.id === selectedAccount && !a.archived)
          ? selectedAccount
          : fallback,
    );
    setQuickCreate("method");
  };
  const handleQuickCreateCategory = () => {
    const name = quickCategoryName.trim();
    if (!name) return setQuickCategoryError(t.invalidCategory);
    if (categoryNameTaken(categoriesRef.current, name, undefined, categoryLabel)) {
      return setQuickCategoryError(t.categoryExists);
    }
    const created = makeCategory(name);
    applyData({ ...currentData(), categories: [...categoriesRef.current, created] });
    setCategory(created.id);
    setQuickCategoryName("");
    closeQuickCreate();
  };
  const handleQuickCreateAccount = () => {
    const name = quickAccountName.trim();
    if (!name) return setQuickAccountError(t.invalidAccount);
    if (walletNameTaken(walletsRef.current, name, undefined, walletLabel)) {
      return setQuickAccountError(t.accountExists);
    }
    const opening = parseSignedAmountToCents(quickAccountOpening);
    if (opening === null) return setQuickAccountError(t.invalidOpening);
    const created = makeAccount(name, opening);
    applyData({ ...currentData(), accounts: [...walletsRef.current, created] });
    // Conta nova ja vira a origem da forma em criacao, sem
    // apagar o nome da forma nem o resto do lancamento.
    setQuickMethodAccount(created.id);
    setSelectedAccount(created.id);
    setQuickAccountName("");
    setQuickAccountOpening("");
    setQuickAccountError("");
    setQuickAccountOpen(false);
  };
  const handleQuickCreateMethod = () => {
    const name = quickMethodName.trim();
    if (!name) return setQuickMethodError(t.invalidMethod);
    if (methodNameTaken(methodsRef.current, name, undefined, methodLabel)) {
      return setQuickMethodError(t.methodExists);
    }
    const accountId = walletsRef.current.some((a) => a.id === quickMethodAccount && !a.archived)
      ? quickMethodAccount
      : walletsRef.current.find((a) => !a.archived)?.id;
    if (!accountId) return setQuickMethodError(t.invalidAccount);
    const created = makeMethod(name, accountId);
    applyData({ ...currentData(), methods: [...methodsRef.current, created] });
    setSelectedMethod(created.id);
    setSelectedAccount(accountId);
    setQuickMethodName("");
    closeQuickCreate();
  };
  const handleSaveMethod = (id: string) => {
    const name = editingMethodName.trim();
    if (!name) return setWalletFormError(t.invalidMethod);
    if (methodNameTaken(methodsRef.current, name, id, methodLabel)) return setWalletFormError(t.methodExists);
    applyData({ ...currentData(), methods: setMethodAccount(renameMethod(methodsRef.current, id, name), id, editingMethodAccount) });
    setEditingMethodId(null); setWalletFormError("");
  };
  const handleMoveMethod = (id: string, direction: -1 | 1) => {
    applyData({ ...currentData(), methods: moveMethod(methodsRef.current, id, direction) });
  };
  const handleArchiveMethod = (item: PaymentMethod) => {
    applyData({ ...currentData(), methods: setMethodArchived(methodsRef.current, item.id, !item.archived) });
  };
  const handleDeleteMethod = () => {
    if (!deletingMethodId) return;
    const item = methodsRef.current.find((m) => m.id === deletingMethodId);
    applyData(deleteMethod(currentData(), deletingMethodId, item ? methodLabel(item) : deletingMethodId));
    if (selectedMethod === deletingMethodId) setSelectedMethod(null);
    if (methodFilter === deletingMethodId) setMethodFilter("all");
    setDeletingMethodId(null); setEditingMethodId(null); setWalletFormError("");
  };

  const parseDay = (text: string) => { const n = Number(text.trim()); return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };
  const handleCreateCard = () => {
    const name = newCardName.trim();
    const limit = newCardLimit.trim() ? parseSignedAmountToCents(newCardLimit) : 0;
    const closing = parseDay(newCardClosing); const due = parseDay(newCardDue);
    if (!name || limit === null || limit < 0 || !closing || !due) return setWalletFormError(t.invalidCard);
    if (cardNameTaken(cardsRef.current, name, undefined, cardLabel)) return setWalletFormError(t.cardExists);
    const card = makeCreditCard({ name, bankLimitCents: limit, closingDay: closing, dueDay: due, reserveMode: newCardMode, paymentAccountId: newCardAccount });
    const method = makeMethod(name, newCardAccount);
    applyData({ ...currentData(), creditCards: [...cardsRef.current, card], methods: [...methodsRef.current, { ...method, cardId: card.id }] });
    setNewCardName(""); setNewCardLimit(""); setWalletFormError("");
  };
  const handleSaveCard = (id: string) => {
    const name = editingCardName.trim();
    const limit = editingCardLimit.trim() ? parseSignedAmountToCents(editingCardLimit) : 0;
    const closing = parseDay(editingCardClosing); const due = parseDay(editingCardDue);
    if (!name || limit === null || limit < 0 || !closing || !due) return setWalletFormError(t.invalidCard);
    if (cardNameTaken(cardsRef.current, name, id, cardLabel)) return setWalletFormError(t.cardExists);
    applyData({ ...currentData(), creditCards: updateCreditCard(cardsRef.current, id, { name, bankLimitCents: limit, closingDay: closing, dueDay: due, reserveMode: editingCardMode, paymentAccountId: editingCardAccount }) });
    setEditingCardId(null); setWalletFormError("");
  };
  const handleCardAction = (card: CreditCard, kind: "payment" | "apply" | "redeem", presetCents?: number) => {
    const amountCents = presetCents ?? parseAmountToCents(cardActionAmount);
    if (!amountCents) return setWalletFormError(t.invalidAmount);
    const mv = makeCardMovement({ kind, cardId: card.id, cardName: cardLabel(card), accountId: cardActionAccount, amountCents });
    applyData({ ...currentData(), cardMovements: [mv, ...cardMovementsRef.current] });
    setCardActionAmount(""); setWalletFormError("");
  };
  const handleConvertMethod = (method: PaymentMethod) => {
    const next = convertMethodToCreditCard(currentData(), method.id, { name: methodLabel(method), bankLimitCents: 0, closingDay: 1, dueDay: 10, reserveMode: "reserve" });
    applyData(next); setWalletFormError("");
  };
  const handleDeleteCard = () => {
    if (!deletingCardId) return;
    const card = cardsRef.current.find((c) => c.id === deletingCardId);
    applyData(deleteCreditCard(currentData(), deletingCardId, card ? cardLabel(card) : deletingCardId));
    setDeletingCardId(null); setEditingCardId(null); setWalletFormError("");
  };

  // ── Caixas ──
  const resetBoxFilters = () => {
    setWalletFilter("all"); setMethodFilter("all"); setCategoryFilter("all");
    setTypeFilter("all"); setDayFilter(""); setScreen("home");
  };
  const handleSwitchBox = (boxId: string) => {
    if (boxId === activeBoxRef.current) { setModal(null); return; }
    applyData(switchBox(currentData(), boxId));
    resetBoxFilters();
    setModal(null);
  };
  const handleCreateBox = () => {
    const name = newBoxName.trim();
    if (!name) return setBoxError(t.invalidBox);
    if (boxNameTaken(boxesRef.current, name, undefined, boxLabel)) return setBoxError(t.boxExists);
    applyData(createBox(currentData(), name));
    resetBoxFilters();
    setNewBoxName(""); setBoxError(""); setModal(null);
  };
  const handleRenameBox = (boxId: string) => {
    const name = editingBoxName.trim();
    if (!name) return setBoxError(t.invalidBox);
    if (boxNameTaken(boxesRef.current, name, boxId, boxLabel)) return setBoxError(t.boxExists);
    applyData(renameBox(currentData(), boxId, name));
    setEditingBoxId(null); setBoxError("");
  };
  const handleArchiveBox = (box: CashBox) => {
    applyData(setBoxArchived(currentData(), box.id, !box.archived));
    if (!box.archived && box.id === activeBoxRef.current) resetBoxFilters();
  };
  const handleDeleteBox = () => {
    if (!deletingBoxId) return;
    applyData(deleteBox(currentData(), deletingBoxId));
    resetBoxFilters();
    setDeletingBoxId(null); setEditingBoxId(null);
  };
  const boxAccounts = (boxId: string) => boxContentFor(currentData(), boxId).accounts;
  const boxAccountLabel = (boxId: string, accountId: string, snapshot?: string | null) => {
    if (snapshot) return snapshot;
    const account = boxAccounts(boxId).find((a) => a.id === accountId);
    if (account?.name) return account.name;
    return isBuiltinWalletId(accountId) ? t.wallets[accountId] : accountId;
  };
  const openCross = (kind: CrossBoxKind, loan?: CrossBoxMovement) => {
    const now = new Date();
    const others = boxesRef.current.filter((b) => b.id !== activeBoxRef.current && !b.archived);
    setCrossKind(kind); setCrossEditingId(null);
    setCrossLoanId(loan?.id ?? null);
    if (kind === "loanReturn" && loan) {
      setCrossFromBox(loan.toBoxId); setCrossToBox(loan.fromBoxId);
      setCrossFromAccount(loan.toAccountId); setCrossToAccount(loan.fromAccountId);
      setCrossAmount((crossLoanOutstandingCents(crossRef.current, loan.id) / 100).toFixed(2));
    } else {
      setCrossFromBox(activeBoxRef.current);
      setCrossToBox(others[0]?.id ?? "");
      setCrossFromAccount(activeWallets[0]?.id ?? DEFAULT_WALLET_ID);
      setCrossToAccount(others[0] ? (boxAccounts(others[0].id).find((a) => !a.archived)?.id ?? DEFAULT_WALLET_ID) : DEFAULT_WALLET_ID);
      setCrossAmount("");
    }
    setCrossDescription(""); setCrossDue(""); setCrossInstallments("1"); setCrossError("");
    setCrossDate(localDateText(now)); setCrossTime(localTimeText(now));
    setModal("cross");
  };
  const openEditCross = (cm: CrossBoxMovement) => {
    setCrossKind(cm.kind); setCrossEditingId(cm.id); setCrossLoanId(cm.loanId);
    setCrossFromBox(cm.fromBoxId); setCrossToBox(cm.toBoxId);
    setCrossFromAccount(cm.fromAccountId); setCrossToAccount(cm.toAccountId);
    setCrossAmount((cm.amountCents / 100).toFixed(2));
    setCrossDescription(cm.description); setCrossDue(cm.dueDate ?? "");
    setCrossInstallments(String(cm.installments)); setCrossError("");
    const when = new Date(cm.createdAt);
    setCrossDate(localDateText(when)); setCrossTime(cm.hasTime ? localTimeText(when) : "");
    setModal("cross");
  };
  const handleSaveCross = () => {
    const amountCents = parseAmountToCents(crossAmount);
    if (amountCents === null) return setCrossError(t.invalidAmount);
    if (!crossFromBox || !crossToBox || crossFromBox === crossToBox) return setCrossError(t.invalidBox);
    const when = parseDateTimeText(crossDate, crossTime);
    if (!when) return setCrossError(t.invalidDate);
    if (crossDue && !parseDateTimeText(crossDue, "")) return setCrossError(t.invalidDate);
    const installments = Math.max(1, Math.min(48, Math.round(Number(crossInstallments) || 1)));
    const fields = {
      fromBoxId: crossFromBox, fromBoxName: boxLabel(crossFromBox),
      fromAccountId: crossFromAccount, fromAccountName: boxAccountLabel(crossFromBox, crossFromAccount),
      toBoxId: crossToBox, toBoxName: boxLabel(crossToBox),
      toAccountId: crossToAccount, toAccountName: boxAccountLabel(crossToBox, crossToAccount),
      amountCents, description: crossDescription,
      dueDate: crossKind === "loan" ? (crossDue || null) : null,
      installments: crossKind === "loan" ? installments : 1,
    };
    const dataNow = currentData();
    const next = crossEditingId
      ? editCrossMovement(dataNow, crossEditingId, { ...fields, createdAt: when.iso, hasTime: when.hasTime })
      : addCrossMovement(dataNow, makeCrossMovement({ kind: crossKind, loanId: crossLoanId, ...fields, now: new Date(when.iso), hasTime: when.hasTime }));
    if (next === dataNow) return setCrossError(t.invalidObligationAmount);
    applyData(next);
    setCrossError(""); setModal(crossEditingId ? null : "boxes");
  };
  const handleDeleteCross = (id: string) => {
    applyData(deleteCrossMovement(currentData(), id));
    setCrossEditingId(null); setModal(null);
  };
  // Baixar no web, compartilhar no nativo. O arquivo e gerado no
  // aparelho; nada e enviado para fora alem dele.
  const shareTextFile = async (name: string, content: string, mimeType: string) => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
      const a = document.createElement("a");
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
      return;
    }
    try {
      const FileSystem = await import("expo-file-system");
      const Sharing = await import("expo-sharing");
      const file = new FileSystem.File(FileSystem.Paths.cache, name);
      file.create({ overwrite: true });
      file.write(content);
      await Sharing.shareAsync(file.uri, { mimeType });
    } catch { /* sem compartilhamento neste aparelho */ }
  };
  const shareBinaryFile = async (name: string, bytes: Uint8Array, mimeType: string) => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([bytes as BlobPart], { type: mimeType });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title: string }) => Promise<void>;
      };
      try {
        const file = new File([blob], name, { type: mimeType });
        if (nav.canShare?.({ files: [file] }) && nav.share) {
          await nav.share({ files: [file], title: name });
          return;
        }
      } catch { /* cai para baixar */ }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
      return;
    }
    try {
      const FileSystem = await import("expo-file-system");
      const Sharing = await import("expo-sharing");
      const file = new FileSystem.File(FileSystem.Paths.cache, name);
      file.create({ overwrite: true });
      file.write(bytes);
      await Sharing.shareAsync(file.uri, { mimeType });
    } catch { /* sem compartilhamento neste aparelho */ }
  };
  const handleExportBackup = () =>
    shareTextFile("cash-commit-backup.json", JSON.stringify(currentData(), null, 2), "application/json");
  const openExport = () => {
    const first = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
    const last = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
    setExportPreset("month");
    setExportStart(localDateText(first));
    setExportEnd(localDateText(last));
    setExportError("");
    setModal("export");
  };
  const handleExportPeriod = async () => {
    const startParsed = parseDateTimeText(exportStart, "");
    const endParsed = parseDateTimeText(exportEnd, "");
    if (!startParsed || !endParsed) return setExportError(t.invalidPeriod);
    const start = new Date(startParsed.iso);
    start.setHours(0, 0, 0, 0);
    const endExclusive = new Date(endParsed.iso);
    endExclusive.setHours(0, 0, 0, 0);
    endExclusive.setDate(endExclusive.getDate() + 1);
    if (endExclusive <= start) return setExportError(t.invalidPeriod);
    setExportError("");
    const csv = buildPeriodExportCsv(currentData(), start, endExclusive, {
      period: t.exportCash, monthIn: t.monthIn, monthOut: t.monthOut,
      balance: t.monthBalance, totalCash: t.totalCash, accounts: t.accounts,
      account: t.account, category: t.category, spent: t.spent,
      percent: t.percent, date: t.date, time: t.time, type: t.typeIn + "/" + t.typeOut,
      description: t.description, method: t.wallet, transfer: t.transfer,
      from: t.fromWallet, to: t.toWallet, amount: t.amount, noTime: t.noTime,
      reserved: t.reservedCash, free: t.freeCash, invested: t.investedLimit,
      creditCards: t.creditCards, card: t.creditCards, invoicePayment: t.invoicePayment,
      applyLimit: t.applyLimit, redeemLimit: t.redeemLimit, limit: t.totalLimit,
      available: t.availableLimit, invoice: t.currentInvoice,
      people: t.peopleMoney, heldMoney: t.heldMoney, debts: t.debts,
      receivables: t.receivables, toReplace: t.toReplace, person: t.person,
      dueDate: t.dueDate, institution: t.institution, boxes: t.boxes,
      boxTransfer: t.transferBetweenBoxes, boxLoan: t.loanBetweenBoxes,
      boxLoanReturn: t.returnBoxLoan,
      boxLabel: (id, snapshot) => boxLabel(id, snapshot),
      obligationLabel: (kind, action) => obligationActionLabel(kind, action),
      cardLabel: (id, snapshot) => cardLabel(id, snapshot),
      categoryLabel: (id) => categoryLabel(id),
      accountLabel: (id) => walletLabel(id),
      methodLabel: (tx) => methodLabel(tx.methodId, tx.methodName),
    });
    await shareTextFile(
      `cash-commit-${exportStart}_${exportEnd}.csv`, csv, "text/csv;charset=utf-8",
    );
  };
  const handleExportPdf = async () => {
    const startParsed = parseDateTimeText(exportStart, "");
    const endParsed = parseDateTimeText(exportEnd, "");
    if (!startParsed || !endParsed) return setExportError(t.invalidPeriod);
    const start = new Date(startParsed.iso);
    start.setHours(0, 0, 0, 0);
    const endExclusive = new Date(endParsed.iso);
    endExclusive.setHours(0, 0, 0, 0);
    endExclusive.setDate(endExclusive.getDate() + 1);
    if (endExclusive <= start) return setExportError(t.invalidPeriod);
    setExportError("");
    // Fonte do PDF (Helvetica WinAnsi) nao tem glifos japoneses nem
    // hebraicos: nesses idiomas os rotulos do PDF vao em ingles,
    // numeros e nomes latinos iguais. A tela segue no idioma.
    const pdfEnglish = language === "ja" || language === "he";
    const pt = pdfEnglish ? STRINGS.en : t;
    const bytes = buildCashPdf(currentData(), start, endExclusive, pdfEnglish && activeBoxRef.current === "box-main" && !boxesList.find((b) => b.id === "box-main")?.name ? STRINGS.en.mainBox : boxLabel(activeBoxRef.current), pdfEnglish ? "en" : language, {
      title: pt.exportCash, period: pt.exportCash, monthIn: pt.monthIn, monthOut: pt.monthOut,
      balance: pt.monthBalance, totalCash: pt.totalCash, reserved: pt.reservedCash,
      free: pt.freeCash, invested: pt.investedLimit, heldMoney: pt.heldMoney,
      debts: pt.debts, receivables: pt.receivables, toReplace: pt.toReplace,
      accounts: pt.accounts, account: pt.account, chartTitle: pt.chartTitle,
      byCategory: pt.byCategory, category: pt.category, spent: pt.spent, percent: pt.percent,
      creditCards: pt.creditCards, limit: pt.totalLimit, available: pt.availableLimit,
      invoice: pt.currentInvoice, people: pt.peopleMoney, person: pt.person,
      institution: pt.institution, dueDate: pt.dueDate, settled: pt.settledLabel,
      statement: pt.statement, date: pt.date, type: pt.typeIn, description: pt.description,
      method: pt.wallet, amount: pt.amount, noTime: pt.noTime, transfer: pt.transfer,
      boxes: pt.boxes, boxTransfer: pt.transferBetweenBoxes, boxLoan: pt.loanBetweenBoxes,
      boxLoanReturn: pt.returnBoxLoan, page: "PDF", futureCommitted: pt.futureCommitted,
      invoicePayment: pt.invoicePayment, applyLimit: pt.applyLimit, redeemLimit: pt.redeemLimit,
      categoryLabel: (id) => pdfEnglish && isBuiltinCategoryId(id) && !categoriesList.find((c) => c.id === id)?.name ? STRINGS.en.categories[id] : categoryLabel(id),
      accountLabel: (id) => pdfEnglish && isBuiltinWalletId(id) && !walletsList.find((w) => w.id === id)?.name ? STRINGS.en.wallets[id] : walletLabel(id),
      methodLabel: (tx) => pdfEnglish && !tx.methodName && tx.methodId && isBuiltinWalletId(tx.methodId) && !methodsList.find((m) => m.id === tx.methodId)?.name ? STRINGS.en.wallets[tx.methodId] : methodLabel(tx.methodId, tx.methodName),
      cardLabel: (id, snapshot) => cardLabel(id, snapshot),
      boxLabel: (id, snapshot) => pdfEnglish && !snapshot && id === "box-main" && !boxesList.find((b) => b.id === id)?.name ? STRINGS.en.mainBox : boxLabel(id, snapshot),
      obligationLabel: (kind, action) => pdfEnglish
        ? (action === "create" ? (kind === "held" ? STRINGS.en.holdForSomeone : kind === "debt" ? STRINGS.en.borrowMoney : STRINGS.en.lendMoney)
          : action === "spend" ? STRINGS.en.spendHeld
          : action === "replace" ? STRINGS.en.replaceHeld
          : action === "increase" ? (kind === "held" ? STRINGS.en.receiveMoreHeld : kind === "debt" ? STRINGS.en.borrowMore : STRINGS.en.lendMore)
          : (kind === "held" ? STRINGS.en.returnHeld : kind === "debt" ? STRINGS.en.payDebt : STRINGS.en.receiveBack))
        : obligationActionLabel(kind, action),
      monthLabel: (year, month) => pdfEnglish ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][month] : shortMonth(year, month),
    });
    await shareBinaryFile(`cash-commit-${exportStart}_${exportEnd}.pdf`, bytes, "application/pdf");
  };
  const handleReset = async () => {
    if (resetText.trim().toUpperCase() !== "RESET" || !resetAck) return;
    const clean = resetCashData();
    applyData(clean);
    setWalletFilter("all"); setMethodFilter("all"); setCategoryFilter("all"); setTypeFilter("all"); setDayFilter(""); homeReturnRef.current = null; setScreen("home");
    setSelectedMethod("cash"); setSelectedAccount(DEFAULT_WALLET_ID);
    setFromWallet("bank"); setToWallet(DEFAULT_WALLET_ID);
    setMonthOffset(0); setResetText(""); setResetAck(false); setResetDone(true);
    // Sobe ja, para outro aparelho receber o reset e nao ressuscitar.
    try { await stoicData.flush(); } catch { /* fica pendente e sobe depois */ }
  };

  const refreshWallet = useCallback(async () => {
    if (!signedIn) {
      setWallet(null);
      return;
    }
    setWalletError(false);
    try {
      setWallet(await client.getWallet());
    } catch {
      setWallet(null);
      setWalletError(true);
    }
  }, [client, signedIn]);

  useEffect(() => {
    if (stoicOpen) void refreshWallet();
  }, [stoicOpen, refreshWallet]);

  const handleProfileSync = async () => {
    if (profileBusy) return;
    setProfileBusy(true);
    try {
      await handleSyncNow();
      await refreshWallet();
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (profileBusy) return;
    setProfileBusy(true);
    try {
      await logout();
      setWallet(null);
    } finally {
      setProfileBusy(false);
    }
  };

  const openNewCommit = () => {
    const now = new Date();
    setEditingItem(null);
    setAmount("");
    setDescription("");
    setDateText(localDateText(now));
    setTimeText(localTimeText(now));
    setFormError("");
    closeQuickCreate();
    setModal("commit");
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingItem({ kind: "tx", id: tx.id });
    setAmount((tx.amountCents / 100).toFixed(2));
    setType(tx.type);
    setDescription(tx.description);
    setCategory(tx.category);
    setSelectedMethod(tx.methodId);
    setSelectedAccount(tx.accountId);
    setInstallmentsText(String(tx.installments ?? 1));
    const when = new Date(tx.createdAt);
    setDateText(localDateText(when));
    setTimeText(tx.hasTime ? localTimeText(when) : "");
    setFormError("");
    closeQuickCreate();
    setModal("commit");
  };

  const openEditCardMovement = (mv: CardMovement) => {
    setEditingItem({ kind: "cardmv", id: mv.id });
    setAmount((mv.amountCents / 100).toFixed(2));
    setDescription(mv.description);
    setSelectedAccount(mv.accountId);
    const when = new Date(mv.createdAt);
    setDateText(localDateText(when));
    setTimeText(mv.hasTime ? localTimeText(when) : "");
    setFormError(""); closeQuickCreate(); setModal("commit");
  };
  const openEditTransfer = (tr: Transfer) => {
    setEditingItem({ kind: "transfer", id: tr.id });
    setAmount((tr.amountCents / 100).toFixed(2));
    setType("transfer");
    setDescription(tr.description);
    setFromWallet(tr.fromAccountId);
    setToWallet(tr.toAccountId);
    const when = new Date(tr.createdAt);
    setDateText(localDateText(when));
    setTimeText(tr.hasTime ? localTimeText(when) : "");
    setFormError("");
    closeQuickCreate();
    setModal("commit");
  };

  const handleCommit = () => {
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null) {
      setFormError(t.invalidAmount);
      return;
    }
    const when = parseDateTimeText(dateText, timeText);
    if (!when) {
      setFormError(t.invalidDate);
      return;
    }
    if (editingItem?.kind === "cardmv") {
      const original = cardMovementsRef.current.find((mv) => mv.id === editingItem.id);
      applyData(editCardMovement(currentData(), editingItem.id, {
        amountCents, accountId: selectedAccount, accountName: walletLabel(selectedAccount),
        description, createdAt: when.iso, hasTime: when.hasTime,
      }, new Date(), original ? walletLabel(original.accountId) : null));
    } else if (type === "transfer") {
      if (fromWallet === toWallet) { setFormError(t.sameAccount); return; }
      if (editingItem?.kind === "transfer") {
        const original = transfersRef.current.find((tr) => tr.id === editingItem.id);
        applyData(editTransfer(currentData(), editingItem.id, {
          amountCents,
          fromAccountId: fromWallet,
          fromAccountName: walletLabel(fromWallet),
          toAccountId: toWallet,
          toAccountName: walletLabel(toWallet),
          description,
          createdAt: when.iso,
          hasTime: when.hasTime,
        }, new Date(), {
          fromAccountName: original ? walletLabel(original.fromAccountId) : null,
          toAccountName: original ? walletLabel(original.toAccountId) : null,
        }));
      } else {
        const tr = makeTransfer({ amountCents, fromAccountId: fromWallet, toAccountId: toWallet, description, now: new Date(when.iso), hasTime: when.hasTime });
        applyData({ ...currentData(), transfers: [tr, ...transfersRef.current] });
      }
    } else {
      const original = editingItem?.kind === "tx"
        ? transactionsRef.current.find((tx) => tx.id === editingItem.id)
        : undefined;
      const method = activeMethods.find((m) => m.id === selectedMethod) ?? null;
      // Forma arquivada/excluída do lançamento original: mantém o registro.
      const keepOriginalMethod = !method && original && selectedMethod !== null && original.methodId === selectedMethod;
      const accountId = method?.accountId ?? (walletsList.some((a) => a.id === selectedAccount) ? selectedAccount : activeWallets[0]?.id ?? DEFAULT_WALLET_ID);
      const methodId = method?.id ?? (keepOriginalMethod ? original.methodId : null);
      const methodName = method ? methodLabel(method) : keepOriginalMethod ? original.methodName : null;
      const card = type === "out" && method?.cardId ? cardsList.find((c) => c.id === method.cardId) ?? null : null;
      const installments = card ? Math.max(1, Math.min(48, Math.round(Number(installmentsText) || 1))) : 1;
      if (original) {
        applyData(editTransaction(currentData(), original.id, {
          amountCents,
          type,
          description,
          category,
          categoryName: categoryLabel(category),
          accountId,
          accountName: walletLabel(accountId),
          methodId,
          methodName,
          cardId: card?.id ?? null,
          cardName: card ? cardLabel(card) : null,
          installments,
          createdAt: when.iso,
          hasTime: when.hasTime,
        }, new Date(), {
          categoryName: categoryLabel(original.category),
          accountName: walletLabel(original.accountId),
        }));
      } else {
        const tx = makeTransaction({ amountCents, type, description, category, accountId, methodId, methodName, cardId: card?.id ?? null, cardName: card ? cardLabel(card) : null, installments, now: new Date(when.iso), hasTime: when.hasTime });
        applyTransactions([tx, ...transactionsRef.current]);
      }
    }
    setAmount("");
    setDescription("");
    setEditingItem(null);
    setFormError("");
    closeQuickCreate();
    setModal(null);
  };

  const handleDelete = (id: string) => {
    // Apagar o lancamento de juros limpa o juros do movimento ligado.
    if (obligationMovementsRef.current.some((mv) => mv.linkedTransactionId === id)) {
      applyData({ ...currentData(),
        transactions: transactionsRef.current.filter((tx) => tx.id !== id),
        obligationMovements: obligationMovementsRef.current.map((mv) =>
          mv.linkedTransactionId === id ? { ...mv, interestCents: 0, linkedTransactionId: null } : mv) });
      return;
    }
    applyTransactions(transactionsRef.current.filter((tx) => tx.id !== id));
  };
  const handleDeleteCardMovement = (id: string) => {
    applyData({ ...currentData(), cardMovements: cardMovementsRef.current.filter((mv) => mv.id !== id) });
  };
  const handleDeleteTransfer = (id: string) => {
    applyData({ ...currentData(), transfers: transfersRef.current.filter((tr) => tr.id !== id) });
  };

  // ── Dinheiro com pessoas ──
  const openNewObligation = (kind: ObligationKind) => {
    const now = new Date();
    setPeopleKind(kind); setEditingObligationId(null); setPersonName("");
    setCounterpartyKind("person");
    setPeopleAmount(""); setPeopleDescription(""); setPeopleDue("");
    setPeopleInstallments("1"); setPeopleError(""); setConfirmDeleteObligation(false);
    setPeopleAccount(activeWallets[0]?.id ?? DEFAULT_WALLET_ID);
    setPeopleDate(localDateText(now)); setPeopleTime(localTimeText(now));
    setModal("people");
  };
  const openEditObligation = (ob: Obligation) => {
    setPeopleKind(ob.kind); setEditingObligationId(ob.id); setPersonName(ob.person);
    setCounterpartyKind(ob.counterpartyKind ?? "person");
    setPeopleAmount((ob.principalCents / 100).toFixed(2));
    setPeopleDescription(ob.description); setPeopleDue(ob.dueDate ?? "");
    setPeopleInstallments(String(ob.installments)); setPeopleError("");
    setConfirmDeleteObligation(false); setPeopleAccount(ob.accountId);
    const when = new Date(ob.createdAt);
    setPeopleDate(localDateText(when)); setPeopleTime(ob.hasTime ? localTimeText(when) : "");
    setModal("people");
  };
  const handleSaveObligation = () => {
    const amountCents = parseAmountToCents(peopleAmount);
    if (!personName.trim()) return setPeopleError(t.invalidPerson);
    if (amountCents === null) return setPeopleError(t.invalidAmount);
    const when = parseDateTimeText(peopleDate, peopleTime);
    if (!when) return setPeopleError(t.invalidDate);
    if (peopleDue && !parseDateTimeText(peopleDue, "")) return setPeopleError(t.invalidDate);
    const installments = Math.max(1, Math.min(48, Math.round(Number(peopleInstallments) || 1)));
    if (editingObligationId) {
      const original = obligationsRef.current.find((ob) => ob.id === editingObligationId);
      const dataNow = currentData();
      const next = editObligation(dataNow, editingObligationId, {
        person: personName, counterpartyKind, principalCents: amountCents, accountId: peopleAccount,
        accountName: walletLabel(peopleAccount), description: peopleDescription,
        dueDate: peopleDue || null, installments, createdAt: when.iso, hasTime: when.hasTime,
      }, new Date(), original ? walletLabel(original.accountId) : null);
      if (next === dataNow && original && (original.principalCents !== amountCents || original.person !== personName.trim() || original.accountId !== peopleAccount)) {
        // editObligation recusa principal menor que o ja baixado.
        return setPeopleError(t.invalidObligationAmount);
      }
      applyData(next);
    } else {
      const ob = makeObligation({ kind: peopleKind, person: personName, counterpartyKind, principalCents: amountCents,
        accountId: peopleAccount, description: peopleDescription, dueDate: peopleDue || null,
        installments, now: new Date(when.iso), hasTime: when.hasTime });
      applyData({ ...currentData(), obligations: [ob, ...obligationsRef.current] });
    }
    setPeopleError(""); setModal(null);
  };
  const handleDeleteObligation = () => {
    if (!editingObligationId) return;
    applyData(deleteObligation(currentData(), editingObligationId));
    setEditingObligationId(null); setConfirmDeleteObligation(false); setModal(null);
  };
  const openObligationMovement = (ob: Obligation, kind: ObligationMovementKind) => {
    const now = new Date();
    setMovementTarget({ obligationId: ob.id, kind, editingId: null });
    setMvAmount(""); setMvInterest(""); setMvDescription(""); setMvError("");
    setMvAccount(ob.accountId);
    setMvDate(localDateText(now)); setMvTime(localTimeText(now));
    setModal("peopleMovement");
  };
  const openEditObligationMovement = (om: ObligationMovement) => {
    setMovementTarget({ obligationId: om.obligationId, kind: om.kind, editingId: om.id });
    setMvAmount((om.amountCents / 100).toFixed(2));
    setMvInterest(om.interestCents > 0 ? (om.interestCents / 100).toFixed(2) : "");
    setMvDescription(om.description); setMvError(""); setMvAccount(om.accountId);
    const when = new Date(om.createdAt);
    setMvDate(localDateText(when)); setMvTime(om.hasTime ? localTimeText(when) : "");
    setModal("peopleMovement");
  };
  const movementSummary = movementTarget
    ? peopleSummaries.find((row) => row.obligation.id === movementTarget.obligationId)
    : undefined;
  const handleSaveObligationMovement = () => {
    if (!movementTarget || !movementSummary) return;
    const amountCents = parseAmountToCents(mvAmount);
    if (amountCents === null) return setMvError(t.invalidAmount);
    const interestCents = mvInterest.trim() ? parseAmountToCents(mvInterest) : 0;
    if (interestCents === null) return setMvError(t.invalidAmount);
    const when = parseDateTimeText(mvDate, mvTime);
    if (!when) return setMvError(t.invalidDate);
    // Cabe no saldo? Ao editar, o proprio movimento sai da conta.
    const without = movementTarget.editingId
      ? { obligations: obligationsRef.current, obligationMovements: obligationMovementsRef.current.filter((mv) => mv.id !== movementTarget.editingId) }
      : { obligations: obligationsRef.current, obligationMovements: obligationMovementsRef.current };
    const fitSummary = obligationSummaries(without).find((row) => row.obligation.id === movementTarget.obligationId);
    if (!fitSummary || !obligationMovementFits(fitSummary, movementTarget.kind, amountCents)) {
      return setMvError(t.invalidObligationAmount);
    }
    if (movementTarget.editingId) {
      const original = obligationMovementsRef.current.find((mv) => mv.id === movementTarget.editingId);
      applyData(editObligationMovement(currentData(), movementTarget.editingId, {
        accountId: mvAccount, accountName: walletLabel(mvAccount), amountCents,
        interestCents, description: mvDescription, createdAt: when.iso, hasTime: when.hasTime,
        interestLabel: t.interest.replace(/ \(.*\)$/, ""),
      }, new Date(), original ? walletLabel(original.accountId) : null));
    } else {
      applyData(addObligationMovement(currentData(), {
        obligationId: movementTarget.obligationId, kind: movementTarget.kind,
        accountId: mvAccount, amountCents, interestCents, description: mvDescription,
        now: new Date(when.iso), hasTime: when.hasTime,
        interestLabel: t.interest.replace(/ \(.*\)$/, ""),
      }));
    }
    setMvError(""); setMovementTarget(null); setModal(null);
  };
  const handleDeleteObligationMovement = (id: string) => {
    applyData(deleteObligationMovement(currentData(), id));
    setMovementTarget(null); setModal(null);
  };

  const handleSyncNow = useCallback(async (): Promise<boolean> => {
    const result = await stoicData.check();
    if (result.kind === "signed-out") return false;
    if (stoicData.conflict) return false; // a tela pergunta carregar/manter
    if (
      result.kind === "empty" ||
      result.kind === "local-newer" ||
      stoicData.pendingSince
    ) {
      return stoicData.flush();
    }
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stoicData.check, stoicData.flush, stoicData.conflict, stoicData.pendingSince]);

  const handleConflictLoad = async () => {
    const data = await stoicData.resolveConflict("remote");
    if (data) {
      // Existência segue o servidor, mas revisões dos dois lados se
      // unem e a edição mais nova vence; sobe de novo para o
      // histórico mesclado não se perder no servidor.
      const merged = mergeRevisionHistories(sanitizeCashData(data), currentData());
      applyData(merged, true);
    }
  };

  const handleConflictKeep = async () => {
    const remote = conflict?.remote.data as CashData | undefined;
    const merged = remote
      ? mergeRevisionHistories(currentData(), sanitizeCashData(remote))
      : currentData();
    applyData(merged, false);
    await stoicData.resolveConflict("local", merged);
  };

  // Reset de outro aparelho vence: aplica sem perguntar, para os
  // dados antigos daqui nao ressuscitarem por cima do reset.
  useEffect(() => {
    const remoteReset = (conflict?.remote.data as CashData | undefined)?.resetAt;
    if (remoteReset && (!resetAtRef.current || Date.parse(remoteReset) > Date.parse(resetAtRef.current))) {
      void handleConflictLoad();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conflict]);

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(HTML_LANG[language], {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(iso));

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat(HTML_LANG[language], {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  // Data + hora do lançamento; sem hora registrada, marca clara.
  const formatWhen = (iso: string, hasTime: boolean) =>
    hasTime ? `${formatDate(iso)} ${formatTime(iso)}` : `${formatDate(iso)} · ${t.noTime}`;

  const formatEditedAt = (iso: string) =>
    new Intl.DateTimeFormat(HTML_LANG[language], {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  // Linhas "campo: antes → depois" de uma revisão de lançamento.
  const txRevisionLines = (revision: Transaction["revisions"][number]): string[] => {
    const { before, after } = revision;
    const lines: string[] = [];
    if (before.amountCents !== after.amountCents)
      lines.push(`${t.amount}: ${formatMoney(before.amountCents, language)} → ${formatMoney(after.amountCents, language)}`);
    if (before.type !== after.type)
      lines.push(`${before.type === "in" ? t.typeIn : t.typeOut} → ${after.type === "in" ? t.typeIn : t.typeOut}`);
    if (before.description !== after.description)
      lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.category !== after.category)
      lines.push(`${t.category}: ${before.categoryName ?? categoryLabel(before.category)} → ${after.categoryName ?? categoryLabel(after.category)}`);
    if (before.methodId !== after.methodId || before.methodName !== after.methodName)
      lines.push(`${t.wallet}: ${before.methodName ?? (before.methodId ? methodLabel(before.methodId) : "—")} → ${after.methodName ?? (after.methodId ? methodLabel(after.methodId) : "—")}`);
    if (before.cardId !== after.cardId || before.installments !== after.installments)
      lines.push(`${t.creditCards}: ${before.cardName ?? "—"} ${before.installments}x → ${after.cardName ?? "—"} ${after.installments}x`);
    if (before.accountId !== after.accountId)
      lines.push(`${t.account}: ${before.accountName ?? walletLabel(before.accountId)} → ${after.accountName ?? walletLabel(after.accountId)}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime)
      lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };

  const transferRevisionLines = (revision: Transfer["revisions"][number]): string[] => {
    const { before, after } = revision;
    const lines: string[] = [];
    if (before.amountCents !== after.amountCents)
      lines.push(`${t.amount}: ${formatMoney(before.amountCents, language)} → ${formatMoney(after.amountCents, language)}`);
    if (before.fromAccountId !== after.fromAccountId)
      lines.push(`${t.fromWallet}: ${before.fromAccountName ?? walletLabel(before.fromAccountId)} → ${after.fromAccountName ?? walletLabel(after.fromAccountId)}`);
    if (before.toAccountId !== after.toAccountId)
      lines.push(`${t.toWallet}: ${before.toAccountName ?? walletLabel(before.toAccountId)} → ${after.toAccountName ?? walletLabel(after.toAccountId)}`);
    if (before.description !== after.description)
      lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime)
      lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };

  const cardMovementRevisionLines = (revision: CardMovement["revisions"][number]): string[] => {
    const { before, after } = revision; const lines: string[] = [];
    if (before.amountCents !== after.amountCents) lines.push(`${t.amount}: ${formatMoney(before.amountCents, language)} → ${formatMoney(after.amountCents, language)}`);
    if (before.accountId !== after.accountId) lines.push(`${t.account}: ${before.accountName ?? walletLabel(before.accountId)} → ${after.accountName ?? walletLabel(after.accountId)}`);
    if (before.description !== after.description) lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime) lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };
  const obligationRevisionLines = (revision: Obligation["revisions"][number]): string[] => {
    const { before, after } = revision; const lines: string[] = [];
    if (before.person !== after.person) lines.push(`${t.person}: ${before.person} → ${after.person}`);
    if (before.counterpartyKind !== after.counterpartyKind) lines.push(`${t.personOrInstitution}: ${before.counterpartyKind === "institution" ? t.institution : t.personKind} → ${after.counterpartyKind === "institution" ? t.institution : t.personKind}`);
    if (before.principalCents !== after.principalCents) lines.push(`${t.amount}: ${formatMoney(before.principalCents, language)} → ${formatMoney(after.principalCents, language)}`);
    if (before.accountId !== after.accountId) lines.push(`${t.account}: ${before.accountName ?? walletLabel(before.accountId)} → ${after.accountName ?? walletLabel(after.accountId)}`);
    if (before.dueDate !== after.dueDate) lines.push(`${t.dueDate}: ${before.dueDate ?? "—"} → ${after.dueDate ?? "—"}`);
    if (before.installments !== after.installments) lines.push(`${t.installments}: ${before.installments}x → ${after.installments}x`);
    if (before.description !== after.description) lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime) lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };
  const obligationMovementRevisionLines = (revision: ObligationMovement["revisions"][number]): string[] => {
    const { before, after } = revision; const lines: string[] = [];
    if (before.amountCents !== after.amountCents) lines.push(`${t.amount}: ${formatMoney(before.amountCents, language)} → ${formatMoney(after.amountCents, language)}`);
    if (before.interestCents !== after.interestCents) lines.push(`${t.interest}: ${formatMoney(before.interestCents, language)} → ${formatMoney(after.interestCents, language)}`);
    if (before.accountId !== after.accountId) lines.push(`${t.account}: ${before.accountName ?? walletLabel(before.accountId)} → ${after.accountName ?? walletLabel(after.accountId)}`);
    if (before.description !== after.description) lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime) lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };
  const crossRevisionLines = (revision: CrossBoxMovement["revisions"][number]): string[] => {
    const { before, after } = revision; const lines: string[] = [];
    if (before.amountCents !== after.amountCents) lines.push(`${t.amount}: ${formatMoney(before.amountCents, language)} → ${formatMoney(after.amountCents, language)}`);
    if (before.fromBoxId !== after.fromBoxId || before.toBoxId !== after.toBoxId)
      lines.push(`${t.boxes}: ${boxLabel(before.fromBoxId, before.fromBoxName)} → ${boxLabel(before.toBoxId, before.toBoxName)} · ${boxLabel(after.fromBoxId, after.fromBoxName)} → ${boxLabel(after.toBoxId, after.toBoxName)}`);
    if (before.description !== after.description) lines.push(`${t.description}: ${before.description || "—"} → ${after.description || "—"}`);
    if (before.dueDate !== after.dueDate) lines.push(`${t.dueDate}: ${before.dueDate ?? "—"} → ${after.dueDate ?? "—"}`);
    if (before.createdAt !== after.createdAt || before.hasTime !== after.hasTime) lines.push(`${t.date}: ${formatWhen(before.createdAt, before.hasTime)} → ${formatWhen(after.createdAt, after.hasTime)}`);
    return lines;
  };
  const historyCross = historyItem?.kind === "cross" ? crossMovements.find((cm) => cm.id === historyItem.id) : undefined;
  const historyObligation = historyItem?.kind === "obligation" ? obligations.find((ob) => ob.id === historyItem.id) : undefined;
  const historyObligationMovement = historyItem?.kind === "obmv" ? obligationMovements.find((mv) => mv.id === historyItem.id) : undefined;
  const historyCardMovement = historyItem?.kind === "cardmv" ? cardMovements.find((mv) => mv.id === historyItem.id) : undefined;
  const historyTx = historyItem?.kind === "tx"
    ? transactions.find((tx) => tx.id === historyItem.id)
    : undefined;
  const historyTransfer = historyItem?.kind === "transfer"
    ? transfers.find((tr) => tr.id === historyItem.id)
    : undefined;

  const languageOptions: { id: LanguagePreference; label: string }[] = [
    { id: "system", label: t.languageSystem },
    { id: "pt", label: "Português" },
    { id: "en", label: "English" },
    { id: "es", label: "Español" },
    { id: "de", label: "Deutsch" },
    { id: "it", label: "Italiano" },
    { id: "ja", label: "日本語" },
    { id: "he", label: "עברית" },
  ];
  const currentLanguageLabel =
    languageOptions.find((option) => option.id === languagePreference)
      ?.label ?? t.languageSystem;
  const themeOptions: { id: "light" | "dark" | "system"; label: string }[] = [
    { id: "light", label: t.themeLight },
    { id: "dark", label: t.themeDark },
    { id: "system", label: t.themeSystem },
  ];

  const dateField = (label: string, value: string, setter: (v: string) => void) => (
    <View style={styles.dateField}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === "web" ? React.createElement("input", {
        type: "date", value, dir: "ltr", "aria-label": label,
        onChange: (event: { target: { value: string } }) => setter(event.target.value),
        style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
      }) : (
        <TextInput style={[styles.input, styles.dateTimeInput]} value={value} onChangeText={setter}
          placeholder="AAAA-MM-DD" placeholderTextColor={colors.text}
          keyboardType="numbers-and-punctuation" accessibilityLabel={label} />
      )}
    </View>
  );
  const timeField = (label: string, value: string, setter: (v: string) => void) => (
    <View style={styles.timeField}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === "web" ? React.createElement("input", {
        type: "time", value, dir: "ltr", "aria-label": label,
        onChange: (event: { target: { value: string } }) => setter(event.target.value),
        style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
      }) : (
        <TextInput style={[styles.input, styles.dateTimeInput]} value={value} onChangeText={setter}
          placeholder="HH:MM" placeholderTextColor={colors.text}
          keyboardType="numbers-and-punctuation" accessibilityLabel={label} />
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      {/* ── Cabecalho fixo: fora da rolagem, sempre no topo ── */}
      <View style={styles.headerWrap}>
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.h1}>Cash Commit</Text>
            <FeedbackPressable
              onPress={() => { setBoxError(""); setDeletingBoxId(null); setModal("boxes"); }}
              style={styles.boxSelector}
              accessibilityRole="button"
              accessibilityLabel={`${t.activeBox}: ${activeBox ? boxLabel(activeBox) : t.mainBox}. ${t.boxes}`}
            >
              <Text style={styles.boxSelectorText} numberOfLines={1}>
                {activeBox ? boxLabel(activeBox) : t.mainBox}
              </Text>
              <ActionIcon name="chevronDown" color={colors.text} size={16} />
            </FeedbackPressable>
          </View>
          <FeedbackPressable
            onPress={() => {
              setMenuView("main");
              setLanguageOpen(false);
              setModal("menu");
            }}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={t.menu}
          >
            <ActionIcon name="menu" color={colors.text} />
          </FeedbackPressable>
        </View>
      </View>
      {screen === "home" ? (
        <View style={styles.home}>
        <ScrollView
          key={loaded ? "home-loaded" : "home-loading"}
          style={styles.homeScroll}
          contentContainerStyle={styles.homeContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        <View style={styles.homeGrid}>
        {/* ── Saldo atual + balanco do mes ── */}
        <View style={[styles.card, styles.homeCard, styles.homeGridCard]}>
          <Text style={styles.cardTitle}>{walletFilter === "all" ? t.totalCash : walletLabel(walletFilter)}</Text>
          <Text style={styles.balance}>
            {formatMoney(currentBalance, language)}
          </Text>
          {(cardsList.length > 0 || obligations.length > 0) && walletFilter === "all" ? (
            <>
              {cash.cardReservedCents > 0 ? <Text style={styles.totalsLine}>{t.reservedCash}: {formatMoney(cash.cardReservedCents, language)}</Text> : null}
              {cash.heldCents > 0 ? <Text style={styles.totalsLine}>{t.heldMoney}: {formatMoney(cash.heldCents, language)}</Text> : null}
              <Text style={styles.totalsLine}>{t.freeCash}: {formatMoney(cash.freeCents, language)}</Text>
              {cash.debtCents > 0 ? <Text style={styles.totalsLine}>{t.debts}: {formatMoney(cash.debtCents, language)}</Text> : null}
              {cash.receivableCents > 0 ? <Text style={styles.totalsLine}>{t.receivables}: {formatMoney(cash.receivableCents, language)}</Text> : null}
              {cash.toReplaceCents > 0 ? <Text style={[styles.totalsLine, styles.overdueText]}>{t.toReplace}: {formatMoney(cash.toReplaceCents, language)}</Text> : null}
              {cash.investedCents !== 0 ? <Text style={styles.totalsLine}>{t.investedLimit}: {formatMoney(cash.investedCents, language)}</Text> : null}
              {cash.futureCommittedCents > 0 ? <Text style={styles.totalsLine}>{t.futureCommitted}: {formatMoney(cash.futureCommittedCents, language)}</Text> : null}
            </>
          ) : null}
          <Text style={styles.label}>{t.byAccount}</Text>
          <View style={styles.chips}>
            <FeedbackPressable
              style={[styles.chip, walletFilter === "all" && styles.btnPrimary]}
              onPress={() => setWalletFilter("all")}
              accessibilityRole="button"
              accessibilityState={{ selected: walletFilter === "all" }}
            >
              <Text style={walletFilter === "all" ? styles.btnPrimaryText : styles.btnText}>
                {t.allWallets} · {formatMoney(cash.totalCents, language)}
              </Text>
            </FeedbackPressable>
            {balances.map(({ wallet: item, balanceCents }) => (
              <FeedbackPressable
                key={item.id}
                style={[styles.chip, walletFilter === item.id && styles.btnPrimary]}
                onPress={() => setWalletFilter(walletFilter === item.id ? "all" : item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: walletFilter === item.id }}
              >
                <Text style={walletFilter === item.id ? styles.btnPrimaryText : styles.btnText}>
                  {walletLabel(item)}{item.archived ? ` (${t.archived})` : ""} · {formatMoney(balanceCents, language)}
                </Text>
              </FeedbackPressable>
            ))}
          </View>
          <View style={styles.monthNav}>
            <FeedbackPressable
              style={styles.iconBtn}
              onPress={() => setMonthOffset((offset) => offset - 1)}
              accessibilityRole="button"
              accessibilityLabel={t.previousMonth}
            >
              <ActionIcon
                name={language === "he" ? "chevronRight" : "chevronLeft"}
                color={colors.text}
              />
            </FeedbackPressable>
            <Text style={styles.monthName}>{monthName}</Text>
            <FeedbackPressable
              style={styles.iconBtn}
              disabled={monthOffset >= 0}
              onPress={() =>
                setMonthOffset((offset) => Math.min(0, offset + 1))
              }
              accessibilityRole="button"
              accessibilityLabel={t.nextMonth}
            >
              <ActionIcon
                name={language === "he" ? "chevronLeft" : "chevronRight"}
                color={colors.text}
              />
            </FeedbackPressable>
          </View>
          <Text style={styles.totalsLine}>
            {t.monthBalance}: {formatMoney(totals.balanceCents, language)}
          </Text>
          <Text style={styles.totalsLine}>
            + {formatMoney(totals.inCents, language)} {t.monthIn} · −{" "}
            {formatMoney(totals.outCents, language)} {t.monthOut}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
            {signedIn && username ? (
              <StoicName
                name={`@${username}`}
                verified={profile?.verified}
                verifiedUntil={profile?.verifiedUntil}
                language={stoicLanguage}
                textStyle={[styles.syncLine, { marginTop: 0 }]}
              />
            ) : null}
            <Text style={[styles.syncLine, { marginTop: 0 }]}>
              {signedIn && username ? "· " : ""}{syncLabel}
            </Text>
          </View>
        </View>

        {cardSummaries.length > 0 ? (
          <View style={[styles.card, styles.homeCard, styles.homeGridCard]}>
            <Text style={styles.cardTitle}>{t.creditCards}</Text>
            {cardSummaries.map((cs) => (
              <View key={cs.card.id} style={styles.categoryRow}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.txDescription}>{cardLabel(cs.card)}{cs.card.archived ? ` (${t.archived})` : ""}</Text>
                  <Text style={styles.txAmount}>{t.currentInvoice}: {formatMoney(cs.nextInvoiceCents, language)}</Text>
                </View>
                <Text style={styles.txMeta}>
                  {t.totalLimit}: {formatMoney(cs.totalLimitCents, language)} · {t.availableLimit}: {formatMoney(cs.availableCents, language)}
                  {cs.investedCents !== 0 ? ` · ${t.investedLimit}: ${formatMoney(cs.investedCents, language)}` : ""}
                  {cs.reservedCents > 0 ? ` · ${t.reservedCash}: ${formatMoney(cs.reservedCents, language)}` : ""}
                  {cs.futureCommittedCents > 0 ? ` · ${t.futureCommitted}: ${formatMoney(cs.futureCommittedCents, language)}` : ""}
                  {cs.nextDueAt ? ` · ${t.dueDay} ${cs.nextDueAt.getDate()}/${cs.nextDueAt.getMonth() + 1}` : ""}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* ── Dinheiro com pessoas: terceiros, dividas, a receber ── */}
        <View style={[styles.card, styles.homeCard, styles.homeGridCard]}>
          <Text style={styles.cardTitle}>{t.peopleMoney}</Text>
          <Text style={styles.txMeta}>{t.peopleMoneyHint}</Text>
          {obligations.length > 0 ? (
            <Text style={styles.totalsLine}>
              {t.heldMoney}: {formatMoney(cash.heldCents, language)} · {t.debts}: {formatMoney(cash.debtCents, language)} · {t.receivables}: {formatMoney(cash.receivableCents, language)}
              {cash.toReplaceCents > 0 ? ` · ${t.toReplace}: ${formatMoney(cash.toReplaceCents, language)}` : ""}
            </Text>
          ) : <Text style={styles.bodyText}>{t.noPeople}</Text>}
          {peopleSummaries.map((row) => {
            const ob = row.obligation;
            return (
              <View key={ob.id} style={styles.categoryRow}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.txDescription}>{ob.person}{ob.counterpartyKind === "institution" ? ` (${t.institution})` : ""} · {obligationKindLabel(ob.kind)}</Text>
                  <Text style={styles.txAmount}>{row.settled ? t.settledLabel : formatMoney(row.balanceCents, language)}</Text>
                </View>
                <Text style={[styles.txMeta, row.overdue && styles.overdueText]}>
                  {t.owedBalance}: {formatMoney(row.balanceCents, language)} · {walletLabel(ob.accountId)}
                  {ob.dueDate ? ` · ${t.dueDate} ${ob.dueDate.split("-").reverse().join("/")}${row.overdue ? ` · ${t.overdue}` : ""}` : ""}
                  {ob.installments > 1 ? ` · ${ob.installments}x ${formatMoney(row.installmentCents, language)}` : ""}
                  {ob.kind === "held" && !row.settled ? ` · ${t.presentHeld}: ${formatMoney(row.presentCents, language)}` : ""}
                  {row.toReplaceCents > 0 ? ` · ${t.toReplace}: ${formatMoney(row.toReplaceCents, language)}` : ""}
                  {ob.description ? ` · ${ob.description}` : ""}
                </Text>
                <View style={styles.chips}>
                  {!row.settled ? (
                    <FeedbackPressable style={styles.chip} onPress={() => openObligationMovement(ob, "decrease")} accessibilityRole="button" accessibilityLabel={`${obligationActionLabel(ob.kind, "decrease")}: ${ob.person}`}>
                      <Text style={styles.btnText}>{obligationActionLabel(ob.kind, "decrease")}</Text>
                    </FeedbackPressable>
                  ) : null}
                  {ob.kind === "held" && row.presentCents > 0 ? (
                    <FeedbackPressable style={styles.chip} onPress={() => openObligationMovement(ob, "spend")} accessibilityRole="button" accessibilityLabel={`${t.spendHeld}: ${ob.person}`}>
                      <Text style={styles.btnText}>{t.spendHeld}</Text>
                    </FeedbackPressable>
                  ) : null}
                  {ob.kind === "held" && row.toReplaceCents > 0 ? (
                    <FeedbackPressable style={styles.chip} onPress={() => openObligationMovement(ob, "replace")} accessibilityRole="button" accessibilityLabel={`${t.replaceHeld}: ${ob.person}`}>
                      <Text style={styles.btnText}>{t.replaceHeld}</Text>
                    </FeedbackPressable>
                  ) : null}
                  <FeedbackPressable style={styles.chip} onPress={() => openObligationMovement(ob, "increase")} accessibilityRole="button" accessibilityLabel={`${obligationActionLabel(ob.kind, "increase")}: ${ob.person}`}>
                    <Text style={styles.btnText}>{obligationActionLabel(ob.kind, "increase")}</Text>
                  </FeedbackPressable>
                  <FeedbackPressable style={styles.iconBtnSmall} onPress={() => openEditObligation(ob)} accessibilityRole="button" accessibilityLabel={`${t.edit}: ${ob.person}`}>
                    <ActionIcon name="edit" color={colors.text} size={18} />
                  </FeedbackPressable>
                  {ob.revisions.length > 0 ? (
                    <FeedbackPressable style={styles.iconBtnSmall} onPress={() => { setHistoryItem({ kind: "obligation", id: ob.id }); setModal("history"); }} accessibilityRole="button" accessibilityLabel={t.history}>
                      <ActionIcon name="history" color={colors.text} size={18} />
                    </FeedbackPressable>
                  ) : null}
                </View>
              </View>
            );
          })}
          <View style={[styles.chips, { marginTop: 10 }]}>
            <FeedbackPressable style={styles.chip} onPress={() => openNewObligation("held")} accessibilityRole="button" accessibilityLabel={t.holdForSomeone}>
              <ActionIcon name="plus" color={colors.text} size={16} />
              <Text style={styles.btnText}>{t.holdForSomeone}</Text>
            </FeedbackPressable>
            <FeedbackPressable style={styles.chip} onPress={() => openNewObligation("debt")} accessibilityRole="button" accessibilityLabel={t.borrowMoney}>
              <ActionIcon name="plus" color={colors.text} size={16} />
              <Text style={styles.btnText}>{t.borrowMoney}</Text>
            </FeedbackPressable>
            <FeedbackPressable style={styles.chip} onPress={() => openNewObligation("receivable")} accessibilityRole="button" accessibilityLabel={t.lendMoney}>
              <ActionIcon name="plus" color={colors.text} size={16} />
              <Text style={styles.btnText}>{t.lendMoney}</Text>
            </FeedbackPressable>
          </View>
        </View>

        {/* ── Grafico: entradas x saidas dos ultimos 6 meses ── */}
        <View style={[styles.card, styles.homeCard, styles.homeGridCard, styles.chartCard]}>
          <View style={styles.chartHeader}>
            <Text style={[styles.cardTitle, styles.chartTitle]}>{t.chartTitle}</Text>
            <Text style={styles.chartLegend}>■ {t.monthIn} · □ {t.monthOut}</Text>
          </View>
          <View style={styles.chart}>
            {series.map((point) => (
              <View
                key={`${point.year}-${point.month}`}
                style={styles.chartColumn}
                accessibilityLabel={`${shortMonth(point.year, point.month)} ${point.year}: + ${formatMoney(point.inCents, language)}, − ${formatMoney(point.outCents, language)}`}
              >
                <View style={[styles.chartBars, { height: chartHeight }]}>
                  <View
                    style={[
                      styles.chartBarIn,
                      {
                        height: Math.max(
                          point.inCents > 0 ? 3 : 0,
                          Math.round((point.inCents / chartMax) * chartHeight * 0.82),
                        ),
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.chartBarOut,
                      {
                        height: Math.max(
                          point.outCents > 0 ? 3 : 0,
                          Math.round((point.outCents / chartMax) * chartHeight * 0.82),
                        ),
                      },
                    ]}
                  />
                </View>
                <Text style={styles.chartLabel}>
                  {shortMonth(point.year, point.month)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.card, styles.homeCard, styles.homeGridCard, styles.categoryCard]}>
            <Text style={styles.cardTitle}>
              {t.byCategory} · {monthName}
            </Text>
            <View style={styles.categoryList}>
            {!loaded ? (
              <Text style={styles.bodyText}>{t.balanceLoading}</Text>
            ) : categories.length === 0 ? (
              <Text style={styles.bodyText}>{t.emptyMonth}</Text>
            ) : categories.map((row) => (
              <View key={row.category} style={styles.categoryRow}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.txDescription}>
                    {categoryLabel(row.category)}
                  </Text>
                  <Text style={styles.txAmount}>
                    {formatMoney(row.balanceCents, language)}
                    {row.outCents > 0
                      ? ` · ${categoryShares.get(row.category) ?? 0}%`
                      : ""}
                  </Text>
                </View>
                <View style={styles.categoryBarTrack}>
                  <View
                    style={[
                      styles.categoryBar,
                      {
                        width: `${Math.round(
                          ((row.inCents + row.outCents) / categoryMax) * 100,
                        )}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.txMeta}>
                  + {formatMoney(row.inCents, language)} · −{" "}
                  {formatMoney(row.outCents, language)}
                </Text>
              </View>
            ))}
            </View>
        </View>

        {/* ── Conflito de sync ── */}
        {conflict ? (
          <View style={[styles.card, styles.homeCard, styles.homeGridCardWide]}>
            <Text style={styles.cardTitle}>{t.conflictTitle}</Text>
            <Text style={styles.bodyText}>{t.conflictBody}</Text>
            <View style={styles.row}>
              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                onPress={handleConflictLoad}
              >
                <Text style={styles.btnPrimaryText}>{t.conflictLoad}</Text>
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.btn, styles.flexBtn]}
                onPress={handleConflictKeep}
              >
                <Text style={styles.btnText}>{t.conflictKeep}</Text>
              </FeedbackPressable>
            </View>
          </View>
        ) : null}
        </View>
        </ScrollView>

          {/* ── Extrato + botao grande +: rodape no retrato, barra vertical a direita no landscape ── */}
          <View
            key={"home-actions-" + themeMode}
            style={[styles.homeActions, { backgroundColor: colors.background }]}
          >
            <FeedbackPressable
              style={[styles.statementBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={openStatement}
              accessibilityRole="button"
              accessibilityLabel={t.statement}
            >
              <ActionIcon name="statement" color={colors.text} size={26} />
              <Text style={styles.statementBtnText}>{t.statement}</Text>
            </FeedbackPressable>
            <Pressable
              style={(state) => [
                styles.plusBtn,
                { backgroundColor: colors.primary, borderColor: colors.border },
                (state.pressed ||
                  (state as { hovered?: boolean }).hovered) &&
                  styles.plusBtnPressed,
              ]}
              onPress={openNewCommit}
              accessibilityRole="button"
              accessibilityLabel={t.newTransaction}
              {...({ title: t.newTransaction } as object)}
            >
              <ActionIcon name="plus" color={colors.onPrimary} size={40} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.statementScreen}>
          <View style={styles.statementHeader}>
            <FeedbackPressable
              style={styles.iconBtn}
              onPress={closeStatement}
              accessibilityRole="button"
              accessibilityLabel={t.back}
            >
              <ActionIcon
                name={language === "he" ? "chevronRight" : "chevronLeft"}
                color={colors.text}
              />
            </FeedbackPressable>
            <Text style={styles.statementTitle}>{t.statement}</Text>
            <FeedbackPressable
              style={styles.iconBtn}
              onPress={openNewCommit}
              accessibilityRole="button"
              accessibilityLabel={t.newTransaction}
            >
              <ActionIcon name="plus" color={colors.text} />
            </FeedbackPressable>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
          <View style={[styles.card, styles.homeCard, styles.filterCard]}>
          <View style={[styles.monthNav, styles.statementMonthNav]}>
            <FeedbackPressable
              style={styles.iconBtn}
              onPress={() => setMonthOffset((offset) => offset - 1)}
              accessibilityRole="button"
              accessibilityLabel={t.previousMonth}
            >
              <ActionIcon
                name={language === "he" ? "chevronRight" : "chevronLeft"}
                color={colors.text}
              />
            </FeedbackPressable>
            <Text style={styles.monthName}>{monthName}</Text>
            <FeedbackPressable
              style={styles.iconBtn}
              disabled={monthOffset >= 0}
              onPress={() =>
                setMonthOffset((offset) => Math.min(0, offset + 1))
              }
              accessibilityRole="button"
              accessibilityLabel={t.nextMonth}
            >
              <ActionIcon
                name={language === "he" ? "chevronLeft" : "chevronRight"}
                color={colors.text}
              />
            </FeedbackPressable>
          </View>
          <View style={styles.filterBar}>
            <FeedbackPressable
              style={[styles.chip, styles.filterToggle, filtersOpen && styles.btnPrimary]}
              onPress={() => setFiltersOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={t.filters}
              accessibilityState={{ expanded: filtersOpen }}
            >
              <ActionIcon name="filter" color={filtersOpen ? colors.onPrimary : colors.text} size={18} />
              <Text style={filtersOpen ? styles.btnPrimaryText : styles.btnText}>
                {t.filters}
                {[walletFilter, methodFilter, categoryFilter, typeFilter, dayFilter || "all"].filter((f) => f !== "all").length > 0
                  ? ` · ${[walletFilter, methodFilter, categoryFilter, typeFilter, dayFilter || "all"].filter((f) => f !== "all").length}`
                  : ""}
              </Text>
              <ActionIcon name={filtersOpen ? "chevronUp" : "chevronDown"} color={filtersOpen ? colors.onPrimary : colors.text} size={16} />
            </FeedbackPressable>
            {walletFilter !== "all" || methodFilter !== "all" || categoryFilter !== "all" || typeFilter !== "all" || dayFilter !== "" ? (
              <FeedbackPressable
                style={styles.chip}
                onPress={() => { setWalletFilter("all"); setMethodFilter("all"); setCategoryFilter("all"); setTypeFilter("all"); setDayFilter(""); }}
                accessibilityRole="button"
                accessibilityLabel={t.clearFilters}
              >
                <ActionIcon name="close" color={colors.text} size={14} />
                <Text style={styles.btnText}>{t.clearFilters}</Text>
              </FeedbackPressable>
            ) : null}
          </View>
          {walletFilter !== "all" || methodFilter !== "all" || categoryFilter !== "all" || typeFilter !== "all" || dayFilter !== "" ? (
            <Text style={styles.activeFilters}>
              {[
                walletFilter !== "all" ? walletLabel(walletFilter) : null,
                methodFilter !== "all" ? methodLabel(methodFilter) : null,
                categoryFilter !== "all" ? categoryLabel(categoryFilter) : null,
                typeFilter !== "all" ? (typeFilter === "people" ? t.peopleFilter : typeFilter === "tx" ? `${t.typeIn}/${t.typeOut}` : typeFilter === "transfer" ? t.transfer : t.creditCards) : null,
                dayFilter !== "" ? dayFilter.split("-").reverse().join("/") : null,
              ].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
          {filtersOpen ? (
          <View style={styles.filterGroups}>
            <View style={styles.filterGroup}>
            <Text style={styles.label}>{t.typeFilter}</Text>
            <View style={styles.chips}>
              {([
                ["all", t.allTypes],
                ["tx", `${t.typeIn}/${t.typeOut}`],
                ["people", t.peopleFilter],
                ["transfer", t.transfer],
                ["cardmv", t.creditCards],
              ] as const).map(([value, label]) => (
                <FeedbackPressable key={value} style={[styles.chip, typeFilter === value && styles.btnPrimary]} onPress={() => setTypeFilter(value)} accessibilityRole="button" accessibilityState={{ selected: typeFilter === value }}>
                  <Text style={typeFilter === value ? styles.btnPrimaryText : styles.btnText}>{label}</Text>
                </FeedbackPressable>
              ))}
            </View>
            </View>
            <View style={styles.filterGroup}>
            <Text style={styles.label}>{t.byDay}</Text>
            {Platform.OS === "web" ? React.createElement("input", {
              type: "date",
              value: dayFilter,
              dir: "ltr",
              "aria-label": t.byDay,
              onChange: (event: { target: { value: string } }) => pickDayFilter(event.target.value),
              style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
            }) : (
              <TextInput
                style={[styles.input, styles.dateTimeInput]}
                value={dayFilter}
                onChangeText={pickDayFilter}
                placeholder="AAAA-MM-DD"
                placeholderTextColor={colors.text}
                keyboardType="numbers-and-punctuation"
                accessibilityLabel={t.byDay}
              />
            )}
            <View style={[styles.chips, { marginTop: 8 }]}>
              <FeedbackPressable
                style={[styles.chip, dayFilter === "" && styles.btnPrimary]}
                onPress={() => setDayFilter("")}
                accessibilityRole="button"
                accessibilityState={{ selected: dayFilter === "" }}
              >
                <Text style={dayFilter === "" ? styles.btnPrimaryText : styles.btnText}>{t.allDays}</Text>
              </FeedbackPressable>
            </View>
            </View>
            <View style={styles.filterGroup}>
            <Text style={styles.label}>{t.byAccount}</Text>
            <View style={styles.chips}>
              <FeedbackPressable
                style={[styles.chip, walletFilter === "all" && styles.btnPrimary]}
                onPress={() => setWalletFilter("all")}
                accessibilityRole="button"
                accessibilityState={{ selected: walletFilter === "all" }}
              >
                <Text style={walletFilter === "all" ? styles.btnPrimaryText : styles.btnText}>{t.allWallets}</Text>
              </FeedbackPressable>
              {balances.map(({ wallet: item }) => (
                <FeedbackPressable
                  key={item.id}
                  style={[styles.chip, walletFilter === item.id && styles.btnPrimary]}
                  onPress={() => setWalletFilter(walletFilter === item.id ? "all" : item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: walletFilter === item.id }}
                >
                  <Text style={walletFilter === item.id ? styles.btnPrimaryText : styles.btnText}>
                    {walletLabel(item)}{item.archived ? ` (${t.archived})` : ""}
                  </Text>
                </FeedbackPressable>
              ))}
            </View>
            </View>
            {methodsList.length > 0 ? (
              <View style={styles.filterGroup}>
                <Text style={styles.label}>{t.methods}</Text>
                <View style={styles.chips}>
                  <FeedbackPressable style={[styles.chip, methodFilter === "all" && styles.btnPrimary]} onPress={() => setMethodFilter("all")} accessibilityRole="button" accessibilityState={{ selected: methodFilter === "all" }}>
                    <Text style={methodFilter === "all" ? styles.btnPrimaryText : styles.btnText}>{t.allAccounts}</Text>
                  </FeedbackPressable>
                  {methodsList.map((item) => (
                    <FeedbackPressable key={item.id} style={[styles.chip, methodFilter === item.id && styles.btnPrimary]} onPress={() => setMethodFilter(methodFilter === item.id ? "all" : item.id)} accessibilityRole="button" accessibilityState={{ selected: methodFilter === item.id }}>
                      <Text style={methodFilter === item.id ? styles.btnPrimaryText : styles.btnText}>{methodLabel(item)} → {item.cardId ? cardLabel(item.cardId) : walletLabel(item.accountId)}</Text>
                    </FeedbackPressable>
                  ))}
                </View>
              </View>
            ) : null}
            <View style={styles.filterGroup}>
            <Text style={styles.label}>{t.category}</Text>
            <View style={styles.chips}>
              <FeedbackPressable style={[styles.chip, categoryFilter === "all" && styles.btnPrimary]} onPress={() => setCategoryFilter("all")} accessibilityRole="button" accessibilityState={{ selected: categoryFilter === "all" }}>
                <Text style={categoryFilter === "all" ? styles.btnPrimaryText : styles.btnText}>{t.allAccounts}</Text>
              </FeedbackPressable>
              {categoriesList.map((item) => (
                <FeedbackPressable
                  key={item.id}
                  style={[styles.chip, categoryFilter === item.id && styles.btnPrimary]}
                  onPress={() => setCategoryFilter(categoryFilter === item.id ? "all" : item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: categoryFilter === item.id }}
                >
                  <Text style={categoryFilter === item.id ? styles.btnPrimaryText : styles.btnText}>{categoryLabel(item)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            </View>
          </View>
          ) : null}
          </View>

        {/* ── Movimentacoes do mes selecionado ── */}
        <Text style={styles.sectionTitle}>{t.monthTransactions}</Text>
        {loaded && statementItems.length === 0 ? (
          <Text style={styles.bodyText}>
            {transactions.length === 0 && transfers.length === 0 && obligations.length === 0 && categoryFilter === "all" ? t.empty : t.emptyMonth}
          </Text>
        ) : (
          statementItems.map((item) => item.kind === "tx" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {item.tx.description || categoryLabel(item.tx.category)}
                </Text>
                <Text style={styles.txMeta}>
                  {categoryLabel(item.tx.category)}{item.tx.methodId ? ` · ${methodLabel(item.tx.methodId, item.tx.methodName)}` : ""}{item.tx.cardId ? ` · ${cardLabel(item.tx.cardId, item.tx.cardName)}${(item.tx.installments ?? 1) > 1 ? ` · ${item.tx.installments}x` : ""}` : ""} · {walletLabel(item.tx.accountId)} · {formatWhen(item.tx.createdAt, item.tx.hasTime)}{item.tx.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
              <Text style={styles.txAmount}>
                {item.tx.type === "in" ? "+" : "−"}{" "}
                {formatMoney(item.tx.amountCents, language)}
              </Text>
              <View style={styles.txActions}>
                <FeedbackPressable
                  onPress={() => openEditTransaction(item.tx)}
                  style={styles.iconBtnSmall}
                  accessibilityLabel={t.edit}
                >
                  <ActionIcon name="edit" color={colors.text} size={18} />
                </FeedbackPressable>
                {item.tx.revisions.length > 0 ? (
                  <FeedbackPressable
                    onPress={() => { setHistoryItem({ kind: "tx", id: item.tx.id }); setModal("history"); }}
                    style={styles.iconBtnSmall}
                    accessibilityLabel={t.history}
                  >
                    <ActionIcon name="history" color={colors.text} size={18} />
                  </FeedbackPressable>
                ) : null}
                <FeedbackPressable
                  onPress={() => handleDelete(item.tx.id)}
                  style={styles.iconBtnSmall}
                  accessibilityLabel={t.delete}
                >
                  <ActionIcon name="trash" color={colors.text} size={18} />
                </FeedbackPressable>
              </View>
              </View>
            </View>
          ) : item.kind === "cardmv" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {item.mv.description || (item.mv.kind === "payment" ? t.invoicePayment : item.mv.kind === "apply" ? t.applyLimit : t.redeemLimit)}
                </Text>
                <Text style={styles.txMeta}>
                  {cardLabel(item.mv.cardId, item.mv.cardName)} · {walletLabel(item.mv.accountId)} · {formatWhen(item.mv.createdAt, item.mv.hasTime)}{item.mv.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
                <Text style={styles.txAmount}>{item.mv.kind === "redeem" ? "+" : "−"} {formatMoney(item.mv.amountCents, language)}</Text>
                <View style={styles.txActions}>
                  <FeedbackPressable onPress={() => openEditCardMovement(item.mv)} style={styles.iconBtnSmall} accessibilityLabel={t.edit}><ActionIcon name="edit" color={colors.text} size={18} /></FeedbackPressable>
                  {item.mv.revisions.length > 0 ? <FeedbackPressable onPress={() => { setHistoryItem({ kind: "cardmv", id: item.mv.id }); setModal("history"); }} style={styles.iconBtnSmall} accessibilityLabel={t.history}><ActionIcon name="history" color={colors.text} size={18} /></FeedbackPressable> : null}
                  <FeedbackPressable onPress={() => handleDeleteCardMovement(item.mv.id)} style={styles.iconBtnSmall} accessibilityLabel={t.delete}><ActionIcon name="trash" color={colors.text} size={18} /></FeedbackPressable>
                </View>
              </View>
            </View>
          ) : item.kind === "obligation" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {obligationActionLabel(item.ob.kind, "create")} · {item.ob.person}{item.ob.counterpartyKind === "institution" ? ` (${t.institution})` : ""}
                </Text>
                <Text style={styles.txMeta}>
                  {obligationKindLabel(item.ob.kind)} · {walletLabel(item.ob.accountId)} · {formatWhen(item.ob.createdAt, item.ob.hasTime)}
                  {item.ob.dueDate ? ` · ${t.dueDate} ${item.ob.dueDate.split("-").reverse().join("/")}` : ""}
                  {item.ob.installments > 1 ? ` · ${item.ob.installments}x` : ""}
                  {item.ob.description ? ` · ${item.ob.description}` : ""}
                  {item.ob.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
                <Text style={styles.txAmount}>{obligationPrincipalEffectCents(item.ob) >= 0 ? "+" : "−"} {formatMoney(item.ob.principalCents, language)}</Text>
                <View style={styles.txActions}>
                  <FeedbackPressable onPress={() => openEditObligation(item.ob)} style={styles.iconBtnSmall} accessibilityLabel={t.edit}><ActionIcon name="edit" color={colors.text} size={18} /></FeedbackPressable>
                  {item.ob.revisions.length > 0 ? <FeedbackPressable onPress={() => { setHistoryItem({ kind: "obligation", id: item.ob.id }); setModal("history"); }} style={styles.iconBtnSmall} accessibilityLabel={t.history}><ActionIcon name="history" color={colors.text} size={18} /></FeedbackPressable> : null}
                </View>
              </View>
            </View>
          ) : item.kind === "obmv" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {obligationActionLabel(item.ob.kind, item.om.kind)} · {item.ob.person}{item.ob.counterpartyKind === "institution" ? ` (${t.institution})` : ""}
                </Text>
                <Text style={styles.txMeta}>
                  {obligationKindLabel(item.ob.kind)} · {walletLabel(item.om.accountId)} · {formatWhen(item.om.createdAt, item.om.hasTime)}
                  {item.om.interestCents > 0 ? ` · ${t.interest}: ${formatMoney(item.om.interestCents, language)}` : ""}
                  {item.om.description ? ` · ${item.om.description}` : ""}
                  {item.om.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
                <Text style={styles.txAmount}>{item.om.kind === "replace" ? "" : obligationMovementEffectCents(item.ob.kind, item.om) >= 0 ? "+ " : "− "}{formatMoney(item.om.amountCents, language)}</Text>
                <View style={styles.txActions}>
                  <FeedbackPressable onPress={() => openEditObligationMovement(item.om)} style={styles.iconBtnSmall} accessibilityLabel={t.edit}><ActionIcon name="edit" color={colors.text} size={18} /></FeedbackPressable>
                  {item.om.revisions.length > 0 ? <FeedbackPressable onPress={() => { setHistoryItem({ kind: "obmv", id: item.om.id }); setModal("history"); }} style={styles.iconBtnSmall} accessibilityLabel={t.history}><ActionIcon name="history" color={colors.text} size={18} /></FeedbackPressable> : null}
                  <FeedbackPressable onPress={() => handleDeleteObligationMovement(item.om.id)} style={styles.iconBtnSmall} accessibilityLabel={t.delete}><ActionIcon name="trash" color={colors.text} size={18} /></FeedbackPressable>
                </View>
              </View>
            </View>
          ) : item.kind === "cross" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {item.cm.description || (item.cm.kind === "transfer" ? t.transferBetweenBoxes : item.cm.kind === "loan" ? t.loanBetweenBoxes : t.returnBoxLoan)}
                </Text>
                <Text style={styles.txMeta}>
                  {boxLabel(item.cm.fromBoxId, item.cm.fromBoxName)} → {boxLabel(item.cm.toBoxId, item.cm.toBoxName)} · {formatWhen(item.cm.createdAt, item.cm.hasTime)}
                  {item.cm.dueDate ? ` · ${t.dueDate} ${item.cm.dueDate.split("-").reverse().join("/")}` : ""}
                  {item.cm.installments > 1 ? ` · ${item.cm.installments}x` : ""}
                  {item.cm.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
                <Text style={styles.txAmount}>{item.cm.fromBoxId === activeBoxId ? "−" : "+"} {formatMoney(item.cm.amountCents, language)}</Text>
                <View style={styles.txActions}>
                  <FeedbackPressable onPress={() => openEditCross(item.cm)} style={styles.iconBtnSmall} accessibilityLabel={t.edit}><ActionIcon name="edit" color={colors.text} size={18} /></FeedbackPressable>
                  {item.cm.revisions.length > 0 ? <FeedbackPressable onPress={() => { setHistoryItem({ kind: "cross", id: item.cm.id }); setModal("history"); }} style={styles.iconBtnSmall} accessibilityLabel={t.history}><ActionIcon name="history" color={colors.text} size={18} /></FeedbackPressable> : null}
                  <FeedbackPressable onPress={() => handleDeleteCross(item.cm.id)} style={styles.iconBtnSmall} accessibilityLabel={t.delete}><ActionIcon name="trash" color={colors.text} size={18} /></FeedbackPressable>
                </View>
              </View>
            </View>
          ) : (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.txDescription}>
                  {item.tr.description || t.transfer}
                </Text>
                <Text style={styles.txMeta}>
                  {t.transfer}: {walletLabel(item.tr.fromAccountId)} → {walletLabel(item.tr.toAccountId)} · {formatWhen(item.tr.createdAt, item.tr.hasTime)}{item.tr.revisions.length > 0 ? ` · ${t.edited}` : ""}
                </Text>
              </View>
              <View style={styles.txSide}>
              <Text style={styles.txAmount}>
                {formatMoney(item.tr.amountCents, language)}
              </Text>
              <View style={styles.txActions}>
                <FeedbackPressable
                  onPress={() => openEditTransfer(item.tr)}
                  style={styles.iconBtnSmall}
                  accessibilityLabel={t.edit}
                >
                  <ActionIcon name="edit" color={colors.text} size={18} />
                </FeedbackPressable>
                {item.tr.revisions.length > 0 ? (
                  <FeedbackPressable
                    onPress={() => { setHistoryItem({ kind: "transfer", id: item.tr.id }); setModal("history"); }}
                    style={styles.iconBtnSmall}
                    accessibilityLabel={t.history}
                  >
                    <ActionIcon name="history" color={colors.text} size={18} />
                  </FeedbackPressable>
                ) : null}
                <FeedbackPressable
                  onPress={() => handleDeleteTransfer(item.tr.id)}
                  style={styles.iconBtnSmall}
                  accessibilityLabel={t.delete}
                >
                  <ActionIcon name="trash" color={colors.text} size={18} />
                </FeedbackPressable>
              </View>
              </View>
            </View>
          ))
        )}
          </ScrollView>
        </View>
      )}

      {/* ── Modal: comitar movimentacao ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "commit"}
        transparent
        animationType="fade"
        onRequestClose={() => { closeQuickCreate(); setModal(null); }}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{editingItem ? (editingItem.kind === "transfer" ? t.editTransfer : t.editTransaction) : t.newTransaction}</Text>

            <Text style={styles.label}>{t.amount}</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              placeholder={t.amountPlaceholder}
              placeholderTextColor={colors.text}
              keyboardType="decimal-pad"
              autoFocus
            />

            <View style={styles.row}>
              {((editingItem?.kind === "tx" ? ["in", "out"] : editingItem ? ["transfer"] : ["in", "out", "transfer"]) as CommitMode[]).map((option) => (
                <FeedbackPressable
                  key={option}
                  style={[
                    styles.btn,
                    styles.flexBtn,
                    type === option && styles.btnPrimary,
                  ]}
                  onPress={() => setType(option)}
                >
                  <Text
                    style={
                      type === option ? styles.btnPrimaryText : styles.btnText
                    }
                  >
                    {option === "in" ? `+ ${t.typeIn}` : option === "out" ? `− ${t.typeOut}` : `⇄ ${t.typeTransfer}`}
                  </Text>
                </FeedbackPressable>
              ))}
            </View>

            <Text style={styles.label}>{t.description}</Text>
            <TextInput
              style={styles.input}
              value={description}
              onChangeText={setDescription}
              placeholder={t.descriptionPlaceholder}
              placeholderTextColor={colors.text}
            />

            <View style={styles.dateTimeRow}>
              <View style={styles.dateField}>
                <Text style={styles.label}>{t.date}</Text>
                {Platform.OS === "web" ? React.createElement("input", {
                  type: "date",
                  value: dateText,
                  dir: "ltr",
                  "aria-label": t.date,
                  onChange: (event: { target: { value: string } }) => setDateText(event.target.value),
                  style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
                }) : (
                  <TextInput
                    style={[styles.input, styles.dateTimeInput]}
                    value={dateText}
                    onChangeText={setDateText}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor={colors.text}
                    keyboardType="numbers-and-punctuation"
                  />
                )}
              </View>
              <View style={styles.timeField}>
                <Text style={styles.label}>{t.time}</Text>
                {Platform.OS === "web" ? React.createElement("input", {
                  type: "time",
                  value: timeText,
                  dir: "ltr",
                  "aria-label": t.time,
                  onChange: (event: { target: { value: string } }) => setTimeText(event.target.value),
                  style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
                }) : (
                  <TextInput
                    style={[styles.input, styles.dateTimeInput]}
                    value={timeText}
                    onChangeText={setTimeText}
                    placeholder="HH:MM"
                    placeholderTextColor={colors.text}
                    keyboardType="numbers-and-punctuation"
                  />
                )}
              </View>
            </View>

            {type === "transfer" ? (
              <>
                <Text style={styles.label}>{t.fromWallet}</Text>
                <View style={styles.chips}>
                  {walletsList.filter((a) => !a.archived || a.id === fromWallet || a.id === toWallet).map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, fromWallet === option.id && styles.btnPrimary]} onPress={() => setFromWallet(option.id)}>
                      <Text style={fromWallet === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                    </FeedbackPressable>
                  ))}
                </View>
                <Text style={styles.label}>{t.toWallet}</Text>
                <View style={styles.chips}>
                  {walletsList.filter((a) => !a.archived || a.id === fromWallet || a.id === toWallet).map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, toWallet === option.id && styles.btnPrimary]} onPress={() => setToWallet(option.id)}>
                      <Text style={toWallet === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                    </FeedbackPressable>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={styles.label}>{t.wallet}</Text>
                <View style={styles.chips}>
                  {methodsList.filter((m) => (!m.archived && activeWallets.some((a) => a.id === m.accountId)) || m.id === selectedMethod).map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, selectedMethod === option.id && styles.btnPrimary]} onPress={() => setSelectedMethod(option.id)}>
                      <Text style={selectedMethod === option.id ? styles.btnPrimaryText : styles.btnText}>{methodLabel(option)} → {option.cardId ? cardLabel(option.cardId) : walletLabel(option.accountId)}</Text>
                    </FeedbackPressable>
                  ))}
                  {editingItem?.kind === "tx" && selectedMethod !== null && !methodsList.some((m) => m.id === selectedMethod) ? (
                    <FeedbackPressable style={[styles.chip, styles.btnPrimary]} onPress={() => {}}>
                      <Text style={styles.btnPrimaryText}>{methodLabel(selectedMethod, transactions.find((tx) => tx.id === editingItem.id)?.methodName)} → {walletLabel(selectedAccount)}</Text>
                    </FeedbackPressable>
                  ) : null}
                  {activeMethods.length === 0 ? activeWallets.map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, selectedAccount === option.id && styles.btnPrimary]} onPress={() => { setSelectedAccount(option.id); setSelectedMethod(null); }}>
                      <Text style={selectedAccount === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                    </FeedbackPressable>
                  )) : null}
                  <FeedbackPressable
                    style={styles.iconBtnSmall}
                    onPress={openQuickMethod}
                    accessibilityRole="button"
                    accessibilityLabel={t.newMethod}
                  >
                    <ActionIcon name="plus" color={colors.text} size={20} />
                  </FeedbackPressable>
                </View>
                {quickCreate === "method" ? (
                  <View style={styles.quickCreateBox}>
                    <Text style={styles.label}>{t.newMethod}</Text>
                    <TextInput
                      style={styles.input}
                      value={quickMethodName}
                      onChangeText={setQuickMethodName}
                      placeholder={t.methodName}
                      placeholderTextColor={colors.text}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={handleQuickCreateMethod}
                    />
                    <Text style={styles.label}>{t.linkedAccount}</Text>
                    <View style={styles.chips}>
                      {activeWallets.map((option) => (
                        <FeedbackPressable key={option.id} style={[styles.chip, quickMethodAccount === option.id && styles.btnPrimary]} onPress={() => setQuickMethodAccount(option.id)}>
                          <Text style={quickMethodAccount === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                        </FeedbackPressable>
                      ))}
                      <FeedbackPressable
                        style={styles.iconBtnSmall}
                        onPress={() => { setQuickAccountError(""); setQuickAccountOpen(true); }}
                        accessibilityRole="button"
                        accessibilityLabel={t.newAccount}
                      >
                        <ActionIcon name="plus" color={colors.text} size={20} />
                      </FeedbackPressable>
                    </View>
                    {quickAccountOpen ? (
                      <View style={styles.quickCreateBox}>
                        <Text style={styles.label}>{t.newAccount}</Text>
                        <TextInput
                          style={styles.input}
                          value={quickAccountName}
                          onChangeText={setQuickAccountName}
                          placeholder={t.accountName}
                          placeholderTextColor={colors.text}
                          autoFocus
                        />
                        <Text style={styles.label}>{t.openingBalance}</Text>
                        <TextInput
                          style={styles.input}
                          value={quickAccountOpening}
                          onChangeText={setQuickAccountOpening}
                          placeholder={t.amountPlaceholder}
                          placeholderTextColor={colors.text}
                          keyboardType="decimal-pad"
                          returnKeyType="done"
                          onSubmitEditing={handleQuickCreateAccount}
                        />
                        {quickAccountError ? <Text style={styles.error}>{quickAccountError}</Text> : null}
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn, styles.iconBtnWide]} onPress={handleQuickCreateAccount} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newAccount}`}>
                            <ActionIcon name="check" color={colors.onPrimary} />
                          </FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => { setQuickAccountOpen(false); setQuickAccountError(""); }}>
                            <Text style={styles.btnText}>{t.cancel}</Text>
                          </FeedbackPressable>
                        </View>
                      </View>
                    ) : null}
                    {quickMethodError ? <Text style={styles.error}>{quickMethodError}</Text> : null}
                    <View style={styles.row}>
                      <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn, styles.iconBtnWide]} onPress={handleQuickCreateMethod} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newMethod}`}>
                        <ActionIcon name="check" color={colors.onPrimary} />
                      </FeedbackPressable>
                      <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={closeQuickCreate}>
                        <Text style={styles.btnText}>{t.cancel}</Text>
                      </FeedbackPressable>
                    </View>
                  </View>
                ) : null}
                {type === "out" && methodsList.find((m) => m.id === selectedMethod)?.cardId ? (
                  <>
                    <Text style={styles.label}>{t.installments}</Text>
                    <View style={styles.chips}>
                      {[1,2,3,6,10,12].map((n) => (
                        <FeedbackPressable key={n} style={[styles.chip, installmentsText === String(n) && styles.btnPrimary]} onPress={() => setInstallmentsText(String(n))} accessibilityRole="button" accessibilityState={{ selected: installmentsText === String(n) }}>
                          <Text style={installmentsText === String(n) ? styles.btnPrimaryText : styles.btnText}>{n}x</Text>
                        </FeedbackPressable>
                      ))}
                      <TextInput style={[styles.input, { width: 72, minWidth: 72 }]} value={installmentsText} onChangeText={(v) => setInstallmentsText(v.replace(/[^0-9]/g, "").slice(0,2))} keyboardType="number-pad" accessibilityLabel={t.installments} />
                    </View>
                    <Text style={styles.txMeta}>{(() => { const card = cardsList.find((c) => c.id === methodsList.find((m) => m.id === selectedMethod)?.cardId); return card ? `${cardLabel(card)} · ${card.reserveMode === "reserve" ? t.reserveOnPurchase : t.deductOnPayment}` : ""; })()}</Text>
                  </>
                ) : null}
                {editingItem?.kind === "cardmv" ? (
                  <>
                    <Text style={styles.label}>{t.account}</Text>
                    <View style={styles.chips}>
                      {walletsList.map((option) => (
                        <FeedbackPressable key={option.id} style={[styles.chip, selectedAccount === option.id && styles.btnPrimary]} onPress={() => setSelectedAccount(option.id)}>
                          <Text style={selectedAccount === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                        </FeedbackPressable>
                      ))}
                    </View>
                  </>
                ) : null}
                <Text style={styles.label}>{t.category}</Text>
                <View style={styles.chips}>
                  {categoriesList.map((option) => (
                <FeedbackPressable
                  key={option.id}
                  style={[
                    styles.chip,
                    category === option.id && styles.btnPrimary,
                  ]}
                  onPress={() => setCategory(option.id)}
                >
                  <Text
                    style={
                      category === option.id
                        ? styles.btnPrimaryText
                        : styles.btnText
                    }
                  >
                    {categoryLabel(option)}
                  </Text>
                    </FeedbackPressable>
                  ))}
                  <FeedbackPressable
                    style={styles.iconBtnSmall}
                    onPress={openQuickCategory}
                    accessibilityRole="button"
                    accessibilityLabel={t.newCategory}
                  >
                    <ActionIcon name="plus" color={colors.text} size={20} />
                  </FeedbackPressable>
                </View>
                {quickCreate === "category" ? (
                  <View style={styles.quickCreateBox}>
                    <Text style={styles.label}>{t.newCategory}</Text>
                    <TextInput
                      style={styles.input}
                      value={quickCategoryName}
                      onChangeText={setQuickCategoryName}
                      placeholder={t.categoryName}
                      placeholderTextColor={colors.text}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={handleQuickCreateCategory}
                    />
                    {quickCategoryError ? <Text style={styles.error}>{quickCategoryError}</Text> : null}
                    <View style={styles.row}>
                      <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn, styles.iconBtnWide]} onPress={handleQuickCreateCategory} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newCategory}`}>
                        <ActionIcon name="check" color={colors.onPrimary} />
                      </FeedbackPressable>
                      <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={closeQuickCreate}>
                        <Text style={styles.btnText}>{t.cancel}</Text>
                      </FeedbackPressable>
                    </View>
                  </View>
                ) : null}
              </>
            )}

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

            <View style={styles.row}>
              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                onPress={handleCommit}
              >
                <Text style={styles.btnPrimaryText}>{editingItem ? t.saveChanges : t.save}</Text>
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.btn, styles.flexBtn]}
                onPress={() => { closeQuickCreate(); setEditingItem(null); setModal(null); }}
              >
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>


      {/* ── Modal: dinheiro com pessoas (criar/editar registro) ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "people"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{editingObligationId ? t.editObligation : obligationActionLabel(peopleKind, "create")}</Text>
            <Text style={styles.txMeta}>{t.peopleMoneyHint}</Text>
            <View style={[styles.chips, { marginTop: 10 }]}>
              {(["held", "debt", "receivable"] as ObligationKind[]).map((kind) => (
                <FeedbackPressable key={kind} disabled={!!editingObligationId}
                  style={[styles.chip, peopleKind === kind && styles.btnPrimary]}
                  onPress={() => setPeopleKind(kind)} accessibilityRole="button"
                  accessibilityState={{ selected: peopleKind === kind }}>
                  <Text style={peopleKind === kind ? styles.btnPrimaryText : styles.btnText}>{obligationActionLabel(kind, "create")}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.personOrInstitution}</Text>
            <View style={styles.chips}>
              {([["person", t.personKind], ["institution", t.institution]] as [CounterpartyKind, string][]).map(([kind, label]) => (
                <FeedbackPressable key={kind}
                  style={[styles.chip, counterpartyKind === kind && styles.btnPrimary]}
                  onPress={() => setCounterpartyKind(kind)} accessibilityRole="button"
                  accessibilityState={{ selected: counterpartyKind === kind }}>
                  <Text style={counterpartyKind === kind ? styles.btnPrimaryText : styles.btnText}>{label}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <TextInput style={[styles.input, { marginTop: 8 }]} value={personName} onChangeText={setPersonName}
              placeholder={t.personPlaceholder} placeholderTextColor={colors.text} maxLength={60} autoFocus />
            <Text style={styles.label}>{t.amount}</Text>
            <TextInput style={styles.input} value={peopleAmount} onChangeText={setPeopleAmount}
              placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
            <Text style={styles.label}>{t.account}</Text>
            <View style={styles.chips}>
              {walletsList.filter((a) => !a.archived || a.id === peopleAccount).map((option) => (
                <FeedbackPressable key={option.id} style={[styles.chip, peopleAccount === option.id && styles.btnPrimary]}
                  onPress={() => setPeopleAccount(option.id)} accessibilityRole="button"
                  accessibilityState={{ selected: peopleAccount === option.id }}>
                  <Text style={peopleAccount === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <View style={styles.dateTimeRow}>
              {dateField(t.dueDate, peopleDue, setPeopleDue)}
              <View style={styles.timeField}>
                <Text style={styles.label}>{t.installments}</Text>
                <TextInput style={[styles.input, styles.dateTimeInput]} value={peopleInstallments}
                  onChangeText={(v) => setPeopleInstallments(v.replace(/[^0-9]/g, "").slice(0, 2))}
                  keyboardType="number-pad" accessibilityLabel={t.installments} />
              </View>
            </View>
            <Text style={styles.label}>{t.description}</Text>
            <TextInput style={styles.input} value={peopleDescription} onChangeText={setPeopleDescription}
              placeholder={t.descriptionPlaceholder} placeholderTextColor={colors.text} />
            <View style={styles.dateTimeRow}>
              {dateField(t.date, peopleDate, setPeopleDate)}
              {timeField(t.time, peopleTime, setPeopleTime)}
            </View>
            {peopleError ? <Text style={styles.error}>{peopleError}</Text> : null}
            <View style={[styles.row, { marginTop: 14 }]}>
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleSaveObligation}>
                <Text style={styles.btnPrimaryText}>{editingObligationId ? t.saveChanges : t.save}</Text>
              </FeedbackPressable>
              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setModal(null)}>
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
            {editingObligationId ? (
              confirmDeleteObligation ? (
                <View style={styles.categoryDeleteBox}>
                  <Text style={styles.bodyText}>{t.deleteObligationBody}</Text>
                  <View style={styles.row}>
                    <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleDeleteObligation}>
                      <Text style={styles.btnPrimaryText}>{t.confirmDelete}</Text>
                    </FeedbackPressable>
                    <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setConfirmDeleteObligation(false)}>
                      <Text style={styles.btnText}>{t.cancel}</Text>
                    </FeedbackPressable>
                  </View>
                </View>
              ) : (
                <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                  onPress={() => setConfirmDeleteObligation(true)} accessibilityRole="button" accessibilityLabel={t.deleteObligation}>
                  <ActionIcon name="trash" color={colors.text} />
                </FeedbackPressable>
              )
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: movimento com pessoa (devolver/pagar/receber/usar/repor) ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "peopleMovement"}
        transparent
        animationType="fade"
        onRequestClose={() => { setMovementTarget(null); setModal(null); }}
      >
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>
              {movementTarget && movementSummary ? `${obligationActionLabel(movementSummary.obligation.kind, movementTarget.kind)} · ${movementSummary.obligation.person}` : t.peopleMoney}
            </Text>
            {movementSummary ? (
              <Text style={[styles.txMeta, movementSummary.overdue && styles.overdueText]}>
                {t.owedBalance}: {formatMoney(movementSummary.balanceCents, language)}
                {movementSummary.obligation.dueDate ? ` · ${t.dueDate} ${movementSummary.obligation.dueDate.split("-").reverse().join("/")}${movementSummary.overdue ? ` · ${t.overdue}` : ""}` : ""}
                {movementSummary.toReplaceCents > 0 ? ` · ${t.toReplace}: ${formatMoney(movementSummary.toReplaceCents, language)}` : ""}
              </Text>
            ) : null}
            <Text style={styles.label}>{t.amount}</Text>
            <TextInput style={styles.input} value={mvAmount} onChangeText={setMvAmount}
              placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" autoFocus />
            {movementTarget?.kind === "decrease" && movementSummary && !movementSummary.settled ? (
              <View style={[styles.chips, { marginTop: 8 }]}>
                <FeedbackPressable style={styles.chip} accessibilityRole="button" accessibilityLabel={t.settle}
                  onPress={() => setMvAmount((movementSummary.balanceCents / 100).toFixed(2))}>
                  <Text style={styles.btnText}>{t.settle} · {formatMoney(movementSummary.balanceCents, language)}</Text>
                </FeedbackPressable>
                {movementSummary.obligation.installments > 1 ? (
                  <FeedbackPressable style={styles.chip} accessibilityRole="button" accessibilityLabel={t.installments}
                    onPress={() => setMvAmount((Math.min(movementSummary.installmentCents, movementSummary.balanceCents) / 100).toFixed(2))}>
                    <Text style={styles.btnText}>1/{movementSummary.obligation.installments} · {formatMoney(Math.min(movementSummary.installmentCents, movementSummary.balanceCents), language)}</Text>
                  </FeedbackPressable>
                ) : null}
              </View>
            ) : null}
            {movementTarget?.kind === "replace" && movementSummary ? (
              <View style={[styles.chips, { marginTop: 8 }]}>
                <FeedbackPressable style={styles.chip} accessibilityRole="button" accessibilityLabel={t.replaceHeld}
                  onPress={() => setMvAmount((movementSummary.toReplaceCents / 100).toFixed(2))}>
                  <Text style={styles.btnText}>{t.toReplace} · {formatMoney(movementSummary.toReplaceCents, language)}</Text>
                </FeedbackPressable>
              </View>
            ) : null}
            {movementTarget?.kind === "decrease" && movementSummary && movementSummary.obligation.kind !== "held" ? (
              <>
                <Text style={styles.label}>{t.interest}</Text>
                <TextInput style={styles.input} value={mvInterest} onChangeText={setMvInterest}
                  placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
                <Text style={styles.txMeta}>{t.interestHint}</Text>
              </>
            ) : null}
            <Text style={styles.label}>{t.account}</Text>
            <View style={styles.chips}>
              {walletsList.filter((a) => !a.archived || a.id === mvAccount).map((option) => (
                <FeedbackPressable key={option.id} style={[styles.chip, mvAccount === option.id && styles.btnPrimary]}
                  onPress={() => setMvAccount(option.id)} accessibilityRole="button"
                  accessibilityState={{ selected: mvAccount === option.id }}>
                  <Text style={mvAccount === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.description}</Text>
            <TextInput style={styles.input} value={mvDescription} onChangeText={setMvDescription}
              placeholder={t.descriptionPlaceholder} placeholderTextColor={colors.text} />
            <View style={styles.dateTimeRow}>
              {dateField(t.date, mvDate, setMvDate)}
              {timeField(t.time, mvTime, setMvTime)}
            </View>
            {mvError ? <Text style={styles.error}>{mvError}</Text> : null}
            <View style={[styles.row, { marginTop: 14 }]}>
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleSaveObligationMovement}>
                <Text style={styles.btnPrimaryText}>{movementTarget?.editingId ? t.saveChanges : t.save}</Text>
              </FeedbackPressable>
              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => { setMovementTarget(null); setModal(null); }}>
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
            {movementTarget?.editingId ? (
              <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                onPress={() => handleDeleteObligationMovement(movementTarget.editingId as string)}
                accessibilityRole="button" accessibilityLabel={t.delete}>
                <ActionIcon name="trash" color={colors.text} />
              </FeedbackPressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: histórico de edições ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "history"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t.editHistory}</Text>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              {(historyTx?.revisions ?? []).map((revision, index) => (
                <View key={`${revision.editedAt}-${index}`} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txDescription}>{formatEditedAt(revision.editedAt)}</Text>
                    {txRevisionLines(revision).map((line) => (
                      <Text key={line} style={styles.txMeta}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
              {(historyCardMovement?.revisions ?? []).map((revision, index) => (
                <View key={index} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txMeta}>{formatEditedAt(revision.editedAt)}</Text>
                    {cardMovementRevisionLines(revision).map((line, i) => (
                      <Text key={i} style={styles.bodyText}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
              {(historyObligation?.revisions ?? []).map((revision, index) => (
                <View key={`ob-${revision.editedAt}-${index}`} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txDescription}>{formatEditedAt(revision.editedAt)}</Text>
                    {obligationRevisionLines(revision).map((line, i) => (
                      <Text key={i} style={styles.txMeta}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
              {(historyObligationMovement?.revisions ?? []).map((revision, index) => (
                <View key={`obmv-${revision.editedAt}-${index}`} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txDescription}>{formatEditedAt(revision.editedAt)}</Text>
                    {obligationMovementRevisionLines(revision).map((line, i) => (
                      <Text key={i} style={styles.txMeta}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
              {(historyCross?.revisions ?? []).map((revision, index) => (
                <View key={`cross-${revision.editedAt}-${index}`} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txDescription}>{formatEditedAt(revision.editedAt)}</Text>
                    {crossRevisionLines(revision).map((line, i) => (
                      <Text key={i} style={styles.txMeta}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
              {(historyTransfer?.revisions ?? []).map((revision, index) => (
                <View key={`${revision.editedAt}-${index}`} style={styles.categoryManageRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txDescription}>{formatEditedAt(revision.editedAt)}</Text>
                    {transferRevisionLines(revision).map((line) => (
                      <Text key={line} style={styles.txMeta}>{line}</Text>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
              onPress={() => { setHistoryItem(null); setModal(null); }}
              accessibilityRole="button"
              accessibilityLabel={t.close}
            >
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
          </View>
        </View>
      </Modal>

      {/* ── Modal: gerenciar categorias ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "categories"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t.categoriesManage}</Text>
            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetContent}
              keyboardShouldPersistTaps="handled"
            >
              {categoriesList.map((item, index) => {
                const count = transactions.filter(
                  (tx) => tx.category === item.id,
                ).length;
                const editing = editingCategoryId === item.id;
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.txDescription}>
                        {categoryLabel(item)}
                      </Text>
                      <Text style={styles.txMeta}>
                        {t.categoryCount.replace("{count}", String(count))}
                        {item.id === DEFAULT_CATEGORY_ID
                          ? ` · ${t.protectedCategory}`
                          : ""}
                      </Text>
                    </View>
                    <FeedbackPressable
                      style={styles.iconBtn}
                      disabled={index === 0}
                      onPress={() => handleMoveCategory(item.id, -1)}
                      accessibilityLabel={`${t.moveUp}: ${categoryLabel(item)}`}
                    >
                      <ActionIcon name="chevronUp" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.iconBtn}
                      disabled={index === categoriesList.length - 1}
                      onPress={() => handleMoveCategory(item.id, 1)}
                      accessibilityLabel={`${t.moveDown}: ${categoryLabel(item)}`}
                    >
                      <ActionIcon name="chevronDown" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.iconBtn}
                      onPress={() => {
                        setEditingCategoryId(editing ? null : item.id);
                        setEditingCategoryName(categoryLabel(item));
                        setDeletingCategoryId(null);
                        setCategoryError("");
                      }}
                      accessibilityLabel={`${t.edit}: ${categoryLabel(item)}`}
                    >
                      <ActionIcon name="edit" color={colors.text} />
                    </FeedbackPressable>
                    {editing ? (
                      <View style={styles.categoryEditBox}>
                        <TextInput
                          style={styles.input}
                          value={editingCategoryName}
                          onChangeText={setEditingCategoryName}
                          placeholder={t.categoryName}
                          placeholderTextColor={colors.text}
                          maxLength={40}
                        />
                        <View style={styles.row}>
                          <FeedbackPressable
                            style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                            onPress={() => handleRenameCategory(item.id)}
                          >
                            <Text style={styles.btnPrimaryText}>
                              {t.saveCategory}
                            </Text>
                          </FeedbackPressable>
                          {item.id !== DEFAULT_CATEGORY_ID ? (
                            <FeedbackPressable
                              style={[styles.btn, styles.iconBtn]}
                              accessibilityRole="button"
                              accessibilityLabel={`${t.deleteCategory}: ${categoryLabel(item)}`}
                              onPress={() => {
                                setDeletingCategoryId(item.id);
                                setMoveToCategoryId(DEFAULT_CATEGORY_ID);
                                setCategoryError("");
                              }}
                            >
                              <ActionIcon name="trash" color={colors.text} />
                            </FeedbackPressable>
                          ) : null}
                        </View>
                        {deletingCategoryId === item.id ? (
                          <View style={styles.categoryDeleteBox}>
                            <Text style={styles.bodyText}>
                              {t.deleteCategoryBody.replace(
                                "{count}",
                                String(count),
                              )}
                            </Text>
                            <Text style={styles.label}>{t.moveTo}</Text>
                            <View style={styles.chips}>
                              {categoriesList
                                .filter((c) => c.id !== item.id)
                                .map((destination) => (
                                  <FeedbackPressable
                                    key={destination.id}
                                    style={[
                                      styles.chip,
                                      moveToCategoryId === destination.id &&
                                        styles.btnPrimary,
                                    ]}
                                    onPress={() =>
                                      setMoveToCategoryId(destination.id)
                                    }
                                  >
                                    <Text
                                      style={
                                        moveToCategoryId === destination.id
                                          ? styles.btnPrimaryText
                                          : styles.btnText
                                      }
                                    >
                                      {categoryLabel(destination)}
                                    </Text>
                                  </FeedbackPressable>
                                ))}
                            </View>
                            <View style={styles.row}>
                              <FeedbackPressable
                                style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                                onPress={handleDeleteCategory}
                              >
                                <Text style={styles.btnPrimaryText}>
                                  {t.confirmDelete}
                                </Text>
                              </FeedbackPressable>
                              <FeedbackPressable
                                style={[styles.btn, styles.flexBtn]}
                                onPress={() => setDeletingCategoryId(null)}
                              >
                                <Text style={styles.btnText}>{t.cancel}</Text>
                              </FeedbackPressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}

              <Text style={styles.label}>{t.newCategory}</Text>
              <TextInput
                style={styles.input}
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                placeholder={t.categoryName}
                placeholderTextColor={colors.text}
                maxLength={40}
                onSubmitEditing={handleCreateCategory}
              />
              {categoryError ? (
                <Text style={styles.error}>{categoryError}</Text>
              ) : null}
              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]}
                onPress={handleCreateCategory}
                accessibilityRole="button"
                accessibilityLabel={`${t.create}: ${t.newCategory}`}
              >
                <ActionIcon name="plus" color={colors.onPrimary} />
              </FeedbackPressable>
            </ScrollView>
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
              onPress={() => setModal(null)}
              accessibilityRole="button"
              accessibilityLabel={t.close}
            >
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: contas (saldo) e formas de pagamento (ligadas) ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "wallets"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t.walletsManage}</Text>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t.accounts}</Text>
              <Text style={styles.txMeta}>{t.accountsHint}</Text>
              {balances.map(({ wallet: item, balanceCents }, index) => {
                const editing = editingWalletId === item.id;
                const count = transactions.filter((tx) => tx.accountId === item.id).length;
                const linked = methodsList.filter((m) => m.accountId === item.id);
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.txDescription}>{walletLabel(item)}</Text>
                      <Text style={styles.txMeta}>
                        {formatMoney(balanceCents, language)}
                        {item.archived ? ` · ${t.archived}` : ""}
                      </Text>
                    </View>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === 0} onPress={() => handleMoveWallet(item.id, -1)} accessibilityLabel={`${t.moveUp}: ${walletLabel(item)}`}>
                      <ActionIcon name="chevronUp" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === balances.length - 1} onPress={() => handleMoveWallet(item.id, 1)} accessibilityLabel={`${t.moveDown}: ${walletLabel(item)}`}>
                      <ActionIcon name="chevronDown" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.iconBtn}
                      onPress={() => {
                        setEditingWalletId(editing ? null : item.id);
                        setEditingWalletName(walletLabel(item));
                        setEditingWalletOpening((item.openingBalanceCents / 100).toFixed(2).replace(".", ","));
                        setDeletingAccountId(null);
                        setWalletFormError("");
                      }}
                      accessibilityLabel={`${t.edit}: ${walletLabel(item)}`}
                    >
                      <ActionIcon name="edit" color={colors.text} />
                    </FeedbackPressable>
                    {editing ? (
                      <View style={styles.categoryEditBox}>
                        <Text style={styles.label}>{t.accountName}</Text>
                        <TextInput style={styles.input} value={editingWalletName} onChangeText={setEditingWalletName} placeholder={t.accountName} placeholderTextColor={colors.text} maxLength={40} />
                        <Text style={styles.label}>{t.openingBalance}</Text>
                        <TextInput style={styles.input} value={editingWalletOpening} onChangeText={setEditingWalletOpening} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
                        <Text style={styles.txMeta}>{t.openingBalanceHint}</Text>
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={() => handleSaveWallet(item.id)}>
                            <Text style={styles.btnPrimaryText}>{t.saveCategory}</Text>
                          </FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.iconBtn]} onPress={() => handleArchiveWallet(item)} accessibilityRole="button" accessibilityLabel={`${item.archived ? t.unarchive : t.archive}: ${walletLabel(item)}`}>
                            <ActionIcon name={item.archived ? "unarchive" : "archive"} color={colors.text} />
                          </FeedbackPressable>
                        </View>
                        <FeedbackPressable
                          style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                          accessibilityRole="button"
                          accessibilityLabel={`${t.deleteAccount}: ${walletLabel(item)}`}
                          onPress={() => {
                            if (walletsList.length <= 1) { setWalletFormError(t.lastAccount); return; }
                            setDeletingAccountId(item.id);
                            setMoveToAccountId(walletsList.find((a) => a.id !== item.id)?.id ?? "");
                            setLinkedChoice("relink");
                            setWalletFormError("");
                          }}
                        >
                          <ActionIcon name="trash" color={colors.text} />
                        </FeedbackPressable>
                        {deletingAccountId === item.id ? (
                          <View style={styles.categoryDeleteBox}>
                            <Text style={styles.bodyText}>{t.deleteAccountBody.replace("{count}", String(count))}</Text>
                            <Text style={styles.label}>{t.moveTo}</Text>
                            <View style={styles.chips}>
                              {walletsList.filter((a) => a.id !== item.id).map((destination) => (
                                <FeedbackPressable key={destination.id} style={[styles.chip, moveToAccountId === destination.id && styles.btnPrimary]} onPress={() => setMoveToAccountId(destination.id)}>
                                  <Text style={moveToAccountId === destination.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(destination)}</Text>
                                </FeedbackPressable>
                              ))}
                            </View>
                            {linked.length > 0 ? (
                              <>
                                <Text style={styles.label}>{t.linkedMethodsChoice}: {linked.map((m) => methodLabel(m)).join(", ")}</Text>
                                <View style={styles.chips}>
                                  <FeedbackPressable style={[styles.chip, linkedChoice === "relink" && styles.btnPrimary]} onPress={() => setLinkedChoice("relink")}>
                                    <Text style={linkedChoice === "relink" ? styles.btnPrimaryText : styles.btnText}>{t.relinkMethods}</Text>
                                  </FeedbackPressable>
                                  <FeedbackPressable style={[styles.chip, linkedChoice === "delete" && styles.btnPrimary]} onPress={() => setLinkedChoice("delete")}>
                                    <Text style={linkedChoice === "delete" ? styles.btnPrimaryText : styles.btnText}>{t.deleteLinkedMethods}</Text>
                                  </FeedbackPressable>
                                </View>
                              </>
                            ) : null}
                            <View style={styles.row}>
                              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleDeleteAccount}>
                                <Text style={styles.btnPrimaryText}>{t.confirmDelete}</Text>
                              </FeedbackPressable>
                              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setDeletingAccountId(null)}>
                                <Text style={styles.btnText}>{t.cancel}</Text>
                              </FeedbackPressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={styles.label}>{t.newAccount}</Text>
              <TextInput style={styles.input} value={newWalletName} onChangeText={setNewWalletName} placeholder={t.accountName} placeholderTextColor={colors.text} maxLength={40} />
              <Text style={styles.label}>{t.openingBalance}</Text>
              <TextInput style={styles.input} value={newWalletOpening} onChangeText={setNewWalletOpening} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" onSubmitEditing={handleCreateWallet} />
              <Text style={styles.txMeta}>{t.openingBalanceHint}</Text>
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]} onPress={handleCreateWallet} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newAccount}`}>
                <ActionIcon name="plus" color={colors.onPrimary} />
              </FeedbackPressable>

              <Text style={styles.label}>{t.creditCards}</Text>
              <Text style={styles.txMeta}>{t.creditCardsHint}</Text>
              {cardSummaries.map((cs, index) => {
                const item = cs.card;
                const editing = editingCardId === item.id;
                const count = transactions.filter((tx) => tx.cardId === item.id).length + cardMovements.filter((mv) => mv.cardId === item.id).length;
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.txDescription}>{cardLabel(item)}{item.archived ? ` (${t.archived})` : ""}</Text>
                      <Text style={styles.txMeta}>
                        {t.currentInvoice}: {formatMoney(cs.nextInvoiceCents, language)} · {t.totalLimit}: {formatMoney(cs.totalLimitCents, language)} · {t.availableLimit}: {formatMoney(cs.availableCents, language)}
                        {cs.investedCents !== 0 ? ` · ${t.investedLimit}: ${formatMoney(cs.investedCents, language)}` : ""}
                        {cs.reservedCents > 0 ? ` · ${t.reservedCash}: ${formatMoney(cs.reservedCents, language)}` : ""}
                        {cs.futureCommittedCents > 0 ? ` · ${t.futureCommitted}: ${formatMoney(cs.futureCommittedCents, language)}` : ""}
                      </Text>
                      <Text style={styles.txMeta}>{t.closingDay} {item.closingDay} · {t.dueDay} {item.dueDay} · {item.reserveMode === "reserve" ? t.reserveOnPurchase : t.deductOnPayment}</Text>
                    </View>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === 0} onPress={() => applyData({ ...currentData(), creditCards: moveCreditCard(cardsRef.current, item.id, -1) })} accessibilityLabel={`${t.moveUp}: ${cardLabel(item)}`}><ActionIcon name="chevronUp" color={colors.text} /></FeedbackPressable>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === cardSummaries.length - 1} onPress={() => applyData({ ...currentData(), creditCards: moveCreditCard(cardsRef.current, item.id, 1) })} accessibilityLabel={`${t.moveDown}: ${cardLabel(item)}`}><ActionIcon name="chevronDown" color={colors.text} /></FeedbackPressable>
                    <FeedbackPressable style={styles.iconBtn} onPress={() => {
                      setEditingCardId(editing ? null : item.id);
                      setEditingCardName(cardLabel(item));
                      setEditingCardLimit((item.bankLimitCents / 100).toFixed(2).replace(".", ","));
                      setEditingCardClosing(String(item.closingDay));
                      setEditingCardDue(String(item.dueDay));
                      setEditingCardMode(item.reserveMode);
                      setEditingCardAccount(item.paymentAccountId);
                      setCardActionAccount(item.paymentAccountId);
                      setCardActionAmount(cs.nextInvoiceCents > 0 ? (cs.nextInvoiceCents / 100).toFixed(2).replace(".", ",") : "");
                      setDeletingCardId(null); setWalletFormError("");
                    }} accessibilityLabel={`${t.edit}: ${cardLabel(item)}`}><ActionIcon name="edit" color={colors.text} /></FeedbackPressable>
                    {editing ? (
                      <View style={styles.categoryEditBox}>
                        <Text style={styles.label}>{t.cardName}</Text>
                        <TextInput style={styles.input} value={editingCardName} onChangeText={setEditingCardName} placeholder={t.cardName} placeholderTextColor={colors.text} maxLength={40} />
                        <Text style={styles.label}>{t.bankLimit}</Text>
                        <TextInput style={styles.input} value={editingCardLimit} onChangeText={setEditingCardLimit} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
                        <View style={styles.dateTimeRow}>
                          <View style={styles.dateField}><Text style={styles.label}>{t.closingDay}</Text><TextInput style={styles.input} value={editingCardClosing} onChangeText={setEditingCardClosing} keyboardType="number-pad" /></View>
                          <View style={styles.timeField}><Text style={styles.label}>{t.dueDay}</Text><TextInput style={styles.input} value={editingCardDue} onChangeText={setEditingCardDue} keyboardType="number-pad" /></View>
                        </View>
                        <View style={styles.chips}>
                          {(["reserve", "pay"] as CardReserveMode[]).map((mode) => (
                            <FeedbackPressable key={mode} style={[styles.chip, editingCardMode === mode && styles.btnPrimary]} onPress={() => setEditingCardMode(mode)}>
                              <Text style={editingCardMode === mode ? styles.btnPrimaryText : styles.btnText}>{mode === "reserve" ? t.reserveOnPurchase : t.deductOnPayment}</Text>
                            </FeedbackPressable>
                          ))}
                        </View>
                        <Text style={styles.label}>{t.account}</Text>
                        <View style={styles.chips}>
                          {walletsList.map((account) => (
                            <FeedbackPressable key={account.id} style={[styles.chip, editingCardAccount === account.id && styles.btnPrimary]} onPress={() => { setEditingCardAccount(account.id); setCardActionAccount(account.id); }}>
                              <Text style={editingCardAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(account)}</Text>
                            </FeedbackPressable>
                          ))}
                        </View>
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={() => handleSaveCard(item.id)}><Text style={styles.btnPrimaryText}>{t.saveCategory}</Text></FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.iconBtn]} onPress={() => applyData({ ...currentData(), creditCards: updateCreditCard(cardsRef.current, item.id, { archived: !item.archived }) })} accessibilityRole="button" accessibilityLabel={`${item.archived ? t.unarchive : t.archive}: ${cardLabel(item)}`}><ActionIcon name={item.archived ? "unarchive" : "archive"} color={colors.text} /></FeedbackPressable>
                        </View>
                        <Text style={styles.label}>{t.amount}</Text>
                        <TextInput style={styles.input} value={cardActionAmount} onChangeText={setCardActionAmount} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
                        <View style={styles.chips}>
                          {walletsList.map((account) => (
                            <FeedbackPressable key={account.id} style={[styles.chip, cardActionAccount === account.id && styles.btnPrimary]} onPress={() => setCardActionAccount(account.id)}>
                              <Text style={cardActionAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(account)}</Text>
                            </FeedbackPressable>
                          ))}
                        </View>
                        <FeedbackPressable style={[styles.btn, styles.menuBtn]} onPress={() => handleCardAction(item, "payment")}><Text style={styles.btnText}>{t.payInvoice}</Text></FeedbackPressable>
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => handleCardAction(item, "apply")}><Text style={styles.btnText}>{t.applyLimit}</Text></FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => handleCardAction(item, "redeem")}><Text style={styles.btnText}>{t.redeemLimit}</Text></FeedbackPressable>
                        </View>
                        <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]} onPress={() => setDeletingCardId(item.id)} accessibilityRole="button" accessibilityLabel={`${t.deleteCreditCard}: ${cardLabel(item)}`}><ActionIcon name="trash" color={colors.text} /></FeedbackPressable>
                        {deletingCardId === item.id ? (
                          <View style={styles.categoryDeleteBox}>
                            <Text style={styles.bodyText}>{t.deleteCreditCardBody.replace("{count}", String(count))}</Text>
                            <View style={styles.row}>
                              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleDeleteCard}><Text style={styles.btnPrimaryText}>{t.confirmDelete}</Text></FeedbackPressable>
                              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setDeletingCardId(null)}><Text style={styles.btnText}>{t.cancel}</Text></FeedbackPressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={styles.label}>{t.newCreditCard}</Text>
              <TextInput style={styles.input} value={newCardName} onChangeText={setNewCardName} placeholder={t.cardName} placeholderTextColor={colors.text} maxLength={40} />
              <Text style={styles.label}>{t.bankLimit}</Text>
              <TextInput style={styles.input} value={newCardLimit} onChangeText={setNewCardLimit} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
              <View style={styles.dateTimeRow}>
                <View style={styles.dateField}><Text style={styles.label}>{t.closingDay}</Text><TextInput style={styles.input} value={newCardClosing} onChangeText={setNewCardClosing} keyboardType="number-pad" /></View>
                <View style={styles.timeField}><Text style={styles.label}>{t.dueDay}</Text><TextInput style={styles.input} value={newCardDue} onChangeText={setNewCardDue} keyboardType="number-pad" /></View>
              </View>
              <View style={styles.chips}>
                {(["reserve", "pay"] as CardReserveMode[]).map((mode) => (
                  <FeedbackPressable key={mode} style={[styles.chip, newCardMode === mode && styles.btnPrimary]} onPress={() => setNewCardMode(mode)}>
                    <Text style={newCardMode === mode ? styles.btnPrimaryText : styles.btnText}>{mode === "reserve" ? t.reserveOnPurchase : t.deductOnPayment}</Text>
                  </FeedbackPressable>
                ))}
              </View>
              <Text style={styles.label}>{t.account}</Text>
              <View style={styles.chips}>
                {walletsList.map((account) => (
                  <FeedbackPressable key={account.id} style={[styles.chip, newCardAccount === account.id && styles.btnPrimary]} onPress={() => setNewCardAccount(account.id)}>
                    <Text style={newCardAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(account)}</Text>
                  </FeedbackPressable>
                ))}
              </View>
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]} onPress={handleCreateCard} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newCreditCard}`}><ActionIcon name="plus" color={colors.onPrimary} /></FeedbackPressable>

              <Text style={styles.label}>{t.methods}</Text>
              <Text style={styles.txMeta}>{t.methodsHint}</Text>
              {methodsList.map((item, index) => {
                const editing = editingMethodId === item.id;
                const count = transactions.filter((tx) => tx.methodId === item.id).length;
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.txDescription}>{methodLabel(item)}</Text>
                      <Text style={styles.txMeta}>
                        {t.linkedAccount}: {walletLabel(item.accountId)}
                        {item.archived ? ` · ${t.archived}` : ""}
                      </Text>
                    </View>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === 0} onPress={() => handleMoveMethod(item.id, -1)} accessibilityLabel={`${t.moveUp}: ${methodLabel(item)}`}>
                      <ActionIcon name="chevronUp" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable style={styles.iconBtn} disabled={index === methodsList.length - 1} onPress={() => handleMoveMethod(item.id, 1)} accessibilityLabel={`${t.moveDown}: ${methodLabel(item)}`}>
                      <ActionIcon name="chevronDown" color={colors.text} />
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.iconBtn}
                      onPress={() => {
                        setEditingMethodId(editing ? null : item.id);
                        setEditingMethodName(methodLabel(item));
                        setEditingMethodAccount(item.accountId);
                        setDeletingMethodId(null);
                        setWalletFormError("");
                      }}
                      accessibilityLabel={`${t.edit}: ${methodLabel(item)}`}
                    >
                      <ActionIcon name="edit" color={colors.text} />
                    </FeedbackPressable>
                    {editing ? (
                      <View style={styles.categoryEditBox}>
                        <Text style={styles.label}>{t.methodName}</Text>
                        <TextInput style={styles.input} value={editingMethodName} onChangeText={setEditingMethodName} placeholder={t.methodName} placeholderTextColor={colors.text} maxLength={40} />
                        <Text style={styles.label}>{t.linkedAccount}</Text>
                        <View style={styles.chips}>
                          {walletsList.map((account) => (
                            <FeedbackPressable key={account.id} style={[styles.chip, editingMethodAccount === account.id && styles.btnPrimary]} onPress={() => setEditingMethodAccount(account.id)}>
                              <Text style={editingMethodAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(account)}</Text>
                            </FeedbackPressable>
                          ))}
                        </View>
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={() => handleSaveMethod(item.id)}>
                            <Text style={styles.btnPrimaryText}>{t.saveCategory}</Text>
                          </FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.iconBtn]} onPress={() => handleArchiveMethod(item)} accessibilityRole="button" accessibilityLabel={`${item.archived ? t.unarchive : t.archive}: ${methodLabel(item)}`}>
                            <ActionIcon name={item.archived ? "unarchive" : "archive"} color={colors.text} />
                          </FeedbackPressable>
                        </View>
                        {!item.cardId ? (
                          <FeedbackPressable style={[styles.btn, styles.menuBtn]} onPress={() => handleConvertMethod(item)}>
                            <Text style={styles.btnText}>{t.convertToCreditCard}</Text>
                          </FeedbackPressable>
                        ) : (
                          <Text style={styles.txMeta}>{t.creditCards}: {cardLabel(item.cardId)}</Text>
                        )}
                        <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]} onPress={() => setDeletingMethodId(item.id)} accessibilityRole="button" accessibilityLabel={`${t.deleteMethod}: ${methodLabel(item)}`}>
                          <ActionIcon name="trash" color={colors.text} />
                        </FeedbackPressable>
                        {deletingMethodId === item.id ? (
                          <View style={styles.categoryDeleteBox}>
                            <Text style={styles.bodyText}>{t.deleteMethodBody.replace("{count}", String(count))}</Text>
                            <View style={styles.row}>
                              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleDeleteMethod}>
                                <Text style={styles.btnPrimaryText}>{t.confirmDelete}</Text>
                              </FeedbackPressable>
                              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setDeletingMethodId(null)}>
                                <Text style={styles.btnText}>{t.cancel}</Text>
                              </FeedbackPressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={styles.label}>{t.newMethod}</Text>
              <TextInput style={styles.input} value={newMethodName} onChangeText={setNewMethodName} placeholder={t.methodName} placeholderTextColor={colors.text} maxLength={40} />
              <Text style={styles.label}>{t.linkedAccount}</Text>
              <View style={styles.chips}>
                {walletsList.map((account) => (
                  <FeedbackPressable key={account.id} style={[styles.chip, newMethodAccount === account.id && styles.btnPrimary]} onPress={() => setNewMethodAccount(account.id)}>
                    <Text style={newMethodAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(account)}</Text>
                  </FeedbackPressable>
                ))}
              </View>
              {walletFormError ? <Text style={styles.error}>{walletFormError}</Text> : null}
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]} onPress={handleCreateMethod} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newMethod}`}>
                <ActionIcon name="plus" color={colors.onPrimary} />
              </FeedbackPressable>
            </ScrollView>
            <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]} onPress={() => setModal(null)} accessibilityRole="button" accessibilityLabel={t.close}>
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: caixas ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "boxes"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.sheet}>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{t.boxes}</Text>
              <Text style={styles.txMeta}>{t.boxesHint}</Text>
              {(() => {
                const all = allBoxesSummary(currentData());
                return (
                  <View style={styles.categoryRow}>
                    <View style={styles.categoryHeader}>
                      <Text style={styles.txDescription}>{t.overviewAllBoxes}</Text>
                      <Text style={styles.txAmount}>{formatMoney(all.totalCents, language)}</Text>
                    </View>
                    <Text style={styles.txMeta}>
                      {t.freeCash}: {formatMoney(all.freeCents, language)}
                      {all.reservedCents > 0 ? ` · ${t.reservedCash}: ${formatMoney(all.reservedCents, language)}` : ""}
                      {all.debtCents > 0 ? ` · ${t.debts}: ${formatMoney(all.debtCents, language)}` : ""}
                      {all.receivableCents > 0 ? ` · ${t.receivables}: ${formatMoney(all.receivableCents, language)}` : ""}
                    </Text>
                  </View>
                );
              })()}
              {boxSummaries(currentData()).map(({ box, summary }) => (
                <View key={box.id} style={styles.categoryRow}>
                  <View style={styles.categoryHeader}>
                    <Text style={styles.txDescription}>
                      {boxLabel(box)}{box.id === activeBoxId ? ` · ${t.activeBox}` : ""}{box.archived ? ` (${t.archived})` : ""}
                    </Text>
                    <Text style={styles.txAmount}>{formatMoney(summary.totalCents, language)}</Text>
                  </View>
                  <Text style={styles.txMeta}>
                    {t.freeCash}: {formatMoney(summary.freeCents, language)}
                    {summary.debtCents > 0 ? ` · ${t.debts}: ${formatMoney(summary.debtCents, language)}` : ""}
                    {summary.receivableCents > 0 ? ` · ${t.receivables}: ${formatMoney(summary.receivableCents, language)}` : ""}
                  </Text>
                  {editingBoxId === box.id ? (
                    <>
                      <TextInput style={[styles.input, { marginTop: 8 }]} value={editingBoxName} onChangeText={setEditingBoxName}
                        placeholder={t.boxName} placeholderTextColor={colors.text} maxLength={40} autoFocus />
                      <View style={[styles.row, { marginTop: 8 }]}>
                        <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn, styles.iconBtnWide]} onPress={() => handleRenameBox(box.id)} accessibilityRole="button" accessibilityLabel={`${t.edit}: ${boxLabel(box)}`}>
                          <ActionIcon name="check" color={colors.onPrimary} />
                        </FeedbackPressable>
                        <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setEditingBoxId(null)}>
                          <Text style={styles.btnText}>{t.cancel}</Text>
                        </FeedbackPressable>
                      </View>
                    </>
                  ) : deletingBoxId === box.id ? (
                    <View style={styles.categoryDeleteBox}>
                      <Text style={styles.bodyText}>{t.deleteBoxBody}</Text>
                      <View style={styles.row}>
                        <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleDeleteBox}>
                          <Text style={styles.btnPrimaryText}>{t.confirmDelete}</Text>
                        </FeedbackPressable>
                        <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setDeletingBoxId(null)}>
                          <Text style={styles.btnText}>{t.cancel}</Text>
                        </FeedbackPressable>
                      </View>
                    </View>
                  ) : (
                    <View style={[styles.chips, { marginTop: 8 }]}>
                      {box.id !== activeBoxId && !box.archived ? (
                        <FeedbackPressable style={styles.chip} onPress={() => handleSwitchBox(box.id)} accessibilityRole="button" accessibilityLabel={`${t.boxes}: ${boxLabel(box)}`}>
                          <Text style={styles.btnText}>{boxLabel(box)}</Text>
                        </FeedbackPressable>
                      ) : null}
                      <FeedbackPressable style={styles.iconBtnSmall} onPress={() => { setEditingBoxId(box.id); setEditingBoxName(boxLabel(box)); setBoxError(""); }} accessibilityRole="button" accessibilityLabel={`${t.edit}: ${boxLabel(box)}`}>
                        <ActionIcon name="edit" color={colors.text} size={18} />
                      </FeedbackPressable>
                      <FeedbackPressable style={styles.iconBtnSmall} onPress={() => handleArchiveBox(box)} accessibilityRole="button" accessibilityLabel={`${box.archived ? t.unarchive : t.archive}: ${boxLabel(box)}`}>
                        <ActionIcon name={box.archived ? "unarchive" : "archive"} color={colors.text} size={18} />
                      </FeedbackPressable>
                      {boxesList.length > 1 ? (
                        <FeedbackPressable style={styles.iconBtnSmall} onPress={() => setDeletingBoxId(box.id)} accessibilityRole="button" accessibilityLabel={`${t.deleteBox}: ${boxLabel(box)}`}>
                          <ActionIcon name="trash" color={colors.text} size={18} />
                        </FeedbackPressable>
                      ) : null}
                    </View>
                  )}
                </View>
              ))}
              {crossMovements.filter((cm) => cm.kind === "loan" && crossLoanOutstandingCents(crossMovements, cm.id) > 0).map((loan) => (
                <View key={loan.id} style={styles.categoryRow}>
                  <View style={styles.categoryHeader}>
                    <Text style={styles.txDescription}>{t.loanBetweenBoxes}: {boxLabel(loan.fromBoxId, loan.fromBoxName)} → {boxLabel(loan.toBoxId, loan.toBoxName)}</Text>
                    <Text style={styles.txAmount}>{formatMoney(crossLoanOutstandingCents(crossMovements, loan.id), language)}</Text>
                  </View>
                  <View style={[styles.chips, { marginTop: 8 }]}>
                    <FeedbackPressable style={styles.chip} onPress={() => openCross("loanReturn", loan)} accessibilityRole="button" accessibilityLabel={t.returnBoxLoan}>
                      <Text style={styles.btnText}>{t.returnBoxLoan}</Text>
                    </FeedbackPressable>
                  </View>
                </View>
              ))}
              {boxesList.filter((b) => !b.archived).length > 1 ? (
                <View style={[styles.chips, { marginTop: 10 }]}>
                  <FeedbackPressable style={styles.chip} onPress={() => openCross("transfer")} accessibilityRole="button" accessibilityLabel={t.transferBetweenBoxes}>
                    <ActionIcon name="plus" color={colors.text} size={16} />
                    <Text style={styles.btnText}>{t.transferBetweenBoxes}</Text>
                  </FeedbackPressable>
                  <FeedbackPressable style={styles.chip} onPress={() => openCross("loan")} accessibilityRole="button" accessibilityLabel={t.loanBetweenBoxes}>
                    <ActionIcon name="plus" color={colors.text} size={16} />
                    <Text style={styles.btnText}>{t.loanBetweenBoxes}</Text>
                  </FeedbackPressable>
                </View>
              ) : null}
              <Text style={styles.label}>{t.newBox}</Text>
              <TextInput style={styles.input} value={newBoxName} onChangeText={setNewBoxName}
                placeholder={t.boxName} placeholderTextColor={colors.text} maxLength={40} />
              {boxError ? <Text style={styles.error}>{boxError}</Text> : null}
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]} onPress={handleCreateBox} accessibilityRole="button" accessibilityLabel={`${t.create}: ${t.newBox}`}>
                <ActionIcon name="plus" color={colors.onPrimary} />
              </FeedbackPressable>
            </ScrollView>
            <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]} onPress={() => setModal(null)} accessibilityRole="button" accessibilityLabel={t.close}>
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: movimento entre caixas ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "cross"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal("boxes")}
      >
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>
              {crossKind === "transfer" ? t.transferBetweenBoxes : crossKind === "loan" ? t.loanBetweenBoxes : t.returnBoxLoan}
            </Text>
            <Text style={styles.txMeta}>{t.boxesHint}</Text>
            <Text style={styles.label}>{t.fromBox}</Text>
            <View style={styles.chips}>
              {boxesList.filter((b) => !b.archived || b.id === crossFromBox).map((box) => (
                <FeedbackPressable key={box.id} style={[styles.chip, crossFromBox === box.id && styles.btnPrimary]}
                  onPress={() => { setCrossFromBox(box.id); setCrossFromAccount(boxAccounts(box.id).find((a) => !a.archived)?.id ?? DEFAULT_WALLET_ID); }}
                  accessibilityRole="button" accessibilityState={{ selected: crossFromBox === box.id }}>
                  <Text style={crossFromBox === box.id ? styles.btnPrimaryText : styles.btnText}>{boxLabel(box)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.account}</Text>
            <View style={styles.chips}>
              {boxAccounts(crossFromBox).filter((a) => !a.archived || a.id === crossFromAccount).map((account) => (
                <FeedbackPressable key={account.id} style={[styles.chip, crossFromAccount === account.id && styles.btnPrimary]}
                  onPress={() => setCrossFromAccount(account.id)} accessibilityRole="button"
                  accessibilityState={{ selected: crossFromAccount === account.id }}>
                  <Text style={crossFromAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{boxAccountLabel(crossFromBox, account.id, account.name)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.toBox}</Text>
            <View style={styles.chips}>
              {boxesList.filter((b) => (!b.archived || b.id === crossToBox) && b.id !== crossFromBox).map((box) => (
                <FeedbackPressable key={box.id} style={[styles.chip, crossToBox === box.id && styles.btnPrimary]}
                  onPress={() => { setCrossToBox(box.id); setCrossToAccount(boxAccounts(box.id).find((a) => !a.archived)?.id ?? DEFAULT_WALLET_ID); }}
                  accessibilityRole="button" accessibilityState={{ selected: crossToBox === box.id }}>
                  <Text style={crossToBox === box.id ? styles.btnPrimaryText : styles.btnText}>{boxLabel(box)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.account}</Text>
            <View style={styles.chips}>
              {boxAccounts(crossToBox).filter((a) => !a.archived || a.id === crossToAccount).map((account) => (
                <FeedbackPressable key={account.id} style={[styles.chip, crossToAccount === account.id && styles.btnPrimary]}
                  onPress={() => setCrossToAccount(account.id)} accessibilityRole="button"
                  accessibilityState={{ selected: crossToAccount === account.id }}>
                  <Text style={crossToAccount === account.id ? styles.btnPrimaryText : styles.btnText}>{boxAccountLabel(crossToBox, account.id, account.name)}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <Text style={styles.label}>{t.amount}</Text>
            <TextInput style={styles.input} value={crossAmount} onChangeText={setCrossAmount}
              placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" autoFocus />
            {crossKind === "loan" ? (
              <View style={styles.dateTimeRow}>
                {dateField(t.dueDate, crossDue, setCrossDue)}
                <View style={styles.timeField}>
                  <Text style={styles.label}>{t.installments}</Text>
                  <TextInput style={[styles.input, styles.dateTimeInput]} value={crossInstallments}
                    onChangeText={(v) => setCrossInstallments(v.replace(/[^0-9]/g, "").slice(0, 2))}
                    keyboardType="number-pad" accessibilityLabel={t.installments} />
                </View>
              </View>
            ) : null}
            <Text style={styles.label}>{t.description}</Text>
            <TextInput style={styles.input} value={crossDescription} onChangeText={setCrossDescription}
              placeholder={t.descriptionPlaceholder} placeholderTextColor={colors.text} />
            <View style={styles.dateTimeRow}>
              {dateField(t.date, crossDate, setCrossDate)}
              {timeField(t.time, crossTime, setCrossTime)}
            </View>
            {crossError ? <Text style={styles.error}>{crossError}</Text> : null}
            <View style={[styles.row, { marginTop: 14 }]}>
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={handleSaveCross}>
                <Text style={styles.btnPrimaryText}>{crossEditingId ? t.saveChanges : t.save}</Text>
              </FeedbackPressable>
              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setModal(crossEditingId ? null : "boxes")}>
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
            {crossEditingId ? (
              <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                onPress={() => handleDeleteCross(crossEditingId)} accessibilityRole="button" accessibilityLabel={t.delete}>
                <ActionIcon name="trash" color={colors.text} />
              </FeedbackPressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: menu com aba Configuracoes dentro do popup.
          Idioma, tema e reset moram em Configuracoes; o idioma
          abre popup proprio por cima do menu. ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "menu"}
        transparent
        animationType="fade"
        onRequestClose={() =>
          languageOpen ? setLanguageOpen(false) : setModal(null)
        }
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() =>
              languageOpen ? setLanguageOpen(false) : setModal(null)
            }
            accessibilityLabel={t.close}
          />
          <View style={styles.sheet}>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            {menuView === "main" ? (
              <>
                <Text style={styles.sheetTitle}>{t.menu}</Text>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn]}
                  onPress={() => {
                    setBoxError("");
                    setDeletingBoxId(null);
                    setModal("boxes");
                  }}
                >
                  <Text style={styles.btnText}>{t.boxes} · {activeBox ? boxLabel(activeBox) : t.mainBox}</Text>
                </FeedbackPressable>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn]}
                  onPress={() => {
                    setWalletFormError("");
                    setModal("wallets");
                  }}
                >
                  <Text style={styles.btnText}>{t.walletsManage}</Text>
                </FeedbackPressable>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn]}
                  onPress={() => {
                    setCategoryError("");
                    setModal("categories");
                  }}
                >
                  <Text style={styles.btnText}>{t.categoriesManage}</Text>
                </FeedbackPressable>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn, styles.menuBtnRow]}
                  onPress={openExport}
                  accessibilityRole="button"
                  accessibilityLabel={t.exportCash}
                >
                  <ActionIcon name="download" color={colors.text} />
                  <Text style={styles.btnText}>{t.exportCash}</Text>
                </FeedbackPressable>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn, styles.menuBtnRow]}
                  onPress={() => setMenuView("settings")}
                  accessibilityRole="button"
                  accessibilityLabel={t.settings}
                >
                  <ActionIcon name="settings" color={colors.text} />
                  <Text style={styles.btnText}>{t.settings}</Text>
                </FeedbackPressable>

                {/* Entrada unica STOIC Profile, mesma pagina do
                    HIDRATE.SE e do CALC. */}
                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn, styles.menuBtnRow]}
                  onPress={openStoic}
                  accessibilityLabel="STOIC Profile"
                >
                  <Text style={styles.btnText}>STOIC Profile</Text>
                </FeedbackPressable>
              </>
            ) : (
              <>
                <View style={styles.menuHeaderRow}>
                  <FeedbackPressable
                    style={styles.iconBtn}
                    onPress={() => setMenuView("main")}
                    accessibilityRole="button"
                    accessibilityLabel={t.back}
                  >
                    <ActionIcon
                      name={language === "he" ? "chevronRight" : "chevronLeft"}
                      color={colors.text}
                    />
                  </FeedbackPressable>
                  <Text style={[styles.sheetTitle, styles.menuHeaderTitle]}>
                    {t.settings}
                  </Text>
                </View>

                <Text style={styles.label}>{t.language}</Text>
                <FeedbackPressable
                  style={[styles.btn, styles.settingsRow]}
                  onPress={() => setLanguageOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.language}: ${currentLanguageLabel}`}
                  accessibilityState={{ expanded: languageOpen }}
                >
                  <Text style={[styles.btnText, styles.settingsRowText]}>
                    {currentLanguageLabel}
                  </Text>
                  <View style={styles.iconCenterBox}>
                    <ActionIcon name="chevronDown" color={colors.text} />
                  </View>
                </FeedbackPressable>

                <Text style={styles.label}>{t.theme}</Text>
                <View style={styles.themeRow}>
                  {themeOptions.map((option) => (
                    <FeedbackPressable
                      key={option.id}
                      style={[
                        styles.btn,
                        styles.themeBtn,
                        themePreference === option.id && styles.btnPrimary,
                      ]}
                      onPress={() => setThemePreference(option.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.theme}: ${option.label}`}
                      accessibilityState={{
                        selected: themePreference === option.id,
                      }}
                    >
                      <Text
                        style={
                          themePreference === option.id
                            ? styles.btnPrimaryText
                            : styles.btnText
                        }
                      >
                        {option.label}
                      </Text>
                    </FeedbackPressable>
                  ))}
                </View>

                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn]}
                  onPress={() => { setResetDone(false); setModal("reset"); }}
                >
                  <Text style={styles.btnText}>{t.reset}</Text>
                </FeedbackPressable>
              </>
            )}

            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
              onPress={() => setModal(null)}
              accessibilityRole="button"
              accessibilityLabel={t.close}
            >
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
            </ScrollView>
          </View>

          {/* Popup de idiomas por cima do menu: fechar sem tocar
              num idioma mantem o atual; tocar aplica na hora e
              salva no aparelho (setPreference do i18n). */}
          {languageOpen ? (
            <View style={styles.languageBackdrop}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => setLanguageOpen(false)}
                accessibilityLabel={t.close}
              />
              <View style={[styles.sheet, styles.languageSheet]}>
                <Text style={styles.sheetTitle}>{t.chooseLanguage}</Text>
                <ScrollView
                  style={styles.sheetScroll}
                  keyboardShouldPersistTaps="handled"
                >
                  {languageOptions.map((option) => (
                    <FeedbackPressable
                      key={option.id}
                      style={[
                        styles.btn,
                        styles.settingsRow,
                        styles.languageOption,
                        languagePreference === option.id && styles.btnPrimary,
                      ]}
                      onPress={() => {
                        setPreference(option.id);
                        setLanguageOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{
                        selected: languagePreference === option.id,
                      }}
                    >
                      <Text
                        style={[
                          languagePreference === option.id
                            ? styles.btnPrimaryText
                            : styles.btnText,
                          styles.settingsRowText,
                        ]}
                      >
                        {option.label}
                      </Text>
                      <View style={styles.iconCenterBox}>
                        {languagePreference === option.id ? (
                          <ActionIcon
                            name="check"
                            color={colors.onPrimary}
                          />
                        ) : null}
                      </View>
                    </FeedbackPressable>
                  ))}
                </ScrollView>
                <FeedbackPressable
                  style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                  onPress={() => setLanguageOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t.close}
                >
                  <ActionIcon name="close" color={colors.text} />
                </FeedbackPressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* ── Modal: exportar caixa de um periodo (CSV) ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "export"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal("menu")}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{t.exportCash}</Text>
            <View style={styles.chips}>
              <FeedbackPressable
                style={[styles.chip, exportPreset === "month" && styles.btnPrimary]}
                onPress={() => {
                  const first = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
                  const last = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
                  setExportPreset("month");
                  setExportStart(localDateText(first));
                  setExportEnd(localDateText(last));
                  setExportError("");
                }}
              >
                <Text style={exportPreset === "month" ? styles.btnPrimaryText : styles.btnText}>
                  {t.selectedMonth} · {monthName}
                </Text>
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.chip, exportPreset === "custom" && styles.btnPrimary]}
                onPress={() => setExportPreset("custom")}
              >
                <Text style={exportPreset === "custom" ? styles.btnPrimaryText : styles.btnText}>
                  {t.customPeriod}
                </Text>
              </FeedbackPressable>
            </View>
            {exportPreset === "custom" ? (
              <>
                <Text style={styles.label}>{t.periodStart}</Text>
                {Platform.OS === "web" ? React.createElement("input", {
                  type: "date", value: exportStart, dir: "ltr", "aria-label": t.periodStart,
                  onChange: (event: { target: { value: string } }) => setExportStart(event.target.value),
                  style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
                }) : (
                  <TextInput style={[styles.input, styles.dateTimeInput]} value={exportStart} onChangeText={setExportStart} placeholder="AAAA-MM-DD" placeholderTextColor={colors.text} keyboardType="numbers-and-punctuation" />
                )}
                <Text style={styles.label}>{t.periodEnd}</Text>
                {Platform.OS === "web" ? React.createElement("input", {
                  type: "date", value: exportEnd, dir: "ltr", "aria-label": t.periodEnd,
                  onChange: (event: { target: { value: string } }) => setExportEnd(event.target.value),
                  style: { width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", appearance: "none", WebkitAppearance: "none", overflow: "hidden", textAlign: "center", fontFamily, fontSize: 15, padding: "10px 4px", color: colors.text, backgroundColor: colors.background, border: `1px solid ${colors.text}`, borderRadius: 6 },
                }) : (
                  <TextInput style={[styles.input, styles.dateTimeInput]} value={exportEnd} onChangeText={setExportEnd} placeholder="AAAA-MM-DD" placeholderTextColor={colors.text} keyboardType="numbers-and-punctuation" />
                )}
              </>
            ) : null}
            {exportError ? <Text style={styles.error}>{exportError}</Text> : null}
            <FeedbackPressable
              style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.menuBtnRow]}
              onPress={handleExportPeriod}
              accessibilityRole="button"
              accessibilityLabel={t.exportCsv}
            >
              <ActionIcon name="download" color={colors.onPrimary} />
              <Text style={styles.btnPrimaryText}>{t.exportCsv}</Text>
            </FeedbackPressable>
            <FeedbackPressable
              style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.menuBtnRow]}
              onPress={handleExportPdf}
              accessibilityRole="button"
              accessibilityLabel={t.exportPdf}
            >
              <ActionIcon name="download" color={colors.onPrimary} />
              <Text style={styles.btnPrimaryText}>{t.exportPdf}</Text>
            </FeedbackPressable>
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
              onPress={() => setModal("menu")}
              accessibilityRole="button"
              accessibilityLabel={t.close}
            >
              <ActionIcon name="close" color={colors.text} />
            </FeedbackPressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: resetar o Cash Commit ── */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={modal === "reset"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal("menu")}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{t.reset}</Text>
            <Text style={styles.bodyText}>{t.resetBody}</Text>
            <FeedbackPressable style={[styles.btn, styles.menuBtn, styles.iconBtnWide]} onPress={handleExportBackup} accessibilityRole="button" accessibilityLabel={t.exportBackup}>
              <ActionIcon name="download" color={colors.text} />
            </FeedbackPressable>
            <Text style={styles.label}>{t.resetConfirmLabel}</Text>
            <TextInput
              style={styles.input}
              value={resetText}
              onChangeText={setResetText}
              placeholder="RESET"
              placeholderTextColor={colors.text}
              autoCapitalize="characters"
            />
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, resetAck && styles.btnPrimary]}
              onPress={() => setResetAck((v) => !v)}
              accessibilityState={{ checked: resetAck }}
            >
              <Text style={resetAck ? styles.btnPrimaryText : styles.btnText}>
                {resetAck ? "[x] " : "[ ] "}{t.resetAck}
              </Text>
            </FeedbackPressable>
            {resetDone ? <Text style={styles.bodyText}>{t.resetDone}</Text> : null}
            <View style={styles.row}>
              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                disabled={resetText.trim().toUpperCase() !== "RESET" || !resetAck}
                onPress={handleReset}
              >
                <Text style={styles.btnPrimaryText}>{t.confirmReset}</Text>
              </FeedbackPressable>
              <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => setModal("menu")}>
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* STOIC Profile: mesma pagina do HIDRATE.SE e do CALC.
          Saldo LSSRT no topo, perfil do kit (foto/nome/status,
          excluir conta), sincronizar, sair e Feedback no fim.
          Fora da conta: entrar/criar com a chave + Feedback. */}
      <Modal
        supportedOrientations={["portrait", "landscape"]}
        visible={stoicOpen}
        animationType="slide"
        onRequestClose={() => setStoicOpen(false)}
      >
        <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
          <View style={styles.headerWrap}>
            <View style={styles.header}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.h1}>STOIC Profile</Text>
              </View>
              <FeedbackPressable
                onPress={() => setStoicOpen(false)}
                style={styles.iconBtn}
                accessibilityLabel={t.close}
              >
                <ActionIcon name="close" color={colors.text} />
              </FeedbackPressable>
            </View>
          </View>
          {!ready ? (
            <View style={styles.profileCenter}>
              <Text style={styles.bodyText}>{t.balanceLoading}</Text>
            </View>
          ) : !signedIn ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <StoicAccount
                sections={["conta", "feedback"]}
                hideTitle
                description={t.stoicDescription}
              />
            </ScrollView>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t.balanceLssrt}</Text>
                <Text style={styles.balance}>
                  {wallet
                    ? `${wallet.balance.toLocaleString(
                        language === "pt" ? "pt-BR" : language,
                        {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        },
                      )} LSSRT`
                    : walletError
                      ? t.balanceError
                      : t.balanceLoading}
                </Text>
                <Text style={styles.syncLine}>{syncLabel}</Text>
              </View>

              <StoicProfile />

              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.menuBtn, styles.iconBtnWide]}
                onPress={handleProfileSync}
                disabled={profileBusy}
                accessibilityRole="button"
                accessibilityLabel={t.syncNow}
              >
                <ActionIcon name="sync" color={colors.onPrimary} />
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.btn, styles.menuBtn, styles.iconBtnWide]}
                onPress={handleSignOut}
                disabled={profileBusy}
                accessibilityRole="button"
                accessibilityLabel={t.signOut}
              >
                <ActionIcon name="signOut" color={colors.text} />
              </FeedbackPressable>

              <Text style={[styles.sectionTitle, styles.feedbackTitle]}>
                {t.feedback}
              </Text>
              <StoicFeedback />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function makeStyles(
  C: ThemeColors,
  fontFamily: string | undefined,
  landscape: boolean,
) {
  const font = { fontFamily } as const;
  // Retrato: coluna de ate 640 como sempre. Landscape: conteudo
  // largo em colunas, sem espremer nem cortar nas laterais.
  const contentMax = landscape ? 1100 : 640;
  const sheetMax = landscape ? 760 : 520;
  return StyleSheet.create({
    safe: { flex: 1, width: "100%", maxWidth: "100%", backgroundColor: C.background },
    scroll: { flex: 1 },
    scrollContent: {
      padding: landscape ? 12 : 16,
      paddingTop: landscape ? 12 : 16,
      paddingBottom: landscape ? 32 : 60,
      width: "100%",
      maxWidth: contentMax,
      minWidth: 0,
      alignSelf: "center",
    },
    // Inicial com rolagem natural (autorizado pelo Caio): cada
    // cartao tem altura natural e respiro; header e rodape com
    // Extrato/+ ficam fixos fora da rolagem.
    // Landscape: dashboards a esquerda ocupando toda a area
    // restante e botoes Extrato/+ na vertical a direita.
    // Retrato: coluna com rodape embaixo, como sempre.
    home: {
      flex: 1,
      flexDirection: landscape ? "row" : "column",
      minHeight: 0,
      minWidth: 0,
      width: "100%",
      maxWidth: "100%",
      backgroundColor: C.background,
    },
    homeScroll: { flex: 1, minHeight: 0, minWidth: 0, width: landscape ? undefined : "100%" },
    homeContent: {
      width: "100%",
      minWidth: 0,
      flexGrow: 1,
      alignItems: landscape ? "stretch" : "center",
      padding: landscape ? 12 : 16,
      paddingBottom: landscape ? 12 : 6,
    },
    // Inicial: retrato em coluna; landscape em duas colunas
    // (caixa/contas e grafico lado a lado, categorias ao lado),
    // cada cartao com altura natural e respiro entre eles.
    homeGrid: landscape
      ? {
          flex: 1,
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "stretch",
          alignContent: "stretch",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          minHeight: 0,
        }
      : {
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          minWidth: 0,
        },
    homeGridCard: landscape
      ? { flexBasis: "48%", flexGrow: 1, marginBottom: 0 }
      : {},
    homeGridCardWide: landscape
      ? { flexBasis: "100%", flexGrow: 1, marginBottom: 0 }
      : {},
    homeCard: { padding: 16, marginBottom: landscape ? 0 : 12, width: "100%", maxWidth: landscape ? "100%" : contentMax, minWidth: 0 },
    chartCard: { overflow: "hidden" },
    categoryCard: { marginBottom: landscape ? 0 : 12 },
    categoryList: { width: "100%", maxWidth: "100%", minWidth: 0 },
    // Retrato: rodape horizontal embaixo. Landscape: barra
    // lateral vertical a direita, Extrato e + empilhados
    // preenchendo a altura, fora da rolagem dos dashboards.
    homeActions: landscape
      ? {
          flexDirection: "column",
          gap: 10,
          flexShrink: 0,
          width: 104,
          alignSelf: "stretch",
          minWidth: 0,
          minHeight: 0,
          paddingLeft: 2,
          paddingRight: 12,
          paddingTop: 12,
          paddingBottom: 12,
          backgroundColor: C.background,
        }
      : {
          flexDirection: "row",
          gap: 10,
          flexShrink: 0,
          width: "100%",
          maxWidth: contentMax,
          alignSelf: "center",
          minWidth: 0,
          paddingHorizontal: 16,
          paddingTop: 6,
          paddingBottom: 12,
          backgroundColor: C.background,
        },
    statementBtn: {
      flex: 1,
      minWidth: 0,
      width: landscape ? "100%" : undefined,
      minHeight: landscape ? 88 : 64,
      height: landscape ? undefined : 64,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 8,
    },
    statementBtnText: {
      ...font,
      fontSize: 14,
      color: C.text,
      textAlign: "center",
      flexShrink: 1,
      minWidth: 0,
    },
    statementScreen: { flex: 1, minHeight: 0, width: "100%", maxWidth: "100%", backgroundColor: C.background },
    statementHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      width: "100%",
      maxWidth: contentMax,
      alignSelf: "center",
      paddingHorizontal: 16,
      paddingTop: landscape ? 8 : 12,
      minWidth: 0,
    },
    statementTitle: {
      ...font,
      fontSize: 20,
      color: C.text,
      flex: 1,
      minWidth: 0,
      textTransform: "capitalize",
    },
    filterCard: { paddingVertical: 10 },
    statementMonthNav: { marginTop: 0 },
    filterBar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      marginTop: 10,
      maxWidth: "100%",
      minWidth: 0,
    },
    filterToggle: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
    // Filtros do extrato: retrato empilhado; landscape em
    // colunas (conta, forma, categoria) sem tomar a tela.
    filterGroups: landscape
      ? {
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 12,
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
        }
      : { width: "100%", maxWidth: "100%", minWidth: 0 },
    filterGroup: landscape
      ? { flexBasis: "23%", flexGrow: 1, minWidth: 170, maxWidth: "100%" }
      : { width: "100%", maxWidth: "100%", minWidth: 0 },
    activeFilters: {
      ...font,
      fontSize: 12,
      color: C.text,
      marginTop: 8,
      flexShrink: 1,
      minWidth: 0,
    },
    headerWrap: {
      backgroundColor: C.background,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
      paddingHorizontal: 16,
      zIndex: 10,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      minWidth: 0,
      maxWidth: landscape ? "100%" : contentMax,
      alignSelf: "center",
      paddingVertical: landscape ? 4 : 8,
      gap: 12,
    },
    h1: { ...font, fontSize: landscape ? 20 : 23, color: C.text, flexShrink: 1, minWidth: 0 },
    subtitle: { ...font, fontSize: landscape ? 11 : 12, color: C.text, marginTop: 2 },
    boxSelector: {
      flexDirection: "row", alignItems: "center", gap: 4,
      alignSelf: "flex-start", maxWidth: "100%", minWidth: 0,
      paddingVertical: 2, paddingRight: 6,
    },
    boxSelectorText: { ...font, fontSize: landscape ? 12 : 13, color: C.text, flexShrink: 1, minWidth: 0 },
    // Botao de icone: icone centrado horizontal e verticalmente,
    // area de toque confortavel (44x44).
    iconBtn: {
      width: 44,
      height: 44,
      flexShrink: 0,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      alignItems: "center",
      justifyContent: "center",
    },
    iconBtnSmall: {
      width: 36,
      height: 36,
      flexShrink: 0,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      alignItems: "center",
      justifyContent: "center",
    },
    // Icone centrado num botao largo (fechar, criar, sincronizar...).
    iconBtnWide: {
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
    },
    card: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      padding: 18,
      marginBottom: 14,
      width: "100%",
      maxWidth: contentMax,
      minWidth: 0,
    },
    cardTitle: {
      ...font,
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 1.2,
      color: C.text,
      marginBottom: 10,
    },
    balance: { ...font, fontSize: landscape ? 26 : 30, color: C.text, flexShrink: 1, minWidth: 0 },
    totalsLine: { ...font, fontSize: 13, color: C.text, marginTop: 6 },
    syncLine: { ...font, fontSize: 12, color: C.text, marginTop: 6 },
    monthNav: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginTop: 10,
      maxWidth: "100%",
      minWidth: 0,
    },
    monthName: {
      ...font,
      fontSize: 15,
      color: C.text,
      textTransform: "capitalize",
      flex: 1,
      minWidth: 0,
      textAlign: "center",
    },
    chartHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      maxWidth: "100%",
      minWidth: 0,
    },
    chartTitle: { marginBottom: 6 },
    chartLegend: { ...font, fontSize: 11, color: C.text, marginBottom: 6, flexShrink: 1, minWidth: 0 },
    chart: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 6,
      marginTop: 4,
      maxWidth: "100%",
      minWidth: 0,
    },
    chartColumn: { flex: 1, minWidth: 0, alignItems: "center", gap: 6 },
    chartBars: {
      height: 64,
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 3,
      maxWidth: "100%",
      overflow: "hidden",
      paddingTop: 8,
    },
    chartBarIn: { width: 11, flexShrink: 1, backgroundColor: C.primary },
    chartBarOut: {
      width: 11,
      flexShrink: 1,
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
    },
    chartLabel: { ...font, fontSize: 11, color: C.text, flexShrink: 1, minWidth: 0, textAlign: "center" },
    categoryRow: { marginBottom: 10, width: "100%", maxWidth: "100%", minWidth: 0 },
    categoryHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
      maxWidth: "100%",
      minWidth: 0,
    },
    categoryBarTrack: {
      height: 7,
      borderWidth: 1,
      borderColor: C.border,
      marginTop: 6,
      marginBottom: 4,
    },
    categoryBar: { height: "100%", backgroundColor: C.primary },
    bodyText: { ...font, fontSize: 14, color: C.text, lineHeight: 20 },
    plusBtn: {
      flex: 1,
      minWidth: 0,
      width: landscape ? "100%" : undefined,
      backgroundColor: C.primary,
      borderWidth: 1,
      borderColor: C.border,
      minHeight: landscape ? 88 : 64,
      height: landscape ? undefined : 64,
      alignItems: "center",
      justifyContent: "center",
    },
    plusBtnPressed: { opacity: 0.8 },
    sectionTitle: {
      width: "100%",
      maxWidth: contentMax,
      ...font,
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 1.2,
      color: C.text,
      marginBottom: 10,
    },
    txRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      paddingHorizontal: 12,
      paddingVertical: landscape ? 8 : 10,
      marginBottom: 8,
      width: "100%",
      maxWidth: contentMax,
      minWidth: 0,
    },
    txDescription: { ...font, fontSize: 15, color: C.text, flexShrink: 1, minWidth: 0 },
    txMeta: { ...font, fontSize: 12, color: C.text, marginTop: 3, flexShrink: 1, minWidth: 0 },
    txAmount: { ...font, fontSize: 15, color: C.text, flexShrink: 1, minWidth: 0, textAlign: "right" },
    txSide: { flexShrink: 0, alignItems: "flex-end", gap: 6, minWidth: 0 },
    txActions: { flexDirection: "row", gap: 6, flexShrink: 0, alignItems: "center", justifyContent: "center" },
    backdrop: {
      flex: 1,
      width: "100%",
      maxWidth: "100%",
      backgroundColor: C.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: landscape ? 8 : 12,
    },
    sheet: {
      width: "100%",
      maxWidth: sheetMax,
      minWidth: 0,
      flexShrink: 1,
      alignSelf: "center",
      maxHeight: landscape ? "96%" : "92%",
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
      padding: landscape ? 12 : 16,
    },
    // Conteudo da folha nunca passa da largura da folha: chips
    // quebram de linha e campos encolhem, sem rolagem horizontal.
    sheetContent: { width: "100%", maxWidth: "100%", minWidth: 0 },
    menuBtnRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    sheetTitle: { ...font, fontSize: landscape ? 18 : 20, color: C.text, marginBottom: landscape ? 8 : 14, flexShrink: 1, minWidth: 0 },
    label: {
      ...font,
      flexShrink: 1,
      minWidth: 0,
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 1.2,
      color: C.text,
      marginTop: landscape ? 10 : 14,
      marginBottom: 8,
    },
    input: {
      ...font,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
      backgroundColor: C.surfaceSecondary,
      borderWidth: 1,
      borderColor: C.border,
      color: C.text,
      padding: 12,
      fontSize: 16,
    },
    row: {
      flexDirection: "row",
      gap: 8,
      marginTop: 14,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    // Cabecalho da aba Configuracoes: voltar + titulo.
    menuHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginBottom: 4,
    },
    menuHeaderTitle: { marginBottom: 0 },
    // Linha de escolha (idioma atual / opcao do popup): texto a
    // esquerda, icone centrado nos dois eixos na caixa fixa.
    settingsRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 52,
    },
    settingsRowText: { flex: 1, textAlign: "left" },
    iconCenterBox: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    // Popup de idiomas por cima do menu, dentro do mesmo Modal.
    languageBackdrop: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: C.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    languageSheet: { maxWidth: 420 },
    languageOption: { marginTop: 8 },
    themeRow: { flexDirection: "row", gap: 8, maxWidth: "100%", minWidth: 0 },
    themeBtn: { flex: 1, minWidth: 0 },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    chip: {
      flexDirection: "row",
      gap: 6,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
      maxWidth: "100%",
      minWidth: 0,
      flexShrink: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    btn: {
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      paddingVertical: 12,
      paddingHorizontal: 12,
      alignItems: "center",
      justifyContent: "center",
      maxWidth: "100%",
      minWidth: 0,
      flexShrink: 1,
    },
    btnPrimary: { backgroundColor: C.primary },
    btnText: {
      ...font, color: C.text, fontSize: 14,
      flexShrink: 1, minWidth: 0, textAlign: "center",
    },
    btnPrimaryText: {
      ...font, color: C.onPrimary, fontSize: 14,
      flexShrink: 1, minWidth: 0, textAlign: "center",
    },
    flexBtn: { flex: 1, minWidth: 0, maxWidth: "100%", flexShrink: 1 },
    // Data e hora lado a lado cabendo no popup do iPhone: data
    // mais larga que a hora, os dois encolhem sem estourar a
    // folha (o input nativo do Safari tem largura minima propria,
    // por isso overflow hidden + appearance none no web).
    dateTimeRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 14,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    dateField: { flex: 1.35, minWidth: 0, maxWidth: "100%", flexShrink: 1, overflow: "hidden" },
    timeField: { flex: 1, minWidth: 0, maxWidth: "100%", flexShrink: 1, overflow: "hidden" },
    dateTimeInput: { textAlign: "center", paddingHorizontal: 4 },
    menuBtn: { marginTop: 8 },
    error: { ...font, color: C.danger, fontSize: 13, marginTop: 12 },
    overdueText: { color: C.danger, fontWeight: "700" },
    sheetScroll: { flexShrink: 1, width: "100%", maxWidth: "100%", minWidth: 0 },
    categoryManageRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      padding: 12,
      marginBottom: 8,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    categoryEditBox: { width: "100%", maxWidth: "100%", minWidth: 0 },
    // Painel de criacao rapida dentro do commit.
    quickCreateBox: {
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      padding: 12,
      marginTop: 12,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    categoryDeleteBox: {
      borderWidth: 1,
      borderColor: C.border,
      padding: 12,
      marginTop: 12,
      width: "100%",
      maxWidth: "100%",
      minWidth: 0,
    },
    profileCenter: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    feedbackTitle: { marginTop: 22 },
  });
}
