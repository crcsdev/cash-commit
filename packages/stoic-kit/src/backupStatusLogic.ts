// Status visivel do backup (trava contra backup recusado em
// silencio): logica pura, sem React nem rede, para a regressao
// rodar em node --test importando este arquivo direto.
//
// O registro persistido por app guarda o ultimo sucesso e o
// inicio da falha atual. Falha nova nao apaga o inicio da falha
// antiga: "falhando desde DD/MM" e desde a PRIMEIRA recusa sem
// sucesso no meio. Sucesso limpa a falha na hora.
export type StoicBackupFailureReason =
  | "offline" // sem conexao / rede fora
  | "quota" // cota cheia
  | "rejected" // servidor recusou (respondeu erro)
  | "unknown";

export type StoicBackupStatusRecord = {
  lastSuccessAt: string | null;
  failingSince: string | null;
  failureReason: StoicBackupFailureReason | null;
};

export const EMPTY_STOIC_BACKUP_STATUS: StoicBackupStatusRecord = {
  lastSuccessAt: null,
  failingSince: null,
  failureReason: null,
};

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function parseStoicBackupStatusRecord(
  raw: string | null | undefined,
): StoicBackupStatusRecord {
  if (!raw) return { ...EMPTY_STOIC_BACKUP_STATUS };
  try {
    const parsed = JSON.parse(raw) as Partial<StoicBackupStatusRecord>;
    const reason = parsed.failureReason;
    return {
      lastSuccessAt: isIsoDate(parsed.lastSuccessAt)
        ? parsed.lastSuccessAt
        : null,
      failingSince: isIsoDate(parsed.failingSince)
        ? parsed.failingSince
        : null,
      failureReason:
        reason === "offline" ||
        reason === "quota" ||
        reason === "rejected" ||
        reason === "unknown"
          ? reason
          : null,
    };
  } catch {
    return { ...EMPTY_STOIC_BACKUP_STATUS };
  }
}

/** Motivo simples da falha, para a pessoa entender sem jargao. */
export function classifyStoicBackupError(
  err: unknown,
): StoicBackupFailureReason {
  const status = (err as { status?: unknown })?.status;
  const code = String((err as { code?: unknown })?.code ?? "");
  const message = (
    err instanceof Error ? err.message : String(err ?? "")
  ).toLowerCase();
  if (
    status === 413 ||
    /quota|cota|storage.*(full|exceeded)|sem espaco|insufficient storage/.test(
      `${code} ${message}`,
    )
  ) {
    return "quota";
  }
  if (typeof status === "number" && status > 0) return "rejected";
  if (
    err instanceof TypeError ||
    /network|fetch|offline|sem conex|timed? ?out|abort|econn|enotfound|socket/.test(
      message,
    )
  ) {
    return "offline";
  }
  return "unknown";
}

export function stoicBackupStatusOnSuccess(
  _prev: StoicBackupStatusRecord,
  nowIso: string,
): StoicBackupStatusRecord {
  return { lastSuccessAt: nowIso, failingSince: null, failureReason: null };
}

export function stoicBackupStatusOnFailure(
  prev: StoicBackupStatusRecord,
  err: unknown,
  nowIso: string,
): StoicBackupStatusRecord {
  return {
    lastSuccessAt: prev.lastSuccessAt,
    // Mantem o inicio da falha: recusas seguidas nao reiniciam o relogio.
    failingSince: prev.failingSince ?? nowIso,
    failureReason: classifyStoicBackupError(err),
  };
}

export type StoicBackupDisplayKind =
  | "ok" // salvo (mostra hora)
  | "failing" // falhando desde DD/MM, com motivo e tentar de novo
  | "pending" // alteracao esperando subir
  | "saving" // subindo agora
  | "conflict" // versao mais nova de outro aparelho
  | "never"; // logado, mas nenhum backup salvo ainda neste aparelho

export type StoicBackupDisplayInput = {
  status: string;
  lastSyncedAt: string | null;
  pendingSince: string | null;
  failingSince: string | null;
  failureReason: StoicBackupFailureReason | null;
  hasConflict: boolean;
};

/** O que a linha de status mostra. Nunca silencio: todo estado
 *  logado cai num destes, inclusive "ainda nao salvou". */
export function deriveStoicBackupDisplay(
  input: StoicBackupDisplayInput,
): StoicBackupDisplayKind {
  if (input.hasConflict || input.status === "conflict") return "conflict";
  if (input.status === "saving") return "saving";
  if (input.failingSince) return "failing";
  if (input.pendingSince || input.status === "pending") return "pending";
  if (input.lastSyncedAt) return "ok";
  return "never";
}

/** O que o botao "Tentar de novo" faz: sobe o pendente; sem
 *  pendente, confere o servidor (e sobe se algo ficou para tras).
 *  Conflito nunca e resolvido pelo retry: quem decide e a pessoa. */
export function stoicBackupRetryAction(
  input: StoicBackupDisplayInput,
): "flush" | "check" | "none" {
  if (input.hasConflict || input.status === "conflict") return "none";
  if (input.status === "saving") return "none";
  return input.pendingSince ? "flush" : "check";
}
