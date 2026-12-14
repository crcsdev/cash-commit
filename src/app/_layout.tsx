import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoicProvider, useStoicTheme } from "stoic-kit";
import { I18nProvider } from "../lib/i18n";
import { stoicConfig } from "../lib/stoic";

function RootStack() {
  const { colors, isDark } = useStoicTheme();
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

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      {/* Uma sessao STOIC para o app inteiro (conta/amigos/perfil/
          feedback, tema monospace branco/preto e o sync JSON das
          movimentacoes compartilham o mesmo provider). */}
      <StoicProvider config={stoicConfig}>
        <I18nProvider>
          <RootStack />
        </I18nProvider>
      </StoicProvider>
    </SafeAreaProvider>
  );
}
