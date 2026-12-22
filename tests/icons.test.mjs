import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Regra do Caio (2026-12-22): icones no lugar dos nomes das
// funcoes, sempre centrados horizontal e verticalmente dentro
// do botao, com rotulo acessivel/dica no idioma da tela.
const index = readFileSync(
  new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(
  new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

test("funcoes repetidas viraram icone desenhado, sem emoji", () => {
  for (const name of [
    "menu", "edit", "trash", "history", "plus", "close",
    "chevronLeft", "chevronRight", "chevronUp", "chevronDown",
    "archive", "unarchive", "sync", "signOut", "download",
    "settings", "check",
  ]) {
    assert.ok(index.includes(`"${name}"`), `icone ${name} ausente`);
    assert.ok(index.split(`"${name}"`).length - 1 >= 2, `icone ${name} nao usado`);
  }
  // Nomes de funcao nao aparecem mais como texto de botao.
  for (const gone of [
    "[ {t.menu} ]", "[ {t.edit} ]", "[ {t.history} ]", ">[x]<",
    "[ ^ ]", "[ v ]", "[ {t.close} ]", "[ &lt; ]", "[ &gt; ]",
    "{t.create}</Text>", "{t.syncNow}</Text>", "{t.signOut}</Text>",
    "{t.exportBackup}</Text>", "smallBtn", "deleteBtn", "plusBtnText",
  ]) {
    assert.ok(!index.includes(gone), `ainda existe: ${gone}`);
  }
  // Sem emoji como icone de interface no componente de icones.
  const component = index.slice(
    index.indexOf("type ActionIconName"),
    index.indexOf("export default function Index"));
  assert.doesNotMatch(component,
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
});

test("icone centrado nos dois eixos, toque confortavel", () => {
  for (const style of ["iconBtn", "iconBtnSmall", "iconBtnWide"]) {
    const block = index.slice(index.indexOf(`${style}: {`));
    const body = block.slice(0, block.indexOf("},"));
    assert.match(body, /alignItems: "center"/, style);
    assert.match(body, /justifyContent: "center"/, style);
  }
  assert.match(index, /iconBtn: \{\s+width: 44,\s+height: 44,/);
  assert.match(index, /iconBtnSmall: \{\s+width: 38,\s+height: 38,/);
  // Caixa fixa do desenho e centro interno do icone.
  assert.match(index, /width: 24,\s+height: 24,/);
  assert.match(index, /pointerEvents="none"/);
  // Feedback de toque continua, sem ficar pressionado.
  assert.match(index, /state\.pressed/);
  assert.match(index, /opacity: 0\.72/);
});

test("rotulo acessivel e dica com o nome da funcao", () => {
  for (const label of [
    "accessibilityLabel={t.menu}",
    "accessibilityLabel={t.previousMonth}",
    "accessibilityLabel={t.nextMonth}",
    "accessibilityLabel={t.newTransaction}",
    "accessibilityLabel={t.edit}",
    "accessibilityLabel={t.history}",
    "accessibilityLabel={t.delete}",
    "accessibilityLabel={t.close}",
    "accessibilityLabel={`${t.moveUp}:",
    "accessibilityLabel={`${t.moveDown}:",
    "accessibilityLabel={`${t.edit}:",
    "accessibilityLabel={`${t.create}:",
    "t.unarchive : t.archive",
    "accessibilityLabel={`${t.deleteCategory}:",
    "accessibilityLabel={`${t.deleteAccount}:",
    "accessibilityLabel={`${t.deleteMethod}:",
    "accessibilityLabel={t.exportBackup}",
    "accessibilityLabel={t.syncNow}",
    "accessibilityLabel={t.signOut}",
  ]) {
    assert.ok(index.includes(label), `rotulo ausente: ${label}`);
  }
  // Dica (title) no web vem do proprio rotulo acessivel.
  assert.match(index, /title: props\.accessibilityLabel/);
  // Chaves dos rotulos existem nos 7 idiomas.
  for (const key of [
    "menu", "edit", "delete", "history", "close", "moveUp",
    "settings", "back", "themeSystem", "chooseLanguage",
    "moveDown", "archive", "unarchive", "create", "syncNow",
    "signOut", "exportBackup", "previousMonth", "nextMonth",
    "newTransaction",
  ]) {
    const count = (i18n.match(new RegExp(`^\\s+${key}:`, "gm")) || []).length;
    assert.equal(count, 7, `${key} em ${count} idiomas`);
  }
});

test("texto fica onde e conteudo ou escolha", () => {
  // Salvar/cancelar/confirmar e destinos do menu continuam texto.
  for (const kept of [
    "t.save}", "{t.cancel}", "{t.confirmDelete}",
    "{t.walletsManage}", "{t.categoriesManage}", "{t.reset}",
    "{t.settings}",
    "STOIC Profile",
  ]) {
    assert.ok(index.includes(kept), `sumiu: ${kept}`);
  }
  // Chevrons de mes espelham no hebraico RTL.
  assert.match(index, /language === "he" \? "chevronRight" : "chevronLeft"/);
  assert.match(index, /language === "he" \? "chevronLeft" : "chevronRight"/);
});
