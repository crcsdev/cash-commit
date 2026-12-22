// Amigos da conta STOIC: lista, pedidos recebidos/enviados e adicionar
// por username. A mesma lista aparece nos outros aplicativos do Caio,
// porque mora no servidor (ver docs/FRIENDS.md).
// Extraído do FriendsPage.tsx do app STOIC.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { kitTranslate, kitTranslateMessage, stoicLocale } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type {
  Friend,
  FriendPerson,
  FriendRequest,
  UserSearchResult,
} from "../types";
import { personInitial } from "../friendSearchLogic";
import { StoicUsername } from "./StoicCrown";
import { StoicName } from "./StoicVerified";
import { StoicButton } from "./StoicButton";
import { StoicTextField } from "./StoicTextField";

// Foto do amigo: na web baixa com o token e vira object URL; no nativo
// a Image manda o header Authorization direto. Exportado para o chat
// (e apps) reutilizarem a mesma foto/inicial.
export function StoicAvatar({
  person,
  size = 48,
}: {
  person: Pick<FriendPerson, "username" | "displayName" | "hasAvatar">;
  size?: number;
}) {
  const { client, language } = useStoic();
  const { colors, radius, fontFamily } = useStoicTheme();
  const [uri, setUri] = useState<string | null>(null);
  const [headers, setHeaders] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    if (!person.hasAvatar) { setUri(null); return; }
    (async () => {
      const auth = await client.authHeaders();
      if (!alive) return;
      if (Platform.OS === "web") {
        const response = await fetch(client.userAvatarUrl(person.username), {
          headers: auth,
        });
        if (alive && response.ok) {
          setUri(URL.createObjectURL(await response.blob()));
        }
      } else {
        setHeaders(auth);
        setUri(client.userAvatarUrl(person.username));
      }
    })().catch(() => {});
    return () => { alive = false; };
  }, [client, person.hasAvatar, person.username]);

  if (uri) {
    return (
      <Image
        source={{ uri, headers }}
        style={{ width: size, height: size, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill }}
        accessibilityLabel={kitTranslate(language, "Foto de {name}", { name: person.displayName ?? person.username })}
      />
    );
  }
  const initial = personInitial(person.displayName, person.username);
  return (
    <View
      style={{
        width: size, height: size, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
        alignItems: "center", justifyContent: "center",
      }}
    >
      <Text style={{ color: colors.text, fontFamily, fontSize: 20 }}>{initial}</Text>
    </View>
  );
}

export function StoicFriends() {
  const {
    client,
    language,
    friends: cachedFriends,
    friendRequests: cachedRequests,
    accountCache,
    refreshFriends,
  } = useStoic();
  const { colors, spacing, radius, fontFamily } = useStoicTheme();
  // Copia local da conta: amigos exibidos na hora ao abrir, sem
  // esperar o servidor; load() atualiza quando ele responder.
  const [friends, setFriends] = useState<Friend[]>(cachedFriends);
  const [received, setReceived] = useState<FriendRequest[]>(cachedRequests.received);
  const [sent, setSent] = useState<FriendRequest[]>(cachedRequests.sent);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(!accountCache);
  const [profileFriend, setProfileFriend] = useState<Friend | null>(null);
  const [shares, setShares] = useState<
    Awaited<ReturnType<typeof client.listFileShares>>["received"]
  >([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const text = { color: colors.text, fontFamily } as const;
  const t = (pt: string, vars?: Record<string, string | number>) =>
    kitTranslate(language, pt, vars);

  const load = useCallback(async () => {
    // Com copia local, nao mostra spinner por cima dos amigos ja
    // exibidos; so busca a versao nova do servidor atras.
    if (!accountCache) setLoading(true);
    setError("");
    try {
      const [friendList, requests, fileShares] = await Promise.all([
        client.listFriends(),
        client.listFriendRequests(),
        client.listFileShares().catch(() => ({ received: [], sent: [] })),
      ]);
      setShares(fileShares.received);
      setFriends(friendList);
      setReceived(requests.received);
      setSent(requests.sent);
      // Mantem a copia local (provider) igual ao servidor.
      void refreshFriends();
    } catch (err) {
      if (!accountCache) {
        setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Nao foi possivel carregar os amigos."));
      }
      // Offline com copia local: segue exibindo a copia, sem erro.
    } finally { setLoading(false); }
  }, [client, accountCache, refreshFriends]);

  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<unknown>, okMessage: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      await action();
      setMessage(okMessage);
      setResults([]);
      setSearched(false);
      await load();
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Algo deu errado."));
    } finally { setBusy(false); }
  }

  async function handleSearch() {
    const q = query.trim();
    if (q.length < 2) { setError(t("Digite pelo menos 2 letras do username.")); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      setResults(await client.searchUsers(q));
      setSearched(true);
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Busca falhou."));
    } finally { setBusy(false); }
  }

  function personRow(person: FriendPerson, actions: ReactNode, key: string, friend?: Friend) {
    return (
      <View
        key={key}
        style={[styles.row, { borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.md }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Perfil de {name}", { name: person.displayName ?? person.username })}
          disabled={!friend}
          onPress={() => friend && setProfileFriend(friend)}
          style={({ pressed }) => ({
            flexDirection: "row", alignItems: "center", gap: spacing.md,
            flex: 1, opacity: pressed ? 0.6 : 1,
          })}
        >
          <StoicAvatar person={person} />
          <View style={{ flex: 1, gap: 2 }}>
            <StoicName name={person.displayName ?? person.username} verified={person.verified} verifiedUntil={person.verifiedUntil} textStyle={text} language={language} />
            <StoicUsername username={person.username} isAdmin={person.isAdmin} isKingFriend={person.isKingFriend} textStyle={text} language={language} />
            {person.status ? <Text style={text}>{person.status}</Text> : null}
          </View>
        </Pressable>
        <View style={{ gap: spacing.sm }}>{actions}</View>
      </View>
    );
  }

  if (loading) return <ActivityIndicator color={colors.text} />;

  if (profileFriend) {
    const friend = profileFriend;
    return (
      <View style={{ gap: spacing.md }}>
        <StoicButton title={t("[ < voltar ]")} variant="secondary"
          onPress={() => setProfileFriend(null)} />
        <View style={{ alignItems: "center", gap: spacing.sm }}>
          <StoicAvatar person={friend} size={120} />
          <StoicName name={friend.displayName ?? friend.username} verified={friend.verified} verifiedUntil={friend.verifiedUntil} textStyle={{ ...text, fontSize: 22 }} badgeSize={20} language={language} />
          <StoicUsername username={friend.username} isAdmin={friend.isAdmin} isKingFriend={friend.isKingFriend} textStyle={text} language={language} />
          {friend.status ? <Text style={text}>{friend.status}</Text> : null}
          {friend.since ? (
            <Text style={text}>
              {t("Amigos desde {date}", { date: new Date(friend.since).toLocaleDateString(stoicLocale(language)) })}
            </Text>
          ) : null}
        </View>
        {message ? <Text style={text}>{message}</Text> : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>{error}</Text>
        ) : null}
        <StoicButton title={t("Remover amigo")} variant="secondary" loading={busy}
          onPress={() => void run(async () => {
            await client.removeFriend(friend.friendshipId);
            setProfileFriend(null);
          }, t("@{username} removido dos amigos.", { username: friend.username }))} />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {message ? <Text style={text}>{message}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>
          {error}
        </Text>
      ) : null}

      <Text style={text}>{t("Adicionar amigo")}</Text>
      <StoicTextField
        label={t("Username")}
        value={query}
        onChangeText={(value) => { setQuery(value); setSearched(false); setResults([]); }}
        placeholder={t("ex.: crcsdev")}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => void handleSearch()}
      />
      <StoicButton title={t("Buscar")} loading={busy} onPress={() => void handleSearch()} />
      {searched && results.length === 0 && !busy ? (
        <Text style={text}>{t("Nenhum usuario encontrado para essa busca.")}</Text>
      ) : results.map((user) => personRow(user, (
        user.friendshipStatus === "aceito" ? (
          <Text style={text}>{t("[ amigo ]")}</Text>
        ) : user.incomingRequest && user.friendshipId ? (
          <StoicButton
            title={t("Aceitar")}
            loading={busy}
            onPress={() => void run(
              () => client.acceptFriend(user.friendshipId!),
              t("Amizade aceita."),
            )}
          />
        ) : user.friendshipStatus === "pendente" ? (
          <Text style={text}>{t("[ pedido enviado ]")}</Text>
        ) : (
          <StoicButton
            title={t("Adicionar")}
            loading={busy}
            onPress={() => void run(
              () => client.requestFriend(user.username),
              t("Pedido enviado para @{username}.", { username: user.username }),
            )}
          />
        )
      ), `search-${user.username}`))}

      {received.length > 0 ? (
        <>
          <Text style={text}>{t("Pedidos recebidos ({count})", { count: received.length })}</Text>
          {received.map((req) => personRow(req, (
            <>
              <StoicButton
                title={t("Aceitar")}
                loading={busy}
                onPress={() => void run(
                  () => client.acceptFriend(req.friendshipId),
                  t("Amizade aceita."),
                )}
              />
              <StoicButton
                title={t("Recusar")}
                variant="secondary"
                loading={busy}
                onPress={() => void run(
                  () => client.rejectFriend(req.friendshipId),
                  t("Pedido recusado."),
                )}
              />
            </>
          ), `received-${req.friendshipId}`))}
        </>
      ) : null}

      {sent.length > 0 ? (
        <>
          <Text style={text}>{t("Pedidos enviados ({count})", { count: sent.length })}</Text>
          {sent.map((req) => personRow(req, (
            <StoicButton
              title={t("Cancelar")}
              variant="secondary"
              loading={busy}
              onPress={() => void run(
                () => client.removeFriend(req.friendshipId),
                t("Pedido cancelado."),
              )}
            />
          ), `sent-${req.friendshipId}`))}
        </>
      ) : null}

      {shares.length > 0 ? (
        <>
          <Text style={text}>{t("Arquivos compartilhados com voce ({count})", { count: shares.length })}</Text>
          {shares.map((share) => (
            <View key={share.id} style={[styles.row, { borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.md }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={text}>{share.file.name}</Text>
                <Text style={text}>{t("de @{username}", { username: share.from?.username ?? "?" })}</Text>
              </View>
              <View style={{ gap: spacing.sm }}>
                <StoicButton title={t("Aceitar")} loading={busy}
                  onPress={() => void run(
                    () => client.acceptFileShare(share.id),
                    t("Arquivo recebido na sua galeria."),
                  )} />
                <StoicButton title={t("Recusar")} variant="secondary" loading={busy}
                  onPress={() => void run(
                    () => client.rejectFileShare(share.id),
                    t("Compartilhamento recusado."),
                  )} />
              </View>
            </View>
          ))}
        </>
      ) : null}

      <Text style={text}>{t("Amigos ({count})", { count: friends.length })}</Text>
      {friends.length === 0 ? (
        <Text style={text}>
          {t("Nenhum amigo ainda. Busque pelo username da pessoa e toque em Adicionar.")}
        </Text>
      ) : friends.map((friend) => personRow(friend, (
        <StoicButton
          title={t("Remover")}
          variant="secondary"
          loading={busy}
          onPress={() => void run(
            () => client.removeFriend(friend.friendshipId),
            `@${friend.username} removido dos amigos.`,
          )}
        />
      ), `friend-${friend.friendshipId}`, friend))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
  },
});
