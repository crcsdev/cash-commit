import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useStoicTheme } from "../theme";

type StoicButtonProps = Omit<PressableProps, "style" | "children"> & {
  title: string;
  variant?: "primary" | "secondary" | "danger";
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
};

export function StoicButton({
  title,
  variant = "primary",
  loading = false,
  disabled,
  style,
  textStyle,
  ...props
}: StoicButtonProps) {
  const { colors, spacing, radius, typography, fontFamily } = useStoicTheme();
  const primary = variant === "primary";
  const danger = variant === "danger";
  return (
    <Pressable
      {...props}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: 48,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: danger ? colors.danger : primary ? colors.primary : colors.background,
          borderWidth: 1,
          borderColor: danger ? colors.danger : colors.border,
          borderRadius: radius.pill,
          opacity: pressed ? 0.6 : 1,
        },
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary || danger ? colors.onPrimary : colors.text} />
      ) : (
        <Text
          style={[
            {
              color: primary || danger ? colors.onPrimary : colors.text,
              fontSize: typography.body,
              fontFamily,
            },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", justifyContent: "center", flexDirection: "row" },
  disabled: { opacity: 0.5 },
});
