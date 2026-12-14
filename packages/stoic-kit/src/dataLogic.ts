// Logica pura do sync JSON generico (sem React/storage/rede, testavel):
// envelope { version, updatedAt, deviceId, data }, mais novo vence, e
// divergencia (servidor mais novo que a base local, de outro aparelho)
// nunca e resolvida em silencio — vira conflito para o app decidir.

export type StoicDataEnvelope<T> = {
  version: 1;
  updatedAt: string; // ISO
  deviceId: string;
  data: T;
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
    return raw as StoicDataEnvelope<T>;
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
