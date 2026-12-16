// Amigos da conta STOIC: lista, pedidos recebidos/enviados e adicionar
// por username. A mesma lista aparece nos outros aplicativos do Caio,
// porque mora no servidor (ver docs/FRIENDS.md).
// Extraído do FriendsPage.tsx do app STOIC.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type {
  Friend,
  FriendPerson,
  FriendRequest,
  UserSearchResult,
} from "../types";
import { StoicUsername } from "./StoicCrown";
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
  const { client } = useStoic();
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
        accessibilityLabel={`Foto de ${person.displayName ?? person.username}`}
      />
    );
  }
  const initial =
    (person.displayName ?? person.username).trim().charAt(0).toUpperCase() || "?";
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const text = { color: colors.text, fontFamily } as const;

  const load = useCallback(async () => {
    // Com copia local, nao mostra spinner por cima dos amigos ja
    // exibidos; so busca a versao nova do servidor atras.
    if (!accountCache) setLoading(true);
    setError("");
    try {
      const [friendList, requests] = await Promise.all([
        client.listFriends(),
        client.listFriendRequests(),
      ]);
      setFriends(friendList);
      setReceived(requests.received);
      setSent(requests.sent);
      // Mantem a copia local (provider) igual ao servidor.
      void refreshFriends();
    } catch (err) {
      if (!accountCache) {
        setError(err instanceof Error ? err.message : "Nao foi possivel carregar os amigos.");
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
      setError(err instanceof Error ? err.message : "Algo deu errado.");
    } finally { setBusy(false); }
  }

  async function handleSearch() {
    const q = query.trim();
    if (q.length < 2) { setError("Digite pelo menos 2 letras do username."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      setResults(await client.searchUsers(q));
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Busca falhou.");
    } finally { setBusy(false); }
  }

  function personRow(person: FriendPerson, actions: ReactNode, key: string) {
    return (
      <View
        key={key}
        style={[styles.row, { borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.md }]}
      >
        <StoicAvatar person={person} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={text}>{person.displayName ?? person.username}</Text>
          <StoicUsername username={person.username} isAdmin={person.isAdmin} textStyle={text} />
        </View>
        <View style={{ gap: spacing.sm }}>{actions}</View>
      </View>
    );
  }

  if (loading) return <ActivityIndicator color={colors.text} />;

  return (
    <View style={{ gap: spacing.md }}>
      {message ? <Text style={text}>{message}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>
          {error}
        </Text>
      ) : null}

      <Text style={text}>Adicionar amigo</Text>
      <StoicTextField
        label="Username"
        value={query}
        onChangeText={setQuery}
        placeholder="ex.: crcsdev"
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => void handleSearch()}
      />
      <StoicButton title="Buscar" loading={busy} onPress={() => void handleSearch()} />
      {searched && results.length === 0 && !busy ? (
        <Text style={text}>Nenhum usuario encontrado para essa busca.</Text>
      ) : results.map((user) => personRow(user, (
        user.friendshipStatus === "aceito" ? (
          <Text style={text}>[ amigo ]</Text>
        ) : user.incomingRequest && user.friendshipId ? (
          <StoicButton
            title="Aceitar"
            loading={busy}
            onPress={() => void run(
              () => client.acceptFriend(user.friendshipId!),
              "Amizade aceita.",
            )}
          />
        ) : user.friendshipStatus === "pendente" ? (
          <Text style={text}>[ pedido enviado ]</Text>
        ) : (
          <StoicButton
            title="Adicionar"
            loading={busy}
            onPress={() => void run(
              () => client.requestFriend(user.username),
              `Pedido enviado para @${user.username}.`,
            )}
          />
        )
      ), `search-${user.username}`))}

      {received.length > 0 ? (
        <>
          <Text style={text}>Pedidos recebidos ({received.length})</Text>
          {received.map((req) => personRow(req, (
            <>
              <StoicButton
                title="Aceitar"
                loading={busy}
                onPress={() => void run(
                  () => client.acceptFriend(req.friendshipId),
                  "Amizade aceita.",
                )}
              />
              <StoicButton
                title="Recusar"
                variant="secondary"
                loading={busy}
                onPress={() => void run(
                  () => client.rejectFriend(req.friendshipId),
                  "Pedido recusado.",
                )}
              />
            </>
          ), `received-${req.friendshipId}`))}
        </>
      ) : null}

      {sent.length > 0 ? (
        <>
          <Text style={text}>Pedidos enviados ({sent.length})</Text>
          {sent.map((req) => personRow(req, (
            <StoicButton
              title="Cancelar"
              variant="secondary"
              loading={busy}
              onPress={() => void run(
                () => client.removeFriend(req.friendshipId),
                "Pedido cancelado.",
              )}
            />
          ), `sent-${req.friendshipId}`))}
        </>
      ) : null}

      <Text style={text}>Amigos ({friends.length})</Text>
      {friends.length === 0 ? (
        <Text style={text}>
          Nenhum amigo ainda. Busque pelo username da pessoa e toque em Adicionar.
        </Text>
      ) : friends.map((friend) => personRow(friend, (
        <StoicButton
          title="Remover"
          variant="secondary"
          loading={busy}
          onPress={() => void run(
            () => client.removeFriend(friend.friendshipId),
            `@${friend.username} removido dos amigos.`,
          )}
        />
      ), `friend-${friend.friendshipId}`))}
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
