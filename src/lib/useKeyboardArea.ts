import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import {
  visibleAreaAboveKeyboard,
  type VisibleArea,
} from "./popupCascade";

// Area visivel acima do teclado (web/PWA + nativo), ou null com o
// teclado fechado -- mesmo hook do piloto HIDRATE.SE. Quem usa (o
// pop-up filho da cascata) encolhe para essa area e o campo focado
// rola para dentro dela; o fundo e o pop-up pai ficam parados.
//
// Web/PWA: a referencia e a altura CHEIA (baseline compartilhada
// entre instancias: maior visualViewport visto sem campo focado).
// No PWA instalado o innerHeight encolhe junto com o teclado, entao
// comparar innerHeight x visualViewport nao detecta nada. No
// standalone, a tela fisica (screen) tambem entra como referencia.
let sharedBaseline = 0;
let sharedWidth = 0;

const focusedField = (): HTMLElement | null => {
  const el = document.activeElement as HTMLElement | null;
  return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")
    ? el
    : null;
};

// Rola o campo focado para dentro da parte visivel do seu container
// rolavel (o card do pop-up), sem rolar a pagina.
export const scrollFocusedFieldIntoView = (delay = 350) => {
  if (Platform.OS !== "web") return;
  window.setTimeout(() => {
    const el = focusedField();
    if (!el) return;
    let node = el.parentElement;
    while (node) {
      const style = window.getComputedStyle(node);
      if (
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight
      ) {
        const elRect = el.getBoundingClientRect();
        const boxRect = node.getBoundingClientRect();
        if (elRect.bottom > boxRect.bottom) {
          node.scrollTop += elRect.bottom - boxRect.bottom + 12;
        } else if (elRect.top < boxRect.top) {
          node.scrollTop -= boxRect.top - elRect.top + 12;
        }
        return;
      }
      node = node.parentElement;
    }
  }, delay);
};

const standaloneScreenHeight = (vvWidth: number, vvHeight: number): number => {
  try {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standalone =
      nav.standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches;
    if (!standalone) return 0;
    return vvWidth <= vvHeight
      ? Math.max(window.screen.width, window.screen.height)
      : Math.min(window.screen.width, window.screen.height);
  } catch {
    return 0;
  }
};

export const useKeyboardArea = (enabled = true): VisibleArea | null => {
  const [area, setArea] = useState<VisibleArea | null>(null);

  useEffect(() => {
    if (!enabled) {
      setArea(null);
      return;
    }
    if (Platform.OS !== "web") {
      const show = Keyboard.addListener("keyboardDidShow", (event) => {
        const { screenY, height } = event.endCoordinates;
        setArea({
          top: 0,
          height: Math.max(0, screenY),
          fullHeight: screenY + height,
        });
      });
      const hide = Keyboard.addListener("keyboardDidHide", () =>
        setArea(null),
      );
      return () => {
        show.remove();
        hide.remove();
      };
    }

    const vv = window.visualViewport;
    if (!vv) return;
    const timers: number[] = [];

    const update = () => {
      const focused = focusedField();
      if (Math.abs(vv.width - sharedWidth) > 1) {
        sharedWidth = vv.width;
        if (!focused) sharedBaseline = vv.height;
      }
      if (!focused) {
        sharedBaseline = vv.height;
        setArea(null);
        return;
      }
      sharedBaseline = Math.max(sharedBaseline, vv.height);
      const baseline = Math.max(
        sharedBaseline,
        standaloneScreenHeight(vv.width, vv.height),
      );
      const next = visibleAreaAboveKeyboard(
        baseline,
        window.innerHeight,
        vv.offsetTop,
        vv.height,
      );
      setArea(next);
      if (next) scrollFocusedFieldIntoView();
    };
    const updateSoon = () => {
      update();
      timers.push(window.setTimeout(update, 300));
      timers.push(window.setTimeout(update, 700));
    };

    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", updateSoon);
    document.addEventListener("focusout", updateSoon);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", updateSoon);
      document.removeEventListener("focusout", updateSoon);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [enabled]);

  return enabled ? area : null;
};
