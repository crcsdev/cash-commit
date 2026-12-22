// Normalizacao defensiva dos resultados da busca de amigos (#58):
// a tela Amigos renderiza direto o que o servidor manda; um campo
// fora do formato (versao velha do PWA contra servidor novo, dado
// antigo no banco) nao pode derrubar a tela inteira para branco.
// Mesma logica do app STOIC (FriendSearchLogic.ts), testada la.

export type NormalizedUserSearchResult = {
  username: string;
  displayName: string | null;
  status: string | null;
  hasAvatar: boolean;
  isAdmin: boolean;
  isKingFriend: boolean;
  verified: boolean;
  verifiedUntil: string | null;
  category?: string;
  avatarUrl: string | null;
  friendshipId: number | null;
  friendshipStatus: "pendente" | "aceito" | "recusado" | null;
  incomingRequest: boolean;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

export function normalizeUserSearchResults(
  input: unknown,
): NormalizedUserSearchResult[] {
  const users = Array.isArray(input)
    ? input
    : Array.isArray(asRecord(input)?.users)
      ? (asRecord(input)?.users as unknown[])
      : [];
  const seen = new Set<string>();
  const results: NormalizedUserSearchResult[] = [];
  for (const item of users) {
    const row = asRecord(item);
    const username = asText(row?.username)?.trim();
    if (!row || !username || seen.has(username.toLowerCase())) continue;
    seen.add(username.toLowerCase());
    const status = asText(row.friendshipStatus);
    const friendshipId = Number(row.friendshipId);
    results.push({
      username,
      displayName: asText(row.displayName),
      status: asText(row.status),
      hasAvatar: row.hasAvatar === true || row.hasAvatar === 1,
      isAdmin: row.isAdmin === true || row.isAdmin === 1,
      isKingFriend: row.isKingFriend === true || row.isKingFriend === 1,
      verified: row.verified === true || row.verified === 1,
      verifiedUntil: asText(row.verifiedUntil),
      category: asText(row.category) ?? undefined,
      avatarUrl: asText(row.avatarUrl),
      friendshipId:
        Number.isSafeInteger(friendshipId) && friendshipId > 0
          ? friendshipId
          : null,
      friendshipStatus:
        status === "pendente" || status === "aceito" || status === "recusado"
          ? status
          : null,
      incomingRequest: row.incomingRequest === true,
    });
  }
  return results;
}

/** Inicial do avatar sem quebrar com displayName fora do formato. */
export function personInitial(
  displayName: unknown,
  username: unknown,
): string {
  const name =
    (typeof displayName === "string" && displayName.trim()) ||
    (typeof username === "string" && username.trim()) ||
    "";
  return name.charAt(0).toUpperCase() || "?";
}
