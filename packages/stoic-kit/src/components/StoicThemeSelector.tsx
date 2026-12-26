// Seletor de tema do kit em 3 opcoes: claro, escuro ou aparelho
// (segue o sistema na hora, via useColorScheme do provider).
// A escolha manual vence sempre e fica salva so neste aparelho
// (setPreference do StoicThemeProvider); nada aqui sincroniza.
// Quem ja tinha claro/escuro salvo continua com ele; quem nunca
// escolheu nasce em "aparelho" (padrao do provider).
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { kitTranslate, type StoicLanguage } from "../i18n";
import { useStoicTheme, type ThemePreference } from "../theme";

const OPTIONS: { id: ThemePreference; labelKey: string }[] = [
  { id: "light", labelKey: "Claro" },
  { id: "dark", labelKey: "Escuro" },
  { id: "system", labelKey: "Aparelho" },
];

export function StoicThemeSelector({
  language = "pt",
  style,
}: {
  /** Idioma dos rotulos (7 idiomas do kit). Padrao portugues. */
  language?: StoicLanguage;
  style?: ViewStyle;
}) {
  const { colors, fontFamily, radius, preference, setPreference } =
    useStoicTheme();
  const t = (pt: string) => kitTranslate(language, pt);
  return (
    <View
      style={[
        styles.selector,
        { borderColor: colors.border, borderRadius: radius.md },
        style,
      ]}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("Tema")}
    >
      {OPTIONS.map((option) => {
        const active = preference === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(option.labelKey)}
            onPress={() => setPreference(option.id)}
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: active ? colors.primary : colors.background,
                borderRadius: radius.pill,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={{
                color: active ? colors.onPrimary : colors.text,
                fontFamily,
              }}
            >
              {t(option.labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 2,
    alignSelf: "center",
  },
  option: { paddingHorizontal: 10, paddingVertical: 6, minHeight: 32, justifyContent: "center" },
});
