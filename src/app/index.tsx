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
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  StoicAccount,
  StoicChat,
  useStoic,
  useStoicChatUnread,
  useStoicData,
  useStoicTheme,
  type StoicSection,
  type ThemeColors,
} from "stoic-kit";
import { useI18n, type LanguagePreference } from "../lib/i18n";
import {
  cascadeChildLayout,
  measureAnchorTop,
  type MeasurableNode,
} from "../lib/popupCascade";
import { useKeyboardArea } from "../lib/useKeyboardArea";
import { loadCashData, loadTransactions, saveTransactions } from "../lib/storage";
import {
  CATEGORIES,
  categoryTotals,
  formatMoney,
  makeTransaction,
  monthlySeries,
  monthTotals,
  parseAmountToCents,
  sanitizeCashData,
  sortTransactions,
  totalBalanceCents,
  transactionsInMonth,
  type CashData,
  type CategoryId,
  type Transaction,
  type TransactionType,
} from "../lib/transactions";

// Secoes do container do kit mais o Chat entre amigos (#2), que nao
// e aba do StoicAccount: e o componente StoicChat do kit.
type MenuSection = StoicSection | "chat";
type OpenModal = "commit" | "menu" | MenuSection | null;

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

// Badge de nao lidas do STOIC Chat na identidade do Cash: quadrado,
// invertido (fundo na cor do texto, numero na cor do fundo), fonte
// monospace do tema. Some quando nao ha nada nao lido.
function UnreadBadge({ count }: { count: number }) {
  const { colors, fontFamily } = useStoicTheme();
  if (count <= 0) return null;
  return (
    <View
      style={{
        minWidth: 22,
        height: 20,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.text,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 5,
      }}
    >
      <Text style={{ fontFamily, color: colors.background, fontSize: 12 }}>
        {count > 99 ? "99+" : count}
      </Text>
    </View>
  );
}

export default function Index() {
  const { colors, fontFamily, isDark, toggleTheme } = useStoicTheme();
  const { language, preference: languagePreference, setPreference, t } =
    useI18n();
  const { signedIn, username } = useStoic();
  const styles = useMemo(
    () => makeStyles(colors, fontFamily),
    [colors, fontFamily],
  );

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loaded, setLoaded] = useState(false);
  // 0 = mes atual, -1 = mes passado... (nunca futuro)
  const [monthOffset, setMonthOffset] = useState(0);
  const [modal, setModal] = useState<OpenModal>(null);
  // Cascata (piloto HIDRATE.SE): a secao do STOIC abre como filho do
  // menu, que continua aberto atras. anchorTop = topo medido do
  // botao que abriu (coords da janela); o filho alinha o topo nele.
  const [cascadeAnchorTop, setCascadeAnchorTop] = useState<number | null>(
    null,
  );
  const sectionButtonRefs = useRef<Record<string, MeasurableNode>>({});
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isStoicSection =
    modal === "conta" ||
    modal === "amigos" ||
    modal === "chat" ||
    modal === "perfil" ||
    modal === "feedback";
  const isChat = modal === "chat";
  // Altura cheia so no chat logado: lista de conversas e conversa
  // usam todo o espaco abaixo do item que abriu (maxHeight da
  // cascata), com o campo de mensagem preso embaixo. Deslogado o
  // filho abraca a entrada da conta, como as outras secoes.
  const chatFillHeight = isChat && signedIn;
  // Badge de nao lidas (#2) no botao menu, no rotulo STOIC e no
  // item Chat: polling do kit com o chat fechado (0 deslogado) e
  // onUnreadChange do chat aberto, que limpa o badge na hora ao
  // abrir a conversa sem esperar o proximo polling confirmar.
  const polledChatUnread = useStoicChatUnread();
  const [chatUnread, setChatUnread] = useState(0);
  useEffect(() => {
    setChatUnread(polledChatUnread);
  }, [polledChatUnread]);
  const chatUnreadLabel =
    chatUnread > 0
      ? t.chatUnread.replace("{count}", String(chatUnread))
      : null;
  // So o pop-up filho acompanha o teclado; fundo e menu pai parados.
  const keyboardArea = useKeyboardArea(isStoicSection);
  const openStoicSection = (section: MenuSection) => {
    measureAnchorTop(sectionButtonRefs.current[section] ?? null, (top) => {
      setCascadeAnchorTop(top);
      setModal(section);
    });
  };
  const closeCascade = () => {
    setCascadeAnchorTop(null);
    setModal(null);
  };
  const backToMenu = () => {
    setCascadeAnchorTop(null);
    setModal("menu");
  };
  const childLayout = cascadeChildLayout({
    windowWidth,
    windowHeight: keyboardArea?.fullHeight ?? windowHeight,
    maxWidth: 520,
    depth: 1,
    anchorTop: cascadeAnchorTop,
    visibleHeight: keyboardArea?.height ?? null,
  });

  // Formulario do commit
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<TransactionType>("out");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<CategoryId>("other");
  const [formError, setFormError] = useState("");

  const transactionsRef = useRef<Transaction[]>([]);
  transactionsRef.current = transactions;

  // Sync JSON (stoic.save/load): getData le do AsyncStorage na hora de
  // subir, entao o flush tardio (debounce, voltar ao app, logar)
  // sempre manda a versao mais fresca.
  const stoicData = useStoicData<CashData>({
    debounceMs: 3000,
    getData: loadCashData,
  });
  const { status: syncStatus, conflict } = stoicData;

  useEffect(() => {
    loadTransactions().then((saved) => {
      setTransactions(saved);
      setLoaded(true);
    });
  }, []);

  const applyTransactions = useCallback(
    (next: Transaction[], sync = true) => {
      const sorted = sortTransactions(next);
      setTransactions(sorted);
      void saveTransactions(sorted);
      if (sync) {
        void stoicData
          .save({ version: 1, transactions: sorted })
          .catch(() => {});
      }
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
  const totals = useMemo(
    () => monthTotals(transactions, selectedMonth),
    [transactions, selectedMonth],
  );
  const currentBalance = useMemo(
    () => totalBalanceCents(transactions),
    [transactions],
  );
  const categories = useMemo(
    () => categoryTotals(transactions, selectedMonth),
    [transactions, selectedMonth],
  );
  const series = useMemo(
    () => monthlySeries(transactions, selectedMonth, 6),
    [transactions, selectedMonth],
  );
  const monthTransactions = useMemo(
    () => transactionsInMonth(transactions, selectedMonth),
    [transactions, selectedMonth],
  );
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
      new Intl.DateTimeFormat(language === "pt" ? "pt-BR" : "en-US", {
        month: "long",
        year: "numeric",
      }).format(selectedMonth),
    [language, selectedMonth],
  );
  const shortMonth = (year: number, month: number) =>
    new Intl.DateTimeFormat(language === "pt" ? "pt-BR" : "en-US", {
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

  const handleCommit = () => {
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null) {
      setFormError(t.invalidAmount);
      return;
    }
    const tx = makeTransaction({ amountCents, type, description, category });
    applyTransactions([tx, ...transactionsRef.current]);
    setAmount("");
    setDescription("");
    setFormError("");
    setModal(null);
  };

  const handleDelete = (id: string) => {
    applyTransactions(transactionsRef.current.filter((tx) => tx.id !== id));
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
      applyTransactions(sanitizeCashData(data).transactions, false);
    }
  };

  const handleConflictKeep = async () => {
    await stoicData.resolveConflict("local", {
      version: 1,
      transactions: transactionsRef.current,
    });
  };

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(language === "pt" ? "pt-BR" : "en-US", {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(iso));

  const stoicSections: { id: MenuSection; label: string }[] = [
    { id: "conta", label: t.account },
    { id: "amigos", label: t.friends },
    { id: "chat", label: t.chat },
    { id: "perfil", label: t.profile },
    { id: "feedback", label: t.feedback },
  ];

  const languageOptions: { id: LanguagePreference; label: string }[] = [
    { id: "system", label: t.languageSystem },
    { id: "pt", label: "pt" },
    { id: "en", label: "en" },
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Cabecalho ── */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h1}>Cash Commit</Text>
            <Text style={styles.subtitle}>{t.subtitle}</Text>
          </View>
          <FeedbackPressable
            onPress={() => setModal("menu")}
            style={[styles.smallBtn, styles.menuBtnRow]}
            accessibilityLabel={
              chatUnreadLabel ? `${t.menu}, ${chatUnreadLabel}` : t.menu
            }
          >
            <Text style={styles.smallBtnText}>[ {t.menu} ]</Text>
            <UnreadBadge count={chatUnread} />
          </FeedbackPressable>
        </View>

        {/* ── Saldo atual + balanco do mes ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.currentBalance}</Text>
          <Text style={styles.balance}>
            {formatMoney(currentBalance, language)}
          </Text>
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
          <Text style={styles.syncLine}>
            {signedIn && username ? `@${username} · ` : ""}
            {syncLabel}
          </Text>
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
                    {t.categories[row.category]}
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
        {loaded && monthTransactions.length === 0 ? (
          <Text style={styles.bodyText}>
            {transactions.length === 0 ? t.empty : t.emptyMonth}
          </Text>
        ) : (
          monthTransactions.map((tx) => (
            <View key={tx.id} style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txDescription}>
                  {tx.description || t.categories[tx.category]}
                </Text>
                <Text style={styles.txMeta}>
                  {t.categories[tx.category]} · {formatDate(tx.createdAt)}
                </Text>
              </View>
              <Text style={styles.txAmount}>
                {tx.type === "in" ? "+" : "−"}{" "}
                {formatMoney(tx.amountCents, language)}
              </Text>
              <FeedbackPressable
                onPress={() => handleDelete(tx.id)}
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
          <View style={styles.sheet}>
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
              {(["in", "out"] as TransactionType[]).map((option) => (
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
                    {option === "in" ? `+ ${t.typeIn}` : `− ${t.typeOut}`}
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

            <Text style={styles.label}>{t.category}</Text>
            <View style={styles.chips}>
              {CATEGORIES.map((option) => (
                <FeedbackPressable
                  key={option}
                  style={[
                    styles.chip,
                    category === option && styles.btnPrimary,
                  ]}
                  onPress={() => setCategory(option)}
                >
                  <Text
                    style={
                      category === option
                        ? styles.btnPrimaryText
                        : styles.btnText
                    }
                  >
                    {t.categories[option]}
                  </Text>
                </FeedbackPressable>
              ))}
            </View>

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
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Cascata: menu (pai) + secao STOIC (filho), todos abertos ──
          Um unico Modal para a pilha inteira (nativo nao empilha
          Modals). O filho fica deslocado ~10% para a esquerda, com o
          topo alinhado ao botao que o abriu; tocar no pai volta um
          nivel, tocar fora fecha tudo e o voltar do Android volta
          um nivel. So o filho acompanha o teclado. */}
      <Modal
        visible={modal === "menu" || isStoicSection}
        transparent
        animationType="fade"
        onRequestClose={() => (isStoicSection ? backToMenu() : closeCascade())}
      >
        <View style={styles.cascadeBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeCascade}
            accessibilityLabel={t.close}
          />
          <Pressable
            style={[
              styles.sheet,
              { width: childLayout.width },
              isStoicSection && styles.cascadeParent,
            ]}
            onPress={() => {
              if (isStoicSection) backToMenu();
            }}
          >
            <View pointerEvents={isStoicSection ? "none" : "auto"}>
              <Text style={styles.sheetTitle}>{t.menu}</Text>

              <Text style={styles.label}>{t.theme}</Text>
              <FeedbackPressable style={styles.btn} onPress={toggleTheme}>
                <Text style={styles.btnText}>
                  {isDark ? `[ ${t.themeLight} ]` : `[ ${t.themeDark} ]`}
                </Text>
              </FeedbackPressable>

              <Text style={styles.label}>{t.language}</Text>
              <View style={styles.row}>
                {languageOptions.map((option) => (
                  <FeedbackPressable
                    key={option.id}
                    style={[
                      styles.btn,
                      styles.flexBtn,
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

              <View style={styles.stoicLabelRow}>
                <Text style={[styles.label, styles.stoicLabel]}>STOIC</Text>
                <UnreadBadge count={chatUnread} />
              </View>
              {stoicSections.map((section) => (
                <View
                  key={section.id}
                  ref={(node) => {
                    sectionButtonRefs.current[section.id] =
                      node as MeasurableNode;
                  }}
                  collapsable={false}
                >
                  <FeedbackPressable
                    style={[
                      styles.btn,
                      styles.menuBtn,
                      section.id === "chat" && styles.menuBtnRow,
                    ]}
                    onPress={() => openStoicSection(section.id)}
                    accessibilityLabel={
                      section.id === "chat" && chatUnreadLabel
                        ? `${section.label}, ${chatUnreadLabel}`
                        : section.label
                    }
                  >
                    <Text style={styles.btnText}>{section.label}</Text>
                    {section.id === "chat" ? (
                      <UnreadBadge count={chatUnread} />
                    ) : null}
                  </FeedbackPressable>
                </View>
              ))}

              <FeedbackPressable
                style={[styles.btn, styles.menuBtn]}
                onPress={closeCascade}
              >
                <Text style={styles.btnText}>[ {t.close} ]</Text>
              </FeedbackPressable>
            </View>
          </Pressable>

          {isStoicSection ? (
            <View
              style={[
                styles.sheet,
                styles.cascadeChild,
                {
                  width: childLayout.width,
                  left: childLayout.left,
                  top: childLayout.top,
                  maxHeight: childLayout.maxHeight,
                  // Chat logado ocupa a altura toda disponivel
                  // abaixo do item (ou acima do teclado, quando
                  // aberto: so este filho acompanha o teclado).
                  ...(chatFillHeight
                    ? { height: childLayout.maxHeight }
                    : null),
                },
              ]}
            >
              <FeedbackPressable
                style={[styles.btn, styles.menuBtn]}
                onPress={backToMenu}
              >
                <Text style={styles.btnText}>[ {t.close} ]</Text>
              </FeedbackPressable>
              {isChat ? (
                <StoicChat
                  // O chat do kit fala PT/EN: passa o idioma do app.
                  language={language}
                  onUnreadChange={setChatUnread}
                  // Deslogado nao ha conversa: mostra a entrada da
                  // conta (chave) aqui dentro e, ao entrar, o
                  // proprio StoicChat troca para a lista.
                  signedOutContent={
                    <StoicAccount
                      sections={["conta"]}
                      initialSection="conta"
                      hideTitle
                      hideThemeToggle
                      onSyncNow={handleSyncNow}
                      description={t.stoicDescription}
                      style={styles.cascadeChildScroll}
                    />
                  }
                  style={
                    chatFillHeight
                      ? styles.chatFill
                      : styles.cascadeChildScroll
                  }
                />
              ) : (
                <ScrollView
                  style={styles.cascadeChildScroll}
                  keyboardShouldPersistTaps="handled"
                >
                  <StoicAccount
                    key={modal}
                    initialSection={modal as StoicSection}
                    onSyncNow={handleSyncNow}
                    description={t.stoicDescription}
                  />
                </ScrollView>
              )}
            </View>
          ) : null}
        </View>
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
      paddingBottom: 60,
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginTop: 8,
      marginBottom: 18,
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
    stoicSheet: { maxWidth: 560 },
    // Cascata: o pai ganha sombra/borda para se separar do filho; o
    // filho e absoluto (left/top/maxHeight vem do cascadeChildLayout).
    // Sem padding: o filho absoluto usa coordenadas da janela
    // (topo medido do botao), entao o backdrop nao pode deslocar.
    cascadeBackdrop: {
      flex: 1,
      backgroundColor: C.overlay,
      alignItems: "center",
      justifyContent: "center",
    },
    cascadeParent: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 8,
    },
    cascadeChild: {
      position: "absolute",
      zIndex: 2,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 8,
    },
    cascadeChildScroll: { flexShrink: 1, minHeight: 0 },
    chatFill: { flex: 1, minHeight: 0 },
    menuBtnRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    stoicLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 14,
      marginBottom: 8,
    },
    stoicLabel: { marginTop: 0, marginBottom: 0 },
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
  });
}
