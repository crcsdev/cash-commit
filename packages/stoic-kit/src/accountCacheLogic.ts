// Copia local da conta STOIC (logica pura, testavel): nome, foto de
// perfil e amigos guardados no aparelho para exibir na hora ao abrir,
// sem esperar o servidor (que pode estar "dando um passeio").
// Quando o servidor responde, a copia e atualizada. A copia e da
// conta: so vale se o username bater com o da sessao, e sair da
// conta apaga a copia (nada de mostrar a conta anterior).
import type { Friend, FriendRequest, StoicProfile } from "./types";

export type StoicAccountCache = {
  version: 1;
  username: string;
  profile: StoicProfile | null;
  /** Foto de perfil como data URI (pronta para <Image>), ou null. */
  avatarUri: string | null;
  friends: Friend[];
  friendRequests: { received: FriendRequest[]; sent: FriendRequest[] };
  cachedAt: string; // ISO, ultima resposta do servidor
};

export const emptyAccountCache = (username: string): StoicAccountCache => ({
  version: 1,
  username,
  profile: null,
  avatarUri: null,
  friends: [],
  friendRequests: { received: [], sent: [] },
  cachedAt: new Date(0).toISOString(),
});

const isPerson = (value: unknown): boolean => {
  const person = value as { username?: unknown } | null;
  return Boolean(person && typeof person.username === "string");
};

/** Le a copia guardada; lixo/versao errada/outra conta = null. */
export function parseAccountCache(
  raw: string | null,
  username: string,
): StoicAccountCache | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoicAccountCache>;
    if (data.version !== 1 || data.username !== username) return null;
    const profile =
      data.profile &&
      typeof data.profile.username === "string" &&
      data.profile.username === username
        ? (data.profile as StoicProfile)
        : null;
    return {
      version: 1,
      username,
      profile,
      avatarUri:
        typeof data.avatarUri === "string" &&
        data.avatarUri.startsWith("data:")
          ? data.avatarUri
          : null,
      friends: Array.isArray(data.friends)
        ? (data.friends.filter(isPerson) as Friend[])
        : [],
      friendRequests: {
        received: Array.isArray(data.friendRequests?.received)
          ? (data.friendRequests.received.filter(isPerson) as FriendRequest[])
          : [],
        sent: Array.isArray(data.friendRequests?.sent)
          ? (data.friendRequests.sent.filter(isPerson) as FriendRequest[])
          : [],
      },
      cachedAt:
        typeof data.cachedAt === "string" ? data.cachedAt : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

/** Atualiza a copia com o que o servidor acabou de responder,
 *  preservando o resto (ex.: perfil novo nao apaga os amigos). */
export function mergeAccountCache(
  current: StoicAccountCache | null,
  username: string,
  patch: Partial<
    Pick<
      StoicAccountCache,
      "profile" | "avatarUri" | "friends" | "friendRequests"
    >
  >,
  now: string = new Date().toISOString(),
): StoicAccountCache {
  const base =
    current && current.username === username
      ? current
      : emptyAccountCache(username);
  return { ...base, ...patch, version: 1, username, cachedAt: now };
}
