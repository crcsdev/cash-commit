// Tela da conta STOIC pronta para qualquer app: criar conta com chave,
// entrar importando o arquivo de chave, sair, e (logado) as abas de
// amigos, perfil e feedback. Junção do LoginPage.tsx do app STOIC com a
// tela "Conta STOIC" do HIDRATE.SE.
//
// Sem senha: a conta é um arquivo de chave. Quem tem o arquivo entra;
// perdeu o arquivo, perdeu a conta. A chave privada nunca sai do aparelho.
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { isValidUsername, sanitizeUsername } from "../client";
import { pickKeyFile, saveKeyFile } from "../keyFile";
import { kitTranslate, kitTranslateMessage } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { StoicKeyFile } from "../types";
import { StoicButton } from "./StoicButton";
import { StoicFeedback } from "./StoicFeedback";
import { StoicFriends } from "./StoicFriends";
import { StoicProfile } from "./StoicProfile";
import { StoicTextField } from "./StoicTextField";
import { StoicVerifiedBadge } from "./StoicVerified";

export type StoicSection = "conta" | "amigos" | "perfil" | "feedback";

const SECTION_LABELS: Record<StoicSection, string> = {
  conta: "Conta",
  amigos: "Amigos",
  perfil: "Perfil",
  feedback: "Feedback",
};

export type StoicAccountProps = {
  /** Abas mostradas quando logado (padrão: todas). Fora da conta, só a
   *  aba "conta" aparece, junto do feedback se ele estiver na lista. */
  sections?: StoicSection[];
  /** Aba aberta ao montar (padrão: "conta"). Para abrir direto em
   *  "amigos"/"feedback" a partir de um botão do app, monte o
   *  componente de novo (ou troque a key) com a seção desejada.
   *  Deslogado, "amigos"/"perfil" caem na aba "conta" (login) e, ao
   *  entrar, a tela pula para a seção pedida; "feedback" aceita
   *  anônimo e abre direto. */
  initialSection?: StoicSection;
  /** Se o app sincroniza dados próprios, mostre o botão "Sincronizar
   *  agora": devolve true se sincronizou. */
  onSyncNow?: () => Promise<boolean>;
  /** Texto do app mostrado na aba Conta (ex.: o que sincroniza). */
  description?: string;
  /** Esconde o titulo interno "Conta STOIC" quando o app ja mostra o
   *  nome no popup que envolve o container (sem descricao duplicada). */
  hideTitle?: boolean;
  /** Esconde o botao "[ tema claro/escuro ]" quando o app hospedeiro
   *  ja manda no tema (ex.: CALC, cuja cor vem do tema do app). */
  hideThemeToggle?: boolean;
  style?: ViewStyle;
};

export function StoicAccount({
  sections = ["conta", "amigos", "perfil", "feedback"],
  initialSection = "conta",
  onSyncNow,
  description,
  hideTitle,
  hideThemeToggle,
  style,
}: StoicAccountProps) {
  const {
    username,
    profile,
    signedIn,
    ready,
    refreshProfile,
    registerWithKey,
    loginWithKey,
    logout,
    language,
  } = useStoic();
  const t = (pt: string, vars?: Record<string, string | number>) =>
    kitTranslate(language, pt, vars);
  const { colors, spacing, radius, fontFamily, isDark, toggleTheme } = useStoicTheme();
  const [section, setSection] = useState<StoicSection>(initialSection);

  // Abrir a conta também atualiza nome/foto que o app reflete fora daqui.
  useEffect(() => {
    if (signedIn) void refreshProfile();
  }, [signedIn, refreshProfile]);
  const [newUsername, setNewUsername] = useState("");
  const [keyFile, setKeyFile] = useState<StoicKeyFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const text = { color: colors.text, fontFamily };

  // Fora da conta, amigos/perfil não existem; feedback aceita anônimo.
  const visibleSections = signedIn
    ? sections
    : sections.filter((s) => s === "conta" || s === "feedback");
  const activeSection = visibleSections.includes(section) ? section : "conta";

  async function run(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      setMessage(await work());
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Algo deu errado."));
    } finally { setBusy(false); }
  }

  const createAccount = () =>
    run(async () => {
      const name = newUsername.trim();
      if (!isValidUsername(name)) {
        throw new Error(t("Nome de usuario: 3 a 30 caracteres, letras, numeros ou _."));
      }
      const result = await registerWithKey(name);
      setKeyFile(result.keyFile);
      return t("Conta criada. Guarde o arquivo de chave agora: sem ele, nao ha como entrar de novo.");
    });

  const saveKey = () =>
    run(async () => {
      if (!keyFile) return t("Nenhuma chave para guardar.");
      const saved = await saveKeyFile(keyFile);
      return saved
        ? t("Arquivo de chave guardado. Guarde em lugar seguro.")
        : t("Compartilhamento nao disponivel neste aparelho.");
    });

  const login = () =>
    run(async () => {
      const picked = await pickKeyFile();
      if (!picked) return t("Nenhum arquivo escolhido.");
      const user = await loginWithKey(picked);
      return t("Voce entrou como @{username}.", { username: user.username });
    });

  const signOut = () =>
    run(async () => {
      await logout();
      setKeyFile(null);
      setSection("conta");
      return t("Voce saiu da conta neste aparelho.");
    });

  const sync = () =>
    run(async () =>
      onSyncNow && (await onSyncNow())
        ? t("Sincronizado com o STOIC.")
        : t("Nao foi possivel sincronizar agora."),
    );

  if (!ready) {
    return (
      <View style={[styles.center, style]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[{ backgroundColor: colors.background, borderRadius: radius.xl, overflow: "hidden" }, style]}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.headerRow}>
        {hideTitle ? <View /> : <Text style={[text, { fontSize: 20 }]}>{t("Conta STOIC")}</Text>}
        {hideThemeToggle ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={toggleTheme}
          style={[styles.themeBtn, { borderColor: colors.border, borderRadius: radius.pill }]}
        >
          <Text style={text}>{t(isDark ? "[ tema claro ]" : "[ tema escuro ]")}</Text>
        </Pressable>
        )}
      </View>

      {visibleSections.length > 1 ? (
        <View style={styles.tabs}>
          {visibleSections.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              onPress={() => { setSection(value); setError(""); setMessage(""); }}
              style={[styles.tab, {
                borderColor: colors.border,
                borderRadius: radius.pill,
                backgroundColor:
                  activeSection === value ? colors.primary : colors.background,
              }]}
            >
              <Text
                style={{
                  color: activeSection === value ? colors.onPrimary : colors.text,
                  fontFamily,
                }}
              >
                {t(SECTION_LABELS[value])}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {activeSection === "amigos" ? <StoicFriends /> : null}
      {activeSection === "perfil" ? <StoicProfile /> : null}
      {activeSection === "feedback" ? <StoicFeedback /> : null}

      {activeSection === "conta" ? (
        <View style={{ gap: spacing.md }}>
          {description ? <Text style={text}>{description}</Text> : null}
          {signedIn ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={text}>{t("Conectado como @{username}.", { username: username ?? "" })}</Text>
                <StoicVerifiedBadge verified={profile?.verified} verifiedUntil={profile?.verifiedUntil} language={language} />
              </View>
              {keyFile ? (
                <StoicButton title={t("Guardar arquivo de chave")} onPress={saveKey} />
              ) : null}
              {onSyncNow ? (
                <StoicButton
                  title={t(busy ? "Sincronizando..." : "Sincronizar agora")}
                  loading={busy}
                  disabled={busy}
                  onPress={sync}
                />
              ) : null}
              <StoicButton
                title={t("Sair da conta")}
                variant="secondary"
                disabled={busy}
                onPress={signOut}
              />
            </>
          ) : (
            <>
              <Text style={text}>
                {t("Sem senha: sua conta e um arquivo de chave gerado no seu aparelho. Quem tem o arquivo entra; perdeu o arquivo, perdeu a conta. Projeto pessoal, sem garantia — nao guarde arquivos sensiveis. Conta sem acesso por 1 ano e excluida.")}
              </Text>
              <StoicTextField
                label={t("Nome de usuario (conta nova)")}
                value={newUsername}
                onChangeText={(v) => setNewUsername(sanitizeUsername(v))}
                placeholder={t("ex.: caio")}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
              />
              <Text style={text}>{t("3 a 30 caracteres: letras, numeros ou _. Sem espacos.")}</Text>
              <StoicButton
                title={t(busy ? "Criando..." : "Criar conta com chave")}
                loading={busy}
                disabled={busy}
                onPress={createAccount}
              />
              <StoicButton
                title={t("Entrar com arquivo de chave")}
                variant="secondary"
                disabled={busy}
                onPress={login}
              />
            </>
          )}
        </View>
      ) : null}

      {message ? <Text style={text}>{message}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>
          {error}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", paddingVertical: 32 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  themeBtn: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tab: {
    flexGrow: 1,
    borderWidth: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
});
