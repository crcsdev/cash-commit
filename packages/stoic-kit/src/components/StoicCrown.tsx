// Coroa pixel art amarela somente do admin (Caio), ao lado do username.
// Desenhada com quadradinhos (sem imagem/emoji), no espirito dos
// icones 8x8 do Caio. Admin = is_admin no servidor ou o username
// principal do .env; quem promove e o admin, na aba Admin do STOIC.
import { Text, View, type TextStyle } from "react-native";
import { kitTranslate, type StoicLanguage } from "../i18n";
import { StoicVerifiedBadge } from "./StoicVerified";

// Y = amarelo, O = amarelo escuro (contorno/base), . = vazio
const MAP = [
  "Y...Y...Y",
  "YY..Y..YY",
  "YYY.Y.YYY",
  "YYYYYYYYY",
  "YOOYOYOOY",
  "YYYYYYYYY",
  "OOOOOOOOO",
];
const COLORS: Record<string, string> = {
  Y: "#FFD400",
  O: "#B8860B",
};

export function StoicCrown({ size = 18 }: { size?: number }) {
  const px = size / MAP[0].length;
  return (
    <View
      accessibilityLabel="admin"
      style={{ width: size, height: px * MAP.length }}
    >
      {MAP.map((row, y) =>
        row.split("").map((cell, x) =>
          cell === "." ? null : (
            <View
              key={`${x}-${y}`}
              style={{
                position: "absolute",
                left: x * px,
                top: y * px,
                width: Math.ceil(px),
                height: Math.ceil(px),
                backgroundColor: COLORS[cell],
              }}
            />
          ),
        ),
      )}
    </View>
  );
}

/** Username com selo verificado colado e coroa amarela do admin. */
export function StoicUsername({
  username,
  isAdmin,
  isKingFriend,
  verified,
  verifiedUntil,
  textStyle,
  prefix = "@",
  language = "pt",
}: {
  username: string;
  isAdmin?: boolean;
  isKingFriend?: boolean;
  verified?: boolean;
  verifiedUntil?: string | null;
  textStyle?: TextStyle | TextStyle[];
  prefix?: string;
  /** Idioma do selo "[amigos do rei]". Padrao portugues. */
  language?: StoicLanguage;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={textStyle}>
        {prefix}
        {username}
        {isKingFriend && !isAdmin ? kitTranslate(language, " [amigos do rei]") : ""}
      </Text>
      <StoicVerifiedBadge verified={verified} verifiedUntil={verifiedUntil} language={language} />
      {isAdmin ? <StoicCrown /> : null}
    </View>
  );
}
