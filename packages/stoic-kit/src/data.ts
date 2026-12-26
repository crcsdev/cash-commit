// Sync JSON generico do stoic-kit: o app entrega um objeto qualquer
// (ex.: o backup v2 inteiro do HIDRATE.SE) e o kit guarda UM arquivo
// data.json na conta do usuario, na pasta do app
// (users/<id>/<app>/data.json no servidor), usando a API de arquivos
// existente — conta na cota de 1 GB como qualquer arquivo.
//
// Envelope gravado: { version: 1, updatedAt, deviceId, data }.
// - save(dados): marca pendente e sobe depois do debounce (configuravel).
//   Sem login e no-op de rede: fica pendente na memoria e sobe ao logar
//   (o app chama flush()/check() depois do login, ou usa getData).
// - load()/check(): baixa e compara updatedAt com a base local (a ultima
//   versao que este aparelho subiu ou carregou). Mais novo vence, mas
//   servidor mais novo que a base, vindo de outro aparelho, NUNCA e
//   aplicado nem sobrescrito em silencio: vira state.conflict e o app
//   pergunta ao usuario (resolveConflict("remote" | "local")).
// - Nao ha cache local dos dados aqui: o app guarda os dados dele do
//   jeito dele; o kit guarda so metadados de sync (base, ultima
//   sincronizacao, pendente desde) e o deviceId deste aparelho.
//
// Como a API de arquivos nao sobrescreve (cada upload e um arquivo
// novo), o save sobe o data.json novo e apaga os antigos de vez
// (lixeira + exclusao permanente). Se a limpeza falhar, o load escolhe
// o envelope de updatedAt mais novo entre os candidatos e o proximo
// save limpa o resto. O data.json aparece na lista de arquivos do
// STOIC; apagar la so faz o proximo save recriar.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import {
  parseStoicBackupStatusRecord,
  stoicBackupRetryAction,
  stoicBackupStatusOnFailure,
  stoicBackupStatusOnSuccess,
  type StoicBackupFailureReason,
  type StoicBackupStatusRecord,
} from "./backupStatusLogic";
import type { StoicClient } from "./client";

export type {
  StoicBackupFailureReason,
  StoicBackupStatusRecord,
} from "./backupStatusLogic";
import {
  decideStoicDataLoad,
  isRemoteDivergent,
  nextStoicDataUpdatedAt,
  parseStoicDataEnvelope,
  planStoicAssetSync,
  stoicAssetFileName,
  stoicAssetHash,
  stoicDataEqual,
  toDataUri,
  type StoicDataAssetRef,
  type StoicDataEnvelope,
} from "./dataLogic";

export type { StoicDataAssetRef, StoicDataEnvelope } from "./dataLogic";

export type StoicDataStatus =
  | "idle" // logado, ainda nao sincronizou nesta sessao
  | "signed-out"
  | "pending" // alteracao esperando o debounce / a rede
  | "saving"
  | "synced"
  | "conflict" // servidor tem versao mais nova de outro aparelho
  | "error"; // ultima tentativa falhou; continua pendente

export type StoicDataConflict<T> = {
  remote: StoicDataEnvelope<T>;
  baseUpdatedAt: string | null;
};

export type StoicDataState<T> = {
  status: StoicDataStatus;
  lastSyncedAt: string | null;
  pendingSince: string | null;
  conflict: StoicDataConflict<T> | null;
  error: string | null;
  /** Inicio da falha atual do backup (persistido por app), ou
   *  null se o ultimo backup subiu. E o "falhando desde DD/MM"
   *  do perfil: recusa nunca fica em silencio. */
  failingSince: string | null;
  /** Motivo simples da falha atual (sem conexao, cota cheia,
   *  servidor recusou), ou null sem falha. */
  failureReason: StoicBackupFailureReason | null;
};

export type StoicDataLoadResult<T> =
  | { kind: "signed-out" }
  | { kind: "empty" }
  | { kind: "up-to-date"; envelope: StoicDataEnvelope<T> }
  | { kind: "remote-newer"; envelope: StoicDataEnvelope<T> }
  | { kind: "local-newer"; envelope: StoicDataEnvelope<T> };

/** Arquivo referenciado pelo JSON (ex.: wallpaper, preferencias de
 *  tema). O JSON vira o indice: guarda a referencia, o conteudo sobe
 *  como arquivo na pasta do app (users/<id>/<app>/asset-...). */
export type StoicAssetInput = {
  mime: string;
  /** Conteudo em base64 (imagem/binario)... */
  base64?: string;
  /** ...ou texto puro (ex.: JSON de preferencias). Um dos dois. */
  text?: string;
};

export type StoicDownloadedAsset = {
  key: string;
  mime: string;
  hash: string;
  base64: string;
  /** Pronto para <Image source={{ uri }}> / wallpaper. */
  dataUri: string;
  /** Texto decodificado (para mime de texto/JSON), senao null. */
  text: string | null;
};

export type StoicDataOptions<T> = {
  /** Espera depois da ultima alteracao antes de subir (padrao 8s). */
  debounceMs?: number;
  /** Nome do arquivo na conta (padrao "data.json"). */
  fileName?: string;
  /** Como montar os dados na hora de subir. Com isso, save() pode ser
   *  chamado sem argumento a cada alteracao e o flush (inclusive o de
   *  garantia de hora em hora se pendente, e o ao reabrir o app) monta a versao
   *  mais fresca sozinho. */
  getData?: () => Promise<T> | T;
  /** Chamado quando um conflito novo aparece (para o app avisar). */
  onConflict?: (conflict: StoicDataConflict<T>) => void;
  /** Chaves de asset conhecidas (ex.: ["wallpaper", "theme"]): ao
   *  aplicar o remoto, chave ausente chega null em applyAssets
   *  (removido no outro aparelho = remover aqui). */
  assetKeys?: string[];
  /** Arquivos atuais do app, montados na hora de subir. null numa
   *  chave = removido (o arquivo antigo e apagado do servidor).
   *  Conteudo igual ao do servidor nao sobe de novo (hash). */
  getAssets?: () => Promise<Record<string, StoicAssetInput | null>>;
  /** Aplica os arquivos baixados do outro aparelho. Chamado por
   *  resolveConflict("remote") ANTES de devolver os dados; se baixar
   *  ou aplicar falhar, o conflito continua aberto (nada e perdido). */
  applyAssets?: (
    assets: Record<string, StoicDownloadedAsset | null>,
  ) => Promise<void> | void;
};

export type StoicData<T> = {
  /** Marca alteracao e agenda o upload (debounce). Sem argumento usa
   *  getData na hora do flush. Sem login, fica pendente. */
  save: (data?: T) => Promise<void>;
  /** Baixa o envelope do servidor e compara com a base local. Nao
   *  aplica nada: quem aplica e o app (ou resolveConflict). */
  load: () => Promise<StoicDataLoadResult<T>>;
  /** Alias de load(), para "conferir ao abrir / logar / voltar". */
  check: () => Promise<StoicDataLoadResult<T>>;
  /** Sobe agora o que estiver pendente. false = nao subiu (sem login,
   *  conflito ou erro); o pendente continua guardado. */
  flush: (options?: { force?: boolean }) => Promise<boolean>;
  /** Botao "Tentar de novo" do status de backup: sobe o pendente
   *  ou, sem pendente, confere o servidor e sobe o que faltar.
   *  Conflito nao e resolvido aqui (quem decide e a pessoa). */
  retryBackup: () => Promise<boolean>;
  /** Resolve o conflito: "remote" devolve os dados do servidor para o
   *  app aplicar; "local" sobe os dados locais por cima (escolha do
   *  usuario, nunca automatica). */
  resolveConflict: (
    choice: "remote" | "local",
    data?: T,
  ) => Promise<T | null>;
  /** Baixa os arquivos referenciados por um envelope (load/conflito).
   *  Chaves de assetKeys ausentes vem null. Lanca se um arquivo
   *  referenciado nao baixar (aplicar pela metade nao vale). */
  downloadAssets: (
    envelope: StoicDataEnvelope<T>,
  ) => Promise<Record<string, StoicDownloadedAsset | null>>;
  /** Le sessao + metadados salvos e atualiza o estado (sem rede). */
  refresh: () => Promise<StoicDataState<T>>;
  getState: () => StoicDataState<T>;
  subscribe: (listener: () => void) => () => void;
  /** Depois do logout: esquece conflito/pendente em memoria. Os dados
   *  do app e os metadados por conta ficam como estao. */
  resetSession: () => void;
  dispose: () => void;
};

type Meta = { baseUpdatedAt: string | null; lastSyncedAt: string | null };
type RemoteFile = { id: string; name: string; appId?: string; deletedAt?: string | null; uploadedAt: string };

const HOUR_MS = 60 * 60 * 1000;

// Registro por app da instancia de backup viva: o StoicProfile
// (componente compartilhado) nao recebe a instancia do app, entao
// le daqui para mostrar a linha de status. App sem backup nao
// registra nada e o perfil nao mostra linha nenhuma.
const dataRegistry = new Map<string, StoicData<unknown>>();
const registryListeners = new Set<() => void>();

export function getStoicDataForApp(
  appId: string,
): StoicData<unknown> | null {
  return dataRegistry.get(appId) ?? null;
}

export function subscribeStoicDataRegistry(
  listener: () => void,
): () => void {
  registryListeners.add(listener);
  return () => registryListeners.delete(listener);
}

/** Chave do registro persistido de status (ultimo sucesso +
 *  inicio da falha) de um app, para quem le sem instancia viva. */
export function stoicBackupStatusKey(appId: string): string {
  return `@stoic/data/${appId}/backup_status`;
}

export function createStoicData<T>(
  client: StoicClient,
  options: StoicDataOptions<T> = {},
): StoicData<T> {
  const appId = client.config.appId;
  const debounceMs = options.debounceMs ?? 8000;
  const fileName = options.fileName ?? "data.json";
  const deviceKey = `@stoic/data/${appId}/device_id`;
  const pendingKey = `@stoic/data/${appId}/pending_since`;
  const backupStatusKey = stoicBackupStatusKey(appId);
  const metaKey = (username: string) =>
    `@stoic/data/${appId}/${username}/meta`;

  let state: StoicDataState<T> = {
    status: "idle",
    lastSyncedAt: null,
    pendingSince: null,
    conflict: null,
    error: null,
    failingSince: null,
    failureReason: null,
  };
  const listeners = new Set<() => void>();
  let pendingData: T | undefined;
  let hasPendingData = false;
  let pendingVersion = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let flushing: Promise<boolean> | null = null;
  let deviceIdCache: string | null = null;

  const setState = (patch: Partial<StoicDataState<T>>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  async function deviceId(): Promise<string> {
    if (deviceIdCache) return deviceIdCache;
    const saved = await AsyncStorage.getItem(deviceKey).catch(() => null);
    deviceIdCache =
      saved ??
      `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    if (!saved) {
      await AsyncStorage.setItem(deviceKey, deviceIdCache).catch(() => {});
    }
    return deviceIdCache;
  }

  async function readMeta(username: string): Promise<Meta> {
    try {
      const raw = await AsyncStorage.getItem(metaKey(username));
      const parsed = raw ? (JSON.parse(raw) as Partial<Meta>) : {};
      return {
        baseUpdatedAt: parsed.baseUpdatedAt ?? null,
        lastSyncedAt: parsed.lastSyncedAt ?? null,
      };
    } catch {
      return { baseUpdatedAt: null, lastSyncedAt: null };
    }
  }

  const writeMeta = (username: string, meta: Meta) =>
    AsyncStorage.setItem(metaKey(username), JSON.stringify(meta)).catch(
      () => {},
    );

  // ----- Status visivel do backup (persistido por app) -----

  let backupRecord: StoicBackupStatusRecord = {
    lastSuccessAt: null,
    failingSince: null,
    failureReason: null,
  };

  const persistBackupRecord = () =>
    AsyncStorage.setItem(backupStatusKey, JSON.stringify(backupRecord)).catch(
      () => {},
    );

  /** Sucesso de verdade (subiu ou adotou o do servidor): limpa a
   *  falha e guarda a hora. Devolve o patch de estado. */
  const recordBackupSuccess = (nowIso: string) => {
    backupRecord = stoicBackupStatusOnSuccess(backupRecord, nowIso);
    void persistBackupRecord();
    return { failingSince: null, failureReason: null } as const;
  };

  /** Recusa/falha ao salvar: guarda inicio (sem reiniciar se ja
   *  estava falhando) e motivo simples. Devolve o patch. */
  const recordBackupFailure = (err: unknown) => {
    backupRecord = stoicBackupStatusOnFailure(
      backupRecord,
      err,
      new Date().toISOString(),
    );
    void persistBackupRecord();
    return {
      failingSince: backupRecord.failingSince,
      failureReason: backupRecord.failureReason,
    } as const;
  };

  const loadBackupRecord = async () => {
    const raw = await AsyncStorage.getItem(backupStatusKey).catch(() => null);
    backupRecord = parseStoicBackupStatusRecord(raw);
    setState({
      failingSince: backupRecord.failingSince,
      failureReason: backupRecord.failureReason,
      ...(backupRecord.lastSuccessAt && !state.lastSyncedAt
        ? { lastSyncedAt: backupRecord.lastSuccessAt }
        : {}),
    });
    return backupRecord;
  };
  // Ao criar a instancia, o status guardado ja aparece no perfil
  // mesmo antes de qualquer tentativa nesta sessao.
  void loadBackupRecord();

  const markPending = async () => {
    if (!state.pendingSince) {
      const since = new Date().toISOString();
      setState({ pendingSince: since });
      await AsyncStorage.setItem(pendingKey, since).catch(() => {});
    }
  };

  const clearPending = async () => {
    hasPendingData = false;
    pendingData = undefined;
    setState({ pendingSince: null });
    await AsyncStorage.removeItem(pendingKey).catch(() => {});
  };

  // ----- Transporte: API de arquivos existente -----

  async function fetchRemote(): Promise<{
    envelope: StoicDataEnvelope<T> | null;
    fileIds: string[];
  }> {
    const result = await client.request<{ files?: RemoteFile[] }>(
      `/files?q=${encodeURIComponent(fileName)}&limit=100`,
      {},
      true,
    );
    const candidates = (result.files ?? [])
      .filter(
        (file) =>
          file.name === fileName && file.appId === appId && !file.deletedAt,
      )
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .slice(0, 10);
    let best: StoicDataEnvelope<T> | null = null;
    for (const file of candidates) {
      try {
        const response = await client.fetchWithAuth(
          `${client.config.apiUrl}/files/${encodeURIComponent(file.id)}/download`,
        );
        if (!response.ok) continue;
        const envelope = parseStoicDataEnvelope<T>(await response.text());
        if (
          envelope &&
          (!best || Date.parse(envelope.updatedAt) > Date.parse(best.updatedAt))
        ) {
          best = envelope;
        }
      } catch {
        // Candidato ilegivel nao trava os outros.
      }
    }
    return { envelope: best, fileIds: candidates.map((file) => file.id) };
  }

  const base64ToBytes = (base64: string): Uint8Array => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  };

  const bytesToBase64 = (bytes: Uint8Array): string => {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const textToBase64 = (text: string): string =>
    bytesToBase64(new TextEncoder().encode(text));

  async function uploadFile(
    name: string,
    mime: string,
    content: string | Uint8Array,
  ): Promise<string> {
    const form = new FormData();
    let tempFile: File | null = null;
    if (Platform.OS === "web") {
      form.append(
        "file",
        new Blob([content as BlobPart], { type: mime }),
        name,
      );
    } else {
      // Nativo: FormData precisa de um arquivo de verdade (uri). O
      // temporario e apagado logo depois do upload.
      tempFile = new File(Paths.cache, `stoic-upload-${appId}-${name}`);
      tempFile.create({ overwrite: true });
      await tempFile.write(content);
      form.append("file", {
        uri: tempFile.uri,
        name,
        type: mime,
      } as unknown as Blob);
    }
    try {
      const response = await client.fetchWithAuth(
        `${client.config.apiUrl}/files?app=${encodeURIComponent(appId)}`,
        { method: "POST", body: form },
      );
      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
        message?: string;
      };
      if (!response.ok || !data.id) {
        const error = new Error(
          data.error || data.message || `Upload falhou (${response.status})`,
        ) as Error & { status?: number; code?: string };
        error.status = response.status;
        error.code = (data as { code?: string }).code;
        throw error;
      }
      return data.id;
    } finally {
      try {
        tempFile?.delete();
      } catch {
        // Temporario no cache: o sistema limpa depois.
      }
    }
  }

  const upload = (content: string): Promise<string> =>
    uploadFile(fileName, "application/json", content);

  /** Sobe os assets que mudaram e devolve as referencias do indice
   *  novo + arquivos antigos para apagar (depois do indice subir). */
  async function syncAssets(
    remoteRefs: StoicDataAssetRef[],
  ): Promise<{ refs: StoicDataAssetRef[]; deleteFileIds: string[] }> {
    if (!options.getAssets) {
      // App nao usa mais assets: limpa os referenciados antigos.
      return { refs: [], deleteFileIds: remoteRefs.map((r) => r.fileId) };
    }
    const inputs = await options.getAssets();
    const prepared = new Map<
      string,
      { mime: string; base64: string; hash: string; size: number }
    >();
    const localHashes: Record<string, string | null> = {};
    for (const key of options.assetKeys ?? []) localHashes[key] = null;
    for (const [key, input] of Object.entries(inputs)) {
      if (!input) {
        localHashes[key] = null;
        continue;
      }
      const base64 = input.base64 ?? textToBase64(input.text ?? "");
      const hash = stoicAssetHash(base64);
      prepared.set(key, {
        mime: input.mime,
        base64,
        hash,
        size: base64ToBytes(base64).length,
      });
      localHashes[key] = hash;
    }
    const plan = planStoicAssetSync(localHashes, remoteRefs);
    const refs = [...plan.reuse];
    for (const key of plan.uploadKeys) {
      const asset = prepared.get(key);
      if (!asset) continue;
      const name = stoicAssetFileName(key, asset.hash, asset.mime);
      const fileId = await uploadFile(
        name,
        asset.mime,
        base64ToBytes(asset.base64),
      );
      refs.push({
        key,
        fileName: name,
        fileId,
        mime: asset.mime,
        hash: asset.hash,
        size: asset.size,
      });
    }
    return { refs, deleteFileIds: plan.deleteFileIds };
  }

  async function downloadAssets(
    envelope: StoicDataEnvelope<T>,
  ): Promise<Record<string, StoicDownloadedAsset | null>> {
    const result: Record<string, StoicDownloadedAsset | null> = {};
    for (const key of options.assetKeys ?? []) result[key] = null;
    for (const ref of envelope.assets ?? []) {
      const response = await client.fetchWithAuth(
        `${client.config.apiUrl}/files/${encodeURIComponent(ref.fileId)}/download`,
      );
      if (!response.ok) {
        throw new Error(
          `Nao foi possivel baixar o arquivo "${ref.key}" (${response.status}).`,
        );
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const base64 = bytesToBase64(bytes);
      const isText =
        ref.mime.startsWith("text/") || ref.mime === "application/json";
      result[ref.key] = {
        key: ref.key,
        mime: ref.mime,
        hash: ref.hash,
        base64,
        dataUri: toDataUri(ref.mime, base64),
        text: isText ? new TextDecoder().decode(bytes) : null,
      };
    }
    return result;
  }

  async function deletePermanently(id: string): Promise<void> {
    await client
      .request(`/files/${encodeURIComponent(id)}`, { method: "DELETE" }, true)
      .catch(() => {});
    await client
      .request(`/trash/${encodeURIComponent(id)}`, { method: "DELETE" }, true)
      .catch(() => {});
  }

  // ----- Operacoes -----

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, debounceMs);
  };

  async function save(data?: T): Promise<void> {
    if (data !== undefined) {
      pendingData = data;
      hasPendingData = true;
    }
    pendingVersion += 1;
    await markPending();
    const token = await client.getToken().catch(() => null);
    if (!token) {
      setState({ status: "signed-out" });
      return; // no-op local; sobe ao logar (flush/check do app)
    }
    if (!state.conflict) setState({ status: "pending", error: null });
    schedule();
  }

  async function flush(flushOptions: { force?: boolean } = {}): Promise<boolean> {
    if (flushing) return flushing;
    if (state.conflict && !flushOptions.force) return false;
    flushing = (async () => {
      const versionAtStart = pendingVersion;
      try {
        const token = await client.getToken();
        if (!token) {
          setState({ status: "signed-out" });
          return false;
        }
        const username = (await client.getUsername()) ?? "session";
        const data = hasPendingData
          ? pendingData
          : options.getData
            ? await options.getData()
            : undefined;
        if (data === undefined) return false;
        setState({ status: "saving", error: null });
        const [meta, device, remote] = await Promise.all([
          readMeta(username),
          deviceId(),
          fetchRemote(),
        ]);
        if (
          remote.envelope &&
          !options.getAssets &&
          stoicDataEqual(remote.envelope.data, data)
        ) {
          // Ja e exatamente o que esta no servidor (ex.: acabou de
          // carregar de outro aparelho): adota a versao como base e
          // nao sobe um envelope identico mais novo, senao o outro
          // aparelho acusa conflito falso na proxima abertura.
          const now = new Date().toISOString();
          await writeMeta(username, {
            baseUpdatedAt: remote.envelope.updatedAt,
            lastSyncedAt: now,
          });
          if (pendingVersion === versionAtStart) {
            await clearPending();
            setState({
              status: "synced",
              lastSyncedAt: now,
              conflict: null,
              error: null,
              ...recordBackupSuccess(now),
            });
          } else {
            setState({
              status: "pending",
              lastSyncedAt: now,
              conflict: null,
              ...recordBackupSuccess(now),
            });
            schedule();
          }
          return true;
        }
        if (
          remote.envelope &&
          !flushOptions.force &&
          isRemoteDivergent(remote.envelope, meta.baseUpdatedAt, device)
        ) {
          const conflict = {
            remote: remote.envelope,
            baseUpdatedAt: meta.baseUpdatedAt,
          };
          setState({ status: "conflict", conflict });
          options.onConflict?.(conflict);
          return false;
        }
        // Arquivos primeiro, indice (data.json) depois: o indice novo
        // nunca aponta para arquivo que ainda nao subiu. Conteudo
        // igual reaproveita a referencia (nao re-sobe wallpaper igual).
        const assets = await syncAssets(remote.envelope?.assets ?? []);
        const envelope: StoicDataEnvelope<T> = {
          version: 1,
          updatedAt: nextStoicDataUpdatedAt(
            Date.now(),
            meta.baseUpdatedAt,
            remote.envelope?.updatedAt,
          ),
          deviceId: device,
          data,
          ...(assets.refs.length > 0 ? { assets: assets.refs } : {}),
        };
        const newId = await upload(JSON.stringify(envelope));
        // Um data.json so: apaga os antigos (best effort; se sobrar
        // algum, o load pega o updatedAt mais novo e o proximo save limpa).
        // Assets substituidos/removidos idem, so depois do indice novo.
        const keepFileIds = new Set([
          newId,
          ...assets.refs.map((ref) => ref.fileId),
        ]);
        await Promise.all(
          [...remote.fileIds, ...assets.deleteFileIds]
            .filter((id) => !keepFileIds.has(id))
            .map((id) => deletePermanently(id)),
        );
        const now = new Date().toISOString();
        await writeMeta(username, {
          baseUpdatedAt: envelope.updatedAt,
          lastSyncedAt: now,
        });
        if (pendingVersion === versionAtStart) {
          await clearPending();
          setState({
            status: "synced",
            lastSyncedAt: now,
            conflict: null,
            error: null,
            ...recordBackupSuccess(now),
          });
        } else {
          // Alterou durante o upload: continua pendente e reagenda.
          setState({
            status: "pending",
            lastSyncedAt: now,
            conflict: null,
            ...recordBackupSuccess(now),
          });
          schedule();
        }
        return true;
      } catch (err) {
        setState({
          status: "error",
          error: err instanceof Error ? err.message : "Erro ao sincronizar.",
          ...recordBackupFailure(err),
        });
        return false;
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  }

  async function load(): Promise<StoicDataLoadResult<T>> {
    try {
      const token = await client.getToken();
      if (!token) {
        setState({ status: "signed-out" });
        return { kind: "signed-out" };
      }
      const username = (await client.getUsername()) ?? "session";
      const [meta, device, remote] = await Promise.all([
        readMeta(username),
        deviceId(),
        fetchRemote(),
      ]);
      if (meta.lastSyncedAt && !state.lastSyncedAt) {
        setState({ lastSyncedAt: meta.lastSyncedAt });
      }
      let kind = decideStoicDataLoad(
        remote.envelope,
        meta.baseUpdatedAt,
        device,
      );
      if (
        remote.envelope &&
        kind === "remote-newer" &&
        options.getData &&
        !options.getAssets
      ) {
        const localData = await Promise.resolve(options.getData()).catch(
          () => undefined,
        );
        if (
          localData !== undefined &&
          stoicDataEqual(remote.envelope.data, localData)
        ) {
          // Outro aparelho subiu, mas o conteudo e o mesmo daqui:
          // nao e conflito. Adota como base sem perguntar nada.
          const now = new Date().toISOString();
          await writeMeta(username, {
            baseUpdatedAt: remote.envelope.updatedAt,
            lastSyncedAt: now,
          });
          await clearPending();
          setState({
            status: "synced",
            lastSyncedAt: now,
            conflict: null,
            error: null,
            ...recordBackupSuccess(now),
          });
          kind = "up-to-date";
        }
      }
      if (!remote.envelope || kind === "empty") {
        if (!state.pendingSince) setState({ status: "idle" });
        return { kind: "empty" };
      }
      if (kind === "remote-newer" && isRemoteDivergent(remote.envelope, meta.baseUpdatedAt, device)) {
        const conflict = {
          remote: remote.envelope,
          baseUpdatedAt: meta.baseUpdatedAt,
        };
        const isNew =
          state.conflict?.remote.updatedAt !== remote.envelope.updatedAt;
        setState({ status: "conflict", conflict });
        if (isNew) options.onConflict?.(conflict);
        return { kind, envelope: remote.envelope };
      }
      if (kind === "up-to-date" && !state.pendingSince) {
        // Servidor alcancavel e nada pendente: nao esta falhando.
        const now = new Date().toISOString();
        setState({
          status: "synced",
          conflict: null,
          error: null,
          ...(state.failingSince ? recordBackupSuccess(now) : {}),
        });
      }
      return { kind, envelope: remote.envelope };
    } catch (err) {
      // Conferir falhou: so vira "backup falhando" se ha algo
      // pendente para subir (ou ja estava falhando). Sem pendente,
      // o backup salvo continua salvo e a linha mostra a hora dele.
      setState({
        status: "error",
        error: err instanceof Error ? err.message : "Erro ao sincronizar.",
        ...(state.pendingSince || state.failingSince
          ? recordBackupFailure(err)
          : {}),
      });
      return { kind: "empty" };
    }
  }

  async function resolveConflict(
    choice: "remote" | "local",
    data?: T,
  ): Promise<T | null> {
    const conflict = state.conflict;
    if (!conflict) return null;
    if (choice === "remote") {
      // Baixa e aplica os arquivos referenciados ANTES de aceitar o
      // indice: se falhar, o conflito continua aberto e nada se perde.
      if (options.applyAssets) {
        try {
          await options.applyAssets(await downloadAssets(conflict.remote));
        } catch (err) {
          setState({
            status: "error",
            error:
              err instanceof Error
                ? err.message
                : "Erro ao baixar os arquivos do outro aparelho.",
            ...recordBackupFailure(err),
          });
          return null;
        }
      }
      const username = (await client.getUsername()) ?? "session";
      const now = new Date().toISOString();
      await writeMeta(username, {
        baseUpdatedAt: conflict.remote.updatedAt,
        lastSyncedAt: now,
      });
      await clearPending();
      setState({
        status: "synced",
        lastSyncedAt: now,
        conflict: null,
        error: null,
        ...recordBackupSuccess(now),
      });
      return conflict.remote.data;
    }
    setState({ conflict: null });
    if (data !== undefined) {
      pendingData = data;
      hasPendingData = true;
      pendingVersion += 1;
    }
    await markPending();
    const localData = data ?? pendingData;
    const ok = await flush({ force: true });
    return ok ? (localData ?? null) : null;
  }

  async function refresh(): Promise<StoicDataState<T>> {
    const [token, username, pendingSince] = await Promise.all([
      client.getToken().catch(() => null),
      client.getUsername().catch(() => null),
      AsyncStorage.getItem(pendingKey).catch(() => null),
    ]);
    if (!token) {
      setState({ status: "signed-out", pendingSince });
      return state;
    }
    const meta = await readMeta(username ?? "session");
    await loadBackupRecord();
    setState({
      pendingSince,
      lastSyncedAt: meta.lastSyncedAt ?? backupRecord.lastSuccessAt,
      failingSince: backupRecord.failingSince,
      failureReason: backupRecord.failureReason,
      status: state.conflict
        ? "conflict"
        : backupRecord.failingSince
          ? "error"
          : pendingSince
            ? "pending"
            : meta.lastSyncedAt || backupRecord.lastSuccessAt
              ? "synced"
              : "idle",
    });
    return state;
  }

  // Backup automatico: cada alteracao sobe apos o debounce (save).
  // Se ficar pendente (rede fora, app aberto por muito tempo), a
  // garantia e de hora em hora: tenta de novo a cada hora ate subir,
  // sem esperar um dia. Conflito nunca e resolvido sozinho.
  const hourlyTimer = setInterval(() => {
    if (!state.pendingSince || state.conflict) return;
    void flush();
  }, HOUR_MS);

  async function retryBackup(): Promise<boolean> {
    const action = stoicBackupRetryAction({
      status: state.status,
      lastSyncedAt: state.lastSyncedAt,
      pendingSince: state.pendingSince,
      failingSince: state.failingSince,
      failureReason: state.failureReason,
      hasConflict: state.conflict !== null,
    });
    if (action === "none") return false;
    if (action === "flush") return flush();
    const result = await load();
    if (result.kind === "signed-out") return false;
    if (state.conflict) return false;
    if (state.pendingSince || options.getData) return flush();
    return state.status !== "error";
  }

  const api: StoicData<T> = {
    save,
    load,
    check: load,
    flush,
    retryBackup,
    resolveConflict,
    downloadAssets,
    refresh,
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    resetSession: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      hasPendingData = false;
      pendingData = undefined;
      setState({ status: "signed-out", conflict: null, error: null });
    },
    dispose: () => {
      if (timer) clearTimeout(timer);
      clearInterval(hourlyTimer);
      listeners.clear();
      if (dataRegistry.get(appId) === (api as StoicData<unknown>)) {
        dataRegistry.delete(appId);
        registryListeners.forEach((listener) => listener());
      }
    },
  };
  dataRegistry.set(appId, api as StoicData<unknown>);
  registryListeners.forEach((listener) => listener());
  return api;
}
