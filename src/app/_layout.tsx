import { useEffect } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoicProvider, useStoicTheme } from "stoic-kit";
import { I18nProvider, useI18n } from "../lib/i18n";
import { stoicConfig } from "../lib/stoic";
import { cashThemeColors } from "../lib/theme-colors";

function RootStack() {
  const { colors, isDark } = useStoicTheme();

  // Barra solida na cor do tema tambem ao trocar o tema com o app
  // aberto (web/PWA): theme-color + status-bar-style solido.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const color = colors.background;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", color);
    document
      .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
      ?.setAttribute("content", isDark ? "black" : "default");
  }, [colors.background, isDark]);

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </>
  );
}

function StoicShell() {
  const { language } = useI18n();
  return (
    <StoicProvider config={stoicConfig} language={language} themeColors={cashThemeColors}>
      <RootStack />
    </StoicProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      {/* Uma sessao STOIC para o app inteiro (perfil, feedback, tema
          monospace em cinzas suaves e o sync JSON das movimentacoes
          compartilham o mesmo provider), no idioma do app. */}
      <I18nProvider>
        <StoicShell />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
