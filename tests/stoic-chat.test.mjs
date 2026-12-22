// STOIC Profile no Cash Commit: mesma pagina do HIDRATE.SE e do
// CALC -- saldo LSSRT no topo, perfil do kit (foto/nome/status,
// excluir conta), sincronizar, sair e Feedback no fim. Fora da
// conta: entrar/criar com a chave + Feedback. Sem janela de
// abas Conta/Amigos/Chat.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  mergeStoicMessages,
  totalStoicUnread,
} from "../packages/stoic-kit/src/chatLogic.ts";

const read = (path) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

test("kit sincronizado expoe perfil, conta e feedback atuais", () => {
  const index = read("../packages/stoic-kit/src/index.ts");
  assert.match(index, /StoicProfile/);
  assert.match(index, /StoicAccount/);
  assert.match(index, /StoicFeedback/);
  const profile = read("../packages/stoic-kit/src/components/StoicProfile.tsx");
  assert.match(profile, /showDelete/);
});

test("menu tem entrada unica STOIC Profile, sem cascata", () => {
  const screen = read("../src/app/index.tsx");
  assert.match(screen, /onPress=\{openStoic\}/);
  assert.match(screen, />STOIC Profile</);
  assert.doesNotMatch(screen, /StoicWindow|useStoicChatUnread|cascade/);
  for (const rel of ["../src/lib/popupCascade.ts", "../src/lib/useKeyboardArea.ts"]) {
    assert.equal(existsSync(new URL(rel, import.meta.url)), false, rel);
  }
});

test("pagina de perfil na ordem saldo, perfil, sync, sair, feedback", () => {
  const screen = read("../src/app/index.tsx");
  const balance = screen.indexOf("t.balanceLssrt");
  const profile = screen.indexOf("<StoicProfile />");
  const sync = screen.indexOf("t.syncNow", profile);
  const signOut = screen.indexOf("t.signOut", sync);
  const feedback = screen.indexOf("<StoicFeedback />", signOut);
  assert.ok(balance > 0 && profile > balance);
  assert.ok(sync > profile && signOut > sync && feedback > signOut);
  assert.match(screen, /sections=\{\["conta", "feedback"\]\}/);
  assert.match(screen, /client\.getWallet\(\)/);
  assert.match(screen, /await logout\(\)/);
  const i18n = read("../src/lib/i18n.tsx");
  assert.equal((i18n.match(/balanceLssrt:/g) || []).length, 7);
  assert.equal((i18n.match(/signOut:/g) || []).length, 7);
});

test("total de nao lidas soma as conversas (kit)", () => {
  assert.equal(totalStoicUnread([]), 0);
  assert.equal(
    totalStoicUnread([{ unread: 2 }, { unread: 0 }, { unread: 3 }]),
    5,
  );
  const merged = mergeStoicMessages(
    [{ id: 1 }, { id: 3 }],
    [{ id: 2 }, { id: 3 }],
  );
  assert.deepEqual(merged.map((m) => m.id), [1, 2, 3]);
});
