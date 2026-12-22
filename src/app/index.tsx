// Tela inicial do Cash Commit: saldo atual, balanco do mes com
// navegacao entre meses, grafico de barras dos ultimos 6 meses,
// balanco por categoria, botao grande "+" que abre a janelinha de
// comitar movimentacao (valor, entrada/saida, descricao, categoria)
// e as movimentacoes do mes selecionado.
//
// Dados: AsyncStorage sempre (sem login funciona local). Com login
// STOIC, o sync JSON do stoic-kit sobe o mesmo conteudo como
// data.json na conta; servidor mais novo de outro aparelho vira
// aviso de conflito aqui, nunca sobrescreve em silencio.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { useI18n, type LanguagePreference } from "../lib/i18n";
import { HTML_LANG } from "../lib/seo-head";
import { loadCashData, saveCashData } from "../lib/storage";
import {
  categoryNameTaken,
  categoryTotals,
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORY_ID,
  DEFAULT_WALLETS,
  DEFAULT_WALLET_ID,
  deleteCategory,
  isBuiltinCategoryId,
  isBuiltinWalletId,
  makeCategory,
  makeTransfer,
  makeWallet,
  moveCategory,
  moveWallet,
  formatMoney,
  makeTransaction,
  monthlySeries,
  monthTotals,
  parseAmountToCents,
  parseSignedAmountToCents,
  renameCategory,
  renameWallet,
  sanitizeCashData,
  setWalletArchived,
  setWalletOpeningBalance,
  sortTransactions,
  totalCashBalanceCents,
  transactionsInMonth,
  transfersInMonth,
  walletBalances,
  walletNameTaken,
  type CashData,
  type Category,
  type CategoryId,
  type Transaction,
  type TransactionType,
  type Transfer,
  type Wallet,
  type WalletId,
} from "../lib/transactions";

type OpenModal = "commit" | "menu" | "categories" | "wallets" | null;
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

export default function Index() {
  const { colors, fontFamily, isDark, toggleTheme } = useStoicTheme();
  const { language, preference: languagePreference, setPreference, t } =
    useI18n();
  const { signedIn, username, profile, client, ready, logout, language: stoicLanguage } = useStoic();
  const styles = useMemo(
    () => makeStyles(colors, fontFamily),
    [colors, fontFamily],
  );

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categoriesList, setCategoriesList] =
    useState<Category[]>(DEFAULT_CATEGORIES);
  const [walletsList, setWalletsList] = useState<Wallet[]>(DEFAULT_WALLETS);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [walletFilter, setWalletFilter] = useState<WalletId | "all">("all");
  const [loaded, setLoaded] = useState(false);
  // 0 = mes atual, -1 = mes passado... (nunca futuro)
  const [monthOffset, setMonthOffset] = useState(0);
  const [modal, setModal] = useState<OpenModal>(null);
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

  // Formulario do commit
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<CommitMode>("out");
  const [selectedWallet, setSelectedWallet] = useState<WalletId>(DEFAULT_WALLET_ID);
  const [fromWallet, setFromWallet] = useState<WalletId>("bank");
  const [toWallet, setToWallet] = useState<WalletId>(DEFAULT_WALLET_ID);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<CategoryId>("other");
  const [formError, setFormError] = useState("");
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
  // Saldo LSSRT do Perfil STOIC
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [walletError, setWalletError] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  const transactionsRef = useRef<Transaction[]>([]);
  transactionsRef.current = transactions;
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);
  categoriesRef.current = categoriesList;
  const walletsRef = useRef<Wallet[]>(DEFAULT_WALLETS);
  walletsRef.current = walletsList;
  const transfersRef = useRef<Transfer[]>([]);
  transfersRef.current = transfers;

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
      setWalletsList(saved.wallets);
      setTransfers(saved.transfers);
      setLoaded(true);
    });
  }, []);

  const applyData = useCallback(
    (next: Required<CashData>, sync = true) => {
      const clean = sanitizeCashData(next);
      setTransactions(clean.transactions);
      setCategoriesList(clean.categories);
      setWalletsList(clean.wallets);
      setTransfers(clean.transfers);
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
          wallets: walletsRef.current,
          transfers: transfersRef.current,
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
    () => walletFilter === "all" ? transactions : transactions.filter((tx) => tx.wallet === walletFilter),
    [transactions, walletFilter],
  );
  const totals = useMemo(
    () => monthTotals(filteredTransactions, selectedMonth),
    [filteredTransactions, selectedMonth],
  );
  const balances = useMemo(
    () => walletBalances({ wallets: walletsList, transactions, transfers }),
    [walletsList, transactions, transfers],
  );
  const currentBalance = useMemo(
    () => walletFilter === "all"
      ? totalCashBalanceCents({ wallets: walletsList, transactions, transfers })
      : balances.find((row) => row.wallet.id === walletFilter)?.balanceCents ?? 0,
    [walletFilter, walletsList, transactions, transfers, balances],
  );
  const categories = useMemo(
    () => categoryTotals(filteredTransactions, selectedMonth),
    [filteredTransactions, selectedMonth],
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
  const activeWallets = walletsList.filter((w) => !w.archived);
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

  const currentData = (): Required<CashData> => ({
    version: 1,
    transactions: transactionsRef.current,
    categories: categoriesRef.current,
    wallets: walletsRef.current,
    transfers: transfersRef.current,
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
    if (walletNameTaken(walletsRef.current, name, undefined, walletLabel)) return setWalletFormError(t.walletExists);
    const opening = parseSignedAmountToCents(newWalletOpening);
    if (opening === null) return setWalletFormError(t.invalidOpening);
    const created = makeWallet(name, opening);
    applyData({ ...currentData(), wallets: [...walletsRef.current, created] });
    setNewWalletName(""); setNewWalletOpening(""); setWalletFormError(""); setSelectedWallet(created.id);
  };
  const handleSaveWallet = (id: string) => {
    const name = editingWalletName.trim();
    if (!name) return setWalletFormError(t.invalidWallet);
    if (walletNameTaken(walletsRef.current, name, id, walletLabel)) return setWalletFormError(t.walletExists);
    const opening = parseSignedAmountToCents(editingWalletOpening);
    if (opening === null) return setWalletFormError(t.invalidOpening);
    applyData({ ...currentData(), wallets: setWalletOpeningBalance(renameWallet(walletsRef.current, id, name), id, opening) });
    setEditingWalletId(null); setWalletFormError("");
  };
  const handleMoveWallet = (id: string, direction: -1 | 1) => {
    applyData({ ...currentData(), wallets: moveWallet(walletsRef.current, id, direction) });
  };
  const handleArchiveWallet = (item: Wallet) => {
    const next = setWalletArchived(walletsRef.current, item.id, !item.archived);
    applyData({ ...currentData(), wallets: next });
    if (!item.archived && selectedWallet === item.id) {
      const fallback = next.find((w) => !w.archived);
      if (fallback) setSelectedWallet(fallback.id);
    }
    if (!item.archived && walletFilter === item.id) setWalletFilter("all");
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

  const handleCommit = () => {
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null) {
      setFormError(t.invalidAmount);
      return;
    }
    if (type === "transfer") {
      if (fromWallet === toWallet) { setFormError(t.sameWallet); return; }
      const tr = makeTransfer({ amountCents, fromWallet, toWallet, description });
      applyData({ ...currentData(), transfers: [tr, ...transfersRef.current] });
    } else {
      const tx = makeTransaction({ amountCents, type, description, category, wallet: selectedWallet });
      applyTransactions([tx, ...transactionsRef.current]);
    }
    setAmount("");
    setDescription("");
    setFormError("");
    setModal(null);
  };

  const handleDelete = (id: string) => {
    applyTransactions(transactionsRef.current.filter((tx) => tx.id !== id));
  };
  const handleDeleteTransfer = (id: string) => {
    applyData({ ...currentData(), transfers: transfersRef.current.filter((tr) => tr.id !== id) });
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
      // Ja esta no servidor: so aplica local, sem subir de novo.
      applyData(sanitizeCashData(data), false);
    }
  };

  const handleConflictKeep = async () => {
    await stoicData.resolveConflict("local", currentData());
  };

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(HTML_LANG[language], {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(iso));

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

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      {/* ── Cabecalho fixo: fora da rolagem, sempre no topo ── */}
      <View style={styles.headerWrap}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h1}>Cash Commit</Text>
            <Text style={styles.subtitle}>{t.subtitle}</Text>
          </View>
          <FeedbackPressable
            onPress={() => setModal("menu")}
            style={[styles.smallBtn, styles.menuBtnRow]}
accessibilityLabel={t.menu}
          >
<Text style={styles.smallBtnText}>[ {t.menu} ]</Text>
          </FeedbackPressable>
        </View>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Saldo atual + balanco do mes ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{walletFilter === "all" ? t.totalCash : walletLabel(walletFilter)}</Text>
          <Text style={styles.balance}>
            {formatMoney(currentBalance, language)}
          </Text>
          <Text style={styles.label}>{t.byWallet}</Text>
          <View style={styles.chips}>
            <FeedbackPressable
              style={[styles.chip, walletFilter === "all" && styles.btnPrimary]}
              onPress={() => setWalletFilter("all")}
            >
              <Text style={walletFilter === "all" ? styles.btnPrimaryText : styles.btnText}>
                {t.allWallets} · {formatMoney(totalCashBalanceCents({ wallets: walletsList, transactions, transfers }), language)}
              </Text>
            </FeedbackPressable>
            {balances.map(({ wallet: item, balanceCents }) => (
              <FeedbackPressable
                key={item.id}
                style={[styles.chip, walletFilter === item.id && styles.btnPrimary]}
                onPress={() => setWalletFilter(walletFilter === item.id ? "all" : item.id)}
              >
                <Text style={walletFilter === item.id ? styles.btnPrimaryText : styles.btnText}>
                  {walletLabel(item)}{item.archived ? ` (${t.archived})` : ""} · {formatMoney(balanceCents, language)}
                </Text>
              </FeedbackPressable>
            ))}
          </View>
          <View style={styles.monthNav}>
            <FeedbackPressable
              style={styles.smallBtn}
              onPress={() => setMonthOffset((offset) => offset - 1)}
              accessibilityLabel={t.previousMonth}
            >
              <Text style={styles.smallBtnText}>[ &lt; ]</Text>
            </FeedbackPressable>
            <Text style={styles.monthName}>{monthName}</Text>
            <FeedbackPressable
              style={styles.smallBtn}
              disabled={monthOffset >= 0}
              onPress={() =>
                setMonthOffset((offset) => Math.min(0, offset + 1))
              }
              accessibilityLabel={t.nextMonth}
            >
              <Text style={styles.smallBtnText}>[ &gt; ]</Text>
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

        {/* ── Grafico: entradas x saidas dos ultimos 6 meses ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.chartTitle}</Text>
          <View style={styles.chart}>
            {series.map((point) => (
              <View
                key={`${point.year}-${point.month}`}
                style={styles.chartColumn}
                accessibilityLabel={`${shortMonth(point.year, point.month)} ${point.year}: + ${formatMoney(point.inCents, language)}, − ${formatMoney(point.outCents, language)}`}
              >
                <View style={styles.chartBars}>
                  <View
                    style={[
                      styles.chartBarIn,
                      {
                        height: Math.max(
                          point.inCents > 0 ? 3 : 0,
                          Math.round((point.inCents / chartMax) * 96),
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
                          Math.round((point.outCents / chartMax) * 96),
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
          <Text style={styles.syncLine}>
            ■ {t.monthIn} · □ {t.monthOut}
          </Text>
        </View>

        {/* ── Balanco por categoria do mes ── */}
        {categories.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {t.byCategory} · {monthName}
            </Text>
            {categories.map((row) => (
              <View key={row.category} style={styles.categoryRow}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.txDescription}>
                    {categoryLabel(row.category)}
                  </Text>
                  <Text style={styles.txAmount}>
                    {formatMoney(row.balanceCents, language)}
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
        ) : null}

        {/* ── Conflito de sync ── */}
        {conflict ? (
          <View style={styles.card}>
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

        {/* ── Botao grande + ── */}
        <Pressable
          style={(state) => [
            styles.plusBtn,
            (state.pressed ||
              (state as { hovered?: boolean }).hovered) &&
              styles.plusBtnPressed,
          ]}
          onPress={() => {
            setFormError("");
            setModal("commit");
          }}
          accessibilityLabel={t.newTransaction}
        >
          <Text style={styles.plusBtnText}>+</Text>
        </Pressable>

        {/* ── Movimentacoes do mes selecionado ── */}
        <Text style={styles.sectionTitle}>{t.monthTransactions}</Text>
        {loaded && monthItems.length === 0 ? (
          <Text style={styles.bodyText}>
            {transactions.length === 0 && transfers.length === 0 ? t.empty : t.emptyMonth}
          </Text>
        ) : (
          monthItems.map((item) => item.kind === "tx" ? (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txDescription}>
                  {item.tx.description || categoryLabel(item.tx.category)}
                </Text>
                <Text style={styles.txMeta}>
                  {categoryLabel(item.tx.category)} · {walletLabel(item.tx.wallet)} · {formatDate(item.tx.createdAt)}
                </Text>
              </View>
              <Text style={styles.txAmount}>
                {item.tx.type === "in" ? "+" : "−"}{" "}
                {formatMoney(item.tx.amountCents, language)}
              </Text>
              <FeedbackPressable
                onPress={() => handleDelete(item.tx.id)}
                style={styles.deleteBtn}
                accessibilityLabel={t.delete}
              >
                <Text style={styles.deleteBtnText}>[x]</Text>
              </FeedbackPressable>
            </View>
          ) : (
            <View key={item.id} style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txDescription}>
                  {item.tr.description || t.transfer}
                </Text>
                <Text style={styles.txMeta}>
                  {t.transfer}: {walletLabel(item.tr.fromWallet)} → {walletLabel(item.tr.toWallet)} · {formatDate(item.tr.createdAt)}
                </Text>
              </View>
              <Text style={styles.txAmount}>
                {formatMoney(item.tr.amountCents, language)}
              </Text>
              <FeedbackPressable
                onPress={() => handleDeleteTransfer(item.tr.id)}
                style={styles.deleteBtn}
                accessibilityLabel={t.delete}
              >
                <Text style={styles.deleteBtnText}>[x]</Text>
              </FeedbackPressable>
            </View>
          ))
        )}
      </ScrollView>

      {/* ── Modal: comitar movimentacao ── */}
      <Modal
        visible={modal === "commit"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{t.newTransaction}</Text>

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
              {(["in", "out", "transfer"] as CommitMode[]).map((option) => (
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

            {type === "transfer" ? (
              <>
                <Text style={styles.label}>{t.fromWallet}</Text>
                <View style={styles.chips}>
                  {activeWallets.map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, fromWallet === option.id && styles.btnPrimary]} onPress={() => setFromWallet(option.id)}>
                      <Text style={fromWallet === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                    </FeedbackPressable>
                  ))}
                </View>
                <Text style={styles.label}>{t.toWallet}</Text>
                <View style={styles.chips}>
                  {activeWallets.map((option) => (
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
                  {activeWallets.map((option) => (
                    <FeedbackPressable key={option.id} style={[styles.chip, selectedWallet === option.id && styles.btnPrimary]} onPress={() => setSelectedWallet(option.id)}>
                      <Text style={selectedWallet === option.id ? styles.btnPrimaryText : styles.btnText}>{walletLabel(option)}</Text>
                    </FeedbackPressable>
                  ))}
                </View>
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
                </View>
              </>
            )}

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

            <View style={styles.row}>
              <FeedbackPressable
                style={[styles.btn, styles.btnPrimary, styles.flexBtn]}
                onPress={handleCommit}
              >
                <Text style={styles.btnPrimaryText}>{t.save}</Text>
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.btn, styles.flexBtn]}
                onPress={() => setModal(null)}
              >
                <Text style={styles.btnText}>{t.cancel}</Text>
              </FeedbackPressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: gerenciar categorias ── */}
      <Modal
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
              keyboardShouldPersistTaps="handled"
            >
              {categoriesList.map((item, index) => {
                const count = transactions.filter(
                  (tx) => tx.category === item.id,
                ).length;
                const editing = editingCategoryId === item.id;
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1 }}>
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
                      style={styles.smallBtn}
                      disabled={index === 0}
                      onPress={() => handleMoveCategory(item.id, -1)}
                      accessibilityLabel={`${t.moveUp}: ${categoryLabel(item)}`}
                    >
                      <Text style={styles.smallBtnText}>[ ^ ]</Text>
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.smallBtn}
                      disabled={index === categoriesList.length - 1}
                      onPress={() => handleMoveCategory(item.id, 1)}
                      accessibilityLabel={`${t.moveDown}: ${categoryLabel(item)}`}
                    >
                      <Text style={styles.smallBtnText}>[ v ]</Text>
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.smallBtn}
                      onPress={() => {
                        setEditingCategoryId(editing ? null : item.id);
                        setEditingCategoryName(categoryLabel(item));
                        setDeletingCategoryId(null);
                        setCategoryError("");
                      }}
                      accessibilityLabel={`${t.edit}: ${categoryLabel(item)}`}
                    >
                      <Text style={styles.smallBtnText}>[ {t.edit} ]</Text>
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
                              style={[styles.btn, styles.flexBtn]}
                              onPress={() => {
                                setDeletingCategoryId(item.id);
                                setMoveToCategoryId(DEFAULT_CATEGORY_ID);
                                setCategoryError("");
                              }}
                            >
                              <Text style={styles.btnText}>
                                {t.deleteCategory}
                              </Text>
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
                style={[styles.btn, styles.btnPrimary, styles.menuBtn]}
                onPress={handleCreateCategory}
              >
                <Text style={styles.btnPrimaryText}>{t.create}</Text>
              </FeedbackPressable>
            </ScrollView>
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn]}
              onPress={() => setModal(null)}
            >
              <Text style={styles.btnText}>[ {t.close} ]</Text>
            </FeedbackPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: gerenciar formas de pagamento ── */}
      <Modal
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
            <ScrollView style={styles.sheetScroll} keyboardShouldPersistTaps="handled">
              {balances.map(({ wallet: item, balanceCents }, index) => {
                const editing = editingWalletId === item.id;
                return (
                  <View key={item.id} style={styles.categoryManageRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txDescription}>{walletLabel(item)}</Text>
                      <Text style={styles.txMeta}>
                        {formatMoney(balanceCents, language)}
                        {item.archived ? ` · ${t.archived}` : ""}
                      </Text>
                    </View>
                    <FeedbackPressable style={styles.smallBtn} disabled={index === 0} onPress={() => handleMoveWallet(item.id, -1)} accessibilityLabel={`${t.moveUp}: ${walletLabel(item)}`}>
                      <Text style={styles.smallBtnText}>[ ^ ]</Text>
                    </FeedbackPressable>
                    <FeedbackPressable style={styles.smallBtn} disabled={index === balances.length - 1} onPress={() => handleMoveWallet(item.id, 1)} accessibilityLabel={`${t.moveDown}: ${walletLabel(item)}`}>
                      <Text style={styles.smallBtnText}>[ v ]</Text>
                    </FeedbackPressable>
                    <FeedbackPressable
                      style={styles.smallBtn}
                      onPress={() => {
                        setEditingWalletId(editing ? null : item.id);
                        setEditingWalletName(walletLabel(item));
                        setEditingWalletOpening((item.openingBalanceCents / 100).toFixed(2).replace(".", ","));
                        setWalletFormError("");
                      }}
                      accessibilityLabel={`${t.edit}: ${walletLabel(item)}`}
                    >
                      <Text style={styles.smallBtnText}>[ {t.edit} ]</Text>
                    </FeedbackPressable>
                    {editing ? (
                      <View style={styles.categoryEditBox}>
                        <Text style={styles.label}>{t.walletName}</Text>
                        <TextInput style={styles.input} value={editingWalletName} onChangeText={setEditingWalletName} placeholder={t.walletName} placeholderTextColor={colors.text} maxLength={40} />
                        <Text style={styles.label}>{t.openingBalance}</Text>
                        <TextInput style={styles.input} value={editingWalletOpening} onChangeText={setEditingWalletOpening} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" />
                        <Text style={styles.txMeta}>{t.openingBalanceHint}</Text>
                        <View style={styles.row}>
                          <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.flexBtn]} onPress={() => handleSaveWallet(item.id)}>
                            <Text style={styles.btnPrimaryText}>{t.saveCategory}</Text>
                          </FeedbackPressable>
                          <FeedbackPressable style={[styles.btn, styles.flexBtn]} onPress={() => handleArchiveWallet(item)}>
                            <Text style={styles.btnText}>{item.archived ? t.unarchive : t.archive}</Text>
                          </FeedbackPressable>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={styles.label}>{t.newWallet}</Text>
              <TextInput style={styles.input} value={newWalletName} onChangeText={setNewWalletName} placeholder={t.walletName} placeholderTextColor={colors.text} maxLength={40} />
              <Text style={styles.label}>{t.openingBalance}</Text>
              <TextInput style={styles.input} value={newWalletOpening} onChangeText={setNewWalletOpening} placeholder={t.amountPlaceholder} placeholderTextColor={colors.text} keyboardType="decimal-pad" onSubmitEditing={handleCreateWallet} />
              <Text style={styles.txMeta}>{t.openingBalanceHint}</Text>
              {walletFormError ? <Text style={styles.error}>{walletFormError}</Text> : null}
              <FeedbackPressable style={[styles.btn, styles.btnPrimary, styles.menuBtn]} onPress={handleCreateWallet}>
                <Text style={styles.btnPrimaryText}>{t.create}</Text>
              </FeedbackPressable>
            </ScrollView>
            <FeedbackPressable style={[styles.btn, styles.menuBtn]} onPress={() => setModal(null)}>
              <Text style={styles.btnText}>[ {t.close} ]</Text>
            </FeedbackPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: menu (tema, idioma e entrada unica STOIC) ── */}
      <Modal
        visible={modal === "menu"}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setModal(null)}
            accessibilityLabel={t.close}
          />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t.menu}</Text>

            <Text style={styles.label}>{t.theme}</Text>
            <FeedbackPressable style={styles.btn} onPress={toggleTheme}>
              <Text style={styles.btnText}>
                {isDark ? `[ ${t.themeLight} ]` : `[ ${t.themeDark} ]`}
              </Text>
            </FeedbackPressable>

            <Text style={styles.label}>{t.language}</Text>
            <View style={[styles.row, styles.languageRow]}>
              {languageOptions.map((option) => (
                <FeedbackPressable
                  key={option.id}
                  style={[
                    styles.btn,
                    styles.languageBtn,
                    languagePreference === option.id && styles.btnPrimary,
                  ]}
                  onPress={() => setPreference(option.id)}
                >
                  <Text
                    style={
                      languagePreference === option.id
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

            {/* Entrada unica STOIC Profile, mesma pagina do
                HIDRATE.SE e do CALC. */}
            <FeedbackPressable
              style={[styles.btn, styles.menuBtn, styles.menuBtnRow]}
              onPress={openStoic}
accessibilityLabel="STOIC Profile"
            >
<Text style={styles.btnText}>STOIC Profile</Text>
            </FeedbackPressable>

            <FeedbackPressable
              style={[styles.btn, styles.menuBtn]}
              onPress={() => setModal(null)}
            >
              <Text style={styles.btnText}>[ {t.close} ]</Text>
            </FeedbackPressable>
          </View>
        </View>
      </Modal>

      {/* STOIC Profile: mesma pagina do HIDRATE.SE e do CALC.
          Saldo LSSRT no topo, perfil do kit (foto/nome/status,
          excluir conta), sincronizar, sair e Feedback no fim.
          Fora da conta: entrar/criar com a chave + Feedback. */}
      <Modal
        visible={stoicOpen}
        animationType="slide"
        onRequestClose={() => setStoicOpen(false)}
      >
        <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
          <View style={styles.headerWrap}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.h1}>STOIC Profile</Text>
              </View>
              <FeedbackPressable
                onPress={() => setStoicOpen(false)}
                style={styles.smallBtn}
                accessibilityLabel={t.close}
              >
                <Text style={styles.smallBtnText}>[ {t.close} ]</Text>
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
                style={[styles.btn, styles.btnPrimary, styles.menuBtn]}
                onPress={handleProfileSync}
                disabled={profileBusy}
              >
                <Text style={styles.btnPrimaryText}>{t.syncNow}</Text>
              </FeedbackPressable>
              <FeedbackPressable
                style={[styles.btn, styles.menuBtn]}
                onPress={handleSignOut}
                disabled={profileBusy}
              >
                <Text style={styles.btnText}>{t.signOut}</Text>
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

function makeStyles(C: ThemeColors, fontFamily: string | undefined) {
  const font = { fontFamily } as const;
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: C.background },
    scroll: { flex: 1 },
    scrollContent: {
      padding: 16,
      paddingTop: 16,
      paddingBottom: 60,
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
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
      maxWidth: 640,
      alignSelf: "center",
      paddingVertical: 12,
      gap: 12,
    },
    h1: { ...font, fontSize: 26, color: C.text },
    subtitle: { ...font, fontSize: 13, color: C.text, marginTop: 4 },
    smallBtn: {
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    smallBtnText: { ...font, color: C.text, fontSize: 13 },
    card: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      padding: 18,
      marginBottom: 14,
    },
    cardTitle: {
      ...font,
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 1.2,
      color: C.text,
      marginBottom: 10,
    },
    balance: { ...font, fontSize: 34, color: C.text },
    totalsLine: { ...font, fontSize: 14, color: C.text, marginTop: 8 },
    syncLine: { ...font, fontSize: 12, color: C.text, marginTop: 10 },
    monthNav: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginTop: 16,
    },
    monthName: {
      ...font,
      fontSize: 15,
      color: C.text,
      textTransform: "capitalize",
      flex: 1,
      textAlign: "center",
    },
    chart: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
      marginTop: 6,
    },
    chartColumn: { flex: 1, alignItems: "center", gap: 6 },
    chartBars: {
      height: 96,
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 3,
    },
    chartBarIn: { width: 12, backgroundColor: C.primary },
    chartBarOut: {
      width: 12,
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
    },
    chartLabel: { ...font, fontSize: 11, color: C.text },
    categoryRow: { marginBottom: 14 },
    categoryHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
    },
    categoryBarTrack: {
      height: 10,
      borderWidth: 1,
      borderColor: C.border,
      marginTop: 6,
      marginBottom: 4,
    },
    categoryBar: { height: "100%", backgroundColor: C.primary },
    bodyText: { ...font, fontSize: 14, color: C.text, lineHeight: 20 },
    plusBtn: {
      backgroundColor: C.primary,
      borderWidth: 1,
      borderColor: C.border,
      height: 84,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 22,
    },
    plusBtnPressed: { opacity: 0.8 },
    plusBtnText: { ...font, color: C.onPrimary, fontSize: 48, lineHeight: 56 },
    sectionTitle: {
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
      gap: 12,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      padding: 14,
      marginBottom: 8,
    },
    txDescription: { ...font, fontSize: 15, color: C.text },
    txMeta: { ...font, fontSize: 12, color: C.text, marginTop: 3 },
    txAmount: { ...font, fontSize: 15, color: C.text },
    deleteBtn: { padding: 4 },
    deleteBtnText: { ...font, fontSize: 13, color: C.text },
    backdrop: {
      flex: 1,
      backgroundColor: C.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    sheet: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "92%",
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
      padding: 18,
    },
    menuBtnRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    sheetTitle: { ...font, fontSize: 20, color: C.text, marginBottom: 14 },
    label: {
      ...font,
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 1.2,
      color: C.text,
      marginTop: 14,
      marginBottom: 8,
    },
    input: {
      ...font,
      backgroundColor: C.surfaceSecondary,
      borderWidth: 1,
      borderColor: C.border,
      color: C.text,
      padding: 12,
      fontSize: 16,
    },
    row: { flexDirection: "row", gap: 8, marginTop: 14 },
    // Seletor com sistema + 7 idiomas: quebra em linhas de 3.
    languageRow: { flexWrap: "wrap" },
    languageBtn: { flexGrow: 1, flexBasis: "30%" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    btn: {
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      paddingVertical: 12,
      paddingHorizontal: 12,
      alignItems: "center",
    },
    btnPrimary: { backgroundColor: C.primary },
    btnText: { ...font, color: C.text, fontSize: 14 },
    btnPrimaryText: { ...font, color: C.onPrimary, fontSize: 14 },
    flexBtn: { flex: 1 },
    menuBtn: { marginTop: 8 },
    error: { ...font, color: C.danger, fontSize: 13, marginTop: 12 },
    sheetScroll: { flexShrink: 1 },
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
    },
    categoryEditBox: { width: "100%" },
    categoryDeleteBox: {
      borderWidth: 1,
      borderColor: C.border,
      padding: 12,
      marginTop: 12,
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
