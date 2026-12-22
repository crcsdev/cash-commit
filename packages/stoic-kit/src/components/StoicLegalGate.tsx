// Tela de aceite dos Termos + Politica de Privacidade do STOIC.
// O StoicProvider mostra esta tela por cima do app quando a conta
// logada ainda nao aceitou a versao vigente no servidor. O aceite
// fica salvo na conta (versao + data + app), entao aceitou num app,
// nao pede de novo nos outros. Offline nao bloqueia: se ja aceitou
// neste aparelho (copia local) ou o servidor nao responde, o app
// segue e a conferencia acontece na proxima abertura com rede.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useContext, useEffect, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import type { StoicClient } from "../client";
import { detectStoicLanguage, type StoicLanguage } from "../i18n";
import { useStoicTheme } from "../theme";
import type { StoicLegalStatus } from "../types";
import { StoicButton } from "./StoicButton";

/** Tela nos 7 idiomas; documentos so PT/EN (demais abrem o EN). */
export type StoicLegalLanguage = StoicLanguage;

const TEXT = {
  pt: {
    title: "Termos e privacidade",
    body: "Para usar a conta STOIC neste e nos outros aplicativos de crcs.dev, leia e aceite os Termos de Uso e a Política de Privacidade. Sendo direto: os arquivos não são criptografados de ponta a ponta, então a administração do serviço tem acesso técnico a eles no servidor — com o compromisso de não ler, não usar e não compartilhar arquivo de ninguém, exceto para manter o serviço funcionando, investigar um problema relatado ou cumprir ordem legal.",
    version: "Versão",
    terms: "Ler os Termos de Uso",
    privacy: "Ler a Política de Privacidade",
    accept: "Li e aceito",
    signOut: "Sair da conta",
    error: "Não foi possível registrar o aceite. Confira a internet e tente de novo.",
    saving: "Registrando...",
  },
  en: {
    title: "Terms and privacy",
    body: "To use the STOIC account in this and the other crcs.dev apps, please read and accept the Terms of Use and the Privacy Policy. To be direct: files are not end-to-end encrypted, so the service administration has technical access to them on the server — with a commitment not to read, use, or share anyone's files, except to keep the service running, investigate a reported problem, or comply with a legal order.",
    version: "Version",
    terms: "Read the Terms of Use",
    privacy: "Read the Privacy Policy",
    accept: "I have read and accept",
    signOut: "Sign out",
    error: "The acceptance could not be saved. Check the connection and try again.",
    saving: "Saving...",
  },
  es: {
    title: "Términos y privacidad",
    body: "Para usar la cuenta STOIC en esta y en las demás aplicaciones de crcs.dev, lee y acepta los Términos de Uso y la Política de Privacidad. Siendo directo: los archivos no están cifrados de extremo a extremo, así que la administración del servicio tiene acceso técnico a ellos en el servidor, con el compromiso de no leer, no usar y no compartir archivos de nadie, excepto para mantener el servicio funcionando, investigar un problema reportado o cumplir una orden legal.",
    version: "Versión",
    terms: "Leer los Términos de Uso",
    privacy: "Leer la Política de Privacidad",
    accept: "Leí y acepto",
    signOut: "Salir de la cuenta",
    error: "No se pudo registrar la aceptación. Revisa la conexión e inténtalo de nuevo.",
    saving: "Registrando...",
  },
  de: {
    title: "Bedingungen und Datenschutz",
    body: "Um das STOIC-Konto in dieser und den anderen crcs.dev-Apps zu nutzen, lies und akzeptiere die Nutzungsbedingungen und die Datenschutzerklärung. Direkt gesagt: Die Dateien sind nicht Ende-zu-Ende-verschlüsselt, also hat die Dienstverwaltung technischen Zugriff auf sie auf dem Server — mit der Verpflichtung, Dateien von niemandem zu lesen, zu verwenden oder zu teilen, außer um den Dienst am Laufen zu halten, ein gemeldetes Problem zu untersuchen oder einer rechtlichen Anordnung zu folgen.",
    version: "Version",
    terms: "Nutzungsbedingungen lesen",
    privacy: "Datenschutzerklärung lesen",
    accept: "Gelesen und akzeptiert",
    signOut: "Abmelden",
    error: "Die Annahme konnte nicht gespeichert werden. Prüfe die Verbindung und versuche es erneut.",
    saving: "Speichern...",
  },
  it: {
    title: "Termini e privacy",
    body: "Per usare l'account STOIC in questa e nelle altre applicazioni di crcs.dev, leggi e accetta i Termini di Uso e l'Informativa sulla Privacy. Con franchezza: i file non sono crittografati end-to-end, quindi l'amministrazione del servizio ha accesso tecnico a essi sul server, con l'impegno di non leggere, non usare e non condividere i file di nessuno, tranne per mantenere il servizio funzionante, indagare un problema segnalato o rispettare un ordine legale.",
    version: "Versione",
    terms: "Leggi i Termini di Uso",
    privacy: "Leggi l'Informativa sulla Privacy",
    accept: "Ho letto e accetto",
    signOut: "Esci dall'account",
    error: "Non è stato possibile registrare l'accettazione. Controlla la connessione e riprova.",
    saving: "Registrazione...",
  },
  ja: {
    title: "利用規約とプライバシー",
    body: "このアプリと他の crcs.dev アプリでSTOICアカウントを使うには、利用規約とプライバシーポリシーを読んで同意してください。正直に言うと、ファイルはエンドツーエンド暗号化されていないため、サービス管理者はサーバー上のファイルに技術的にアクセスできます。ただし、サービスを維持するため、報告された問題を調べるため、または法的命令に従う場合を除き、誰のファイルも読まない、使わない、共有しないことを約束します。",
    version: "バージョン",
    terms: "利用規約を読む",
    privacy: "プライバシーポリシーを読む",
    accept: "読んで同意します",
    signOut: "ログアウト",
    error: "同意を記録できませんでした。接続を確認してもう一度お試しください。",
    saving: "記録中...",
  },
  he: {
    title: "תנאים ופרטיות",
    body: "כדי להשתמש בחשבון STOIC באפליקציה זו ובאפליקציות האחרות של crcs.dev, קראו וקבלו את תנאי השימוש ומדיניות הפרטיות. בכנות: הקבצים אינם מוצפנים מקצה לקצה, כך שלהנהלת השירות יש גישה טכנית אליהם בשרת — עם התחייבות לא לקרוא, לא להשתמש ולא לשתף קבצים של אף אחד, אלא כדי לשמור על השירות פועל, לחקור בעיה שדווחה או לציית לצו חוקי.",
    version: "גרסה",
    terms: "קריאת תנאי השימוש",
    privacy: "קריאת מדיניות הפרטיות",
    accept: "קראתי ואני מקבל",
    signOut: "יציאה מהחשבון",
    error: "לא ניתן היה לרשום את הקבלה. בדקו את החיבור ונסו שוב.",
    saving: "רושם...",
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
  // Area segura: o overlay cobre a tela inteira (inclusive sob a
  // barra de status/notch no PWA black-translucent), entao o topo
  // precisa somar o inset superior. Na web quem sabe o inset e o
  // CSS env(); no nativo, o SafeAreaInsetsContext (null se o app
  // nao tiver provider -- ai vale um respiro fixo de status bar).
  const insets = useContext(SafeAreaInsetsContext);
  const paddingTop =
    Platform.OS === "web"
      ? (`calc(env(safe-area-inset-top, 0px) + ${spacing.lg}px)` as unknown as number)
      : (insets?.top ?? 48) + spacing.lg;
  const paddingBottom =
    Platform.OS === "web"
      ? (`calc(env(safe-area-inset-bottom, 0px) + ${spacing.lg}px)` as unknown as number)
      : (insets?.bottom ?? 0) + spacing.lg;
  // Sem idioma do app: segue o aparelho (7 idiomas, senao en).
  const lang: StoicLegalLanguage = language ?? detectStoicLanguage();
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
          { paddingHorizontal: spacing.lg, paddingTop, paddingBottom, gap: spacing.md },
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
