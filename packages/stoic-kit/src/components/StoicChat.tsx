// Chat STOIC reutilizavel: conversas com amigos aceitos da mesma
// conta/chave, igual em todos os apps do Caio. A logica e a tela vieram
// do app stoic-chat (chat.crcs.pro); aqui elas usam o StoicProvider /
// client e o tema do kit, entao cores, fonte e radius sao os do app
// hospedeiro (themeColors/themeRadius/themeFontFamily do provider).
//
// Regras moram no servidor (/api/messages/*, docs/MENSAGENS.md):
// so amigo aceito conversa, abrir a conversa marca as recebidas como
// lidas, mensagem de ate 2000 caracteres, historico de 100 em 100.
// Sem websocket: atualiza por polling (padrao 5s, igual ao app chat).
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from "react-native";
import {
  hasMoreStoicHistory,
  mergeStoicMessages,
  oldestStoicMessageId,
  totalStoicUnread,
} from "../chatLogic";
import { kitTranslateMessage, stoicLocale, type StoicLanguage } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { StoicChatGroup, StoicConversation, StoicMessage } from "../types";
import { pickAnyFile, saveDownloadedFile } from "../keyFile";
import { StoicCrown } from "./StoicCrown";
import { StoicName, StoicVerifiedBadge } from "./StoicVerified";
import { StoicAvatar } from "./StoicFriends";
import { StoicButton } from "./StoicButton";

/** Os 7 idiomas do HIDRATE.SE (pt/en/es/de/it/ja/he). */
export type StoicChatLanguage = StoicLanguage;

export type StoicChatProps = {
  /** Idioma dos textos do chat. Sem isto, o do StoicProvider
   *  (padrao portugues). */
  language?: StoicChatLanguage;
  /** Abre direto na conversa com este username (ex.: toque num amigo
   *  fora do chat). So vale na montagem; voltar nao reabre sozinho. */
  initialUsername?: string | null;
  /** Intervalo do polling de conversas/mensagens, em ms. Padrao 5000;
   *  0 desliga (so carrega ao abrir/enviar). */
  pollIntervalMs?: number;
  /** Chamado quando o total de nao lidas muda (badge no menu do app).
   *  Para badge sem montar o chat, use useStoicChatUnread(). */
  onUnreadChange?: (totalUnread: number) => void;
  /** Chamado ao abrir uma conversa (username) e ao voltar (null). */
  onConversationChange?: (username: string | null) => void;
  /** O que mostrar deslogado (ex.: <StoicAccount /> do proprio kit).
   *  Sem isto, mostra so o aviso para entrar com a chave. */
  signedOutContent?: ReactNode;
  style?: ViewStyle;
};

const strings = {
  pt: {
    signIn: "Entre com sua chave STOIC para conversar.",
    back: "voltar",
    send: "enviar",
    sending: "enviando...",
    placeholder: "escreva uma mensagem...",
    empty: "Nenhuma conversa ainda. Adicione amigos na aba Amigos da conta STOIC.",
    noMessages: "Nenhuma mensagem ainda. Diga oi!",
    error: "Não consegui carregar. Tente de novo.",
    sendError: "Não consegui enviar. Tente de novo.",
    retry: "tentar de novo",
    you: "Você: ",
    loadingOlder: "carregando mensagens antigas...",
    unreadLabel: (n: number) => `${n} não lidas`,
    conversationLabel: (name: string) => `Conversa com ${name}`,
    newGroup: "[ + novo grupo ]",
    groupName: "Nome do grupo",
    createGroup: "Criar grupo",
    pickFriends: "Escolha os amigos do grupo:",
    cancel: "cancelar",
    attach: "[ anexar ]",
    attaching: "enviando arquivo...",
    members: (n: number) => `${n} participantes`,
    download: "baixar",
    enablePush: "[ ativar notificações ]",
    pushOn: "Notificações ativadas neste aparelho.",
    pushError: "Não consegui ativar as notificações.",
  },
  en: {
    signIn: "Sign in with your STOIC key to chat.",
    back: "back",
    send: "send",
    sending: "sending...",
    placeholder: "write a message...",
    empty: "No conversations yet. Add friends in the Friends tab of your STOIC account.",
    noMessages: "No messages yet. Say hi!",
    error: "Could not load. Try again.",
    sendError: "Could not send. Try again.",
    retry: "try again",
    you: "You: ",
    loadingOlder: "loading older messages...",
    unreadLabel: (n: number) => `${n} unread`,
    conversationLabel: (name: string) => `Chat with ${name}`,
    newGroup: "[ + new group ]",
    groupName: "Group name",
    createGroup: "Create group",
    pickFriends: "Pick the group friends:",
    cancel: "cancel",
    attach: "[ attach ]",
    attaching: "sending file...",
    members: (n: number) => `${n} members`,
    download: "download",
    enablePush: "[ enable notifications ]",
    pushOn: "Notifications enabled on this device.",
    pushError: "Could not enable notifications.",
  },
  es: {
    signIn: "Entra con tu clave STOIC para conversar.",
    back: "volver",
    send: "enviar",
    sending: "enviando...",
    placeholder: "escribe un mensaje...",
    empty: "Aún no hay conversaciones. Agrega amigos en la pestaña Amigos de la cuenta STOIC.",
    noMessages: "Aún no hay mensajes. ¡Di hola!",
    error: "No pude cargar. Inténtalo de nuevo.",
    sendError: "No pude enviar. Inténtalo de nuevo.",
    retry: "intentar de nuevo",
    you: "Tú: ",
    loadingOlder: "cargando mensajes antiguos...",
    unreadLabel: (n: number) => "{n} no leídos".replace("{n}", String(n)),
    conversationLabel: (name: string) => "Conversación con {name}".replace("{name}", name),
    newGroup: "[ + nuevo grupo ]",
    groupName: "Nombre del grupo",
    createGroup: "Crear grupo",
    pickFriends: "Elige los amigos del grupo:",
    cancel: "cancelar",
    attach: "[ adjuntar ]",
    attaching: "enviando archivo...",
    members: (n: number) => "{n} participantes".replace("{n}", String(n)),
    download: "descargar",
    enablePush: "[ activar notificaciones ]",
    pushOn: "Notificaciones activadas en este dispositivo.",
    pushError: "No pude activar las notificaciones.",
  },
  de: {
    signIn: "Melde dich mit deinem STOIC-Schlüssel an, um zu chatten.",
    back: "zurück",
    send: "senden",
    sending: "senden...",
    placeholder: "schreib eine Nachricht...",
    empty: "Noch keine Unterhaltungen. Füge Freunde im Tab Freunde des STOIC-Kontos hinzu.",
    noMessages: "Noch keine Nachrichten. Sag Hallo!",
    error: "Laden nicht möglich. Versuche es erneut.",
    sendError: "Senden nicht möglich. Versuche es erneut.",
    retry: "erneut versuchen",
    you: "Du: ",
    loadingOlder: "ältere Nachrichten laden...",
    unreadLabel: (n: number) => "{n} ungelesen".replace("{n}", String(n)),
    conversationLabel: (name: string) => "Chat mit {name}".replace("{name}", name),
    newGroup: "[ + neue Gruppe ]",
    groupName: "Gruppenname",
    createGroup: "Gruppe erstellen",
    pickFriends: "Wähle die Freunde der Gruppe:",
    cancel: "abbrechen",
    attach: "[ anhängen ]",
    attaching: "Datei senden...",
    members: (n: number) => "{n} Teilnehmer".replace("{n}", String(n)),
    download: "herunterladen",
    enablePush: "[ Benachrichtigungen aktivieren ]",
    pushOn: "Benachrichtigungen auf diesem Gerät aktiviert.",
    pushError: "Benachrichtigungen konnten nicht aktiviert werden.",
  },
  it: {
    signIn: "Accedi con la tua chiave STOIC per chattare.",
    back: "indietro",
    send: "invia",
    sending: "invio...",
    placeholder: "scrivi un messaggio...",
    empty: "Nessuna conversazione. Aggiungi amici nella scheda Amici dell'account STOIC.",
    noMessages: "Nessun messaggio. Di' ciao!",
    error: "Non sono riuscito a caricare. Riprova.",
    sendError: "Non sono riuscito a inviare. Riprova.",
    retry: "riprova",
    you: "Tu: ",
    loadingOlder: "caricamento messaggi vecchi...",
    unreadLabel: (n: number) => "{n} non letti".replace("{n}", String(n)),
    conversationLabel: (name: string) => "Conversazione con {name}".replace("{name}", name),
    newGroup: "[ + nuovo gruppo ]",
    groupName: "Nome del gruppo",
    createGroup: "Crea gruppo",
    pickFriends: "Scegli gli amici del gruppo:",
    cancel: "annulla",
    attach: "[ allega ]",
    attaching: "invio file...",
    members: (n: number) => "{n} partecipanti".replace("{n}", String(n)),
    download: "scarica",
    enablePush: "[ attiva notifiche ]",
    pushOn: "Notifiche attivate su questo dispositivo.",
    pushError: "Non sono riuscito ad attivare le notifiche.",
  },
  ja: {
    signIn: "チャットするにはSTOICキーでログインしてください。",
    back: "戻る",
    send: "送信",
    sending: "送信中...",
    placeholder: "メッセージを書く...",
    empty: "まだ会話がありません。STOICアカウントの友達タブで友達を追加してください。",
    noMessages: "まだメッセージがありません。挨拶してみましょう！",
    error: "読み込めませんでした。もう一度お試しください。",
    sendError: "送信できませんでした。もう一度お試しください。",
    retry: "もう一度試す",
    you: "あなた：",
    loadingOlder: "古いメッセージを読み込み中...",
    unreadLabel: (n: number) => "未読{n}件".replace("{n}", String(n)),
    conversationLabel: (name: string) => "{name}との会話".replace("{name}", name),
    newGroup: "[ + 新しいグループ ]",
    groupName: "グループ名",
    createGroup: "グループを作成",
    pickFriends: "グループの友達を選んでください：",
    cancel: "キャンセル",
    attach: "[ 添付 ]",
    attaching: "ファイルを送信中...",
    members: (n: number) => "参加者{n}人".replace("{n}", String(n)),
    download: "ダウンロード",
    enablePush: "[ 通知を有効にする ]",
    pushOn: "この端末で通知が有効になりました。",
    pushError: "通知を有効にできませんでした。",
  },
  he: {
    signIn: "היכנסו עם מפתח STOIC כדי לשוחח.",
    back: "חזרה",
    send: "שליחה",
    sending: "שולח...",
    placeholder: "כתבו הודעה...",
    empty: "אין שיחות עדיין. הוסיפו חברים בלשונית החברים של חשבון STOIC.",
    noMessages: "אין הודעות עדיין. אמרו שלום!",
    error: "לא הצלחתי לטעון. נסו שוב.",
    sendError: "לא הצלחתי לשלוח. נסו שוב.",
    retry: "נסו שוב",
    you: "אתם: ",
    loadingOlder: "טוען הודעות ישנות...",
    unreadLabel: (n: number) => "{n} לא נקראו".replace("{n}", String(n)),
    conversationLabel: (name: string) => "שיחה עם {name}".replace("{name}", name),
    newGroup: "[ + קבוצה חדשה ]",
    groupName: "שם הקבוצה",
    createGroup: "יצירת קבוצה",
    pickFriends: "בחרו את חברי הקבוצה:",
    cancel: "ביטול",
    attach: "[ צירוף ]",
    attaching: "שולח קובץ...",
    members: (n: number) => "{n} משתתפים".replace("{n}", String(n)),
    download: "הורדה",
    enablePush: "[ הפעלת התראות ]",
    pushOn: "ההתראות הופעלו במכשיר זה.",
    pushError: "לא הצלחתי להפעיל את ההתראות.",
  },
} as const;

/** Total de nao lidas sem montar o chat (badge no menu do app).
 *  Faz polling das conversas enquanto logado; 0 deslogado/offline. */
export function useStoicChatUnread(pollIntervalMs = 5000): number {
  const { client, signedIn } = useStoic();
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!signedIn) {
      setTotal(0);
      return;
    }
    let alive = true;
    const load = async () => {
      try {
        const [conversations, groups] = await Promise.all([
          client.listConversations(),
          client.listChatGroups().catch(() => []),
        ]);
        if (alive) {
          setTotal(totalStoicUnread(conversations) +
            groups.reduce((sum, g) => sum + Math.max(0, g.unread || 0), 0));
        }
      } catch {
        // Offline: mantem o ultimo total conhecido.
      }
    };
    void load();
    if (!pollIntervalMs) return () => { alive = false; };
    const id = setInterval(() => void load(), pollIntervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [client, signedIn, pollIntervalMs]);

  return total;
}

// Teclado na web/PWA (principalmente iOS): o layout nao encolhe, so a
// area visivel. Mede quanto o teclado cobre e devolve esse respiro
// para o CONTEUDO DO CHAT subir — o resto do app hospedeiro nao mexe.
// Se o navegador ja encolher o layout (Android), a diferenca e ~0 e
// nada e aplicado em dobro.
function useWebKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    let baseline = viewport.height;
    const update = () => {
      const focused = document.activeElement;
      const typing = focused && (focused.tagName === "INPUT" || focused.tagName === "TEXTAREA");
      if (!typing) baseline = viewport.height;
      else baseline = Math.max(baseline, viewport.height);
      const covered = baseline - viewport.height;
      setInset(typing && covered > 40 ? Math.round(covered) : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

function formatMessageTime(iso: string, language: StoicChatLanguage): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const locale = stoicLocale(language);
  const time = date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  if (sameDay) return time;
  const day = date.toLocaleDateString(locale, {
    day: "2-digit",
    month: "2-digit",
  });
  return `${day} ${time}`;
}

export function StoicChat({
  language: languageProp,
  initialUsername,
  pollIntervalMs = 5000,
  onUnreadChange,
  onConversationChange,
  signedOutContent,
  style,
}: StoicChatProps) {
  const { client, username, signedIn, ready, language: providerLanguage } = useStoic();
  const language = languageProp ?? providerLanguage;
  const { colors, spacing, radius, typography, fontFamily } = useStoicTheme();
  const t = strings[language];
  const webKeyboardInset = useWebKeyboardInset();

  const [conversations, setConversations] = useState<StoicConversation[]>([]);
  const [groups, setGroups] = useState<StoicChatGroup[]>([]);
  const [open, setOpen] = useState<StoicConversation | null>(null);
  const [openGroup, setOpenGroup] = useState<StoicChatGroup | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupPicks, setGroupPicks] = useState<string[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [messages, setMessages] = useState<StoicMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);

  const listRef = useRef<FlatList<StoicMessage>>(null);
  const openRef = useRef<StoicConversation | null>(null);
  openRef.current = open;
  const openGroupRef = useRef<StoicChatGroup | null>(null);
  openGroupRef.current = openGroup;
  const messagesRef = useRef<StoicMessage[]>([]);
  messagesRef.current = messages;
  const nearBottomRef = useRef(true);
  const scrollToEndRef = useRef(false);
  const initialOpenedRef = useRef(false);
  const lastUnreadRef = useRef<number | null>(null);
  const onUnreadChangeRef = useRef(onUnreadChange);
  onUnreadChangeRef.current = onUnreadChange;
  const onConversationChangeRef = useRef(onConversationChange);
  onConversationChangeRef.current = onConversationChange;

  const text = useMemo(
    () => ({ color: colors.text, fontFamily }),
    [colors.text, fontFamily],
  );

  const applyConversations = useCallback((next: StoicConversation[], nextGroups: StoicChatGroup[] = []) => {
    setConversations(next);
    const total = totalStoicUnread(next) +
      nextGroups.reduce((sum, g) => sum + Math.max(0, g.unread || 0), 0);
    if (lastUnreadRef.current !== total) {
      lastUnreadRef.current = total;
      onUnreadChangeRef.current?.(total);
    }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const [next, nextGroups] = await Promise.all([
        client.listConversations(),
        client.listChatGroups().catch(() => [] as StoicChatGroup[]),
      ]);
      setGroups(nextGroups);
      applyConversations(next, nextGroups);
      setError("");
    } catch {
      // Com lista ja na tela (polling offline), nao apaga nem grita.
      setConversations((current) => {
        if (!current.length) setError(t.error);
        return current;
      });
    } finally {
      setLoadingConversations(false);
    }
  }, [client, applyConversations, t.error]);

  const loadMessages = useCallback(
    async (name: string, mode: "open" | "poll") => {
      if (mode === "open") setLoadingMessages(true);
      try {
        const { friend, messages: page } = await client.listMessages(name);
        if (openRef.current?.username !== name) return;
        setMessages((current) =>
          mode === "open" ? page : mergeStoicMessages(current, page),
        );
        if (mode === "open") {
          setHasMore(hasMoreStoicHistory(page.length));
          scrollToEndRef.current = true;
          nearBottomRef.current = true;
        }
        // Nome/foto atuais do amigo e nao lidas zeradas (o servidor
        // marcou como lidas ao devolver o historico).
        setOpen((current) =>
          current && current.username === name
            ? { ...current, ...friend, unread: 0 }
            : current,
        );
        setError("");
      } catch {
        if (openRef.current?.username === name && mode === "open") {
          setError(t.error);
        }
      } finally {
        if (mode === "open") setLoadingMessages(false);
      }
    },
    [client, t.error],
  );

  const openConversation = useCallback(
    (conversation: StoicConversation) => {
      setOpen(conversation);
      openRef.current = conversation;
      setMessages([]);
      setDraft("");
      setError("");
      setHasMore(false);
      onConversationChangeRef.current?.(conversation.username);
      void loadMessages(conversation.username, "open").then(() => {
        void loadConversations();
      });
    },
    [loadMessages, loadConversations],
  );

  const closeConversation = useCallback(() => {
    setOpen(null);
    openRef.current = null;
    setOpenGroup(null);
    openGroupRef.current = null;
    setMessages([]);
    setError("");
    onConversationChangeRef.current?.(null);
    void loadConversations();
  }, [loadConversations]);

  const loadGroupMessages = useCallback(
    async (groupId: number, mode: "open" | "poll") => {
      if (mode === "open") setLoadingMessages(true);
      try {
        const { group, messages: page } = await client.listGroupMessages(groupId);
        if (openGroupRef.current?.id !== groupId) return;
        setMessages((current) =>
          mode === "open" ? page : mergeStoicMessages(current, page));
        if (mode === "open") {
          setHasMore(hasMoreStoicHistory(page.length));
          scrollToEndRef.current = true;
          nearBottomRef.current = true;
        }
        setOpenGroup((current) =>
          current && current.id === groupId
            ? { ...current, ...group, unread: 0 } : current);
        setError("");
      } catch {
        if (openGroupRef.current?.id === groupId && mode === "open") {
          setError(t.error);
        }
      } finally {
        if (mode === "open") setLoadingMessages(false);
      }
    },
    [client, t.error],
  );

  const openGroupConversation = useCallback(
    (group: StoicChatGroup) => {
      setOpenGroup(group);
      openGroupRef.current = group;
      setOpen(null);
      openRef.current = null;
      setMessages([]);
      setDraft("");
      setError("");
      setHasMore(false);
      void loadGroupMessages(group.id, "open").then(() => {
        void loadConversations();
      });
    },
    [loadGroupMessages, loadConversations],
  );

  async function createGroup() {
    if (!groupName.trim() || !groupPicks.length || sending) return;
    setSending(true); setError("");
    try {
      const group = await client.createChatGroup(groupName.trim(), groupPicks);
      setCreatingGroup(false);
      setGroupName("");
      setGroupPicks([]);
      await loadConversations();
      openGroupConversation(group);
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : t.sendError));
    } finally { setSending(false); }
  }

  async function attachFile() {
    const group = openGroupRef.current;
    const direct = openRef.current;
    if ((!group && !direct) || attaching) return;
    setAttaching(true); setError("");
    try {
      const picked = await pickAnyFile();
      if (!picked) return;
      const uploaded = await client.uploadFile(picked);
      const message = group
        ? await client.sendGroupMessage(group.id, draft.trim(), uploaded.id)
        : await client.sendMessage(direct!.username, draft.trim(), uploaded.id);
      setDraft("");
      setMessages((existing) => mergeStoicMessages(existing, [message]));
      scrollToEndRef.current = true;
      nearBottomRef.current = true;
      void loadConversations();
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : t.sendError));
    } finally { setAttaching(false); }
  }

  async function downloadAttachment(message: StoicMessage) {
    if (!message.file) return;
    try {
      const blob = await client.downloadMessageFile(message.id);
      const saved = await saveDownloadedFile(
        blob, message.file.name, message.file.mimeType);
      if (!saved) setError(t.error);
    } catch {
      setError(t.error);
    }
  }

  // Push web/PWA: assina o navegador e registra na conta (app do
  // hospedeiro). Nativo sem expo-notifications: botao nem aparece.
  async function enablePush() {
    setPushMessage("");
    try {
      const nav = navigator as Navigator & {
        serviceWorker?: ServiceWorkerContainer;
      };
      if (!nav.serviceWorker || !("PushManager" in window) ||
          !("Notification" in window)) {
        setPushMessage(t.pushError);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setPushMessage(t.pushError); return; }
      const keyResult = await client.request<{ publicKey: string }>(
        "/push/vapid-public-key");
      const registration = await nav.serviceWorker.ready;
      const padding = "=".repeat((4 - (keyResult.publicKey.length % 4)) % 4);
      const raw = atob((keyResult.publicKey + padding)
        .replace(/-/g, "+").replace(/_/g, "/"));
      const applicationServerKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
      await client.request("/push/subscriptions", {
        method: "POST",
        body: JSON.stringify({
          app: client.config.appId === "stoic-chat" ? "stoic-chat" : "stoic",
          subscription: subscription.toJSON(),
        }),
      }, true);
      setPushMessage(t.pushOn);
    } catch {
      setPushMessage(t.pushError);
    }
  }

  // Carrega ao logar e faz polling (conversas + conversa aberta),
  // igual ao app stoic-chat. Deslogar limpa tudo.
  useEffect(() => {
    if (!signedIn) {
      setConversations([]);
      setGroups([]);
      setOpenGroup(null);
      openGroupRef.current = null;
      setOpen(null);
      openRef.current = null;
      setMessages([]);
      setLoadingConversations(false);
      if (lastUnreadRef.current !== 0) {
        lastUnreadRef.current = 0;
        onUnreadChangeRef.current?.(0);
      }
      return;
    }
    setLoadingConversations(true);
    void loadConversations();
    if (!pollIntervalMs) return;
    const id = setInterval(() => {
      void loadConversations();
      const current = openRef.current;
      if (current) void loadMessages(current.username, "poll");
      const currentGroup = openGroupRef.current;
      if (currentGroup) void loadGroupMessages(currentGroup.id, "poll");
    }, pollIntervalMs);
    return () => clearInterval(id);
  }, [signedIn, username, pollIntervalMs, loadConversations, loadMessages, loadGroupMessages]);

  // initialUsername: abre direto naquela conversa, uma vez so.
  useEffect(() => {
    if (!signedIn || !initialUsername || initialOpenedRef.current) return;
    if (loadingConversations) return;
    initialOpenedRef.current = true;
    const known = conversations.find(
      (c) => c.username.toLowerCase() === initialUsername.toLowerCase(),
    );
    openConversation(
      known ?? {
        username: initialUsername,
        displayName: null,
        hasAvatar: false,
        unread: 0,
        lastMessage: null,
      },
    );
  }, [
    signedIn,
    initialUsername,
    loadingConversations,
    conversations,
    openConversation,
  ]);

  const loadOlder = useCallback(async () => {
    const current = openRef.current;
    const currentGroup = openGroupRef.current;
    const before = oldestStoicMessageId(messagesRef.current);
    if ((!current && !currentGroup) || before === null || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const { messages: page } = currentGroup
        ? await client.listGroupMessages(currentGroup.id, before)
        : await client.listMessages(current!.username, before);
      if (currentGroup
        ? openGroupRef.current?.id !== currentGroup.id
        : openRef.current?.username !== current!.username) return;
      setMessages((existing) => mergeStoicMessages(existing, page));
      setHasMore(hasMoreStoicHistory(page.length));
    } catch {
      // Historico antigo falhou: mantem o que esta na tela.
    } finally {
      setLoadingOlder(false);
    }
  }, [client, hasMore, loadingOlder]);

  async function send() {
    const current = openRef.current;
    const currentGroup = openGroupRef.current;
    const textToSend = draft.trim();
    if ((!current && !currentGroup) || !textToSend || sending) return;
    setSending(true);
    setDraft("");
    setError("");
    try {
      const message = currentGroup
        ? await client.sendGroupMessage(currentGroup.id, textToSend)
        : await client.sendMessage(current!.username, textToSend);
      if (currentGroup
        ? openGroupRef.current?.id === currentGroup.id
        : openRef.current?.username === current!.username) {
        setMessages((existing) => mergeStoicMessages(existing, [message]));
        scrollToEndRef.current = true;
        nearBottomRef.current = true;
      }
      void loadConversations();
    } catch {
      setDraft((currentDraft) => currentDraft || textToSend);
      setError(t.sendError);
    } finally {
      setSending(false);
    }
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    nearBottomRef.current =
      contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
  }

  if (!ready) {
    return (
      <View style={[styles.center, style]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!signedIn) {
    return (
      <View style={[styles.container, style]}>
        {signedOutContent ?? (
          <Text style={[text, { padding: spacing.md }]}>{t.signIn}</Text>
        )}
      </View>
    );
  }

  if (open || openGroup) {
    const openName = openGroup ? openGroup.name
      : (open!.displayName ?? open!.username);
    return (
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: colors.background }, style]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.container,
            webKeyboardInset ? { paddingBottom: webKeyboardInset } : null,
          ]}
        >
          <Pressable
            onPress={closeConversation}
            accessibilityRole="button"
            accessibilityLabel={`${t.back}: ${openName}`}
            style={({ pressed }) => [
              styles.chatHeader,
              { padding: spacing.sm, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={[text, { fontSize: typography.body }]}>
              {"< " + t.back + "  "}
              <Text style={{ fontWeight: "bold" }}>{openName}</Text>
              {open?.displayName ? (
                <Text style={{ color: colors.textSecondary }}>
                  {"  @" + open.username}
                </Text>
              ) : null}
              {openGroup ? (
                <Text style={{ color: colors.textSecondary }}>
                  {"  " + t.members(openGroup.members.length)}
                </Text>
              ) : open?.status ? (
                <Text style={{ color: colors.textSecondary }}>
                  {"  " + open.status}
                </Text>
              ) : null}
            </Text>
            {open ? <StoicVerifiedBadge verified={open.verified} verifiedUntil={open.verifiedUntil} language={language} /> : null}
            {open?.isAdmin ? <StoicCrown /> : null}
            </View>
          </Pressable>

          {loadingMessages && !messages.length ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.text} />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(message) => String(message.id)}
              style={styles.container}
              contentContainerStyle={{
                paddingVertical: spacing.sm,
                flexGrow: 1,
                justifyContent: messages.length ? "flex-start" : "center",
              }}
              keyboardShouldPersistTaps="handled"
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              onScroll={handleScroll}
              scrollEventThrottle={100}
              onStartReached={() => void loadOlder()}
              onStartReachedThreshold={0.2}
              onContentSizeChange={() => {
                if (scrollToEndRef.current || nearBottomRef.current) {
                  scrollToEndRef.current = false;
                  listRef.current?.scrollToEnd({ animated: false });
                }
              }}
              ListHeaderComponent={
                loadingOlder ? (
                  <Text
                    style={[
                      text,
                      {
                        color: colors.textSecondary,
                        fontSize: typography.caption,
                        textAlign: "center",
                        padding: spacing.sm,
                      },
                    ]}
                  >
                    {t.loadingOlder}
                  </Text>
                ) : undefined
              }
              ListEmptyComponent={
                <Text
                  style={[
                    text,
                    { padding: spacing.md, textAlign: "center" },
                  ]}
                >
                  {error || t.noMessages}
                </Text>
              }
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.bubble,
                    {
                      alignSelf: item.mine ? "flex-end" : "flex-start",
                      backgroundColor: item.mine
                        ? colors.primary
                        : colors.surfaceSecondary,
                      borderWidth: item.mine ? 0 : 1,
                      borderColor: colors.border,
                      borderRadius: radius.lg,
                      marginHorizontal: spacing.sm,
                      marginVertical: spacing.xs,
                      paddingHorizontal: spacing.sm + 6,
                      paddingVertical: spacing.sm + 2,
                    },
                  ]}
                >
                  {openGroup && !item.mine ? (
                    <StoicName
                      name={item.senderDisplayName ?? item.senderUsername ?? ""}
                      verified={item.senderVerified ?? item.verified}
                      verifiedUntil={item.senderVerifiedUntil ?? item.verifiedUntil}
                      badgeSize={13}
                      language={language}
                      textStyle={{
                        color: colors.textSecondary, fontFamily,
                        fontSize: typography.caption, fontWeight: "bold",
                      }}
                    />
                  ) : null}
                  {item.text ? (
                  <Text
                    style={{
                      color: item.mine ? colors.onPrimary : colors.text,
                      fontFamily,
                      fontSize: typography.body,
                    }}
                  >
                    {item.text}
                  </Text>
                  ) : null}
                  {item.file ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t.download} ${item.file.name}`}
                      onPress={() => void downloadAttachment(item)}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Text style={{
                        color: item.mine ? colors.onPrimary : colors.text,
                        fontFamily, fontSize: typography.body,
                        textDecorationLine: "underline",
                      }}>
                        {`📎 ${item.file.name} [${t.download}]`}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Text
                    style={{
                      color: item.mine ? colors.onPrimary : colors.textSecondary,
                      fontFamily,
                      fontSize: typography.caption,
                      textAlign: "right",
                      opacity: 0.75,
                    }}
                  >
                    {formatMessageTime(item.createdAt, language)}
                  </Text>
                </View>
              )}
            />
          )}

          {error && messages.length ? (
            <Text
              style={{
                color: colors.danger,
                fontFamily,
                paddingHorizontal: spacing.sm,
                paddingTop: spacing.xs,
              }}
            >
              {error}
            </Text>
          ) : null}

          <View
            style={[
              styles.composer,
              { gap: spacing.sm, padding: spacing.sm },
            ]}
          >
            <StoicButton
              title={attaching ? t.attaching : t.attach}
              variant="secondary"
              loading={attaching}
              disabled={attaching}
              onPress={() => void attachFile()}
            />
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t.placeholder}
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel={t.placeholder}
              multiline
              maxLength={2000}
              style={[
                styles.input,
                {
                  borderColor: colors.border,
                  borderRadius: radius.lg,
                  color: colors.text,
                  backgroundColor: colors.surface,
                  fontFamily,
                  fontSize: typography.body,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm + 2,
                },
              ]}
            />
            <StoicButton
              title={sending ? t.sending : t.send}
              loading={sending}
              disabled={sending || !draft.trim()}
              onPress={() => void send()}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background }, style]}
    >
      {loadingConversations && !conversations.length ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(conversation) => conversation.username}
          style={styles.container}
          contentContainerStyle={{ paddingVertical: spacing.sm }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ padding: spacing.sm, gap: spacing.sm }}>
              {Platform.OS === "web" ? (
                <StoicButton title={t.enablePush} variant="secondary"
                  onPress={() => void enablePush()} />
              ) : null}
              {pushMessage ? <Text style={text}>{pushMessage}</Text> : null}
              <StoicButton
                title={creatingGroup ? `[ ${t.cancel} ]` : t.newGroup}
                variant="secondary"
                onPress={() => setCreatingGroup((v) => !v)}
              />
              {creatingGroup ? (
                <View style={{ gap: spacing.sm }}>
                  <TextInput
                    value={groupName}
                    onChangeText={setGroupName}
                    placeholder={t.groupName}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t.groupName}
                    maxLength={60}
                    style={[styles.input, {
                      borderColor: colors.border, borderRadius: radius.lg,
                      color: colors.text, backgroundColor: colors.surface,
                      fontFamily, paddingHorizontal: spacing.md,
                    }]}
                  />
                  <Text style={text}>{t.pickFriends}</Text>
                  {conversations.map((friend) => {
                    const picked = groupPicks.includes(friend.username);
                    return (
                      <Pressable
                        key={friend.username}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: picked }}
                        onPress={() => setGroupPicks((current) =>
                          picked
                            ? current.filter((u) => u !== friend.username)
                            : [...current, friend.username])}
                        style={({ pressed }) => ({
                          opacity: pressed ? 0.6 : 1,
                          borderWidth: 1, borderColor: colors.border,
                          borderRadius: radius.md, padding: spacing.sm,
                        })}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={text}>{picked ? "[x]" : "[ ]"}</Text>
                          <StoicName name={friend.displayName ?? friend.username} verified={friend.verified} verifiedUntil={friend.verifiedUntil} textStyle={text} language={language} />
                          <Text style={text}>{"@" + friend.username}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <StoicButton
                    title={t.createGroup}
                    loading={sending}
                    disabled={sending || !groupName.trim() || !groupPicks.length}
                    onPress={() => void createGroup()}
                  />
                </View>
              ) : null}
              {error && conversations.length ? (
                <Text style={{ color: colors.danger, fontFamily }}>{error}</Text>
              ) : null}
              {groups.map((group) => (
                <Pressable
                  key={`group-${group.id}`}
                  onPress={() => openGroupConversation(group)}
                  accessibilityRole="button"
                  accessibilityLabel={group.name}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                      borderRadius: radius.md,
                      padding: spacing.sm + 6,
                      gap: spacing.sm + 4,
                      opacity: pressed ? 0.6 : 1,
                    },
                  ]}
                >
                  <View style={styles.rowText}>
                    <Text style={[text, { fontWeight: "bold" }]} numberOfLines={1}>
                      {`👥 ${group.name}`}
                    </Text>
                    <Text
                      style={{ color: colors.textSecondary, fontFamily }}
                      numberOfLines={1}
                    >
                      {group.lastMessage
                        ? (group.lastMessage.mine ? t.you : "") +
                          (group.lastMessage.text ||
                            `📎 ${group.lastMessage.file?.name ?? ""}`)
                        : t.members(group.members.length)}
                    </Text>
                  </View>
                  {group.unread > 0 ? (
                    <View style={[styles.badge, {
                      backgroundColor: colors.primary, borderRadius: radius.pill,
                    }]}>
                      <Text style={{ color: colors.onPrimary, fontFamily, fontWeight: "bold" }}>
                        {group.unread > 99 ? "99+" : group.unread}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>
          }
          ListEmptyComponent={
            <View style={{ padding: spacing.md, gap: spacing.md }}>
              <Text style={text}>{error || t.empty}</Text>
              {error ? (
                <StoicButton
                  title={t.retry}
                  variant="secondary"
                  onPress={() => {
                    setLoadingConversations(true);
                    void loadConversations();
                  }}
                />
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const name = item.displayName ?? item.username;
            return (
              <Pressable
                onPress={() => openConversation(item)}
                accessibilityRole="button"
                accessibilityLabel={
                  item.unread > 0
                    ? `${t.conversationLabel(name)}, ${t.unreadLabel(item.unread)}`
                    : t.conversationLabel(name)
                }
                style={({ pressed }) => [
                  styles.row,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    borderRadius: radius.md,
                    marginHorizontal: spacing.sm,
                    marginVertical: spacing.xs + 2,
                    padding: spacing.sm + 6,
                    gap: spacing.sm + 4,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <StoicAvatar person={item} size={44} />
                <View style={styles.rowText}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text
                      style={[
                        text,
                        { fontWeight: "bold", fontSize: typography.body },
                      ]}
                      numberOfLines={1}
                    >
                      {name}
                    </Text>
                    <StoicVerifiedBadge verified={item.verified} verifiedUntil={item.verifiedUntil} language={language} />
                    {item.isAdmin ? <StoicCrown /> : null}
                  </View>
                  <Text
                    style={{
                      color: colors.textSecondary,
                      fontFamily,
                      fontSize: typography.caption + 2,
                    }}
                    numberOfLines={1}
                  >
                    {item.lastMessage
                      ? (item.lastMessage.mine ? t.you : "") +
                        item.lastMessage.text
                      : "@" + item.username}
                  </Text>
                </View>
                {item.lastMessage ? (
                  <Text
                    style={{
                      color: colors.textSecondary,
                      fontFamily,
                      fontSize: typography.caption,
                    }}
                  >
                    {formatMessageTime(item.lastMessage.createdAt, language)}
                  </Text>
                ) : null}
                {item.unread > 0 ? (
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: colors.primary,
                        borderRadius: radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: colors.onPrimary,
                        fontFamily,
                        fontWeight: "bold",
                      }}
                    >
                      {item.unread > 99 ? "99+" : item.unread}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  chatHeader: { flexDirection: "row", alignItems: "center" },
  bubble: { maxWidth: "80%" },
  composer: { flexDirection: "row", alignItems: "flex-end" },
  input: { flex: 1, borderWidth: 1, minHeight: 48, maxHeight: 120 },
  row: { flexDirection: "row", alignItems: "center", borderWidth: 1 },
  rowText: { flex: 1, gap: 2 },
  badge: {
    minWidth: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
});
