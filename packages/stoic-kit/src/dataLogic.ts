// Logica pura do sync JSON generico (sem React/storage/rede, testavel):
// envelope { version, updatedAt, deviceId, data }, mais novo vence, e
// divergencia (servidor mais novo que a base local, de outro aparelho)
// nunca e resolvida em silencio — vira conflito para o app decidir.

export type StoicDataEnvelope<T> = {
  version: 1;
  updatedAt: string; // ISO
  deviceId: string;
  data: T;
  /** Arquivos referenciados pelo JSON (ver StoicDataAssetRef). */
  assets?: StoicDataAssetRef[];
};

export function parseStoicDataEnvelope<T>(
  text: string,
): StoicDataEnvelope<T> | null {
  try {
    const raw = JSON.parse(text) as Partial<StoicDataEnvelope<T>>;
    if (
      raw?.version !== 1 ||
      typeof raw.updatedAt !== "string" ||
      !Number.isFinite(Date.parse(raw.updatedAt)) ||
      typeof raw.deviceId !== "string" ||
      !("data" in raw)
    ) {
      return null;
    }
    const envelope = raw as StoicDataEnvelope<T>;
    const assets = parseStoicDataAssets(
      (raw as { assets?: unknown }).assets,
    );
    return assets.length > 0 ? { ...envelope, assets } : envelope;
  } catch {
    return null;
  }
}

/** Servidor tem algo que este aparelho nunca viu (base) e que veio de
 *  outro aparelho: sobrescrever apagaria a alteracao do outro lado. */
export function isRemoteDivergent<T>(
  remote: StoicDataEnvelope<T>,
  baseUpdatedAt: string | null,
  deviceId: string,
): boolean {
  if (remote.deviceId === deviceId) return false;
  if (!baseUpdatedAt) return true;
  return Date.parse(remote.updatedAt) > Date.parse(baseUpdatedAt);
}

export type StoicDataLoadKind =
  | "empty"
  | "up-to-date"
  | "remote-newer"
  | "local-newer";

export function decideStoicDataLoad<T>(
  remote: StoicDataEnvelope<T> | null,
  baseUpdatedAt: string | null,
  deviceId: string,
): StoicDataLoadKind {
  if (!remote) return "empty";
  if (isRemoteDivergent(remote, baseUpdatedAt, deviceId)) return "remote-newer";
  if (!baseUpdatedAt) return "remote-newer"; // nosso, mas base perdida
  const remoteMs = Date.parse(remote.updatedAt);
  const baseMs = Date.parse(baseUpdatedAt);
  if (remoteMs === baseMs) return "up-to-date";
  return remoteMs > baseMs ? "remote-newer" : "local-newer";
}

/** Igualdade profunda canonica de dados JSON: ordem das chaves e
 *  campos undefined nao contam. Conteudo igual ao do servidor nao e
 *  alteracao nova: nao pode virar conflito nem gerar outro upload
 *  (era o ping-pong entre aparelhos: carregar num, subir identico,
 *  o outro acusava "versao mais nova"). */
function stableStoicData(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStoicData(item ?? null)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStoicData(item)}`);
  return `{${entries.join(",")}}`;
}

export function stoicDataEqual(a: unknown, b: unknown): boolean {
  return stableStoicData(a) === stableStoicData(b);
}

/** updatedAt novo, sempre maior que os anteriores (relogio torto nao
 *  pode fazer uma versao nova parecer velha). */
export function nextStoicDataUpdatedAt(
  nowMs: number,
  ...previous: (string | null | undefined)[]
): string {
  let ms = nowMs;
  for (const value of previous) {
    if (value) ms = Math.max(ms, Date.parse(value) + 1);
  }
  return new Date(ms).toISOString();
}

// ----- Arquivos referenciados pelo JSON (assets) -----
// Padrao reutilizavel: o data.json e o INDICE; conteudo grande/binario
// (ex.: wallpaper) e arquivos de preferencia (ex.: tema) sobem como
// arquivos separados na mesma pasta do app (users/<id>/<app>/), e o
// envelope guarda a referencia (chave logica -> arquivo). Ao baixar o
// JSON de outro aparelho, o kit baixa os arquivos referenciados e o
// app aplica. Nome do arquivo leva o hash do conteudo: conteudo igual
// nao sobe de novo, conteudo novo vira arquivo novo e o antigo e
// apagado depois que o indice novo esta no servidor.

export type StoicDataAssetRef = {
  /** Chave logica do app, ex.: "wallpaper", "theme". */
  key: string;
  fileName: string;
  fileId: string;
  mime: string;
  /** Hash do conteudo (ver stoicAssetHash), para nao re-subir igual. */
  hash: string;
  size: number;
};

const isAssetRef = (value: unknown): value is StoicDataAssetRef => {
  const ref = value as Partial<StoicDataAssetRef> | null;
  return Boolean(
    ref &&
      typeof ref.key === "string" && ref.key.length > 0 &&
      typeof ref.fileName === "string" && ref.fileName.length > 0 &&
      typeof ref.fileId === "string" && ref.fileId.length > 0 &&
      typeof ref.mime === "string" &&
      typeof ref.hash === "string" && ref.hash.length > 0 &&
      typeof ref.size === "number" && ref.size >= 0,
  );
};

/** Referencias validas do envelope (descarta lixo, 1 por chave). */
export function parseStoicDataAssets(
  value: unknown,
): StoicDataAssetRef[] {
  if (!Array.isArray(value)) return [];
  const byKey = new Map<string, StoicDataAssetRef>();
  for (const item of value) {
    if (isAssetRef(item)) byKey.set(item.key, item);
  }
  return [...byKey.values()];
}

/** Hash estavel do conteudo (base64 ou texto): dois FNV-1a de 32 bits
 *  com sementes diferentes + tamanho. Nao e seguranca, e dedup/nome. */
export function stoicAssetHash(content: string): string {
  const fnv = (seed: number) => {
    let hash = seed >>> 0;
    for (let i = 0; i < content.length; i++) {
      hash ^= content.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  };
  return `${fnv(0x811c9dc5)}${fnv(0x1000193)}-${content.length.toString(36)}`;
}

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/json": "json",
  "text/plain": "txt",
};

/** Nome do arquivo do asset na pasta do app: asset-<chave>-<hash>.<ext> */
export function stoicAssetFileName(
  key: string,
  hash: string,
  mime: string,
): string {
  const safeKey = key.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 40) || "asset";
  const ext = MIME_EXTENSIONS[mime] ?? "bin";
  return `asset-${safeKey}-${hash}.${ext}`;
}

export type StoicAssetPlan = {
  /** Referencias do servidor reaproveitadas (conteudo igual). */
  reuse: StoicDataAssetRef[];
  /** Chaves que precisam subir (novas ou conteudo mudou). */
  uploadKeys: string[];
  /** Arquivos antigos para apagar depois do indice novo subir. */
  deleteFileIds: string[];
};

/** Decide reaproveitar/subir/apagar comparando o que o app tem agora
 *  (chave -> hash, null = removido) com as referencias do servidor. */
export function planStoicAssetSync(
  local: Record<string, string | null>,
  remoteRefs: StoicDataAssetRef[],
): StoicAssetPlan {
  const remoteByKey = new Map(remoteRefs.map((ref) => [ref.key, ref]));
  const reuse: StoicDataAssetRef[] = [];
  const uploadKeys: string[] = [];
  const deleteFileIds: string[] = [];

  for (const [key, hash] of Object.entries(local)) {
    const remote = remoteByKey.get(key);
    if (hash === null) {
      if (remote) deleteFileIds.push(remote.fileId);
    } else if (remote && remote.hash === hash) {
      reuse.push(remote);
    } else {
      uploadKeys.push(key);
      if (remote) deleteFileIds.push(remote.fileId);
    }
    remoteByKey.delete(key);
  }
  // Chave que sumiu do app: arquivo antigo nao fica orfao.
  for (const remote of remoteByKey.values()) {
    deleteFileIds.push(remote.fileId);
  }
  return { reuse, uploadKeys, deleteFileIds };
}

/** "data:image/png;base64,abc" -> { mime, base64 } (null se nao for). */
export function parseDataUri(
  value: string,
): { mime: string; base64: string } | null {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(value.trim());
  if (!match) return null;
  return { mime: match[1], base64: match[2].replace(/\s/g, "") };
}

export const toDataUri = (mime: string, base64: string): string =>
  `data:${mime};base64,${base64}`;
