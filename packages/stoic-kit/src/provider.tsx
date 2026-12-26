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
import {
  clearAccountCache,
  readAccountCache,
  updateAccountCache,
  type StoicAccountCache,
} from "./accountCache";
import { createStoicClient, type StoicClient } from "./client";
import {
  createStoicData,
  type StoicData,
  type StoicDataOptions,
  type StoicDataState,
} from "./data";
import { StoicLegalGate } from "./components/StoicLegalGate";
import type { StoicLanguage } from "./i18n";
import type { StoicConfig, StoicConfigInput } from "./config";
import {
  StoicThemeProvider,
  type StoicRadius,
  type StoicThemeColorsOverride,
} from "./theme";
import type {
  Friend,
  FriendRequest,
  StoicKeyFile,
  StoicProfile,
  StoicUser,
} from "./types";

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
  /** Idioma dos textos do kit (prop `language` do provider, padrao
   *  "pt"). O app passa o idioma dele; trocar re-renderiza o kit. */
  language: StoicLanguage;
  /** Foto da conta como data URI pronta para <Image>, ou null. */
  avatarUri: string | null;
  /** Recarrega nome/foto do servidor. Nunca lança: offline, mantém o
   *  que já tinha (ou null) e o app segue com o perfil local. */
  refreshProfile: () => Promise<void>;
  /** Amigos da conta (copia local na hora ao abrir; atualiza quando
   *  o servidor responder). Vazio fora da conta. */
  friends: Friend[];
  friendRequests: { received: FriendRequest[]; sent: FriendRequest[] };
  /** Recarrega amigos/pedidos do servidor e atualiza a copia local.
   *  Nunca lanca: offline, mantem a copia local. */
  refreshFriends: () => Promise<void>;
  /** Copia local da conta guardada no aparelho (nome/foto/amigos),
   *  exibida na hora ao abrir e atualizada a cada resposta do
   *  servidor. null fora da conta ou sem copia ainda. */
  accountCache: StoicAccountCache | null;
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
  /** Escala de borderRadius dos containers do kit neste app (ex.:
   *  { md: 20, pill: 9999 }). Sem isto, tudo quadrado (identidade STOIC). */
  themeRadius?: Partial<StoicRadius>;
  /** Paleta propria do app (claro/escuro) para os containers do kit. */
  themeColors?: StoicThemeColorsOverride;
  /** Fonte do app; null = fonte do sistema, sem monospace. */
  themeFontFamily?: string | null;
  /** Chamado depois de criar conta / entrar (ex.: sincronizar o app). */
  onSignIn?: (user: StoicUser) => void | Promise<void>;
  /** Chamado depois de sair da conta. */
  onSignOut?: () => void | Promise<void>;
  /** Idioma dos textos do kit (conta/amigos/chat/perfil/feedback e
   *  tela de aceite). Padrao "pt": apps que nao passam continuam em
   *  portugues, como antes. */
  language?: StoicLanguage;
  /** @deprecated Use `language`. Mantido para compatibilidade. */
  legalLanguage?: StoicLanguage;
  children: ReactNode;
};

export function StoicProvider({
  config: configInput,
  themeRadius,
  themeColors,
  themeFontFamily,
  onSignIn,
  onSignOut,
  language: languageProp,
  legalLanguage,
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
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendRequests, setFriendRequests] = useState<{
    received: FriendRequest[];
    sent: FriendRequest[];
  }>({ received: [], sent: [] });
  const [accountCache, setAccountCache] =
    useState<StoicAccountCache | null>(null);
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
      const cache = await updateAccountCache(
        client.config.appId,
        loaded.username,
        { profile: loaded, avatarUri: avatar },
      );
      if (profileRequest.current === request) setAccountCache(cache);
    } catch (err) {
      // 401 com a sessao morta (refresh vencido/revogado): o cliente
      // ja renovou se dava e limpou o aparelho se nao dava; aqui so
      // a tela volta a pedir a chave (sem limpar, o app se achava
      // logado para sempre e compra da STORE nao aparecia, garrafa
      // SHAKER do Caio, 22/12/2026). Falha passageira de renovacao
      // nao vira 401 nem desloga: a sessao longa continua guardada.
      if ((err as { status?: number })?.status === 401 &&
          profileRequest.current === request &&
          !(await client.getToken().catch(() => null))) {
        await clearAccountCache(client.config.appId).catch(() => {});
        if (profileRequest.current !== request) return;
        setUsername(null);
        setProfile(null);
        setAvatarUri(null);
        setFriends([]);
        setFriendRequests({ received: [], sent: [] });
        setAccountCache(null);
      }
      // API fora do ar: mantém o último perfil conhecido (ou null).
    }
  }, [client]);

  const friendsRequest = useRef(0);
  const refreshFriends = useCallback(async () => {
    const request = ++friendsRequest.current;
    try {
      const username = await client.getUsername();
      if (!username || !(await client.getToken())) return;
      const [friendList, requests] = await Promise.all([
        client.listFriends(),
        client.listFriendRequests(),
      ]);
      if (friendsRequest.current !== request) return;
      setFriends(friendList);
      setFriendRequests(requests);
      const cache = await updateAccountCache(client.config.appId, username, {
        friends: friendList,
        friendRequests: requests,
      });
      if (friendsRequest.current === request) setAccountCache(cache);
    } catch {
      // API fora do ar: mantem a copia local exibida.
    }
  }, [client]);

  /** Exibe a copia local na hora (sem rede) e busca o servidor atras. */
  const showCachedAccount = useCallback(
    async (username: string) => {
      const cache = await readAccountCache(client.config.appId, username);
      if (!cache) return;
      setAccountCache(cache);
      if (cache.profile) setProfile(cache.profile);
      if (cache.avatarUri) setAvatarUri(cache.avatarUri);
      setFriends(cache.friends);
      setFriendRequests(cache.friendRequests);
    },
    [client],
  );

  const refreshSession = useCallback(async () => {
    const [token, savedUsername] = await Promise.all([
      client.getToken(),
      client.getUsername(),
    ]);
    setUsername(token ? savedUsername : null);
    setReady(true);
    if (token && savedUsername) {
      // Copia local primeiro (nome/foto/amigos na hora), servidor
      // atualiza atras quando responder.
      await showCachedAccount(savedUsername);
      void refreshProfile();
      void refreshFriends();
    } else {
      profileRequest.current++;
      friendsRequest.current++;
      setProfile(null);
      setAvatarUri(null);
      setFriends([]);
      setFriendRequests({ received: [], sent: [] });
      setAccountCache(null);
    }
  }, [client, refreshProfile, refreshFriends, showCachedAccount]);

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
        isAdmin: result.user.isAdmin,
        verified: result.user.verified,
        verifiedUntil: result.user.verifiedUntil ?? null,
      });
      setAvatarUri(null);
      await showCachedAccount(result.user.username);
      void refreshProfile();
      void refreshFriends();
      await onSignIn?.(result.user);
      return result;
    },
    [client, onSignIn, refreshProfile, refreshFriends, showCachedAccount],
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
        isAdmin: user.isAdmin,
        verified: user.verified,
        verifiedUntil: user.verifiedUntil ?? null,
      });
      setAvatarUri(null);
      await showCachedAccount(user.username);
      void refreshProfile();
      void refreshFriends();
      await onSignIn?.(user);
      return user;
    },
    [client, onSignIn, refreshProfile, refreshFriends, showCachedAccount],
  );

  const logout = useCallback(async () => {
    await client.logout();
    // Sair apaga a copia local: nada de exibir a conta anterior.
    await clearAccountCache(client.config.appId);
    profileRequest.current++;
    friendsRequest.current++;
    setUsername(null);
    setProfile(null);
    setAvatarUri(null);
    setFriends([]);
    setFriendRequests({ received: [], sent: [] });
    setAccountCache(null);
    await onSignOut?.();
  }, [client, onSignOut]);

  const language = languageProp ?? legalLanguage ?? "pt";
  const value = useMemo<StoicSession>(
    () => ({
      language,
      config: client.config,
      client,
      username,
      signedIn: username !== null,
      ready,
      profile,
      avatarUri,
      refreshProfile,
      friends,
      friendRequests,
      refreshFriends,
      accountCache,
      registerWithKey,
      loginWithKey,
      logout,
      refreshSession,
    }),
    [
      language,
      client,
      username,
      ready,
      profile,
      avatarUri,
      refreshProfile,
      friends,
      friendRequests,
      refreshFriends,
      accountCache,
      registerWithKey,
      loginWithKey,
      logout,
      refreshSession,
    ],
  );

  return (
    <StoicThemeProvider
      storageKey={client.config.storageKeys.themePreference}
      radiusOverride={themeRadius}
      colorsOverride={themeColors}
      fontFamilyOverride={themeFontFamily}
    >
      <StoicContext.Provider value={value}>
        {children}
        {username ? (
          <StoicLegalGate
            client={client}
            username={username}
            language={languageProp ?? legalLanguage}
            onSignOut={logout}
          />
        ) : null}
      </StoicContext.Provider>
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
        assetKeys: optionsRef.current.assetKeys,
        ...(options.getAssets
          ? { getAssets: () => optionsRef.current.getAssets!() }
          : {}),
        ...(options.applyAssets
          ? {
              applyAssets: (assets) =>
                optionsRef.current.applyAssets!(assets),
            }
          : {}),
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

  return { ...state, data, save: data.save, load: data.load, check: data.check, flush: data.flush, retryBackup: data.retryBackup, resolveConflict: data.resolveConflict, downloadAssets: data.downloadAssets };
}
