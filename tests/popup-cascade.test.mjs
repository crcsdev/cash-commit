import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cascadeChildLayout,
  cascadeLeft,
  cascadeTop,
  visibleAreaAboveKeyboard,
} from "../src/lib/popupCascade.ts";

// Cascata do piloto HIDRATE.SE: filho ~10% para a esquerda, neto
// volta para a base, bisneto para a esquerda de novo.
test("cascadeLeft alterna o lado conforme a profundidade", () => {
  const base = 100;
  const width = 400;
  const windowWidth = 600;
  assert.equal(cascadeLeft(base, width, windowWidth, 0), 100);
  assert.equal(cascadeLeft(base, width, windowWidth, 1), 60);
  assert.equal(cascadeLeft(base, width, windowWidth, 2), 100);
  assert.equal(cascadeLeft(base, width, windowWidth, 3), 60);
});

test("cascadeLeft nunca sai da janela", () => {
  // Card quase da largura da janela: desloca so ate a margem de 8.
  assert.equal(cascadeLeft(16, 368, 400, 1), 8);
  assert.equal(cascadeLeft(16, 368, 400, 2), 16);
});

test("cascadeTop alinha com o topo medido do botao, sem teto", () => {
  assert.equal(cascadeTop(432), 432);
  assert.equal(cascadeTop(0), 0);
  assert.equal(cascadeTop(-5), 0);
});

test("cascadeChildLayout: filho deslocado, topo no botao, rola por dentro", () => {
  const layout = cascadeChildLayout({
    windowWidth: 800,
    windowHeight: 900,
    maxWidth: 520,
    depth: 1,
    anchorTop: 500,
  });
  assert.equal(layout.width, 520);
  // Base centralizada (140) menos 10% de 520 (52).
  assert.equal(layout.left, 88);
  assert.equal(layout.top, 500);
  assert.equal(layout.maxHeight, 900 - 500 - 16);
});

test("cascadeChildLayout com teclado: so o filho sobe/encolhe", () => {
  const layout = cascadeChildLayout({
    windowWidth: 400,
    windowHeight: 800,
    maxWidth: 520,
    depth: 1,
    anchorTop: 500,
    visibleHeight: 450,
  });
  assert.equal(layout.top, 8);
  assert.equal(layout.maxHeight, 450 - 16);
});

test("visibleAreaAboveKeyboard detecta pela altura cheia (PWA iOS)", () => {
  // PWA instalado: innerHeight encolhe junto; a baseline salva.
  const area = visibleAreaAboveKeyboard(800, 450, 0, 450);
  assert.deepEqual(area, { top: 0, height: 450, fullHeight: 800 });
  assert.equal(visibleAreaAboveKeyboard(800, 800, 0, 800), null);
});
