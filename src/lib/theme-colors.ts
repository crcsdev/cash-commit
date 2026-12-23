// Paleta propria do Cash Commit (pedido do Caio, 2026-12-23):
// identidade monocromatica, mas sem preto puro sobre branco puro.
// Tema claro em cinzas claros, tema escuro em cinzas suaves,
// texto sempre legivel. Vale para o app e para os containers do
// stoic-kit (perfil/feedback) via StoicProvider themeColors.
export const cashThemeColors = {
  light: {
    background: "#FAFAFA",
    surface: "#F1F1F1",
    surfaceSecondary: "#E7E7E7",
    text: "#2E2E2E",
    textSecondary: "#5C5C5C",
    border: "#9A9A9A",
    primary: "#6E6E6E",
    onPrimary: "#FFFFFF",
    danger: "#C62828",
    overlay: "rgba(46, 46, 46, 0.45)",
  },
  dark: {
    background: "#1B1B1B",
    surface: "#262626",
    surfaceSecondary: "#303030",
    text: "#E6E6E6",
    textSecondary: "#BDBDBD",
    border: "#7A7A7A",
    primary: "#B5B5B5",
    onPrimary: "#1B1B1B",
    danger: "#EF9A9A",
    overlay: "rgba(0, 0, 0, 0.6)",
  },
} as const;
