// STOIC no Cash Commit (#4): entrada unica STOIC no menu abrindo
// a janela de tela cheia do kit (StoicWindow, molde HIDRATE.SE)
// com abas Conta/Amigos/Chat/Perfil/Feedback -- sem filho em
// cascata. Badge de nao lidas no botao menu, no item STOIC e na
// aba Chat; descricao/status abaixo do container e sync.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  mergeStoicMessages,
  totalStoicUnread,
} from "../packages/stoic-kit/src/chatLogic.ts";

const read = (path) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

test("kit sincronizado expoe StoicWindow com as 5 abas e badge", () => {
  const index = read("../packages/stoic-kit/src/index.ts");
  assert.match(index, /StoicWindow/);
  const win = read("../packages/stoic-kit/src/components/StoicWindow.tsx");
  const order = ['"conta"', '"amigos"', '"chat"', '"perfil"', '"feedback"'].map(
    (id) => win.indexOf(id),
  );
  assert.ok(order.every((pos) => pos >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(win, /<Modal/);
  assert.match(win, /useStoicChatUnread/);
  assert.match(win, /description/);
  assert.match(win, /statusText/);
  assert.match(win, /KeyboardAvoidingView/);
});

test("menu tem entrada unica STOIC com badge, sem cascata", () => {
  const screen = read("../src/app/index.tsx");
  // Badge no botao menu e no item STOIC.
  assert.equal((screen.match(/<UnreadBadge count=\{chatUnread\} \/>/g) || []).length, 2);
  assert.match(screen, /onPress=\{openStoic\}/);
  assert.doesNotMatch(screen, /cascade|StoicAccount|<StoicChat|stoicSections/);
  assert.doesNotMatch(screen, /pageY/);
  // Libs da cascata removidas.
  for (const rel of ["../src/lib/popupCascade.ts", "../src/lib/useKeyboardArea.ts"]) {
    assert.equal(existsSync(new URL(rel, import.meta.url)), false, rel);
  }
});

test("tela abre StoicWindow com sync, descricao, status e idioma", () => {
  const screen = read("../src/app/index.tsx");
  assert.match(screen, /<StoicWindow/);
  assert.match(screen, /visible=\{stoicOpen\}/);
  assert.match(screen, /language=\{language === "pt" \? "pt" : "en"\}/);
  assert.match(screen, /onSyncNow=\{handleSyncNow\}/);
  assert.match(screen, /description=\{t\.stoicDescription\}/);
  assert.match(screen, /statusText=\{syncLabel\}/);
  assert.match(screen, /onUnreadChange=\{setChatUnread\}/);
  assert.match(screen, /useStoicChatUnread\(\)/);
  assert.match(screen, /setChatUnread\(polledChatUnread\)/);
  // Modals da tela: commit + menu; o da janela mora no kit.
  assert.equal((screen.match(/<Modal/g) || []).length, 2);
  const i18n = read("../src/lib/i18n.tsx");
  assert.match(i18n, /chatUnread: "\{count\} mensagens não lidas"/);
  assert.match(i18n, /chatUnread: "\{count\} unread messages"/);
  assert.match(i18n, /stoicDescription:/);
});

test("total de nao lidas soma as conversas (badge)", () => {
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
