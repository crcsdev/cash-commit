// Selo verificado: circulo azul com check branco, pequeno e colado
// ao nome de exibicao/@usuario (nunca solto sem nome). Desenhado com
// View+Text (sem imagem/emoji), no espirito simples dos apps.
// verified ausente/false (backend antigo) = nada aparece.
import { Text, View, type TextStyle } from "react-native";
import { kitTranslate, type StoicLanguage } from "../i18n";
import { isVerified, type Verifiable } from "../verifiedLogic";

export function StoicVerifiedBadge({
  verified,
  verifiedUntil,
  size = 16,
  language = "pt",
}: Verifiable & { size?: number; language?: StoicLanguage }) {
  if (!isVerified({ verified, verifiedUntil })) return null;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={kitTranslate(language, "Conta verificada")}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: "#1d9bf0",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text
        style={{
          color: "#ffffff",
          fontSize: Math.round(size * 0.68),
          lineHeight: size,
          fontWeight: "bold",
          textAlign: "center",
        }}
      >
        {"\u2713"}
      </Text>
    </View>
  );
}

/** Nome (de exibicao ou @usuario) com o selo colado, quando verificado. */
export function StoicName({
  name,
  verified,
  verifiedUntil,
  textStyle,
  badgeSize,
  language = "pt",
  numberOfLines,
}: Verifiable & {
  name: string;
  textStyle?: TextStyle | TextStyle[];
  badgeSize?: number;
  language?: StoicLanguage;
  numberOfLines?: number;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        flexShrink: 1,
      }}
    >
      <Text style={textStyle} numberOfLines={numberOfLines}>
        {name}
      </Text>
      <StoicVerifiedBadge
        verified={verified}
        verifiedUntil={verifiedUntil}
        size={badgeSize}
        language={language}
      />
    </View>
  );
}
