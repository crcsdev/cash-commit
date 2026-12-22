// Caixinha de feedback reutilizável: a mesma em todos os apps do Caio.
// O app é identificado pelo appId da configuração do StoicProvider.
// Logado, o servidor grava o username; sem login, vai anônimo.
// (Extraída do FeedbackPage.tsx do app STOIC; ver docs/FEEDBACK.md.)
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { kitTranslate, kitTranslateMessage } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { FeedbackType } from "../types";
import { StoicButton } from "./StoicButton";

const TYPES: [FeedbackType, string][] = [
  ["bug", "Bug"],
  ["ideia", "Ideia"],
  ["outro", "Outro"],
];

export function StoicFeedback({ appId }: { appId?: string }) {
  const { client, language } = useStoic();
  const t = (pt: string) => kitTranslate(language, pt);
  const { colors, spacing, radius, fontFamily } = useStoicTheme();
  const [type, setType] = useState<FeedbackType>("bug");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const text = { color: colors.text, fontFamily };

  async function handleSend() {
    if (sending || !message.trim()) return;
    setSending(true); setError(""); setSent(false);
    try {
      await client.sendFeedback({ app: appId, type, message: message.trim() });
      setMessage(""); setSent(true);
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Falha ao enviar."));
    } finally { setSending(false); }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={text}>
        {t("Achou um bug ou teve uma ideia? Escreve aqui que chega direto para o desenvolvedor, como uma issue.")}
      </Text>
      <View style={styles.row}>
        {TYPES.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            onPress={() => setType(value)}
            style={[styles.chip, {
              borderColor: colors.border,
              borderRadius: radius.pill,
              backgroundColor: type === value ? colors.primary : colors.background,
            }]}
          >
            <Text style={{ color: type === value ? colors.onPrimary : colors.text, fontFamily }}>
              {t(label)}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder={t("Descreve o problema ou a ideia...")}
        placeholderTextColor={colors.text}
        multiline
        maxLength={2000}
        accessibilityLabel={t("Mensagem de feedback")}
        style={[styles.input, {
          borderColor: colors.border,
          borderRadius: radius.lg,
          color: colors.text,
          fontFamily,
          backgroundColor: colors.background,
        }]}
      />
      {sent ? <Text style={text}>{t("Feedback enviado. Obrigado!")}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>
          {error}
        </Text>
      ) : null}
      <StoicButton
        title={t(sending ? "Enviando..." : "Enviar feedback")}
        loading={sending}
        disabled={sending || !message.trim()}
        onPress={handleSend}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  chip: {
    flex: 1, borderWidth: 1, minHeight: 44,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 8,
  },
  input: { borderWidth: 1, minHeight: 140, padding: 12, fontSize: 16, textAlignVertical: "top" },
});
