// Janela STOIC: molde da pagina STOIC do HIDRATE.SE para todos os
// apps. Uma entrada unica "STOIC" no menu do app abre esta janela de
// tela cheia (nao popup/cascata) com todas as opcoes da conta nas
// abas Conta / Amigos / Chat / Perfil / Feedback, badge de nao
// lidas no Chat, descricao e status do backup abaixo do container.
// Identidade vem do tema do kit (cores/fonte/radius do app
// hospedeiro via StoicProvider).
import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { kitTranslate, type StoicLanguage } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import { StoicAccount } from "./StoicAccount";
import { StoicChat, useStoicChatUnread } from "./StoicChat";
import { StoicFeedback } from "./StoicFeedback";
import { StoicFriends } from "./StoicFriends";
import { StoicProfile } from "./StoicProfile";

export type StoicWindowSection = "conta" | "amigos" | "chat" | "perfil" | "feedback";

export type StoicWindowProps = {
  visible: boolean;
  onClose: () => void;
  /** Idioma da janela/chat. Sem isto, o do StoicProvider. */
  language?: StoicLanguage;
  initialSection?: StoicWindowSection;
  /** Botao "Sincronizar agora" na aba Conta. */
  onSyncNow?: () => Promise<boolean>;
  /** Descricao mostrada abaixo do container (o que o STOIC faz aqui). */
  description?: string;
  /** Status do backup/sync, abaixo da descricao. */
  statusText?: string;
  /** Conteudo extra do app na aba Conta (ex.: backup manual). */
  accountExtra?: ReactNode;
  onUnreadChange?: (totalUnread: number) => void;
  hideThemeToggle?: boolean;
  style?: ViewStyle;
};

// Rotulos PT (chaves do i18n do kit); exibidos no idioma atual.
const LABELS: Record<StoicWindowSection, string> = {
  conta: "Conta", amigos: "Amigos", chat: "Chat", perfil: "Perfil", feedback: "Feedback",
};
const SECTIONS: StoicWindowSection[] = ["conta", "amigos", "chat", "perfil", "feedback"];

export function StoicWindow({
  visible,
  onClose,
  language: languageProp,
  initialSection = "conta",
  onSyncNow,
  description,
  statusText,
  accountExtra,
  onUnreadChange,
  hideThemeToggle,
  style,
}: StoicWindowProps) {
  const kit = useStoicTheme();
  const { signedIn, language: providerLanguage } = useStoic();
  const language = languageProp ?? providerLanguage;
  const chatUnread = useStoicChatUnread();
  const [section, setSection] = useState<StoicWindowSection>(initialSection);
  const [chatConversation, setChatConversation] = useState<string | null>(null);

  useEffect(() => {
    if (visible) setSection(initialSection);
  }, [visible, initialSection]);

  // Fora da conta, amigos/chat/perfil caem no login e pulam para a
  // aba pedida ao entrar (igual HIDRATE.SE). Feedback aceita anonimo.
  const activeSection: StoicWindowSection =
    !signedIn && section !== "conta" && section !== "feedback" ? "conta" : section;
  const chatActive = activeSection === "chat" && signedIn;
  const labels = LABELS;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: kit.colors.background }, style]}>
        <KeyboardAvoidingView
          style={styles.body}
          behavior={chatActive ? undefined : Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: kit.colors.text, fontFamily: kit.fontFamily }]}>
              STOIC
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={kitTranslate(language, "voltar")}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && { backgroundColor: kit.colors.surface },
              ]}
            >
              <Text style={{ color: kit.colors.text, fontFamily: kit.fontFamily, fontSize: 28 }}>
                {"‹"}
              </Text>
            </Pressable>
          </View>
          <View
            style={[
              styles.container,
              { backgroundColor: kit.colors.background, borderColor: kit.colors.border, borderRadius: kit.radius.xl },
            ]}
          >
            <View style={[styles.tabs, { padding: kit.spacing.md, gap: kit.spacing.sm }]}>
              {SECTIONS.map((value) => {
                const active = activeSection === value;
                const badge = value === "chat" && chatUnread > 0 ? chatUnread : 0;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSection(value)}
                    style={({ pressed }) => [
                      styles.tab,
                      {
                        borderColor: kit.colors.border,
                        borderRadius: kit.radius.pill,
                        backgroundColor: active ? kit.colors.primary : kit.colors.background,
                        opacity: pressed ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? kit.colors.onPrimary : kit.colors.text,
                        fontFamily: kit.fontFamily,
                      }}
                    >
                      {kitTranslate(language, labels[value])}
                    </Text>
                    {badge ? (
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: active ? kit.colors.onPrimary : kit.colors.primary,
                            borderRadius: kit.radius.pill,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? kit.colors.primary : kit.colors.onPrimary,
                            fontFamily: kit.fontFamily,
                            fontWeight: "bold",
                            fontSize: 12,
                          }}
                        >
                          {badge > 99 ? "99+" : badge}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            {/* Conta sempre montada: remontar perderia a chave recem-criada. */}
            <View style={activeSection !== "conta" ? styles.hidden : styles.section}>
              <StoicAccount
                sections={["conta"]}
                onSyncNow={onSyncNow}
                hideTitle
                hideThemeToggle={hideThemeToggle}
                style={accountExtra ? styles.accountWithExtra : styles.section}
              />
              {accountExtra ? (
                <ScrollView
                  style={styles.extra}
                  contentContainerStyle={{ padding: kit.spacing.md, gap: kit.spacing.md }}
                  keyboardShouldPersistTaps="handled"
                >
                  {accountExtra}
                </ScrollView>
              ) : null}
            </View>
            {activeSection === "amigos" ? (
              <ScrollView style={styles.section} contentContainerStyle={{ padding: kit.spacing.md, gap: kit.spacing.md }} keyboardShouldPersistTaps="handled">
                <StoicFriends />
              </ScrollView>
            ) : null}
            {activeSection === "chat" ? (
              <StoicChat
                language={language}
                onUnreadChange={onUnreadChange}
                onConversationChange={setChatConversation}
                style={styles.section}
              />
            ) : null}
            {activeSection === "perfil" ? (
              <ScrollView style={styles.section} contentContainerStyle={{ padding: kit.spacing.md, gap: kit.spacing.md }} keyboardShouldPersistTaps="handled">
                <StoicProfile />
              </ScrollView>
            ) : null}
            {activeSection === "feedback" ? (
              <ScrollView style={styles.section} contentContainerStyle={{ padding: kit.spacing.md, gap: kit.spacing.md }} keyboardShouldPersistTaps="handled">
                <StoicFeedback />
              </ScrollView>
            ) : null}
          </View>
          {chatActive && chatConversation ? null : description || statusText ? (
            <View style={styles.about}>
              {description ? (
                <Text style={{ color: kit.colors.textSecondary, fontFamily: kit.fontFamily, fontSize: 14, lineHeight: 20 }}>
                  {description}
                </Text>
              ) : null}
              {statusText ? (
                <Text style={{ color: kit.colors.text, fontFamily: kit.fontFamily, fontSize: 14, fontWeight: "bold" }}>
                  {statusText}
                </Text>
              ) : null}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingTop: 16, paddingBottom: 16, paddingHorizontal: 20 },
  body: { flex: 1, gap: 16, width: "100%", maxWidth: 560, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 4 },
  title: { flex: 1, fontSize: 24, fontWeight: "bold" },
  closeButton: { width: 44, height: 44, borderRadius: 9999, justifyContent: "center", alignItems: "center" },
  container: { flex: 1, minHeight: 0, overflow: "hidden", borderWidth: 1 },
  tabs: { flexDirection: "row", flexWrap: "wrap" },
  tab: { flexGrow: 1, flexDirection: "row", borderWidth: 1, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, gap: 6 },
  badge: { minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  section: { flex: 1, minHeight: 0 },
  hidden: { flex: 1, minHeight: 0, display: "none" },
  accountWithExtra: { flex: 1, minHeight: 0 },
  extra: { maxHeight: "45%" },
  about: { gap: 4, paddingHorizontal: 4 },
});
