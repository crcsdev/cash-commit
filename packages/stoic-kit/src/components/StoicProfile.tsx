// Perfil da conta: nome de exibição + foto, guardados no servidor
// (carregados depois pelos outros aplicativos que usam o STOIC).
// Extraído do ProfilePage.tsx do app STOIC; a foto é escolhida com o
// expo-file-system, sem precisar do expo-document-picker.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { pickImageFile } from "../keyFile";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { StoicProfile as StoicProfileData } from "../types";
import { StoicUsername } from "./StoicCrown";
import { StoicButton } from "./StoicButton";
import { StoicTextField } from "./StoicTextField";

const MAX_AVATAR_BYTES = 256 * 1024;

// Foto grande do perfil: 1/3 da largura da tela (landscape e portrait
// na mesma regra), teto de 320 e piso de 96. Igual ao ProfilePage do
// app STOIC; avatares pequenos de lista nao mudam.
function profilePhotoSize(windowWidth: number): number {
  return Math.round(Math.min(Math.max(windowWidth / 3, 96), 320));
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
  } = useStoic();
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
        setError(err instanceof Error ? err.message : "Nao foi possivel carregar o perfil.");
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
      setMessage("Nome salvo na conta.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel salvar.");
    } finally { setSaving(false); }
  }

  async function handlePickPhoto() {
    setError(""); setMessage("");
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      if (picked.bytes.byteLength > MAX_AVATAR_BYTES) {
        setError("Foto muito grande: use uma imagem de ate 256 KB.");
        return;
      }
      setSaving(true);
      const updated = await client.updateProfile({
        avatarBase64: bytesToBase64(picked.bytes),
        avatarMime: picked.mimeType,
      });
      setProfile(updated);
      setMessage("Foto salva na conta.");
      void refreshProfile();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel salvar a foto.");
    } finally { setSaving(false); }
  }

  const text = { color: colors.text, fontFamily };
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.text} />
        <Text style={text}>Carregando perfil...</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[text, { fontSize: 20 }]}>Perfil</Text>
      {profile ? <StoicUsername username={profile.username} isAdmin={profile.isAdmin} textStyle={text} /> : null}
      {avatarUri ? (
        <Image
          source={{ uri: avatarUri, headers: avatarHeaders }}
          style={[styles.avatar, { borderColor: colors.border, borderRadius: radius.pill, width: photoSize, height: photoSize }]}
          resizeMode="cover"
          accessibilityLabel="Foto de perfil"
        />
      ) : (
        <View style={[styles.avatar, styles.avatarEmpty, { borderColor: colors.border, borderRadius: radius.pill, width: photoSize, height: photoSize }]}>
          <Text style={text}>sem foto</Text>
        </View>
      )}
      <StoicButton
        title={saving ? "Salvando..." : "Escolher foto (ate 256 KB)"}
        variant="secondary"
        loading={saving}
        disabled={saving}
        onPress={handlePickPhoto}
      />
      <StoicTextField
        label="Nome de exibicao"
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Como seu nome aparece nos apps"
        maxLength={60}
        editable={!saving}
      />
      <StoicTextField
        label="Status"
        value={status}
        onChangeText={setStatus}
        placeholder="Ex.: disponivel, ocupado, estudando..."
        maxLength={100}
        editable={!saving}
      />
      <StoicButton
        title={saving ? "Salvando..." : "Salvar nome e status"}
        loading={saving}
        disabled={saving}
        onPress={handleSaveName}
      />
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
  avatar: { borderWidth: 1 },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
});
