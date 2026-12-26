import assert from "node:assert/strict";
import { test } from "node:test";
import {
    classifyStoicBackupError,
    deriveStoicBackupDisplay,
    parseStoicBackupStatusRecord,
    stoicBackupRetryAction,
    stoicBackupStatusOnFailure,
    stoicBackupStatusOnSuccess,
} from "../packages/stoic-kit/src/backupStatusLogic.ts";

// Trava contra backup recusado em silencio: o perfil sempre mostra
// salvo as HH:MM ou falhando desde DD/MM com motivo e retry.

const base = {
    status: "idle",
    lastSyncedAt: null,
    pendingSince: null,
    failingSince: null,
    failureReason: null,
    hasConflict: false,
};

test("ok: sucesso guarda a hora e limpa a falha", () => {
    const failing = stoicBackupStatusOnFailure(
        { lastSuccessAt: "2026-12-20T10:00:00.000Z", failingSince: null, failureReason: null },
        Object.assign(new Error("Upload falhou (403)"), { status: 403 }),
        "2026-12-21T09:00:00.000Z",
    );
    const ok = stoicBackupStatusOnSuccess(failing, "2026-12-26T12:30:00.000Z");
    assert.deepEqual(ok, {
        lastSuccessAt: "2026-12-26T12:30:00.000Z",
        failingSince: null,
        failureReason: null,
    });
    assert.equal(
        deriveStoicBackupDisplay({ ...base, status: "synced", lastSyncedAt: ok.lastSuccessAt }),
        "ok",
    );
});

test("falha: inicio nao reinicia nas recusas seguintes e motivo e simples", () => {
    let record = { lastSuccessAt: null, failingSince: null, failureReason: null };
    record = stoicBackupStatusOnFailure(record, new TypeError("Failed to fetch"), "2026-12-24T08:00:00.000Z");
    assert.equal(record.failingSince, "2026-12-24T08:00:00.000Z");
    assert.equal(record.failureReason, "offline");
    record = stoicBackupStatusOnFailure(
        record,
        Object.assign(new Error("quota exceeded"), { status: 413 }),
        "2026-12-26T08:00:00.000Z",
    );
    assert.equal(record.failingSince, "2026-12-24T08:00:00.000Z");
    assert.equal(record.failureReason, "quota");
    assert.equal(
        deriveStoicBackupDisplay({ ...base, status: "error", failingSince: record.failingSince, failureReason: record.failureReason }),
        "failing",
    );
});

test("motivos: sem conexao, cota cheia, servidor recusou", () => {
    assert.equal(classifyStoicBackupError(new Error("Network request failed")), "offline");
    assert.equal(classifyStoicBackupError(Object.assign(new Error("x"), { status: 507 })), "rejected");
    assert.equal(classifyStoicBackupError(new Error("Cota de armazenamento cheia")), "quota");
    assert.equal(classifyStoicBackupError(new Error("???")), "unknown");
});

test("retry: pendente sobe, sem pendente confere, conflito nunca sozinho", () => {
    assert.equal(
        stoicBackupRetryAction({ ...base, status: "error", pendingSince: "2026-12-26T08:00:00.000Z", failingSince: "2026-12-24T08:00:00.000Z" }),
        "flush",
    );
    assert.equal(stoicBackupRetryAction({ ...base, status: "idle" }), "check");
    assert.equal(
        stoicBackupRetryAction({ ...base, status: "conflict", hasConflict: true, pendingSince: "2026-12-26T08:00:00.000Z" }),
        "none",
    );
    assert.equal(stoicBackupRetryAction({ ...base, status: "saving" }), "none");
});

test("nunca silencio: logado sem backup mostra 'never', conflito mostra conflito", () => {
    assert.equal(deriveStoicBackupDisplay(base), "never");
    assert.equal(deriveStoicBackupDisplay({ ...base, status: "pending", pendingSince: "2026-12-26T08:00:00.000Z" }), "pending");
    assert.equal(deriveStoicBackupDisplay({ ...base, status: "saving" }), "saving");
    assert.equal(deriveStoicBackupDisplay({ ...base, hasConflict: true, lastSyncedAt: "2026-12-20T10:00:00.000Z" }), "conflict");
});

test("registro persistido: parse tolera lixo e guarda so o valido", () => {
    assert.deepEqual(parseStoicBackupStatusRecord(null), {
        lastSuccessAt: null, failingSince: null, failureReason: null,
    });
    assert.deepEqual(parseStoicBackupStatusRecord("nao-json"), {
        lastSuccessAt: null, failingSince: null, failureReason: null,
    });
    const ok = parseStoicBackupStatusRecord(JSON.stringify({
        lastSuccessAt: "2026-12-26T12:30:00.000Z",
        failingSince: "ontem",
        failureReason: "offline",
    }));
    assert.equal(ok.lastSuccessAt, "2026-12-26T12:30:00.000Z");
    assert.equal(ok.failingSince, null);
    assert.equal(ok.failureReason, "offline");
});
