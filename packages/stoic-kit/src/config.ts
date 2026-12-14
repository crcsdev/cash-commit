// Configuração do kit: cada app diz quem ele é (appId), onde fica a API
// e em quais chaves do AsyncStorage a sessão mora. As chaves são por app
// de propósito: um app que já tinha login STOIC (ex.: HIDRATE.SE com
// "@hidrate/stoic_token") continua logado ao passar a usar o kit, basta
// informar as mesmas chaves aqui.

export const DEFAULT_API_URL = "https://stoic.crcs.pro/api";

export type StoicStorageKeys = {
  /** Token da sessão (Bearer). */
  token: string;
  /** Username da conta logada, para mostrar na tela sem chamar a API. */
  username: string;
  /** Preferência de tema do kit: "system" | "light" | "dark". */
  themePreference: string;
};

export type StoicConfig = {
  apiUrl: string;
  /** Identificador do app no servidor (feedback e sync), ex.: "hidrate-se". */
  appId: string;
  storageKeys: StoicStorageKeys;
};

export type StoicConfigInput = {
  apiUrl?: string;
  appId: string;
  storageKeys?: Partial<StoicStorageKeys>;
};

export const DEFAULT_STORAGE_KEYS: StoicStorageKeys = {
  token: "@stoic/auth_token",
  username: "@stoic/username",
  themePreference: "@stoic/theme_preference",
};

export function resolveStoicConfig(input: StoicConfigInput): StoicConfig {
  return {
    apiUrl: (input.apiUrl ?? DEFAULT_API_URL).replace(/\/+$/, ""),
    appId: input.appId,
    storageKeys: { ...DEFAULT_STORAGE_KEYS, ...input.storageKeys },
  };
}
