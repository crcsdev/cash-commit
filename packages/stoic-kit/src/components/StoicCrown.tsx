// Coroa pixel art amarela das contas admin, ao lado do username.
// Desenhada com quadradinhos (sem imagem/emoji), no espirito dos
// icones 8x8 do Caio. Admin = is_admin no servidor ou o username
// principal do .env; quem promove e o admin, na aba Admin do STOIC.
import { Text, View, type TextStyle } from "react-native";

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

/** Username com a coroa amarela do lado quando a conta e admin. */
export function StoicUsername({
  username,
  isAdmin,
  textStyle,
  prefix = "@",
}: {
  username: string;
  isAdmin?: boolean;
  textStyle?: TextStyle;
  prefix?: string;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={textStyle}>
        {prefix}
        {username}
      </Text>
      {isAdmin ? <StoicCrown /> : null}
    </View>
  );
}
