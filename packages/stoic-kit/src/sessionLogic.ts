// Logica pura da sessao longa renovavel (refresh-v1), sem rede nem
// AsyncStorage, para dar para testar sozinha (test-session-refresh).
//
// Contrato do servidor: login/cadastro/troca de chave/reset do cartao
// com sessionMode "refresh-v1" devolvem token de acesso curto (1h) +
// refreshToken longo (365 dias deslizante) + accessExpiresAt /
// refreshExpiresAt. POST /auth/session/refresh { refreshToken }
// rotaciona os dois; POST /auth/session/upgrade (autenticado) migra
// um token legado valido; POST /auth/session/logout { refreshToken }
// revoga no servidor.
//
// O refresh mora numa chave derivada da chave de token de CADA app
// (ex.: "@hidrate/stoic_token" -> "@hidrate/stoic_token:refresh-v1"):
// apps diferentes no mesmo aparelho nunca dividem nem apagam a
// sessao um do outro, e o app STOIC e o kit (mesma chave de token)
// dividem a mesma sessao de proposito.

export const SESSION_MODE = "refresh-v1";

/** Renova um pouco antes de vencer, para a chamada nao nascer morta
 *  (e um pedaco de upload grande nao comecar com token no fim). */
export const SESSION_RENEW_MARGIN_MS = 5 * 60 * 1000;

export type StoredSession = {
  refreshToken: string;
  /** Vencimento do token de acesso, em ms desde a epoch (null =
   *  servidor nao informou; renova na proxima chamada). */
  accessExpiresAt: number | null;
  refreshExpiresAt: number | null;
};

export type SessionPayload = {
  token?: string;
  refreshToken?: string;
  accessExpiresAt?: string | number | null;
  refreshExpiresAt?: string | number | null;
};

export function refreshStorageKey(tokenKey: string): string {
  return `${tokenKey}:${SESSION_MODE}`;
}

/** Aceita ISO, epoch em segundos ou em ms; devolve ms ou null. */
export function parseExpiryMs(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value < 1e12 ? Math.round(value * 1000) : Math.round(value);
  }
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0 && /^[0-9.]+$/.test(value.trim())) {
    return numeric < 1e12 ? Math.round(numeric * 1000) : Math.round(numeric);
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function sessionRecordFromPayload(
  payload: SessionPayload,
): StoredSession | null {
  if (!payload.refreshToken) return null;
  return {
    refreshToken: payload.refreshToken,
    accessExpiresAt: parseExpiryMs(payload.accessExpiresAt),
    refreshExpiresAt: parseExpiryMs(payload.refreshExpiresAt),
  };
}

export function parseStoredSession(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoredSession>;
    if (!data || typeof data.refreshToken !== "string" || !data.refreshToken) {
      return null;
    }
    return {
      refreshToken: data.refreshToken,
      accessExpiresAt: parseExpiryMs(data.accessExpiresAt ?? null),
      refreshExpiresAt: parseExpiryMs(data.refreshExpiresAt ?? null),
    };
  } catch {
    return null;
  }
}

export type SessionAction = "none" | "ok" | "refresh" | "upgrade";

/** O que fazer antes de uma chamada autenticada. Sem token: nada.
 *  Com refresh: renova se o acesso venceu/esta vencendo (ou sem
 *  vencimento conhecido). Sem refresh: token legado, tenta upgrade. */
export function decideSessionAction(input: {
  hasToken: boolean;
  record: StoredSession | null;
  now: number;
  force?: boolean;
}): SessionAction {
  if (!input.hasToken) return "none";
  if (!input.record) return "upgrade";
  if (input.force) return "refresh";
  const expiresAt = input.record.accessExpiresAt;
  if (expiresAt === null) return "refresh";
  return expiresAt - input.now <= SESSION_RENEW_MARGIN_MS ? "refresh" : "ok";
}

/** O token de acesso ja venceu (nao so esta perto)? Decide se uma
 *  falha passageira de renovacao pode seguir com o token atual. */
export function accessAlreadyExpired(
  record: StoredSession | null,
  now: number,
): boolean {
  return record?.accessExpiresAt != null && record.accessExpiresAt <= now;
}

export type RenewalFailure = "dead" | "unsupported" | "transient";

/** Classifica a falha de refresh/upgrade: credencial recusada
 *  (400/401/403) = sessao morta, limpa e pede a chave; 404/405 =
 *  servidor antigo sem o endpoint (nao limpa so por isso); rede,
 *  429 e 5xx = passageiro, mantem a sessao e tenta depois. */
export function classifyRenewalFailure(
  status: number | null | undefined,
): RenewalFailure {
  if (status === 404 || status === 405) return "unsupported";
  if (status === 400 || status === 401 || status === 403) return "dead";
  return "transient";
}

/** Single-flight: chamadas paralelas dividem a MESMA promessa, para
 *  nunca reusar um refresh ja rotacionado; depois que termina, a
 *  proxima chamada comeca uma nova. */
export function singleFlight<T>(
  run: () => Promise<T>,
): () => Promise<T> {
  let inFlight: Promise<T> | null = null;
  return () => {
    if (!inFlight) {
      inFlight = run().finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  };
}
