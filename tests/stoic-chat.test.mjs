// STOIC Chat no Cash Commit (#2): item Chat no submenu STOIC
// abrindo como filho da cascata, badge de nao lidas no item Chat,
// no rotulo STOIC e no botao menu, altura util no filho logado e
// teclado so no filho (menu pai e fundo parados).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  mergeStoicMessages,
  totalStoicUnread,
} from "../packages/stoic-kit/src/chatLogic.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("kit sincronizado expoe StoicChat e useStoicChatUnread", () => {
  const index = read("../packages/stoic-kit/src/index.ts");
  assert.match(index, /StoicChat/);
  assert.match(index, /useStoicChatUnread/);
  const chat = read("../packages/stoic-kit/src/components/StoicChat.tsx");
  assert.match(chat, /signedOutContent/);
  assert.match(chat, /onUnreadChange/);
});

test("submenu STOIC tem Chat entre Amigos e Perfil, com badge", () => {
  const screen = read("../src/app/index.tsx");
  const order = ['"conta"', '"amigos"', '"chat"', '"perfil"', '"feedback"'].map(
    (id) => screen.indexOf(`{ id: ${id}`),
  );
  assert.ok(order.every((pos) => pos >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // Badge no botao menu, no rotulo STOIC e no item Chat.
  assert.equal((screen.match(/<UnreadBadge count=\{chatUnread\} \/>/g) || []).length, 3);
  assert.match(screen, /section\.id === "chat"/);
  // Filho da cascata continua medindo o topo do item (sem pageY).
  assert.match(screen, /measureAnchorTop\(sectionButtonRefs/);
  assert.doesNotMatch(screen, /pageY/);
});

test("filho do Chat: altura cheia logado, conta deslogado, idioma do app", () => {
  const screen = read("../src/app/index.tsx");
  assert.match(screen, /<StoicChat/);
  assert.match(screen, /language=\{language\}/);
  assert.match(screen, /signedOutContent=/);
  assert.match(screen, /onUnreadChange=\{setChatUnread\}/);
  assert.match(screen, /const chatFillHeight = isChat && signedIn/);
  assert.match(screen, /height: childLayout\.maxHeight/);
  // Um Modal para a cascata inteira (+ o do commit): nada empilhado.
  assert.equal((screen.match(/<Modal/g) || []).length, 2);
  const i18n = read("../src/lib/i18n.tsx");
  assert.match(i18n, /chatUnread: "\{count\} mensagens não lidas"/);
  assert.match(i18n, /chatUnread: "\{count\} unread messages"/);
});

test("teclado so no filho da cascata; badge conta por polling + chat aberto", () => {
  const screen = read("../src/app/index.tsx");
  assert.match(screen, /useKeyboardArea\(isStoicSection\)/);
  assert.match(screen, /modal === "chat"/);
  assert.match(screen, /useStoicChatUnread\(\)/);
  assert.match(screen, /setChatUnread\(polledChatUnread\)/);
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
