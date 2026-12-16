// Pop-ups em cascata (piloto HIDRATE.SE, 16/12/2026): menus e
// submenus ficam TODOS abertos ao mesmo tempo, lateralizados. Cada
// filho abre deslocado ~10% da largura do card para o lado do pai,
// alternando a direcao conforme a profundidade (idas e voltas): o
// filho (depth 1) abre para a ESQUERDA do pai, o filho do filho
// (depth 2) volta para a DIREITA (posicao base), o proximo para a
// esquerda de novo. Assim cada nivel deixa uma faixa de ~10% do pai
// visivel ao lado, sem fechar o anterior e sem sair da janela.
//
// O topo do filho fica EXATAMENTE alinhado com o topo do botao/item
// que o abriu no pai, medido com measureInWindow (coordenadas da
// janela) -- nunca derivado do evento de toque (pageY mistura
// coordenadas do documento com as da janela e desalinhava).
// Sem teto de seguranca empurrando o filho para cima: se sobrar
// pouco espaco abaixo, o card fica mais baixo e rola por dentro
// (maxHeight), mas o topo nao sai do lugar.
//
// Com o teclado aberto, SO o pop-up acompanha o teclado (o fundo e
// o pai ficam parados): o filho sobe/encolhe para caber na area
// visivel acima do teclado, com o campo focado rolando dentro dele.

export const CASCADE_STEP_RATIO = 0.1;
export const CASCADE_GAP = 8;

export const cascadeLeft = (
  baseLeft: number,
  cardWidth: number,
  windowWidth: number,
  depth: number,
): number => {
  const step = Math.round(cardWidth * CASCADE_STEP_RATIO);
  const shifted = depth > 0 && depth % 2 === 1 ? baseLeft - step : baseLeft;
  const maxLeft = Math.max(0, windowWidth - cardWidth - CASCADE_GAP);
  const minLeft = Math.min(CASCADE_GAP, maxLeft);
  return Math.min(Math.max(minLeft, shifted), Math.max(minLeft, baseLeft));
};

export const cascadeTop = (anchorTop: number): number =>
  Math.max(0, anchorTop);

export interface CascadeChildLayout {
  width: number;
  left: number;
  top: number;
  maxHeight: number; // altura automatica, so o teto
}

// Filho da cascata sobre um pai centralizado (o molde de sheet
// destes apps): mesma largura do pai (maxWidth, com 16px de respiro
// de cada lado da janela), deslocado pela cascata e com o topo no
// botao que abriu. `visibleHeight` e a altura visivel acima do
// teclado (null = teclado fechado); com teclado, so o filho se move.
export const cascadeChildLayout = (options: {
  windowWidth: number;
  windowHeight: number;
  maxWidth: number;
  depth?: number;
  anchorTop?: number | null;
  visibleHeight?: number | null;
}): CascadeChildLayout => {
  const {
    windowWidth,
    windowHeight,
    maxWidth,
    depth = 1,
    anchorTop = null,
    visibleHeight = null,
  } = options;
  const width = Math.max(0, Math.min(maxWidth, windowWidth - 32));
  const baseLeft = Math.max(0, (windowWidth - width) / 2);
  const left = cascadeLeft(baseLeft, width, windowWidth, depth);
  if (visibleHeight != null && visibleHeight < windowHeight) {
    // Teclado aberto: o filho cabe na area visivel, sem ficar atras
    // do teclado nem cortado no topo.
    return {
      width,
      left,
      top: CASCADE_GAP,
      maxHeight: Math.max(0, visibleHeight - CASCADE_GAP * 2),
    };
  }
  const top = anchorTop != null ? cascadeTop(anchorTop) : 16;
  return {
    width,
    left,
    top,
    maxHeight: Math.max(0, windowHeight - top - 16),
  };
};

// Deteccao do teclado na web/PWA (mesma do piloto): no PWA instalado
// o iOS encolhe o innerHeight junto com o visualViewport, entao a
// referencia certa e a altura CHEIA conhecida (baseline), nao a
// diferenca innerHeight - visualViewport.height.
export interface VisibleArea {
  top: number; // offsetTop do visualViewport (deslocamento do iOS)
  height: number; // altura visivel acima do teclado
  fullHeight: number; // altura cheia, p/ posicionar em coords da janela
}

export const KEYBOARD_MIN_SHRINK = 80;

export const visibleAreaAboveKeyboard = (
  baselineHeight: number,
  innerHeight: number,
  offsetTop: number,
  height: number,
): VisibleArea | null => {
  const fullHeight = Math.max(baselineHeight, innerHeight, offsetTop + height);
  if (fullHeight - height <= KEYBOARD_MIN_SHRINK) return null;
  return { top: Math.max(0, offsetTop), height, fullHeight };
};

// Mede o topo (coordenadas da janela) do botao que abre o filho e
// entrega para o handler; sem medida, entrega null (fallback).
export type MeasurableNode = {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
} | null;

export const measureAnchorTop = (
  node: MeasurableNode,
  onMeasured: (anchorTop: number | null) => void,
): void => {
  if (!node) {
    onMeasured(null);
    return;
  }
  node.measureInWindow((_x, y, _width, height) => {
    onMeasured(height ? y : null);
  });
};
