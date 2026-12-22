import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Pedido do Caio (2026-12-22): aba Configuracoes dentro do popup
// do menu, com idioma, tema e reset movidos para dentro dela
// (sem duplicar no menu principal) e popup de idiomas aberto
// pelo botao do idioma atual.
const index = readFileSync(
  new URL("../src/app/index.tsx", import.meta.url), "utf8");
const i18n = readFileSync(
  new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");

const menuBlock = index.slice(
  index.indexOf('visible={modal === "menu"}'),
  index.indexOf("Modal: resetar o Cash Commit"));
const mainView = menuBlock.slice(
  menuBlock.indexOf('menuView === "main"'),
  menuBlock.indexOf(') : (', menuBlock.indexOf('menuView === "main"')));
const settingsView = menuBlock.slice(
  menuBlock.indexOf(') : (', menuBlock.indexOf('menuView === "main"')),
  menuBlock.indexOf("Popup de idiomas"));

test("menu principal limpo: contas, categorias, configuracoes, STOIC", () => {
  for (const kept of [
    "{t.walletsManage}", "{t.categoriesManage}",
    "{t.settings}", "STOIC Profile",
    'setMenuView("settings")',
  ]) {
    assert.ok(mainView.includes(kept), `menu principal sem ${kept}`);
  }
  // Idioma, tema e reset sairam do principal, sem duplicar.
  for (const gone of ["{t.language}", "{t.theme}", "{t.reset}",
                      "languageOptions.map", "themeOptions.map"]) {
    assert.ok(!mainView.includes(gone), `duplicado no principal: ${gone}`);
  }
  // Abrir o menu sempre comeca no principal.
  assert.match(index, /setMenuView\("main"\);\s+setLanguageOpen\(false\);\s+setModal\("menu"\)/);
});

test("configuracoes contem idioma, tema e reset, com voltar", () => {
  for (const kept of [
    "{t.settings}", "{t.language}", "{t.theme}", "{t.reset}",
    'setMenuView("main")', "accessibilityLabel={t.back}",
    'setModal("reset")',
  ]) {
    assert.ok(settingsView.includes(kept), `configuracoes sem ${kept}`);
  }
  // Voltar espelha no hebraico RTL.
  assert.match(settingsView,
    /language === "he" \? "chevronRight" : "chevronLeft"/);
});

test("botao do idioma mostra o atual e abre popup com todos", () => {
  assert.match(settingsView, /onPress=\{\(\) => setLanguageOpen\(true\)\}/);
  assert.match(settingsView, /\{currentLanguageLabel\}/);
  assert.match(index, /languageOptions\.find\(\(option\) => option\.id === languagePreference\)/);
  const popup = menuBlock.slice(menuBlock.indexOf("Popup de idiomas"));
  assert.match(popup, /\{t\.chooseLanguage\}/);
  assert.match(popup, /languageOptions\.map/);
  // Selecionado marcado com check e estado acessivel.
  assert.match(popup, /name="check"/);
  assert.match(popup, /selected: languagePreference === option\.id/);
  // Tocar aplica na hora, salva (setPreference) e fecha o popup.
  assert.match(popup, /setPreference\(option\.id\);\s+setLanguageOpen\(false\);/);
  // Fechar sem trocar mantem: backdrop e X so fecham.
  assert.match(popup, /onPress=\{\(\) => setLanguageOpen\(false\)\}/);
  // Sistema + 7 nomes nativos continuam na lista.
  for (const label of ["Português", "English", "Español", "Deutsch",
                       "Italiano", "日本語", "עברית"]) {
    assert.ok(index.includes(`label: "${label}"`), label);
  }
  assert.match(index, /id: "system", label: t\.languageSystem/);
});

test("tema claro/escuro/sistema, preferencia manual estavel", () => {
  assert.match(index, /preference: themePreference/);
  assert.match(index, /setPreference: setThemePreference/);
  for (const id of ['"light"', '"dark"', '"system"']) {
    assert.ok(index.includes(`id: ${id}, label: t.theme`), id);
  }
  assert.match(settingsView, /setThemePreference\(option\.id\)/);
  assert.match(settingsView, /selected: themePreference === option\.id/);
});

test("reset continua protegido e volta para configuracoes", () => {
  const resetBlock = index.slice(
    index.indexOf("Modal: resetar o Cash Commit"),
    index.indexOf("STOIC Profile: mesma pagina"));
  assert.match(resetBlock, /handleExportBackup/);
  assert.match(resetBlock, /resetText\.trim\(\)\.toUpperCase\(\) !== "RESET" \|\| !resetAck/);
  assert.match(resetBlock, /onRequestClose=\{\(\) => setModal\("menu"\)\}/);
  assert.match(resetBlock, /onPress=\{\(\) => setModal\("menu"\)\}/);
});

test("icones centrados nos dois eixos e textos nos 7 idiomas", () => {
  for (const style of ["iconCenterBox", "settingsRow", "languageBackdrop"]) {
    const block = index.slice(index.indexOf(`${style}: {`));
    const body = block.slice(0, block.indexOf("},"));
    assert.match(body, /alignItems: "center"/, style);
    assert.match(body, /justifyContent: "(center|space-between)"/, style);
  }
  assert.match(index, /iconCenterBox: \{\s+width: 44,\s+height: 44,/);
  for (const key of ["settings", "back", "themeSystem", "chooseLanguage"]) {
    const count = (i18n.match(new RegExp(`^\\s+${key}:`, "gm")) || []).length;
    assert.equal(count, 7, `${key} em ${count} idiomas`);
  }
});
