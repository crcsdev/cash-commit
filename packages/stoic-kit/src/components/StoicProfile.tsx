// Perfil da conta: nome de exibição + foto, guardados no servidor
// (carregados depois pelos outros aplicativos que usam o STOIC).
// Extraído do ProfilePage.tsx do app STOIC; a foto é escolhida com o
// expo-file-system, sem precisar do expo-document-picker.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { fitAvatarImage } from "../avatarImage";
import { pickImageFile, pickKeyFile } from "../keyFile";
import { kitTranslate, kitTranslateMessage } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { StoicKeyFile, StoicProfile as StoicProfileData } from "../types";
import { StoicUsername } from "./StoicCrown";
import { StoicBackupStatus } from "./StoicBackupStatus";
import { StoicButton } from "./StoicButton";
import { StoicTextField } from "./StoicTextField";

// Foto grande do perfil (maior a pedido do Caio em 19/12/2026,
// issue #51): metade da largura da tela, teto de 280 (cabe no
// popup/modal dos apps) e piso de 140. Avatares pequenos de
// lista nao mudam.
function profilePhotoSize(windowWidth: number): number {
  return Math.round(Math.min(Math.max(windowWidth / 2, 140), 280));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function StoicProfile() {
  const {
    client,
    refreshProfile,
    profile: cachedProfile,
    avatarUri: cachedAvatarUri,
    accountCache,
    language,
    logout,
  } = useStoic();
  const t = (pt: string) => kitTranslate(language, pt);
  const { colors, spacing, radius, fontFamily } = useStoicTheme();
  const { width: windowWidth } = useWindowDimensions();
  const photoSize = profilePhotoSize(windowWidth);
  // Copia local da conta: nome/foto exibidos na hora ao abrir;
  // load() atualiza quando o servidor responder.
  const [profile, setProfile] = useState<StoicProfileData | null>(cachedProfile);
  const [displayName, setDisplayName] = useState(cachedProfile?.displayName ?? "");
  const [status, setStatus] = useState(cachedProfile?.status ?? "");
  const [avatarUri, setAvatarUri] = useState<string | null>(cachedAvatarUri);
  const [avatarHeaders, setAvatarHeaders] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(!accountCache);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showDelete, setShowDelete] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleteKeyFile, setDeleteKeyFile] = useState<StoicKeyFile | null>(null);
  const [acknowledge, setAcknowledge] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!accountCache) setLoading(true);
    setError("");
    try {
      const result = await client.getProfile();
      setProfile(result);
      setDisplayName(result.displayName ?? "");
      setStatus(result.status ?? "");
      if (result.hasAvatar) {
        const headers = await client.authHeaders();
        if (Platform.OS === "web") {
          const response = await fetch(client.avatarUrl(), { headers });
          if (response.ok) setAvatarUri(URL.createObjectURL(await response.blob()));
        } else {
          setAvatarHeaders(headers);
          setAvatarUri(client.avatarUrl());
        }
      } else {
        setAvatarUri(null);
      }
    } catch (err) {
      // Offline com copia local: segue exibindo nome/foto guardados.
      if (!accountCache) {
        setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Nao foi possivel carregar o perfil."));
      }
    } finally { setLoading(false); }
  }, [client, accountCache]);

  useEffect(() => { void load(); }, [load]);

  async function handleSaveName() {
    setSaving(true); setError(""); setMessage("");
    try {
      const updated = await client.updateProfile({
        displayName: displayName.trim() || null,
        status: status.trim() || null,
      });
      setProfile(updated);
      void refreshProfile();
      setMessage(t("Nome salvo na conta."));
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Nao foi possivel salvar."));
    } finally { setSaving(false); }
  }

  async function handlePickPhoto() {
    setError(""); setMessage("");
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      setSaving(true);
      // Sem limite visivel: foto grande e redimensionada/
      // comprimida automaticamente ate caber no teto do
      // servidor (256 KB), como no app STOIC.
      const fitted = await fitAvatarImage(picked);
      if (!fitted) {
        setError(t("Nao consegui ajustar essa foto. Tente outra imagem."));
        return;
      }
      const updated = await client.updateProfile({
        avatarBase64: bytesToBase64(fitted.bytes),
        avatarMime: fitted.mimeType,
      });
      setProfile(updated);
      setMessage(t("Foto salva na conta."));
      void refreshProfile();
      await load();
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Nao foi possivel salvar a foto."));
    } finally { setSaving(false); }
  }

  async function handleDeleteAccount() {
    if (!profile || deleting) return;
    if (confirmName.trim().toLowerCase() !== profile.username.toLowerCase() || !acknowledge) {
      setError(t("Digite seu nome de usuario para confirmar"));
      return;
    }
    if (!deleteKeyFile) {
      setError(t("Escolher arquivo de chave"));
      return;
    }
    setDeleting(true); setError(""); setMessage("");
    try {
      await client.deleteAccount({
        confirmUsername: confirmName.trim(),
        keyFile: deleteKeyFile,
      });
      setMessage(t("Conta excluida."));
      await logout();
    } catch (err) {
      setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Nao foi possivel excluir a conta."));
    } finally { setDeleting(false); }
  }

  const text = { color: colors.text, fontFamily };
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.text} />
        <Text style={text}>{t("Carregando perfil...")}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[text, { fontSize: 20 }]}>{t("Perfil")}</Text>
      {profile ? <StoicUsername username={profile.username} isAdmin={profile.isAdmin} verified={profile.verified} verifiedUntil={profile.verifiedUntil} textStyle={text} language={language} /> : null}
      <Text style={[text, { fontSize: 13, opacity: 0.75 }]}>{t("Sessao longa neste aparelho: voce continua logado sem precisar da chave toda hora. Sair revoga esta sessao no servidor.")}</Text>
      <StoicBackupStatus />
      {avatarUri ? (
        <Image
          source={{ uri: avatarUri, headers: avatarHeaders }}
          style={[styles.avatar, { borderColor: colors.border, borderRadius: radius.pill, width: photoSize, height: photoSize }]}
          resizeMode="cover"
          accessibilityLabel={t("Foto de perfil")}
        />
      ) : (
        <View style={[styles.avatar, styles.avatarEmpty, { borderColor: colors.border, borderRadius: radius.pill, width: photoSize, height: photoSize }]}>
          <Text style={text}>{t("sem foto")}</Text>
        </View>
      )}
      <StoicButton
        title={t(saving ? "Salvando..." : "Escolher foto")}
        variant="secondary"
        loading={saving}
        disabled={saving}
        onPress={handlePickPhoto}
      />
      <StoicTextField
        label={t("Nome de exibicao")}
        value={displayName}
        onChangeText={setDisplayName}
        placeholder={t("Como seu nome aparece nos apps")}
        maxLength={60}
        editable={!saving}
      />
      <StoicTextField
        label={t("Status")}
        value={status}
        onChangeText={setStatus}
        placeholder={t("Ex.: disponivel, ocupado, estudando...")}
        maxLength={100}
        editable={!saving}
      />
      <StoicButton
        title={t(saving ? "Salvando..." : "Salvar nome e status")}
        loading={saving}
        disabled={saving}
        onPress={handleSaveName}
      />
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <Text style={[text, { fontSize: 17 }]}>{t("Excluir conta")}</Text>
        <Text style={text}>{t("Apaga a conta e os dados em todos os apps, de forma imediata e irreversivel. Saldo, itens, arquivos e selo sao perdidos.")}</Text>
        {!showDelete ? (
          <StoicButton
            title={t("Excluir minha conta")}
            variant="danger"
            disabled={saving}
            onPress={() => { setShowDelete(true); setError(""); setMessage(""); }}
          />
        ) : (
          <>
            <StoicTextField
              label={t("Digite seu nome de usuario para confirmar")}
              value={confirmName}
              onChangeText={setConfirmName}
              placeholder={profile?.username ?? ""}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!deleting}
            />
            <StoicButton
              title={deleteKeyFile
                ? `@${deleteKeyFile.username}`
                : t("Escolher arquivo de chave")}
              variant="secondary"
              disabled={deleting}
              onPress={async () => {
                try {
                  const picked = await pickKeyFile();
                  if (picked) setDeleteKeyFile(picked);
                } catch (err) {
                  setError(kitTranslateMessage(language, err instanceof Error ? err.message : "Arquivo de chave invalido."));
                }
              }}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acknowledge }}
              onPress={() => setAcknowledge((v) => !v)}
              style={({ pressed }) => [styles.checkRow, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[text, styles.checkBox, { borderColor: colors.border }]}>
                {acknowledge ? "✓" : " "}
              </Text>
              <Text style={[text, { flex: 1 }]}>{t("Entendo que nao da para desfazer")}</Text>
            </Pressable>
            <StoicButton
              title={t(deleting ? "Excluindo..." : "Excluir minha conta")}
              variant="danger"
              loading={deleting}
              disabled={deleting}
              onPress={handleDeleteAccount}
            />
            <StoicButton
              title={t("Cancelar")}
              variant="secondary"
              disabled={deleting}
              onPress={() => { setShowDelete(false); setConfirmName(""); setAcknowledge(false); }}
            />
          </>
        )}
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(language === "pt" ? "https://stoic.crcs.pro/excluir-conta" : "https://stoic.crcs.pro/delete-account")}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 6 })}
        >
          <Text style={[text, { textDecorationLine: "underline" }]}>{t("Excluir pela pagina web")}</Text>
        </Pressable>
      </View>
      {message ? <Text style={text}>{message}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontFamily }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", gap: 12, paddingVertical: 32 },
  avatar: { borderWidth: 1, alignSelf: "center" },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  checkBox: { width: 24, height: 24, borderWidth: 1, borderRadius: 6, textAlign: "center", lineHeight: 22 },
});
