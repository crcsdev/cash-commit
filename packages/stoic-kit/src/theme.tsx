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
export const radius = { sm: 0, md: 0, lg: 0, xl: 0, pill: 0 } as const;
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
export type ThemeMode = keyof typeof palettes;
export type ThemePreference = "system" | ThemeMode;
export const themes = palettes;
export const stoicPalettes = palettes;

export type StoicThemeValue = {
  mode: ThemeMode;
  preference: ThemePreference;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  fontFamily: string | undefined;
  isDark: boolean;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<StoicThemeValue | null>(null);

export function StoicThemeProvider({
  storageKey = DEFAULT_STORAGE_KEYS.themePreference,
  children,
}: {
  storageKey?: string;
  children: ReactNode;
}) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    AsyncStorage.getItem(storageKey).then((saved) => {
      if (saved === "light" || saved === "dark" || saved === "system") {
        setPreferenceState(saved);
      }
    }).catch(() => {});
  }, [storageKey]);

  const mode: ThemeMode =
    preference === "system"
      ? systemScheme === "dark" ? "dark" : "light"
      : preference;

  const value = useMemo<StoicThemeValue>(() => ({
    mode,
    preference,
    colors: palettes[mode],
    spacing, radius, typography, fontFamily,
    isDark: mode === "dark",
    setPreference: (pref) => {
      setPreferenceState(pref);
      AsyncStorage.setItem(storageKey, pref).catch(() => {});
    },
    toggleTheme: () => {
      const next: ThemeMode = mode === "dark" ? "light" : "dark";
      setPreferenceState(next);
      AsyncStorage.setItem(storageKey, next).catch(() => {});
    },
  }), [mode, preference, storageKey]);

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
    setPreference: () => {}, toggleTheme: () => {},
  };
}

/** Nome usado no app STOIC. */
export const useTheme = useStoicTheme;
