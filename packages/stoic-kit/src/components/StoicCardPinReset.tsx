// Esqueci a senha do cartao LSSRT: redefine com o arquivo de
// chave da conta. Usado onde a senha e pedida (compra na STORE,
// cartao no LSSRT Bank): botao "Esqueci a senha" abre o fluxo,
// a pessoa escolhe o arquivo de chave, define a nova senha com
// confirmacao e o servidor confere a assinatura do desafio.
// A senha antiga deixa de valer na hora.
import { useState } from "react";
import { Text, View } from "react-native";
import { kitTranslate, kitTranslateMessage } from "../i18n";
import { pickKeyFile } from "../keyFile";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import type { StoicKeyFile } from "../types";
import { StoicButton } from "./StoicButton";
import { StoicTextField } from "./StoicTextField";

export function StoicCardPinReset({
  onReset,
}: {
  onReset?: () => void;
}) {
  const { client, language } = useStoic();
  const { colors, spacing, fontFamily } = useStoicTheme();
  const t = (pt: string) => kitTranslate(language, pt);
  const [open, setOpen] = useState(false);
  const [keyFile, setKeyFile] = useState<StoicKeyFile | null>(null);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (!open) {
    return (
      <View style={{ gap: spacing.sm }}>
        <StoicButton
          title={t("Esqueci a senha")}
          variant="secondary"
          onPress={() => {
            setDone(false);
            setError("");
            setOpen(true);
          }}
        />
        {done ? (
          <Text style={{ color: colors.text, fontFamily, fontSize: 13 }}>
            {t("Senha do cartao redefinida.")}
          </Text>
        ) : null}
      </View>
    );
  }

  async function chooseKey() {
    setError("");
    try {
      const picked = await pickKeyFile();
      if (picked) setKeyFile(picked);
    } catch (err) {
      setError(kitTranslateMessage(
        language,
        err instanceof Error ? err.message : "Arquivo de chave invalido.",
      ));
    }
  }

  async function submit() {
    if (!/^\d{4,6}$/.test(pin)) {
      setError(t("Senha do cartao: de 4 a 6 numeros."));
      return;
    }
    if (pin !== pin2) {
      setError(t("As senhas nao conferem."));
      return;
    }
    if (!keyFile) {
      setError(t("Escolher arquivo de chave"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await client.resetCardPinWithKey(keyFile, pin);
      setPin("");
      setPin2("");
      setKeyFile(null);
      setDone(true);
      setOpen(false);
      onReset?.();
    } catch (err) {
      setError(kitTranslateMessage(
        language,
        err instanceof Error
          ? err.message : "Nao foi possivel redefinir a senha.",
      ));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.text, fontFamily, fontSize: 14 }}>
        {t("Escolha o arquivo de chave desta conta e defina a nova senha do cartao. A senha antiga deixa de valer na hora.")}
      </Text>
      <StoicButton
        title={keyFile
          ? `@${keyFile.username}`
          : t("Escolher arquivo de chave")}
        variant="secondary"
        onPress={() => void chooseKey()}
      />
      <StoicTextField
        label={t("Nova senha do cartao")}
        value={pin}
        onChangeText={(v) => setPin(v.replace(/[^0-9]/g, "").slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        autoComplete="off"
      />
      <StoicTextField
        label={t("Confirmar nova senha")}
        value={pin2}
        onChangeText={(v) => setPin2(v.replace(/[^0-9]/g, "").slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        autoComplete="off"
      />
      {error ? (
        <Text style={{ color: colors.danger, fontFamily, fontSize: 13 }}>
          {error}
        </Text>
      ) : null}
      <StoicButton
        title={busy ? t("Redefinindo...") : t("Redefinir com a chave")}
        loading={busy}
        onPress={() => void submit()}
      />
      <StoicButton
        title={t("Cancelar")}
        variant="secondary"
        onPress={() => {
          setOpen(false);
          setPin("");
          setPin2("");
          setKeyFile(null);
          setError("");
        }}
      />
    </View>
  );
}
