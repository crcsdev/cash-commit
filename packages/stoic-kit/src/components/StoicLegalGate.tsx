// Tela de aceite dos Termos + Politica de Privacidade do STOIC.
// O StoicProvider mostra esta tela por cima do app quando a conta
// logada ainda nao aceitou a versao vigente no servidor. O aceite
// fica salvo na conta (versao + data + app), entao aceitou num app,
// nao pede de novo nos outros. Offline nao bloqueia: se ja aceitou
// neste aparelho (copia local) ou o servidor nao responde, o app
// segue e a conferencia acontece na proxima abertura com rede.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { StoicClient } from "../client";
import { useStoicTheme } from "../theme";
import type { StoicLegalStatus } from "../types";
import { StoicButton } from "./StoicButton";

export type StoicLegalLanguage = "pt" | "en";

const TEXT = {
  pt: {
    title: "Termos e privacidade",
    body: "Para usar sua conta STOIC neste e nos meus outros aplicativos, leia e aceite os Termos de Uso e a Política de Privacidade. Sendo direto: seus arquivos não são criptografados de ponta a ponta, então tecnicamente eu tenho acesso a eles no servidor — e prometo não ler, não usar e não compartilhar arquivo de ninguém, exceto para manter o serviço funcionando, investigar um problema que você relatou ou cumprir ordem legal.",
    version: "Versão",
    terms: "Ler os Termos de Uso",
    privacy: "Ler a Política de Privacidade",
    accept: "Li e aceito",
    signOut: "Sair da conta",
    error: "Não consegui registrar o aceite. Confira a internet e tente de novo.",
    saving: "Registrando...",
  },
  en: {
    title: "Terms and privacy",
    body: "To use your STOIC account in this and my other apps, please read and accept the Terms of Use and the Privacy Policy. To be direct: your files are not end-to-end encrypted, so I technically have access to them on the server — and I promise not to read, use, or share anyone's files, except to keep the service running, investigate a problem you reported, or comply with a legal order.",
    version: "Version",
    terms: "Read the Terms of Use",
    privacy: "Read the Privacy Policy",
    accept: "I have read and accept",
    signOut: "Sign out",
    error: "I could not save your acceptance. Check your connection and try again.",
    saving: "Saving...",
  },
} as const;

export function StoicLegalGate({
  client,
  username,
  language,
  onSignOut,
}: {
  client: StoicClient;
  username: string;
  language?: StoicLegalLanguage;
  onSignOut: () => void | Promise<void>;
}) {
  const { colors, spacing, radius, typography, fontFamily } = useStoicTheme();
  const lang: StoicLegalLanguage =
    language ??
    (Intl.DateTimeFormat().resolvedOptions().locale
      .toLowerCase()
      .startsWith("pt")
      ? "pt"
      : "en");
  const t = TEXT[lang];
  const cacheKey = `stoic-legal-accepted:${client.config.appId}:${username}`;
  const [legal, setLegal] = useState<StoicLegalStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const status = await client.getLegal();
        if (!alive) return;
        if (status.accepted) {
          await AsyncStorage.setItem(cacheKey, status.version).catch(() => {});
          setLegal(null);
        } else {
          setLegal(status);
        }
      } catch {
        // Offline/servidor fora: nao bloqueia o app. Se ja tinha
        // aceitado neste aparelho, a copia local confirma; se nao,
        // a tela aparece na proxima abertura com rede.
        if (alive) setLegal(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [client, cacheKey]);

  if (!legal) return null;

  const accept = async () => {
    setSaving(true);
    setError(false);
    try {
      const status = await client.acceptLegal(legal.version);
      await AsyncStorage.setItem(cacheKey, status.version).catch(() => {});
      setLegal(null);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  const termsUrl = lang === "pt" ? legal.urls.termsPt : legal.urls.termsEn;
  const privacyUrl =
    lang === "pt" ? legal.urls.privacyPt : legal.urls.privacyEn;

  return (
    <View
      style={[styles.overlay, { backgroundColor: colors.background }]}
      accessibilityViewIsModal
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { padding: spacing.lg, gap: spacing.md },
        ]}
      >
        <Text
          style={{
            color: colors.text,
            fontSize: typography.title,
            fontFamily,
            fontWeight: "700",
          }}
        >
          {t.title}
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: typography.body,
            fontFamily,
            lineHeight: 22,
          }}
        >
          {t.body}
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: typography.caption,
            fontFamily,
          }}
        >
          {t.version} {legal.version}
        </Text>
        {[
          [t.terms, termsUrl],
          [t.privacy, privacyUrl],
        ].map(([label, url]) => (
          <Pressable
            key={url}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(url)}
            style={({ pressed }) => [
              styles.link,
              {
                borderColor: colors.border,
                borderRadius: radius.md,
                padding: spacing.md,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={{
                color: colors.text,
                fontSize: typography.body,
                fontFamily,
                textDecorationLine: "underline",
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
        {error ? (
          <Text
            style={{
              color: colors.danger,
              fontSize: typography.body,
              fontFamily,
            }}
          >
            {t.error}
          </Text>
        ) : null}
        <StoicButton
          title={saving ? t.saving : t.accept}
          loading={saving}
          onPress={() => void accept()}
        />
        <StoicButton
          title={t.signOut}
          variant="secondary"
          disabled={saving}
          onPress={() => void onSignOut()}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 9999,
  },
  content: {
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
    paddingTop: 64,
    paddingBottom: 48,
  },
  link: { borderWidth: 1 },
});
