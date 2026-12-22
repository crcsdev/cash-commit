// Cliente da API do STOIC: sessão por arquivo de chave (Ed25519, sem
// senha), perfil, amigos e feedback. Extraído de
// react-native/src/typeScript/Api.ts do app STOIC e do StoicSync.ts do
// HIDRATE.SE, com apiUrl/appId/chaves vindos da configuração do app.
//
// A chave é gerada no aparelho; só a pública vai ao servidor. Entrar =
// assinar um desafio de uso único. A chave privada nunca sai do aparelho
// e perder o arquivo de chave = perder a conta.
import AsyncStorage from "@react-native-async-storage/async-storage";
import nacl from "tweetnacl";
import { normalizeUserSearchResults } from "./friendSearchLogic";

// PRNG do tweetnacl: na web existe crypto.getRandomValues; no React
// Native NAO existe fonte aleatoria padrao e gerar chave estoura
// "no PRNG". O app nativo precisa ligar o expo-crypto uma vez na
// entrada (nacl.setPRNG com getRandomBytes) — o STOIC faz isso em
// react-native/src/typeScript/Prng.ts. Aqui so aproveitamos o
// getRandomValues quando ele existe, sem sobrescrever o do app.
try {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.getRandomValues === "function") {
    nacl.setPRNG((x: Uint8Array, n: number) => {
      c.getRandomValues(x.subarray(0, n) as Uint8Array<ArrayBuffer>);
    });
  }
} catch { /* app nativo liga o proprio PRNG */ }
import {
  resolveStoicConfig,
  type StoicConfig,
  type StoicConfigInput,
} from "./config";
import { createStoicData, type StoicData, type StoicDataOptions } from "./data";
import type {
  AuthResponse,
  FeedbackItem,
  FeedbackType,
  Friend,
  FriendRequest,
  StoicChatFriend,
  StoicChatGroup,
  StoicConversation,
  StoicFileShare,
  StoicKeyFile,
  StoicLegalStatus,
  StoicMessage,
  StoicProfile,
  StoicUser,
  StorageUsage,
  UserSearchResult,
  WalletEarnResult,
  WalletSpendResult,
  WalletSummary,
} from "./types";

type ApiError = {
  error?: string;
  message?: string;
  /** Codigo estavel do servidor (ex.: "already_earned",
   *  "insufficient_balance", "already_owned"), para o app traduzir. */
  code?: string;
};

/** Erro da API com o `code` estavel do servidor e o status HTTP. */
export type StoicApiError = Error & { code?: string; status?: number };

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const fromBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function generateKeyFile(username: string): StoicKeyFile {
  const pair = nacl.sign.keyPair();
  return {
    type: "stoic-key",
    version: 1,
    username,
    publicKey: toBase64(pair.publicKey),
    secretKey: toBase64(pair.secretKey),
  };
}

export function parseKeyFile(text: string): StoicKeyFile {
  const data = JSON.parse(text) as StoicKeyFile;
  if (data.type !== "stoic-key" || !data.username || !data.secretKey) {
    throw new Error("Arquivo de chave invalido.");
  }
  return data;
}

export function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9_]{3,30}$/.test(username);
}

/** Filtra enquanto digita: so letras, numeros e _, no maximo 30.
 *  Espaco e qualquer outro caractere nem entram no campo. */
export function sanitizeUsername(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 30);
}

export function createStoicClient(input: StoicConfigInput) {
  const config: StoicConfig = resolveStoicConfig(input);
  const keys = config.storageKeys;

  async function request<T>(
    path: string,
    options: RequestInit = {},
    authenticated = false,
  ): Promise<T> {
    const token = authenticated
      ? await AsyncStorage.getItem(keys.token)
      : null;

    const response = await fetch(`${config.apiUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });

    const data = (await response.json().catch(() => ({}))) as T & ApiError;

    if (!response.ok) {
      const error = new Error(
        data.error || data.message || `Request failed (${response.status})`,
      ) as StoicApiError;
      error.code = data.code;
      error.status = response.status;
      throw error;
    }

    return data;
  }

  async function saveSession(token: string, username: string): Promise<void> {
    await AsyncStorage.multiSet([
      [keys.token, token],
      [keys.username, username],
    ]);
  }

  async function sendWithRetry(
    path: string, text: string, fileId?: string,
  ): Promise<StoicMessage> {
    const clientId =
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await request<{ message: StoicMessage }>(
          path,
          { method: "POST", body: JSON.stringify({ text, fileId, clientId }) },
          true,
        );
        return result.message;
      } catch (err) {
        lastError = err;
        const status = (err as StoicApiError)?.status;
        // Erro do servidor (403/400...) nao adianta repetir; rede
        // caida (sem status) e 5xx repetem uma vez, sem duplicar.
        if (status && status < 500) throw err;
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }
    }
    throw lastError;
  }

  const client = {
    config,
    /** Chamada crua à API (ex.: sync próprio do app), já com o token. */
    request,

    /** Sync JSON generico deste app: stoic.data<T>({ getData }) devolve
     *  save/load/flush com debounce e conflito avisado. Ver data.ts. */
    data<T>(options: StoicDataOptions<T> = {}): StoicData<T> {
      return createStoicData<T>(client, options);
    },

    async getToken(): Promise<string | null> {
      return AsyncStorage.getItem(keys.token);
    },

    async getUsername(): Promise<string | null> {
      return AsyncStorage.getItem(keys.username);
    },

    async authHeaders(): Promise<Record<string, string>> {
      const token = await AsyncStorage.getItem(keys.token);
      return token ? { Authorization: `Bearer ${token}` } : {};
    },

    async me(): Promise<StoicUser> {
      const result = await request<{ user: StoicUser }>("/auth/me", {}, true);
      return result.user;
    },

    // ----- Login por arquivo de chave (sem senha) -----

    /** Cria a conta com uma chave nova e já entra. Devolve o arquivo de
     *  chave para a tela fazer o usuário guardar antes de continuar. */
    async registerWithKey(
      username: string,
    ): Promise<{ keyFile: StoicKeyFile; user: StoicUser }> {
      const keyFile = generateKeyFile(username);
      const result = await request<AuthResponse>("/auth/key/register", {
        method: "POST",
        body: JSON.stringify({ username, publicKey: keyFile.publicKey }),
      });
      if (!result.token) throw new Error("Resposta sem token de autenticacao.");
      await saveSession(result.token, result.user.username);
      return { keyFile, user: result.user };
    },

    /** Entra importando o arquivo de chave: pede o desafio e assina aqui. */
    async loginWithKey(keyFile: StoicKeyFile): Promise<StoicUser> {
      if (keyFile.type !== "stoic-key" || !keyFile.username || !keyFile.secretKey) {
        throw new Error("Arquivo de chave invalido.");
      }
      const { challenge } = await request<{ challenge: string }>(
        "/auth/key/challenge",
        {
          method: "POST",
          body: JSON.stringify({ username: keyFile.username }),
        },
      );
      const signature = nacl.sign.detached(
        fromBase64(challenge),
        fromBase64(keyFile.secretKey),
      );
      const result = await request<AuthResponse>("/auth/key/login", {
        method: "POST",
        body: JSON.stringify({
          username: keyFile.username,
          signature: toBase64(signature),
        }),
      });
      if (!result.token) throw new Error("Resposta sem token de autenticacao.");
      await saveSession(result.token, result.user.username);
      return result.user;
    },

    /** Aceite dos Termos + Politica: versao vigente e se a conta ja
     *  aceitou (com data e app onde aceitou). */
    async getLegal(): Promise<StoicLegalStatus> {
      const result = await request<{ legal: StoicLegalStatus }>(
        "/auth/legal",
        {},
        true,
      );
      return result.legal;
    },

    async acceptLegal(version: string): Promise<StoicLegalStatus> {
      const result = await request<{ legal: StoicLegalStatus }>(
        "/auth/legal/accept",
        {
          method: "POST",
          body: JSON.stringify({ version, appId: config.appId }),
        },
        true,
      );
      return result.legal;
    },

    async logout(): Promise<void> {
      await AsyncStorage.multiRemove([keys.token, keys.username]);
    },

    /** Exclui a propria conta e os dados (imediato e irreversivel).
     *  Confirmacao forte no servidor: username + palavra + ciencia.
     *  A chave de idempotencia faz repetir a chamada nao apagar
     *  outra conta. Depois de excluir, a sessao local sai. */
    async deleteAccount(input: {
      confirmUsername: string;
      keyFile: StoicKeyFile;
    }): Promise<{ deleted: boolean; alreadyDeleted?: boolean }> {
      // Step-up: assina o desafio com a chave da conta; token
      // vazado sozinho nao apaga a conta no servidor.
      const { challenge } = await request<{ challenge: string }>(
        "/auth/key/step-up/challenge",
        {
          method: "POST",
          body: JSON.stringify({ purpose: "account-delete" }),
        },
        true,
      );
      const signature = nacl.sign.detached(
        new TextEncoder().encode(`stoic-account-delete:${challenge}`),
        fromBase64(input.keyFile.secretKey),
      );
      const idempotencyKey =
        `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
      const result = await request<{ deleted: boolean; alreadyDeleted?: boolean }>(
        "/auth/account/delete",
        {
          method: "POST",
          body: JSON.stringify({
            confirmUsername: input.confirmUsername,
            confirmText: "EXCLUIR",
            acknowledge: true,
            signature: toBase64(signature),
            idempotencyKey,
            source: "app",
          }),
        },
        true,
      );
      await AsyncStorage.multiRemove([keys.token, keys.username]);
      return result;
    },

    /** Esqueci a senha do cartao LSSRT: redefine assinando um
     *  desafio do servidor com o arquivo de chave DESTA conta.
     *  A sessao sozinha nao basta no servidor; a chave privada
     *  assina aqui e nunca sai do aparelho. */
    async resetCardPinWithKey(
      keyFile: StoicKeyFile, pin: string,
    ): Promise<void> {
      if (keyFile.type !== "stoic-key" || !keyFile.username ||
          !keyFile.secretKey) {
        throw new Error("Arquivo de chave invalido.");
      }
      const username = await client.getUsername();
      if (username && keyFile.username.toLowerCase() !==
          username.toLowerCase()) {
        const error = new Error(
          "Arquivo de chave de outra conta.") as StoicApiError;
        error.code = "key_account_mismatch";
        throw error;
      }
      const { challenge } = await request<{ challenge: string }>(
        "/wallet/card/reset/challenge", { method: "POST", body: "{}" }, true,
      );
      const message = new TextEncoder().encode(
        `stoic-card-reset:${challenge}`);
      const signature = nacl.sign.detached(
        message, fromBase64(keyFile.secretKey));
      const result = await request<{ token?: string }>(
        "/wallet/card/reset", {
          method: "POST",
          body: JSON.stringify({ pin, signature: toBase64(signature) }),
        }, true);
      // O servidor expulsa sessoes antigas e devolve token novo
      // para esta sessao continuar logada.
      if (result.token) {
        await AsyncStorage.setItem(keys.token, result.token);
      }
    },

    // ----- Perfil (nome de exibição + foto, guardados na conta) -----

    async getProfile(): Promise<StoicProfile> {
      const result = await request<{ profile: StoicProfile }>(
        "/auth/profile",
        {},
        true,
      );
      return result.profile;
    },

    async updateProfile(input: {
      displayName?: string | null;
      status?: string | null;
      avatarBase64?: string | null;
      avatarMime?: string | null;
    }): Promise<StoicProfile> {
      const result = await request<{ profile: StoicProfile }>(
        "/auth/profile",
        { method: "PUT", body: JSON.stringify(input) },
        true,
      );
      return result.profile;
    },

    avatarUrl(): string {
      return `${config.apiUrl}/auth/profile/avatar`;
    },

    /** Foto da conta como data URI, pronta para <Image source={{ uri }}>.
     *  Baixa com o token aqui dentro, entao o app nao precisa mandar
     *  header Authorization na imagem (que na web nem funciona).
     *  Devolve null sem login, sem foto ou se a API nao responder. */
    async getAvatarDataUri(): Promise<string | null> {
      const headers = await client.authHeaders();
      if (!headers.Authorization) return null;
      const response = await fetch(client.avatarUrl(), { headers });
      if (!response.ok) return null;
      const mime =
        response.headers.get("content-type")?.split(";")[0] || "image/jpeg";
      const bytes = new Uint8Array(await response.arrayBuffer());
      return `data:${mime};base64,${toBase64(bytes)}`;
    },

    /** URL absoluta da foto de outro usuário (precisa do header Authorization). */
    userAvatarUrl(username: string): string {
      return `${config.apiUrl}/users/${encodeURIComponent(username)}/avatar`;
    },

    async getStorage(): Promise<StorageUsage> {
      return request<StorageUsage>("/storage", {}, true);
    },

    // ----- Feedback (caixinha igual em todos os apps) -----
    // Com token, o servidor grava o username; sem login, vai anônimo.
    async sendFeedback(input: {
      type: FeedbackType;
      message: string;
      app?: string;
    }): Promise<FeedbackItem> {
      const token = await AsyncStorage.getItem(keys.token).catch(() => null);
      const result = await request<{ feedback: FeedbackItem }>("/feedback", {
        method: "POST",
        body: JSON.stringify({
          app: input.app ?? config.appId,
          type: input.type,
          message: input.message,
        }),
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      });
      return result.feedback;
    },

    // ----- Amigos -----

    async listFriends(): Promise<Friend[]> {
      const result = await request<{ friends: Friend[] }>("/friends", {}, true);
      return result.friends;
    },

    async listFriendRequests(): Promise<{
      received: FriendRequest[];
      sent: FriendRequest[];
    }> {
      return request("/friends/requests", {}, true);
    },

    async requestFriend(
      username: string,
    ): Promise<{ friendshipId: number; status: string }> {
      return request(
        "/friends/request",
        { method: "POST", body: JSON.stringify({ username }) },
        true,
      );
    },

    async acceptFriend(friendshipId: number): Promise<void> {
      await request(`/friends/${friendshipId}/accept`, { method: "POST" }, true);
    },

    async rejectFriend(friendshipId: number): Promise<void> {
      await request(`/friends/${friendshipId}/reject`, { method: "POST" }, true);
    },

    async removeFriend(friendshipId: number): Promise<void> {
      await request(`/friends/${friendshipId}`, { method: "DELETE" }, true);
    },

    // ----- Carteira LSSRT (saldo/catalogo validados no servidor) -----

    async getWallet(): Promise<WalletSummary> {
      return request<WalletSummary>("/wallet", {}, true);
    },

    /** Credita a recompensa diaria do app (valor do servidor).
     *  Repetir no mesmo dia lanca StoicApiError code "already_earned"
     *  (409) — trate como "ja ganhou hoje", nao como erro do usuario. */
    async earnWallet(app: string): Promise<WalletEarnResult> {
      return request<WalletEarnResult>(
        "/wallet/earn",
        { method: "POST", body: JSON.stringify({ app }) },
        true,
      );
    },

    /** Compra item do catalogo pelo preco do servidor, com a senha
     *  do cartao LSSRT (exigida nas lojas). Cosmetico ja comprado:
     *  "already_owned". O pacote "stoic-storage-1gb" (7 LSSRT =
     *  +1 GB por 30 dias) e repetivel e estende o prazo.
     *  Sem saldo: "insufficient_balance"; fora do catalogo:
     *  "unknown_item"; sem cartao: "card_required"; senha errada:
     *  "wrong_pin"; cartao travado: "card_locked". */
    async spendWallet(
      item: string,
      pin?: string,
      idempotencyKey?: string,
    ): Promise<WalletSpendResult> {
      return request<WalletSpendResult>(
        "/wallet/spend",
        {
          method: "POST",
          body: JSON.stringify({ item, pin, idempotencyKey }),
        },
        true,
      );
    },

    // ----- Mensagens (amigo/grupo/anexo; regras no servidor) -----

    /** Conversas + grupos, com ultima mensagem e nao lidas. */
    async listConversations(): Promise<StoicConversation[]> {
      const result = await request<{ conversations: StoicConversation[] }>(
        "/messages/conversations",
        {},
        true,
      );
      return result.conversations;
    },

    async listChatGroups(): Promise<StoicChatGroup[]> {
      const result = await request<{ groups?: StoicChatGroup[] }>(
        "/messages/conversations",
        {},
        true,
      );
      return result.groups ?? [];
    },

    async listMessages(
      username: string,
      before?: number,
    ): Promise<{ friend: StoicChatFriend; messages: StoicMessage[] }> {
      const query = before ? `?before=${before}` : "";
      return request(
        `/messages/with/${encodeURIComponent(username)}${query}`,
        {},
        true,
      );
    },

    async listGroupMessages(
      groupId: number,
      before?: number,
    ): Promise<{ group: StoicChatGroup; messages: StoicMessage[] }> {
      const query = before ? `?before=${before}` : "";
      return request(`/messages/groups/${groupId}${query}`, {}, true);
    },

    async createChatGroup(
      name: string,
      usernames: string[],
    ): Promise<StoicChatGroup> {
      const result = await request<{ group: StoicChatGroup }>(
        "/messages/groups",
        { method: "POST", body: JSON.stringify({ name, usernames }) },
        true,
      );
      return result.group;
    },

    /** Envia com idempotencia + 1 retry automatico em falha de rede/
     *  5xx: a primeira tentativa de uma conversa recem-aberta as
     *  vezes caia (tunel frio) e so a segunda ia. Com clientId o
     *  servidor nao duplica se a primeira tiver chegado. */
    async sendMessage(
      username: string,
      text: string,
      fileId?: string,
    ): Promise<StoicMessage> {
      return sendWithRetry(
        `/messages/with/${encodeURIComponent(username)}`, text, fileId);
    },

    async sendGroupMessage(
      groupId: number,
      text: string,
      fileId?: string,
    ): Promise<StoicMessage> {
      return sendWithRetry(`/messages/groups/${groupId}`, text, fileId);
    },

    /** Sobe um arquivo para a galeria (raiz) e devolve o registro,
     *  para anexar na conversa/grupo ou compartilhar. Web grande vai
     *  em pedacos (chunked); nativo vai multipart do uri. */
    async uploadFile(input: {
      name: string;
      mimeType?: string | null;
      size?: number;
      blob?: Blob;
      uri?: string;
    }): Promise<{ id: string; name: string; size: number }> {
      const token = await AsyncStorage.getItem(keys.token);
      if (!token) throw new Error("Sessao expirada. Entre de novo.");
      const headers = { Authorization: `Bearer ${token}` };
      if (input.blob && input.blob.size > 16 * 1024 * 1024) {
        const init = await fetch(`${config.apiUrl}/files/chunked/init`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: input.name, size: input.blob.size,
            mimeType: input.mimeType || input.blob.type || "application/octet-stream",
            folder: "",
          }),
        });
        if (!init.ok) throw new Error(`Falha no envio (${init.status}).`);
        const { uploadId } = (await init.json()) as { uploadId: string };
        const chunk = 8 * 1024 * 1024;
        for (let offset = 0; offset < input.blob.size; offset += chunk) {
          const part = await fetch(
            `${config.apiUrl}/files/chunked/${uploadId}?offset=${offset}`,
            {
              method: "PUT",
              headers: { ...headers, "Content-Type": "application/octet-stream" },
              body: input.blob.slice(offset, offset + chunk),
            },
          );
          if (!part.ok) throw new Error(`Falha no envio (${part.status}).`);
        }
        const done = await fetch(
          `${config.apiUrl}/files/chunked/${uploadId}/complete`,
          { method: "POST", headers },
        );
        if (!done.ok) throw new Error(`Falha no envio (${done.status}).`);
        return done.json();
      }
      const form = new FormData();
      if (input.blob) {
        form.append("file", input.blob, input.name);
      } else if (input.uri) {
        form.append("file", {
          uri: input.uri, name: input.name,
          type: input.mimeType || "application/octet-stream",
        } as unknown as Blob);
      } else {
        throw new Error("Nenhum arquivo escolhido.");
      }
      const response = await fetch(`${config.apiUrl}/files`, {
        method: "POST", headers, body: form,
      });
      const data = (await response.json().catch(() => ({}))) as {
        id: string; name: string; size: number; error?: string;
      };
      if (!response.ok) throw new Error(data.error || `Falha no envio (${response.status}).`);
      return data;
    },

    /** Baixa o anexo de uma mensagem (participante da conversa). */
    async downloadMessageFile(messageId: number): Promise<Blob> {
      const token = await AsyncStorage.getItem(keys.token);
      const response = await fetch(
        `${config.apiUrl}/messages/file/${messageId}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!response.ok) throw new Error(`Falha ao baixar (${response.status}).`);
      return response.blob();
    },

    // ----- Compartilhar arquivo com amigo (aceite -> galeria dele) -----

    async shareFileWithFriend(fileId: string, username: string): Promise<StoicFileShare> {
      const result = await request<{ share: StoicFileShare }>(
        `/files/${encodeURIComponent(fileId)}/share`,
        { method: "POST", body: JSON.stringify({ username }) },
        true,
      );
      return result.share;
    },

    async listFileShares(): Promise<{
      received: StoicFileShare[]; sent: StoicFileShare[];
    }> {
      return request("/file-shares", {}, true);
    },

    async acceptFileShare(id: number): Promise<void> {
      await request(`/file-shares/${id}/accept`, { method: "POST" }, true);
    },

    async rejectFileShare(id: number): Promise<void> {
      await request(`/file-shares/${id}/reject`, { method: "POST" }, true);
    },

    async searchUsers(q: string): Promise<UserSearchResult[]> {
      const result = await request<unknown>(
        `/users/search?q=${encodeURIComponent(q)}`,
        {},
        true,
      );
      // #58: resultado fora do formato nao derruba a tela Amigos.
      return normalizeUserSearchResults(result);
    },
  };

  return client;
}

export type StoicClient = ReturnType<typeof createStoicClient>;
