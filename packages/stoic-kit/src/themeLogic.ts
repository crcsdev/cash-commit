// Regra pura do tema (sem React Native, testavel direto).
export type ThemeMode = "light" | "dark";
export type ThemePreference = "system" | ThemeMode;

/** Preferencia salva valida, ou null (sem escolha manual). */
export function parseThemePreference(
  saved: string | null | undefined,
): ThemePreference | null {
  return saved === "light" || saved === "dark" || saved === "system"
    ? saved
    : null;
}

/** Regra do tema, estavel: escolha manual vence sempre; o sistema
 * so decide quando nao ha escolha manual (ou ela e "system").
 * Entrar no app nunca alterna nem regrava a preferencia. */
export function resolveThemeMode(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
): ThemeMode {
  return preference === "system"
    ? systemScheme === "dark" ? "dark" : "light"
    : preference;
}
