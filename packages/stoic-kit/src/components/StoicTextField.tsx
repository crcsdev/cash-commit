import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useStoicTheme } from "../theme";

type StoicTextFieldProps = TextInputProps & { label: string; error?: string };

export function StoicTextField({ label, error, style, ...props }: StoicTextFieldProps) {
  const { colors, spacing, radius, fontFamily } = useStoicTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.text, fontFamily, fontSize: 14 }}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.text}
        accessibilityLabel={label}
        style={[
          styles.input,
          {
            backgroundColor: colors.background,
            borderColor: error ? colors.danger : colors.border,
            borderRadius: radius.pill,
            color: colors.text,
            fontFamily,
          },
          style,
        ]}
      />
      {error ? (
        <Text style={{ color: colors.danger, fontFamily, fontSize: 12 }}>{error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
});
