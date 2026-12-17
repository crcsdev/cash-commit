// Tema do STOIC (pedido do Caio, 2026-12-13): fonte monospace em tudo,
// fundo branco/preto puro, fonte preta/branca, bordas da mesma cor da
// fonte. Segue o sistema por padrão; o usuário pode trocar manualmente
// e a escolha fica salva no aparelho (chave configurável por app).
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform, useColorScheme } from "react-native";
import { DEFAULT_STORAGE_KEYS } from "./config";

export const fontFamily = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
// Raio dos containers (botoes, campos, abas, cards, avatares). O padrao
// e 0 (quadrado, identidade do STOIC); um app hospedeiro com identidade
// arredondada passa a escala dele via StoicProvider themeRadius, e os
// containers do kit acompanham sem mudar o app STOIC.
export type StoicRadius = { sm: number; md: number; lg: number; xl: number; pill: number };
export const radius: StoicRadius = { sm: 0, md: 0, lg: 0, xl: 0, pill: 0 };
// Design simples (Material You): cantos bem arredondados, fonte do
// sistema e paleta tonal. O avancado e o visual historico acima.
export type DesignMode = "simple" | "advanced";
export const simpleRadius: StoicRadius = { sm: 12, md: 16, lg: 24, xl: 28, pill: 999 };
export const typography = { brand: 30, heading: 24, title: 20, body: 16, caption: 12 } as const;

const palettes = {
  light: {
    background: "#FFFFFF", surface: "#FFFFFF", surfaceSecondary: "#FFFFFF",
    text: "#000000", textSecondary: "#000000", border: "#000000",
    primary: "#000000", onPrimary: "#FFFFFF", danger: "#DC2626",
    overlay: "rgba(0, 0, 0, 0.45)",
  },
  dark: {
    background: "#000000", surface: "#000000", surfaceSecondary: "#000000",
    text: "#FFFFFF", textSecondary: "#FFFFFF", border: "#FFFFFF",
    primary: "#FFFFFF", onPrimary: "#000000", danger: "#F87171",
    overlay: "rgba(0, 0, 0, 0.65)",
  },
} as const;

export type ThemeColors = { [K in keyof typeof palettes.light]: string };
// Paleta propria do app hospedeiro (ex.: LSSRT branco/dourado). Sem
// isto, vale a identidade STOIC acima. Parcial: o que nao vier, herda.
export type StoicThemeColorsOverride = {
  light?: Partial<ThemeColors>;
  dark?: Partial<ThemeColors>;
};
const simplePalettes = {
  light: {
    background: "#F8F9FF", surface: "#FFFFFF", surfaceSecondary: "#E8DEF8",
    text: "#1D1B20", textSecondary: "#49454F", border: "#CAC4D0",
    primary: "#6750A4", onPrimary: "#FFFFFF", danger: "#BA1A1A",
    overlay: "rgba(29, 27, 32, 0.45)",
  },
  dark: {
    background: "#141218", surface: "#211F26", surfaceSecondary: "#36343B",
    text: "#E6E0E9", textSecondary: "#CAC4D0", border: "#49454F",
    primary: "#D0BCFF", onPrimary: "#381E72", danger: "#FFB4AB",
    overlay: "rgba(0, 0, 0, 0.65)",
  },
} as const;
export const stoicSimplePalettes = simplePalettes;

export type ThemeMode = keyof typeof palettes;
export type ThemePreference = "system" | ThemeMode;
export const themes = palettes;
export const stoicPalettes = palettes;

export type StoicThemeValue = {
  mode: ThemeMode;
  preference: ThemePreference;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: StoicRadius;
  typography: typeof typography;
  fontFamily: string | undefined;
  isDark: boolean;
  design: DesignMode;
  isSimple: boolean;
  setDesign: (design: DesignMode) => void;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<StoicThemeValue | null>(null);

export function StoicThemeProvider({
  storageKey = DEFAULT_STORAGE_KEYS.themePreference,
  radiusOverride,
  colorsOverride,
  fontFamilyOverride,
  designStorageKey = "@stoic/design_mode",
  children,
}: {
  storageKey?: string;
  radiusOverride?: Partial<StoicRadius>;
  colorsOverride?: StoicThemeColorsOverride;
  /** Fonte do app hospedeiro; null = fonte do sistema (sem monospace). */
  fontFamilyOverride?: string | null;
  /** Chave da escolha simples x avancado neste aparelho. */
  designStorageKey?: string;
  children: ReactNode;
}) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");
  // Padrao avancado: quem ja usa nao muda nada sem escolher. Conta
  // nova escolhe na criacao e a escolha fica salva aqui.
  const [design, setDesignState] = useState<DesignMode>("advanced");

  useEffect(() => {
    AsyncStorage.getItem(storageKey).then((saved) => {
      if (saved === "light" || saved === "dark" || saved === "system") {
        setPreferenceState(saved);
      }
    }).catch(() => {});
  }, [storageKey]);

  useEffect(() => {
    AsyncStorage.getItem(designStorageKey).then((saved) => {
      if (saved === "simple" || saved === "advanced") setDesignState(saved);
    }).catch(() => {});
  }, [designStorageKey]);

  const mode: ThemeMode =
    preference === "system"
      ? systemScheme === "dark" ? "dark" : "light"
      : preference;

  const mergedRadius = useMemo<StoicRadius>(
    () => ({ ...(design === "simple" ? simpleRadius : radius), ...radiusOverride }),
    [design, radiusOverride],
  );

  const mergedColors = useMemo<ThemeColors>(
    () => ({ ...(design === "simple" ? simplePalettes[mode] : palettes[mode]), ...colorsOverride?.[mode] }),
    [design, mode, colorsOverride],
  );

  const value = useMemo<StoicThemeValue>(() => ({
    mode,
    preference,
    colors: mergedColors,
    spacing, radius: mergedRadius, typography,
    fontFamily:
      fontFamilyOverride === null || design === "simple"
        ? undefined
        : fontFamilyOverride ?? fontFamily,
    isDark: mode === "dark",
    design,
    isSimple: design === "simple",
    setDesign: (next) => {
      setDesignState(next);
      AsyncStorage.setItem(designStorageKey, next).catch(() => {});
    },
    setPreference: (pref) => {
      setPreferenceState(pref);
      AsyncStorage.setItem(storageKey, pref).catch(() => {});
    },
    toggleTheme: () => {
      const next: ThemeMode = mode === "dark" ? "light" : "dark";
      setPreferenceState(next);
      AsyncStorage.setItem(storageKey, next).catch(() => {});
    },
  }), [mode, preference, storageKey, design, designStorageKey, mergedRadius, mergedColors, fontFamilyOverride]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Nome usado no app STOIC (re-exportado de lá para cá). */
export const ThemeProvider = StoicThemeProvider;

export function useStoicTheme(): StoicThemeValue {
  const ctx = useContext(ThemeContext);
  const systemScheme = useColorScheme();
  if (ctx) return ctx;
  // Fallback sem provider: segue o sistema
  const mode: ThemeMode = systemScheme === "dark" ? "dark" : "light";
  return {
    mode, preference: "system", colors: palettes[mode],
    spacing, radius, typography, fontFamily, isDark: mode === "dark",
    design: "advanced", isSimple: false, setDesign: () => {},
    setPreference: () => {}, toggleTheme: () => {},
  };
}

/** Nome usado no app STOIC. */
export const useTheme = useStoicTheme;
