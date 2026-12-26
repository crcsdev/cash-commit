// stoic-kit — conta STOIC reutilizável para os apps do Caio.
// Uso rápido: envolva a tela com <StoicProvider config={{ appId }}> e
// mostre <StoicAccount />. Detalhes no README.md do pacote.

export {
  DEFAULT_API_URL,
  DEFAULT_STORAGE_KEYS,
  resolveStoicConfig,
  type StoicConfig,
  type StoicConfigInput,
  type StoicStorageKeys,
} from "./config";

export {
  createStoicClient,
  generateKeyFile,
  isValidUsername,
  sanitizeUsername,
  parseKeyFile,
  type StoicApiError,
  type StoicClient,
} from "./client";

export { pickAnyFile, pickImageFile, pickKeyFile, saveKeyFile } from "./keyFile";
export {
  refreshStorageKey,
  SESSION_MODE,
  type SessionPayload,
  type StoredSession,
} from "./sessionLogic";

export {
  StoicProvider,
  useStoic,
  useStoicData,
  useStoicDataState,
  type StoicProviderProps,
  type StoicSession,
} from "./provider";

export {
  createStoicData,
  getStoicDataForApp,
  stoicBackupStatusKey,
  subscribeStoicDataRegistry,
  type StoicAssetInput,
  type StoicData,
  type StoicDataAssetRef,
  type StoicDataConflict,
  type StoicDataEnvelope,
  type StoicDataLoadResult,
  type StoicDataOptions,
  type StoicBackupFailureReason,
  type StoicBackupStatusRecord,
  type StoicDataState,
  type StoicDataStatus,
  type StoicDownloadedAsset,
} from "./data";
export {
  parseDataUri,
  planStoicAssetSync,
  stoicAssetFileName,
  stoicAssetHash,
  stoicDataEqual,
  toDataUri,
} from "./dataLogic";

export {
  fontFamily,
  radius,
  simpleRadius,
  stoicSimplePalettes,
  spacing,
  stoicPalettes,
  parseThemePreference,
  resolveThemeMode,
  StoicThemeProvider,
  ThemeProvider,
  themes,
  typography,
  useStoicTheme,
  useTheme,
  type DesignMode,
  type StoicRadius,
  type StoicThemeColorsOverride,
  type StoicThemeValue,
  type ThemeColors,
  type ThemeMode,
  type ThemePreference,
} from "./theme";

export { StoicAccount, type StoicAccountProps, type StoicSection } from "./components/StoicAccount";
export { StoicThemeSelector } from "./components/StoicThemeSelector";
export { StoicCrown, StoicUsername } from "./components/StoicCrown";
export { StoicName, StoicVerifiedBadge } from "./components/StoicVerified";
export { isVerified, type Verifiable } from "./verifiedLogic";
export { StoicButton } from "./components/StoicButton";
export { StoicCardPinReset } from "./components/StoicCardPinReset";
export {
  StoicChat,
  useStoicChatUnread,
  type StoicChatLanguage,
  type StoicChatProps,
} from "./components/StoicChat";
export {
  hasMoreStoicHistory,
  mergeStoicMessages,
  oldestStoicMessageId,
  STOIC_CHAT_PAGE_SIZE,
  totalStoicUnread,
} from "./chatLogic";
export {
  StoicLegalGate,
  type StoicLegalLanguage,
} from "./components/StoicLegalGate";
export { StoicFeedback } from "./components/StoicFeedback";
export {
  STOIC_LANGUAGES,
  STOIC_LANGUAGE_LABELS,
  detectStoicLanguage,
  isStoicLanguage,
  kitTranslate,
  kitTranslateMessage,
  stoicLocale,
  type StoicLanguage,
} from "./i18n";
export { StoicAvatar, StoicFriends } from "./components/StoicFriends";
export { StoicProfile } from "./components/StoicProfile";
export { StoicBackupStatus } from "./components/StoicBackupStatus";
export {
  classifyStoicBackupError,
  deriveStoicBackupDisplay,
  parseStoicBackupStatusRecord,
  stoicBackupRetryAction,
  stoicBackupStatusOnFailure,
  stoicBackupStatusOnSuccess,
  type StoicBackupDisplayKind,
} from "./backupStatusLogic";
export { StoicTextField } from "./components/StoicTextField";

export type {
  AuthResponse,
  FeedbackItem,
  FeedbackStatus,
  FeedbackType,
  Friend,
  FriendPerson,
  FriendRequest,
  Profile,
  StoicChatFriend,
  StoicChatGroup,
  StoicConversation,
  StoicFileShare,
  StoicMessageFile,
  StoicKeyFile,
  StoicLegalStatus,
  StoicMessage,
  StoicProfile as StoicProfileData,
  StoicUser,
  StoragePackage,
  StorageUsage,
  User,
  UserSearchResult,
  WalletEarnResult,
  WalletSpendResult,
  WalletStorage,
  WalletCard,
  WalletSummary,
} from "./types";

export type { StoicAccountCache } from "./accountCache";

export { StoicWindow, type StoicWindowProps, type StoicWindowSection } from "./components/StoicWindow";
