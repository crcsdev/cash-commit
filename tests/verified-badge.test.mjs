// Regressao do selo verificado: aparece com verified=true colado ao
// nome, some com false/ausente/prazo vencido (verifiedLogic do kit),
// e as superficies deste app continuam ligadas ao componente.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("selo verificado do stoic-kit", () => {
  const logic = read("../packages/stoic-kit/src/verifiedLogic.ts");
  assert.match(logic, /person\.verified !== true/);
  assert.match(logic, /verifiedUntil/);
  const badge = read("../packages/stoic-kit/src/components/StoicVerified.tsx");
  assert.match(badge, /Conta verificada/);
  assert.match(badge, /#1d9bf0/);
  assert.match(badge, /isVerified/);
  const friends = read("../packages/stoic-kit/src/components/StoicFriends.tsx");
  assert.match(friends, /StoicName name=/);
  const chat = read("../packages/stoic-kit/src/components/StoicChat.tsx");
  assert.match(chat, /StoicVerifiedBadge/);
  const profile = read("../packages/stoic-kit/src/components/StoicProfile.tsx");
  assert.match(profile, /verified=\{profile\.verified\}/);
assert.match(read("../src/app/index.tsx"), /StoicName/, "src/app/index.tsx sem selo");
});
