// Tipos da API do STOIC usados pelo kit (mesmos formatos do servidor).

export type StoicUser = {
  id: string | number;
  username: string;
  quotaBytes?: number;
  displayName?: string | null;
  hasAvatar?: boolean;
  isAdmin?: boolean;
  lastSeenAt?: string | null;
  expiresAt?: string | null;
};

/** Alias curto, igual ao nome usado no app STOIC. */
export type User = StoicUser;

export type StoicProfile = {
  id: string | number;
  username: string;
  displayName: string | null;
  hasAvatar: boolean;
};

export type Profile = StoicProfile;

export type StorageUsage = {
  quotaBytes: number;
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
  hasAvatar: boolean;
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
};
