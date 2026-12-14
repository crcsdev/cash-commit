// StoicProvider: junta configuração + cliente + sessão + tema.
// Envolva a tela (ou o app inteiro) com ele e use os componentes do kit
// ou o hook useStoic() para falar com a conta.
//
// onSignIn/onSignOut são o gancho do app: ex. o HIDRATE.SE zera o cursor
// do sync e sincroniza os registros logo depois do login.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createStoicClient, type StoicClient } from "./client";
import {
  createStoicData,
  type StoicData,
  type StoicDataOptions,
  type StoicDataState,
} from "./data";
import type { StoicConfig, StoicConfigInput } from "./config";
import { StoicThemeProvider } from "./theme";
import type { StoicKeyFile, StoicProfile, StoicUser } from "./types";

export type StoicSession = {
  config: StoicConfig;
  client: StoicClient;
  /** Username logado neste aparelho, ou null se estiver fora da conta. */
  username: string | null;
  signedIn: boolean;
  /** false enquanto lê a sessão salva no aparelho. */
  ready: boolean;
  /** Perfil da conta (nome de exibição + tem foto?), ou null fora da
   *  conta / antes de carregar. Atualiza ao abrir o app, ao entrar e
   *  quando refreshProfile() é chamado (ex.: ao abrir o menu). */
  profile: StoicProfile | null;
  /** Foto da conta como data URI pronta para <Image>, ou null. */
  avatarUri: string | null;
  /** Recarrega nome/foto do servidor. Nunca lança: offline, mantém o
   *  que já tinha (ou null) e o app segue com o perfil local. */
  refreshProfile: () => Promise<void>;
  registerWithKey: (
    username: string,
  ) => Promise<{ keyFile: StoicKeyFile; user: StoicUser }>;
  loginWithKey: (keyFile: StoicKeyFile) => Promise<StoicUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const StoicContext = createContext<StoicSession | null>(null);

export type StoicProviderProps = {
  config: StoicConfigInput;
  /** Chamado depois de criar conta / entrar (ex.: sincronizar o app). */
  onSignIn?: (user: StoicUser) => void | Promise<void>;
  /** Chamado depois de sair da conta. */
  onSignOut?: () => void | Promise<void>;
  children: ReactNode;
};

export function StoicProvider({
  config: configInput,
  onSignIn,
  onSignOut,
  children,
}: StoicProviderProps) {
  const { apiUrl, appId } = configInput;
  const tokenKey = configInput.storageKeys?.token;
  const usernameKey = configInput.storageKeys?.username;
  const themeKey = configInput.storageKeys?.themePreference;

  const client = useMemo(
    () =>
      createStoicClient({
        apiUrl,
        appId,
        storageKeys: {
          ...(tokenKey ? { token: tokenKey } : {}),
          ...(usernameKey ? { username: usernameKey } : {}),
          ...(themeKey ? { themePreference: themeKey } : {}),
        },
      }),
    [apiUrl, appId, tokenKey, usernameKey, themeKey],
  );

  const [username, setUsername] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<StoicProfile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  // Descarta resposta de perfil que chega depois de sair/trocar de conta.
  const profileRequest = useRef(0);

  const refreshProfile = useCallback(async () => {
    const request = ++profileRequest.current;
    try {
      if (!(await client.getToken())) {
        if (profileRequest.current === request) {
          setProfile(null);
          setAvatarUri(null);
        }
        return;
      }
      const loaded = await client.getProfile();
      const avatar = loaded.hasAvatar
        ? await client.getAvatarDataUri().catch(() => null)
        : null;
      if (profileRequest.current !== request) return;
      setProfile(loaded);
      setAvatarUri(avatar);
    } catch {
      // API fora do ar: mantém o último perfil conhecido (ou null).
    }
  }, [client]);

  const refreshSession = useCallback(async () => {
    const [token, savedUsername] = await Promise.all([
      client.getToken(),
      client.getUsername(),
    ]);
    setUsername(token ? savedUsername : null);
    setReady(true);
    if (token) {
      void refreshProfile();
    } else {
      profileRequest.current++;
      setProfile(null);
      setAvatarUri(null);
    }
  }, [client, refreshProfile]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const registerWithKey = useCallback(
    async (name: string) => {
      const result = await client.registerWithKey(name);
      setUsername(result.user.username);
      setProfile({
        id: result.user.id,
        username: result.user.username,
        displayName: result.user.displayName ?? null,
        hasAvatar: Boolean(result.user.hasAvatar),
      });
      setAvatarUri(null);
      void refreshProfile();
      await onSignIn?.(result.user);
      return result;
    },
    [client, onSignIn, refreshProfile],
  );

  const loginWithKey = useCallback(
    async (keyFile: StoicKeyFile) => {
      const user = await client.loginWithKey(keyFile);
      setUsername(user.username);
      setProfile({
        id: user.id,
        username: user.username,
        displayName: user.displayName ?? null,
        hasAvatar: Boolean(user.hasAvatar),
      });
      setAvatarUri(null);
      void refreshProfile();
      await onSignIn?.(user);
      return user;
    },
    [client, onSignIn, refreshProfile],
  );

  const logout = useCallback(async () => {
    await client.logout();
    profileRequest.current++;
    setUsername(null);
    setProfile(null);
    setAvatarUri(null);
    await onSignOut?.();
  }, [client, onSignOut]);

  const value = useMemo<StoicSession>(
    () => ({
      config: client.config,
      client,
      username,
      signedIn: username !== null,
      ready,
      profile,
      avatarUri,
      refreshProfile,
      registerWithKey,
      loginWithKey,
      logout,
      refreshSession,
    }),
    [
      client,
      username,
      ready,
      profile,
      avatarUri,
      refreshProfile,
      registerWithKey,
      loginWithKey,
      logout,
      refreshSession,
    ],
  );

  return (
    <StoicThemeProvider storageKey={client.config.storageKeys.themePreference}>
      <StoicContext.Provider value={value}>{children}</StoicContext.Provider>
    </StoicThemeProvider>
  );
}

export function useStoic(): StoicSession {
  const ctx = useContext(StoicContext);
  if (!ctx) {
    throw new Error(
      "useStoic: envolva a tela com <StoicProvider config={{ appId: \"...\" }}> do stoic-kit.",
    );
  }
  return ctx;
}

/** Estado reativo de uma instancia de sync JSON (ex.: o singleton que
 *  o app cria fora de componente com createStoicData). */
export function useStoicDataState<T>(
  data: StoicData<T>,
): StoicDataState<T> {
  return useSyncExternalStore(data.subscribe, data.getState, data.getState);
}

/** Sync JSON generico dentro do StoicProvider: save(dados) agenda o
 *  upload com debounce, load() compara com o servidor e divergencia
 *  de outro aparelho aparece em state.conflict (nunca silenciosa).
 *  Ao logar, confere o servidor e sobe o que ficou pendente sem login. */
export function useStoicData<T>(options: StoicDataOptions<T> = {}) {
  const { client, signedIn } = useStoic();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const data = useMemo(
    () =>
      createStoicData<T>(client, {
        debounceMs: optionsRef.current.debounceMs,
        fileName: optionsRef.current.fileName,
        ...(options.getData
          ? {
              getData: () => {
                const getData = optionsRef.current.getData;
                if (!getData) throw new Error("useStoicData: sem getData.");
                return getData();
              },
            }
          : {}),
        onConflict: (conflict) => optionsRef.current.onConflict?.(conflict),
      }),
    [client],
  );
  const state = useStoicDataState(data);

  useEffect(() => {
    void data.refresh();
  }, [data]);

  useEffect(() => {
    if (!signedIn) return;
    void (async () => {
      const result = await data.check();
      if (
        (result.kind === "empty" || result.kind === "local-newer") &&
        data.getState().pendingSince
      ) {
        await data.flush();
      }
    })();
  }, [data, signedIn]);

  return { ...state, data, save: data.save, load: data.load, check: data.check, flush: data.flush, resolveConflict: data.resolveConflict };
}
