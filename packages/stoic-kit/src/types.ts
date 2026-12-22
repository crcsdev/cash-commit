// Tipos da API do STOIC usados pelo kit (mesmos formatos do servidor).

export type StoicUser = {
  id: string | number;
  username: string;
  quotaBytes?: number | null;
  unlimited?: boolean;
  displayName?: string | null;
  status?: string | null;
  hasAvatar?: boolean;
  isAdmin?: boolean;
  isKingFriend?: boolean;
  verified?: boolean;
  verifiedUntil?: string | null;
  category?: string;
  lastSeenAt?: string | null;
  expiresAt?: string | null;
};

/** Alias curto, igual ao nome usado no app STOIC. */
export type User = StoicUser;

export type StoicProfile = {
  id: string | number;
  username: string;
  displayName: string | null;
  status?: string | null;
  hasAvatar: boolean;
  isAdmin?: boolean;
  isKingFriend?: boolean;
  verified?: boolean;
  verifiedUntil?: string | null;
  category?: string;
};

export type Profile = StoicProfile;

// Assinatura de espaco extra com LSSRT: +1 GB por 30 dias;
// recompra ativa estende o prazo (ver docs/LSSRT.md no repo).
export type StoragePackage = {
  id: number;
  bytes: number;
  startsAt: string;
  expiresAt: string;
  extended?: boolean;
  previousExpiresAt?: string;
};

export type StorageUsage = {
  unlimited?: boolean;
  maxFileSizeBytes?: number | null;
  /** Cota efetiva: base + extra ativo (null = ilimitado). */
  quotaBytes: number | null;
  baseQuotaBytes?: number;
  extraQuotaBytes?: number;
  storagePackages?: StoragePackage[];
  extraNextExpiresAt?: string | null;
  extraExpiresAt?: string | null;
  usedBytes: number;
  filesBytes: number;
  trashBytes: number;
  filesCount: number;
  trashCount: number;
  freeBytes: number;
  expiresAt: string | null;
};

// ----- Arquivo de chave (a conta é a chave, sem senha) -----

export type StoicKeyFile = {
  type: "stoic-key";
  version: 1;
  username: string;
  publicKey: string; // base64, 32 bytes
  secretKey: string; // base64, 64 bytes (formato tweetnacl)
};

// ----- Feedback (caixinha igual em todos os apps) -----

export type FeedbackType = "bug" | "ideia" | "outro";
export type FeedbackStatus =
  | "novo" | "lido" | "em_andamento" | "resolvido" | "descartado";

export type FeedbackItem = {
  id: number;
  userId: number | null;
  username: string | null;
  app: string;
  type: FeedbackType;
  message: string;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string | null;
};

// ----- Amigos (guardados na conta, iguais em todos os apps) -----

export type FriendPerson = {
  username: string;
  displayName: string | null;
  status?: string | null;
  hasAvatar: boolean;
  isAdmin?: boolean;
  isKingFriend?: boolean;
  verified?: boolean;
  verifiedUntil?: string | null;
  category?: string;
  avatarUrl: string | null; // caminho /api/users/<username>/avatar
};

export type Friend = FriendPerson & {
  friendshipId: number;
  since: string | null;
};

export type FriendRequest = FriendPerson & {
  friendshipId: number;
  requestedAt: string;
};

export type UserSearchResult = FriendPerson & {
  friendshipId: number | null;
  friendshipStatus: "pendente" | "aceito" | "recusado" | null;
  incomingRequest: boolean;
};

export type AuthResponse = {
  token: string;
  user: StoicUser;
  /** Sessao longa renovavel (sessionMode "refresh-v1"): acesso de
   *  1h + refresh de 365 dias deslizante, rotacionado no uso. */
  refreshToken?: string;
  accessExpiresAt?: string | number | null;
  refreshExpiresAt?: string | number | null;
};

// ----- Mensagens entre amigos aceitos (docs/MENSAGENS.md) -----

/** Amigo numa conversa: sem avatarUrl (a foto vem de userAvatarUrl). */
export type StoicChatFriend = {
  username: string;
  displayName: string | null;
  status?: string | null;
  hasAvatar: boolean;
  isAdmin?: boolean;
  isKingFriend?: boolean;
  verified?: boolean;
  verifiedUntil?: string | null;
  category?: string;
};

export type StoicMessageFile = {
  id: string;
  name: string;
  size: number;
  mimeType: string | null;
};

export type StoicMessage = {
  id: number;
  text: string;
  createdAt: string;
  /** true = eu enviei; false = o amigo enviou. */
  mine: boolean;
  readAt: string | null;
  senderUsername?: string | null;
  senderDisplayName?: string | null;
  senderVerified?: boolean;
  senderVerifiedUntil?: string | null;
  verified?: boolean;
  verifiedUntil?: string | null;
  file?: StoicMessageFile | null;
};

export type StoicChatGroup = {
  id: number;
  name: string;
  members: StoicChatFriend[];
  lastMessage: StoicMessage | null;
  unread: number;
};

export type StoicFileShare = {
  id: number;
  status: string;
  createdAt: string;
  file: StoicMessageFile;
  from: FriendPerson | null;
  to: FriendPerson | null;
  mine: boolean;
};

/** Uma linha da lista de conversas: amigo + ultima mensagem + nao lidas. */
export type StoicConversation = StoicChatFriend & {
  lastMessage: StoicMessage | null;
  unread: number;
};

// ----- Carteira LSSRT (saldo e catalogo moram no servidor) -----

export type WalletSummary = {
  currency: "LSSRT";
  balance: number;
  earnedToday: Record<string, boolean>;
  earnApps: Record<string, number>;
  limits: { maxTransfer: number; dailyTransferLimit: number };
  /** Catalogo: item -> preco em LSSRT (fixo no servidor). Inclui
   *  "stoic-storage-1gb" (7 = +1 GB por 30 dias, repetivel). */
  shop: Record<string, number>;
  /** Itens cosmeticos ja comprados pela conta (para sempre). */
  ownedItems: string[];
  /** Espaco extra ativo comprado com LSSRT (recompra estende). */
  storage: WalletStorage;
  /** Cartao ficticio da conta (numero para mostrar); null sem cartao.
   *  A senha do cartao nunca vem do servidor. */
  card: WalletCard | null;
};

export type WalletCard = {
  number: string;
  last4: string;
  createdAt: string;
};

export type WalletStorage = {
  item: string;
  price: number;
  packageBytes: number;
  packageDays: number;
  baseQuotaBytes: number;
  extraBytes: number;
  quotaBytes: number;
  packages: StoragePackage[];
  nextExpiresAt: string | null;
  expiresAt: string | null;
};

export type WalletEarnResult = WalletSummary & { earned: number; app: string };
export type WalletSpendResult = WalletSummary & {
  item: string;
  price: number;
  storagePackage?: StoragePackage;
};

/** Aceite dos Termos + Politica, versionado e salvo na conta. */
export type StoicLegalStatus = {
  /** Versao vigente no servidor. */
  version: string;
  urls: {
    termsPt: string;
    privacyPt: string;
    termsEn: string;
    privacyEn: string;
  };
  /** A conta ja aceitou a versao vigente? */
  accepted: boolean;
  acceptedVersion: string | null;
  acceptedAt: string | null;
  acceptedAppId: string | null;
};
